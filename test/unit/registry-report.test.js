
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import { beforeEach, afterEach, expect, it } from "vitest"

import { generateReports } from "../../bin/registry-report.js"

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
async function writeSnapshot(id, name, schemes) {
  const directory = path.join(source, id)

  await fs.mkdir(directory, { recursive: true })

  await fs.writeFile(
    path.join(directory, name),
    JSON.stringify({
      registry: `http://bartoc.org/en/node/${id}`,
      schemes,
    }),
  )
}

it("generates CSV reports with correct counts and match rates", async () => {
  const matched = {
    scheme: { prefLabel: { en: "A \"quoted\", title" } },
    matches: ["bartoc:1"],
  }

  const unmatched = {
    scheme: { prefLabel: { en: "Unknown" } },
    matches: [],
  }

  const ambiguous = {
    scheme: { prefLabel: { en: "Ambiguous" } },
    matches: ["bartoc:1", "bartoc:2"],
  }

  // Multiple snapshots and repeated matches.
  await writeSnapshot("42", "01-ols.json", [matched, matched])
  await writeSnapshot("42", "02-skosmos.json", [unmatched, ambiguous])
  await writeSnapshot("43", "01-jskos.json", [matched])

  const report = await generateReports({ source, destination })

  expect(report).toEqual({
    registries: 2,
    total: 5,
    matched: 3,
    unmatched: 1,
    ambiguous: 1,
    distinctMatches: 1,
    output: destination,
  })

  const summary = await fs.readFile(
    path.join(destination, "summary.csv"), "utf8",
  )

  expect(summary.trim().split("\n")).toEqual([
    "\"registryId\",\"total\",\"matched\",\"unmatched\",\"ambiguous\",\"matchRate\"",
    "\"42\",4,2,1,1,50",
    "\"43\",1,1,0,0,100",
    "\"TOTAL\",5,3,1,1,60",
  ])

  const details = await fs.readFile(
    path.join(destination, "terminologies.csv"), "utf8",
  )

  // One header and five terminology rows.
  expect(details.trim().split("\n")).toHaveLength(6)

  // CSV escaping of quotes and commas.
  expect(details).toContain("\"A \"\"quoted\"\", title\"")
})


it("generates a report for a single registry", async () => {
  const record = {
    scheme: { identifier: ["id:a"] },
    matches: ["bartoc:1"],
  }

  await writeSnapshot("42", "01-ols.json", [record])
  await writeSnapshot("43", "01-ols.json", [record])

  for (const selector of ["42", "http://bartoc.org/en/node/42/"]) {
    const report = await generateReports({
      selector,
      source,
      destination,
    })

    expect(report.registries).toBe(1)
    expect(report.total).toBe(1)
    expect(report.output).toBe(path.join(destination, "42"))
  }

  expect(await fs.readdir(destination)).toEqual(["42"])
})


it("rejects invalid snapshots without generating reports", async () => {
  await writeSnapshot("42", "01-ols.json", [
    { scheme: {}, matches: [] },
  ])

  await writeSnapshot("43", "01-ols.json", null)

  await expect(generateReports({ source, destination }))
    .rejects.toThrow("Invalid reconciled snapshot")

  await expect(fs.stat(destination))
    .rejects.toMatchObject({ code: "ENOENT" })
})
