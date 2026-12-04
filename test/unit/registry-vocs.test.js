import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("../../config/index.js", () => ({
  default: { backend: { api: "https://bartoc.example/api/" } },
}))

import { harvestRegistries } from "../../src/registryHarvest.js"

const jskos = "http://bartoc.org/api-type/jskos"
const ols = "http://bartoc.org/api-type/ols"
const skosmos = "http://bartoc.org/api-type/skosmos"

const temporaryDirectories = []

function registry(id, services, properties = {}) {
  return {
    uri: `http://bartoc.org/en/node/${id}`,
    prefLabel: { en: `Registry ${id}` },
    services,
    ...properties,
  }
}

function apiResponse(registries) {
  return {
    ok: true,
    json: async () => registries,
  }
}

async function temporaryDirectory() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "bartoc-harvest-"))
  temporaryDirectories.push(directory)
  return directory
}

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(temporaryDirectories.splice(0).map(directory =>
    fs.rm(directory, { recursive: true, force: true }),
  ))
})

describe("registry harvesting", () => {
  it("loads supported active registries and accepts an ID or URI", async () => {
    const registries = [
      registry("1", [{ api: jskos, endpoint: "https://one.example/api" }]),
      registry("2", [{ api: ols, endpoint: "https://two.example/api" }]),
      registry("3", [{ api: "unsupported", endpoint: "https://three.example/api" }]),
      registry("4", [{ api: skosmos, endpoint: "https://four.example/api" }], { endDate: "2025" }),
      registry("2054", [{ api: jskos, endpoint: "https://bartoc.example/api" }]),
      registry("18926", [{ api: jskos, endpoint: "https://coli-conc.example/api" }]),
      registry("18943", [{ api: skosmos, endpoint: "https://skosmos.example/api" }]),
      registry("19999", [{ api: jskos, endpoint: "https://dante.example/api" }]),
    ]
    const fetchImpl = vi.fn(async () => apiResponse(registries))
    const createService = vi.fn(() => ({ getSchemes: async () => [{ uri: "https://example.org/scheme" }] }))
    const destination = await temporaryDirectory()

    const result = await harvestRegistries({ fetchImpl, createService, destination })
    expect(fetchImpl).toHaveBeenCalledWith("https://bartoc.example/api/registries?limit=1000")
    expect(result).toEqual({ registries: 3, harvested: 3, failed: 0 })
    expect(createService.mock.calls.map(([service]) => service.endpoint)).toEqual([
      "https://one.example/api",
      "https://two.example/api",
      "https://dante.example/api",
    ])

    for (const selector of ["2", "http://bartoc.org/en/node/2"]) {
      createService.mockClear()
      expect(await harvestRegistries({ selector, fetchImpl, createService, destination }))
        .toEqual({ registries: 1, harvested: 1, failed: 0 })
      expect(createService.mock.calls.map(([service]) => service.endpoint))
        .toEqual(["https://two.example/api"])
    }
  })

  it("harvests one registry from a local JSON file without querying the API", async () => {
    const directory = await temporaryDirectory()
    const file = path.join(directory, "registry.json")
    const destination = path.join(directory, "harvested")
    const fetchImpl = vi.fn()
    const record = registry("42", [{ api: ols, endpoint: "https://example.org/ols" }])
    await fs.writeFile(file, JSON.stringify(record))

    const result = await harvestRegistries({
      selector: file,
      fetchImpl,
      createService: () => ({ getSchemes: async () => [{ uri: "https://example.org/scheme" }] }),
      destination,
    })

    expect(fetchImpl).not.toHaveBeenCalled()
    expect(result).toEqual({ registries: 1, harvested: 1, failed: 0 })
    const snapshot = JSON.parse(await fs.readFile(path.join(destination, "42-ols.json"), "utf8"))
    expect(snapshot).toMatchObject({
      uri: record.uri,
      services: record.services,
      schemes: [{ uri: "https://example.org/scheme" }],
    })
  })

  it("writes provenance and duplicate schemes without SDK details", async () => {
    const destination = await temporaryDirectory()
    const sdkRegistry = { internal: true }
    const schemes = [
      Object.freeze({ uri: "https://example.org/scheme", VOCID: "first", identifier: ["id-1"], notation: ["one"], _registry: sdkRegistry }),
      Object.freeze({ uri: "https://example.org/scheme", VOCID: "second", identifier: ["id-2"], notation: ["two"], _registry: sdkRegistry }),
    ]

    const result = await harvestRegistries({
      fetchImpl: vi.fn(async () => apiResponse([
        registry("10", [{ api: ols, endpoint: "https://example.org/ols" }]),
      ])),
      createService: () => ({ getSchemes: async () => schemes }),
      destination,
    })

    const content = await fs.readFile(
      path.join(destination, "10-ols.json"),
      "utf8",
    )
    expect(result).toEqual({ registries: 1, harvested: 1, failed: 0 })
    expect(content.endsWith("\n")).toBe(true)
    expect(JSON.parse(content)).toEqual({
      uri: "http://bartoc.org/en/node/10",
      services: [{ api: ols, endpoint: "https://example.org/ols" }],
      created: expect.any(String),
      schemes: [
        { uri: "https://example.org/scheme", VOCID: "first", identifier: ["id-1"], notation: ["one"] },
        { uri: "https://example.org/scheme", VOCID: "second", identifier: ["id-2"], notation: ["two"] },
      ],
    })
    expect(schemes.every(scheme => scheme._registry === sdkRegistry)).toBe(true)
  })

  it("stores the first service of each type with the JSKOS limit and timeout", async () => {
    const destination = await temporaryDirectory()
    const getSchemes = Object.fromEntries([jskos, ols, skosmos].map(api => [
      api, vi.fn(async () => [{ uri: `https://example.org/${api.split("/").pop()}` }]),
    ]))
    const createService = vi.fn(({ api }) => ({ getSchemes: getSchemes[api] }))

    const result = await harvestRegistries({
      fetchImpl: vi.fn(async () => apiResponse([
        registry("20", [
          { api: jskos, endpoint: "https://example.org/jskos" },
          { api: jskos, endpoint: "https://example.org/jskos-second" },
          { api: "unsupported", endpoint: "https://example.org/other" },
          { api: ols, endpoint: "https://example.org/ols" },
          { api: ols, endpoint: "https://example.org/ols-second" },
          { api: skosmos, endpoint: "https://example.org/skosmos" },
        ]),
      ])),
      createService,
      destination,
    })

    expect(result).toEqual({ registries: 1, harvested: 3, failed: 0 })
    expect((await fs.readdir(destination)).sort()).toEqual([
      "20-jskos.json",
      "20-ols.json",
      "20-skosmos.json",
    ])
    expect(createService.mock.calls.map(([service]) => service.endpoint)).toEqual([
      "https://example.org/jskos",
      "https://example.org/ols",
      "https://example.org/skosmos",
    ])
    expect(createService.mock.calls.map(([service]) => service.timeout))
      .toEqual([30000, 30000, 30000])
    expect(getSchemes[jskos].mock.calls).toEqual([[{ params: { limit: 9999 } }]])
    expect(getSchemes[ols].mock.calls).toEqual([[]])
    expect(getSchemes[skosmos].mock.calls).toEqual([[]])
  })

  it("keeps previous snapshots when a service fails or returns no records", async () => {
    const destination = await temporaryDirectory()
    const failedSnapshot = path.join(destination, "30-jskos.json")
    const emptySnapshot = path.join(destination, "30-ols.json")
    await fs.writeFile(failedSnapshot, "previous failed service snapshot\n")
    await fs.writeFile(emptySnapshot, "previous empty service snapshot\n")

    const createService = ({ api }) => ({
      getSchemes: async () => {
        if (api === jskos) {
          throw new Error("Unavailable")
        }
        return api === ols ? [] : [{ uri: "https://example.org/scheme" }]
      },
    })

    const result = await harvestRegistries({
      fetchImpl: vi.fn(async () => apiResponse([
        registry("30", [
          { api: jskos, endpoint: "https://example.org/fails" },
          { api: ols, endpoint: "https://example.org/empty" },
          { api: skosmos, endpoint: "https://example.org/works" },
        ]),
      ])),
      createService,
      destination,
    })

    expect(result).toEqual({ registries: 1, harvested: 1, failed: 2 })
    expect(await fs.readFile(failedSnapshot, "utf8"))
      .toBe("previous failed service snapshot\n")
    expect(await fs.readFile(emptySnapshot, "utf8"))
      .toBe("previous empty service snapshot\n")
    expect(await fs.readFile(path.join(destination, "30-skosmos.json"), "utf8"))
      .toContain("https://example.org/scheme")
    expect(console.error).toHaveBeenCalledTimes(2)
  })
})
