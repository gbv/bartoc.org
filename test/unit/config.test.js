import { describe, expect, it, vi } from "vitest"
import config from "../../config/index.js"
import configDefault from "../../config/config.default.json"
import { validateSparqlEndpoint } from "../../config/utils.js"

vi.mock("cocoda-sdk", () => ({ cdk: { initializeRegistry: vi.fn() } }))

it("defaults to no collection sources and adds Collections after Registries", () => {
  expect(config.collections).toEqual([])
  const registriesIndex = config.menu.findIndex(item => item.url === "/registries")
  expect(config.menu[registriesIndex + 1]).toEqual({
    url: "/collections",
    prefLabel: { en: "Collections" },
  })
})

it("lets an explicit empty collections array override populated defaults", async () => {
  vi.resetModules()
  vi.doMock("module", () => ({
    createRequire: () => file => file === "./config.test.json"
      ? { collections: [] }
      : {
        ...configDefault,
        collections: [{ endpoint: "https://example.org/collections/" }],
      },
  }))

  try {
    const { default: config } = await import("../../config/index.js")
    expect(config.collections).toEqual([])
  } finally {
    vi.doUnmock("module")
    vi.resetModules()
  }
})

describe("SPARQL endpoint configuration", () => {
  it("accepts null to disable the endpoint", () => {
    expect(validateSparqlEndpoint(null)).toBeNull()
  })

  it("normalizes an absolute HTTP(S) URL", () => {
    expect(validateSparqlEndpoint(" https://example.org/sparql ")).toBe(
      "https://example.org/sparql",
    )
  })

  it.each([
    undefined,
    "",
    "sparql",
    "/sparql",
    "ftp://example.org/sparql",
    42,
  ])("rejects an invalid endpoint: %j", endpoint => {
    expect(() => validateSparqlEndpoint(endpoint)).toThrow(
      "Invalid \"sparql\" configuration",
    )
  })
})
