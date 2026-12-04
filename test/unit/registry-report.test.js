
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { beforeEach, afterEach, expect, it } from "vitest"

import { generateReports } from "../../src/registryReport.js"

let temporary
let source
let destination

beforeEach(async () => {
  temporary = await fs.mkdtemp(path.join(os.tmpdir(), "bartoc-report-"))
  source = path.join(temporary, "reconciled")
  destination = path.join(temporary, "reports")
})

afterEach(async () => {
  await fs.rm(temporary, { recursive: true, force: true })
})

// Create a reconciled snapshot for testing.
async function writeSnapshot(id, type, schemes) {
  const file = `${id}-${type}.json`

  await fs.mkdir(source, { recursive: true })

  await fs.writeFile(
    path.join(source, file),
    JSON.stringify({
      uri: `http://bartoc.org/en/node/${id}`,
      services: [{ api: `http://bartoc.org/api-type/${type}`, endpoint: `https://example.org/${type}` }],
      created: "2026-12-01T10:00:00.000Z",
      schemes,
    }),
  )
}

it("summarizes each registry and API type", async () => {
  const matched = { MATCHES: ["bartoc:1"] }
  const unmatched = { MATCHES: [] }
  const ambiguous = { MATCHES: ["bartoc:1", "bartoc:2"] }

  // Multiple snapshots and repeated matches.
  await writeSnapshot("42", "ols", [matched, matched, unmatched])
  await writeSnapshot("42", "skosmos", [unmatched, ambiguous])
  await writeSnapshot("43", "jskos", [matched])

  const report = await generateReports({ source, destination })

  expect(report).toEqual({
    registries: 2,
    total: 6,
    matched: 3,
    unmatched: 2,
    ambiguous: 1,
    output: destination,
  })

  expect(await fs.readdir(destination)).toEqual(["summary.json"])
  const summary = JSON.parse(await fs.readFile(path.join(destination, "summary.json"), "utf8"))
  expect(summary).toEqual([
    {
      uri: "http://bartoc.org/en/node/42", api: "http://bartoc.org/api-type/ols",
      created: "2026-12-01T10:00:00.000Z", total: 3, matched: 2,
      unmatched: 1, ambiguous: 0, file: "42-ols.json", matchRate: 66.67,
    },
    {
      uri: "http://bartoc.org/en/node/42", api: "http://bartoc.org/api-type/skosmos",
      created: "2026-12-01T10:00:00.000Z", total: 2, matched: 0,
      unmatched: 1, ambiguous: 1, file: "42-skosmos.json", matchRate: 0,
    },
    {
      uri: "http://bartoc.org/en/node/43", api: "http://bartoc.org/api-type/jskos",
      created: "2026-12-01T10:00:00.000Z", total: 1, matched: 1,
      unmatched: 0, ambiguous: 0, file: "43-jskos.json", matchRate: 100,
    },
  ])
})


it("generates a summary for a selected registry", async () => {
  const record = { MATCHES: ["bartoc:1"] }

  await writeSnapshot("42", "ols", [record])
  await writeSnapshot("43", "ols", [record])

  for (const selector of ["42", "http://bartoc.org/en/node/42/"]) {
    const report = await generateReports({
      selector,
      source,
      destination,
    })

    expect(report.registries).toBe(1)
    expect(report.total).toBe(1)
    expect(report.output).toBe(path.join(destination, "42"))
    const summary = JSON.parse(await fs.readFile(path.join(report.output, "summary.json"), "utf8"))
    expect(summary.map(row => row.file)).toEqual(["42-ols.json"])
  }

  expect(await fs.readdir(destination)).toEqual(["42"])
})


it("rejects invalid snapshots without generating reports", async () => {
  await writeSnapshot("42", "ols", [
    { MATCHES: [] },
  ])

  await writeSnapshot("43", "ols", null)

  await expect(generateReports({ source, destination }))
    .rejects.toThrow("Invalid reconciled snapshot")

  await expect(fs.stat(destination))
    .rejects.toMatchObject({ code: "ENOENT" })
})
