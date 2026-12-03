import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"


// Quote CSV text and protect spreadsheet users from formula injection.
function csvField(value) {
  if (value == null) {
    return ""
  }

  if (typeof value !== "string") {
    return String(value)
  }

  if (/^\s*[=+@-]|^[\t\r\n]/.test(value)) {
    value = "'" + value
  }

  return `"${value.replaceAll("\"", "\"\"")}"`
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
  const selected = selector?.replace(/\/$/, "")
  const id = selected?.split("/").pop()

  const files = await Array.fromAsync(
    fs.glob("*/*.json", { cwd: source }),
  )

  const emptyCounts = {
    total: 0,
    matched: 0,
    unmatched: 0,
    ambiguous: 0,
  }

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
    if (id && path.dirname(file) !== id) {
      continue
    }

    const snapshot = JSON.parse(
      await fs.readFile(path.join(source, file), "utf8"),
    )

    if (selected?.includes(":") && snapshot.registry !== selected) {
      continue
    }

    if (!snapshot.registry || !Array.isArray(snapshot.schemes)) {
      throw new Error(`Invalid reconciled snapshot: ${file}`)
    }

    // Group multiple services of the same registry into one summary row.
    if (!summary.has(snapshot.registry)) {
      summary.set(snapshot.registry, { ...emptyCounts })
    }

    const counts = summary.get(snapshot.registry)

    for (const { scheme, matches } of snapshot.schemes) {
      if (!scheme || !Array.isArray(matches)) {
        throw new Error(`Invalid reconciliation result in ${file}`)
      }

      const status = getStatus(matches)

      // Update both registry-specific and global counters.
      for (const counter of [counts, totals]) {
        counter.total++
        counter[status]++
      }

      // Count distinct BARTOC records from unambiguous matches only.
      if (status === "matched") {
        distinctMatches.add(matches[0])
      }

      const title = scheme.prefLabel?.en ||
        Object.values(scheme.prefLabel || {})[0]

      details.push([
        snapshot.registry,
        snapshot.api,
        snapshot.endpoint,
        snapshot.harvestedAt,
        title,
        (scheme.notation || []).join("|"),
        scheme.uri,
        (scheme.identifier || []).join("|"),
        matches.join("|"),
        status,
      ])
    }
  }

  if (!summary.size) {
    throw new Error("No reconciled snapshots found")
  }

  // Generate one summary row per registry and a final totals row.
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

  await fs.writeFile(
    path.join(output, "summary.csv"),
    toCsv(summaryRows),
  )

  await fs.writeFile(
    path.join(output, "terminologies.csv"),
    toCsv(details),
  )

  return {
    registries: summary.size,
    ...totals,
    distinctMatches: distinctMatches.size,
    output,
  }
}


// Run the CLI only when the script is executed directly.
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
