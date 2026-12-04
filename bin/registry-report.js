import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

// Quote CSV text; a leading apostrophe keeps formula-like values inert in spreadsheets.
function csvField(value) {
  if (typeof value !== "string") {
    return value == null ? "" : String(value)
  }

  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value
  return `"${safe.replaceAll("\"", "\"\"")}"`
}

function toCsv(rows) {
  return rows.map(row => row.map(csvField).join(",")).join("\n") + "\n"
}

function getStatus(matches) {
  if (matches.length === 0) {
    return "unmatched"
  }

  if (matches.length === 1) {
    return "matched"
  }

  return "ambiguous"
}

// Match rate is based on unambiguous matches, not all candidates.
function summaryRow(registryId, counts) {
  const { total, matched, unmatched, ambiguous } = counts
  const matchRate = total ? Number((matched / total * 100).toFixed(2)) : null

  return [registryId, total, matched, unmatched, ambiguous, matchRate]
}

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

  const emptyCounts = {
    total: 0,
    matched: 0,
    unmatched: 0,
    ambiguous: 0,
  }

  // Count harvested rows per registry and overall. Track unique BARTOC records separately.
  const totals = { ...emptyCounts }
  const summary = new Map()
  const distinctMatches = new Set()

  const details = [[
    "registry",
    "api",
    "endpoint",
    "harvestedAt",
    "title",
    "notation",
    "uri",
    "identifier",
    "matches",
    "status",
  ]]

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

    // Group multiple services of the same registry into one summary row.
    if (!summary.has(snapshot.uri)) {
      summary.set(snapshot.uri, { ...emptyCounts })
    }

    const counts = summary.get(snapshot.uri)
    const { api, endpoint } = snapshot.services[0]

    for (const scheme of snapshot.schemes) {
      const matches = scheme?.MATCHES
      if (!Array.isArray(matches)) {
        throw new Error(`Invalid reconciliation result in ${file}`)
      }

      const status = getStatus(matches)

      // Repeated harvested records remain separate rows in both counts.
      counts.total++
      counts[status]++
      totals.total++
      totals[status]++

      // Several matched rows may refer to one BARTOC record; ambiguous rows do not count here.
      if (status === "matched") {
        distinctMatches.add(matches[0])
      }

      const title = scheme.prefLabel?.en || Object.values(scheme.prefLabel || {})[0]

      details.push([
        snapshot.uri,
        api,
        endpoint,
        snapshot.created,
        title,
        (scheme.notation || []).join("|"),
        scheme.uri,
        (scheme.identifier || []).join("|"),
        matches.join("|"),
        status,
      ])
    }
  }

  // A missing or misspelled selector should not create an empty report.
  if (!summary.size) {
    throw new Error("No reconciled snapshots found")
  }

  const summaryRows = [[
    "registryId",
    "total",
    "matched",
    "unmatched",
    "ambiguous",
    "matchRate",
  ]]

  for (const [registry, counts] of summary) {
    summaryRows.push(summaryRow(registry.split("/").pop(), counts))
  }

  summaryRows.push(summaryRow("TOTAL", totals))

  // Keep individual registry reports separate from the global report.
  const output = id ? path.join(destination, id) : destination

  await fs.mkdir(output, { recursive: true })

  await fs.writeFile(path.join(output, "summary.csv"), toCsv(summaryRows))
  await fs.writeFile(path.join(output, "terminologies.csv"), toCsv(details))

  return {
    registries: summary.size,
    ...totals,
    distinctMatches: distinctMatches.size,
    output,
  }
}

// Importing the generator must not run the CLI.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)

  if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
    console.log("Usage: node bin/registry-report.js [BARTOC registry ID or URI]")
    process.exitCode = args.length > 1 ? 1 : 0
  } else {
    try {
      const report = await generateReports({ selector: args[0] })

      console.log(`Registries: ${report.registries}`)
      console.log(`Terminologies: ${report.total}`)
      console.log(`Matched: ${report.matched}`)
      console.log(`Unmatched: ${report.unmatched}`)
      console.log(`Ambiguous: ${report.ambiguous}`)
      console.log(`Distinct unambiguous BARTOC matches: ${report.distinctMatches}`)
      console.log(`Reports written to ${report.output}`)
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
