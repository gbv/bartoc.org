import fs from "node:fs/promises"
import path from "node:path"

// Read reconciled snapshots locally, without querying BARTOC again.
export async function generateReports({
  selector,
  source = path.resolve("data/reconciled"),
  destination = path.resolve("data/registry-reports"),
  registrySource = path.resolve("data/registries.ndjson"),
} = {}) {
  // An ID selects flat snapshot filenames; a full URI also checks their metadata.
  const selected = selector?.replace(/\/$/, "")
  const id = selected?.split("/").pop()

  const files = await Array.fromAsync(
    fs.glob("*.json", { cwd: source }),
  )

  const registries = (await fs.readFile(registrySource, "utf8"))
    .split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line))
  if (!registries.length) {
    throw new Error("No registry records found")
  }
  const byUri = new Map(registries.map(registry => [registry.uri, registry]))
  const rows = []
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

    const registry = byUri.get(snapshot.uri)
    const counts = {
      uri: snapshot.uri,
      title: registry?.prefLabel?.en ||
        Object.values(registry?.prefLabel || {}).find(Boolean) ||
        registry?.notation?.[0] || snapshot.uri,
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
    rows.push(counts)
  }

  // A missing or misspelled selector should not create an empty report.
  if (!rows.length) {
    throw new Error("No reconciled snapshots found")
  }

  rows.sort((a, b) => a.title.localeCompare(b.title, "en") || a.api.localeCompare(b.api))
  const summary = {
    generatedAt: new Date().toISOString(),
    registryCount: registries.length,
    rows,
  }

  // A selected registry gets its own summary, leaving the global one intact.
  const output = id ? path.join(destination, id) : destination

  await fs.mkdir(output, { recursive: true })
  await fs.writeFile(path.join(output, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`)

  return {
    registries: new Set(rows.map(row => row.uri)).size,
    ...totals,
    output,
  }
}
