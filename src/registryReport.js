import fs from "node:fs/promises"
import path from "node:path"

// Read reconciled snapshots locally, without querying BARTOC again.
export async function generateReports({
  selector,
  source = path.resolve("data/reconciled"),
  destination = path.resolve("data/registry-reports"),
} = {}) {
  // An ID selects flat snapshot filenames; a full URI also checks their metadata.
  const selected = selector?.replace(/\/$/, "")
  const id = selected?.split("/").pop()

  const files = await Array.fromAsync(
    fs.glob("*.json", { cwd: source }),
  )

  const summary = []
  const totals = { total: 0, matched: 0, unmatched: 0, ambiguous: 0 }

  for (const file of files.sort()) {
    if (id && !file.startsWith(`${id}-`)) {
      continue
    }

    const snapshot = JSON.parse(
      await fs.readFile(path.join(source, file), "utf8"),
    )

    if (selected?.includes(":") && snapshot.uri !== selected) {
      continue
    }

    if (!snapshot.uri || !Array.isArray(snapshot.services) || !snapshot.services.length ||
        !Array.isArray(snapshot.schemes)) {
      throw new Error(`Invalid reconciled snapshot: ${file}`)
    }

    const counts = {
      uri: snapshot.uri,
      api: snapshot.services[0].api,
      created: snapshot.created,
      total: snapshot.schemes.length,
      matched: 0,
      unmatched: 0,
      ambiguous: 0,
      file,
    }

    for (const scheme of snapshot.schemes) {
      const matches = scheme?.MATCHES
      if (!Array.isArray(matches)) {
        throw new Error(`Invalid reconciliation result in ${file}`)
      }

      const status = matches.length === 0 ? "unmatched"
        : matches.length === 1 ? "matched" : "ambiguous"
      counts[status]++
      totals[status]++
    }

    totals.total += counts.total
    counts.matchRate = counts.total
      ? Number((counts.matched / counts.total * 100).toFixed(2))
      : null
    summary.push(counts)
  }

  // A missing or misspelled selector should not create an empty report.
  if (!summary.length) {
    throw new Error("No reconciled snapshots found")
  }

  // A selected registry gets its own summary, leaving the global one intact.
  const output = id ? path.join(destination, id) : destination

  await fs.mkdir(output, { recursive: true })
  await fs.writeFile(path.join(output, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`)

  return {
    registries: new Set(summary.map(row => row.uri)).size,
    ...totals,
    output,
  }
}
