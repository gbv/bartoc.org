
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { beforeEach, afterEach, expect, it, vi } from "vitest"

import config from "../../config/index.js"
import { createMatcher, reconcileRegistries } from "../../bin/registry-reconcile.js"

vi.mock("../../config/index.js", () => ({
  default: {
    registry: {
      getSchemes: vi.fn(),
    },
  },
}))

const getSchemes = config.registry.getSchemes

let temporary

beforeEach(async () => {
  temporary = await fs.mkdtemp(path.join(os.tmpdir(), "bartoc-reconcile-"))
})

afterEach(async () => {
  getSchemes.mockReset()
  await fs.rm(temporary, { recursive: true, force: true })
})


// Verify exact matching, deduplication and ambiguity.
it("matches URIs and identifiers", () => {
  const match = createMatcher([
    { uri: "bartoc:1", identifier: ["id:a", "id:shared"] },
    { uri: "bartoc:2", identifier: ["id:b", "id:shared"] },
  ])

  // Primary URI
  expect(match({ uri: "bartoc:1" })).toEqual(["bartoc:1"])

  // Alternative identifier
  expect(match({ identifier: ["id:a"] })).toEqual(["bartoc:1"])

  // Duplicate matches
  expect(match({
    uri: "bartoc:1",
    identifier: ["id:a", "id:a"],
  })).toEqual(["bartoc:1"])

  // Ambiguity through a shared identifier
  expect(match({ identifier: ["id:shared"] }))
    .toEqual(["bartoc:1", "bartoc:2"])

  // Ambiguity through distinct identifiers
  expect(match({ identifier: ["id:a", "id:b"] }))
    .toEqual(["bartoc:1", "bartoc:2"])

  // Exact matching only
  expect(match({ identifier: ["ID:A"] })).toEqual([])

  // Missing identifiers
  expect(match({})).toEqual([])
})


// Verify snapshot reconciliation and partial failure handling.
it("reconciles snapshots and continues after errors", async () => {
  const source = path.join(temporary, "harvested")
  const destination = path.join(temporary, "reconciled")

  const scheme = {
    identifier: ["id:a"],
    prefLabel: { en: "One" },
  }

  const snapshot = {
    uri: "http://bartoc.org/en/node/42",
    services: [{ api: "http://bartoc.org/api-type/ols", endpoint: "https://example.org/ols" }],
    created: "2026-12-01T10:00:00.000Z",
    schemes: [scheme, scheme],
  }

  // Create two valid snapshots and one invalid snapshot.
  for (const id of ["42", "43", "44"]) {
    const directory = path.join(source, id)

    await fs.mkdir(directory, { recursive: true })

    await fs.writeFile(
      path.join(directory, "01-ols.json"),
      JSON.stringify({
        ...snapshot,
        uri: `http://bartoc.org/en/node/${id}`,
        schemes: id === "43" ? null : snapshot.schemes,
      }),
    )
  }

  getSchemes.mockResolvedValue(Object.assign([
    { uri: "bartoc:1", identifier: ["id:a"] },
  ], { _totalCount: 1 }))

  // Reconcile a single registry by ID or URI.
  for (const selector of ["42", snapshot.uri]) {
    expect(await reconcileRegistries({
      selector, source, destination,
    })).toEqual({ written: 1, failed: 0 })
  }

  expect(await fs.readdir(destination)).toEqual(["42"])

  // Reconcile all snapshots, including the invalid one.
  expect(await reconcileRegistries({
    source, destination,
  })).toEqual({ written: 2, failed: 1 })

  // Both valid snapshots must be written.
  expect((await fs.readdir(destination)).sort())
    .toEqual(["42", "44"])

  // Preserve provenance and duplicate harvested records.
  const result = JSON.parse(await fs.readFile(
    path.join(destination, "42", "01-ols.json"), "utf8",
  ))

  expect(result).toEqual({
    ...snapshot,
    schemes: [
      { scheme, matches: ["bartoc:1"] },
      { scheme, matches: ["bartoc:1"] },
    ],
  })

  // The original snapshot must remain unchanged.
  const original = JSON.parse(await fs.readFile(
    path.join(source, "42", "01-ols.json"), "utf8",
  ))

  expect(original).toEqual(snapshot)
})


// Reject empty or incomplete catalogs.
it.each([
  [[], 0],
  [[{ uri: "bartoc:1" }], 2],
  [[{ uri: "bartoc:1" }], undefined],
])("rejects an empty or incomplete catalog", async (records, total) => {
  getSchemes.mockResolvedValue(
    Object.assign(records, { _totalCount: total }),
  )

  const destination = path.join(temporary, "reconciled")

  await expect(reconcileRegistries({
    source: temporary,
    destination,
  })).rejects.toThrow("BARTOC catalog is empty or incomplete")

  await expect(fs.stat(destination))
    .rejects.toMatchObject({ code: "ENOENT" })
})
