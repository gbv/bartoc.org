import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

import config from "../config/index.js"


// Extract non-empty identifiers from a JSKOS record.
function getIdentifiers(record) {
  const identifiers = [record.uri]

  if (Array.isArray(record.identifier)) {
    identifiers.push(...record.identifier)
  }

  return identifiers.filter(id =>
    typeof id === "string" && id.trim() !== "",
  )
}


// Build an inverted index mapping each identifier
// to a Set of corresponding BARTOC record URIs.
function buildIndex(catalog) {
  const index = new Map()

  for (const record of catalog) {
    // A BARTOC record must have a primary URI to be indexed.
    if (typeof record.uri !== "string" || record.uri.trim() === "") {
      continue
    }

    for (const id of getIdentifiers(record)) {
      if (!index.has(id)) {
        index.set(id, new Set())
      }

      index.get(id).add(record.uri)
    }
  }

  return index
}


// Find all distinct BARTOC matches for a harvested scheme.
// Use a Set to avoid duplicate matches while preserving ambiguity.
function findMatches(scheme, index) {
  const matches = new Set()

  for (const identifier of getIdentifiers(scheme)) {
    const candidates = index.get(identifier)

    if (!candidates) {
      continue
    }

    for (const candidate of candidates) {
      matches.add(candidate)
    }
  }

  return [...matches]
}


// Build the index once and reuse it for every harvested scheme.
// The returned function retains access to the index through a closure.
export function createMatcher(catalog) {
  const index = buildIndex(catalog)
  return scheme => findMatches(scheme, index)
}


// Select harvested snapshots by registry ID from their flat filenames.
async function listSnapshots(source, selector) {
  const id = selector?.replace(/\/$/, "").split("/").pop()
  const entries = await fs.readdir(source, {
    withFileTypes: true,
  })
  return entries.filter(entry =>
    entry.isFile() && entry.name.endsWith(".json") &&
    (!id || entry.name.startsWith(`${id}-`)),
  ).map(entry => entry.name)
}


// Reconcile harvested snapshots against the current BARTOC catalog.
// This operation is read-only with respect to the BARTOC database.
export async function reconcileRegistries({
  selector,
  source = path.resolve("data/harvested"),
  destination = path.resolve("data/reconciled"),
} = {}) {

  // Retrieve the BARTOC catalog in a single request.
  const catalog = await config.registry.getSchemes({
    params: { limit: 9999 },
  })

  // An incomplete catalog could produce false unmatched results.
  // Compare the number of records with the SDK's total count.
  const total = catalog?._totalCount

  if (!Array.isArray(catalog) || !catalog.length ||
      !Number.isInteger(total) || total !== catalog.length) {
    throw new Error("BARTOC catalog is empty or incomplete (check X-Total-Count)")
  }

  // Prepare the matcher and locate the harvested snapshots.
  const match = createMatcher(catalog)
  const files = await listSnapshots(source, selector)

  let written = 0
  let failed = 0

  for (const file of files) {
    // Isolate errors so that a failed snapshot does not prevent
    // the remaining snapshots from being reconciled.
    try {
      const input = path.join(source, file)
      const snapshot = JSON.parse(await fs.readFile(input, "utf8"))

      // When a full URI is provided, also verify the snapshot metadata.
      if (selector?.includes(":") && snapshot.uri !== selector) {
        continue
      }

      if (!Array.isArray(snapshot.schemes)) {
        throw new Error(`Missing schemes array in ${input}`)
      }

      // Preserve snapshot provenance and original terminology metadata.
      // Store all distinct BARTOC matches:
      // 0 matches: unmatched
      // 1 match: matched
      // multiple matches: ambiguous
      const reconciled = {
        ...snapshot,
        schemes: snapshot.schemes.map(scheme => ({
          ...scheme,
          MATCHES: match(scheme),
        })),
      }

      // Keep the harvested filename in the flat output directory.
      const output = path.join(destination, file)

      // Write to a temporary file before replacing the destination.
      // This prevents partially written JSON files from replacing
      // existing reconciliation results.
      await fs.mkdir(path.dirname(output), { recursive: true })
      await fs.writeFile(`${output}.tmp`, `${JSON.stringify(reconciled, null, 2)}\n`)
      await fs.rename(`${output}.tmp`, output)

      written++

      console.log(`${snapshot.schemes.length} terminologies reconciled in ${output}`)

    } catch (error) {
      failed++
      console.error(`Failed to reconcile ${file}: ${error.message}`)
    }
  }

  // Distinguish missing snapshots from failed reconciliation attempts.
  if (!written && !failed) {
    throw new Error(`No harvested snapshots found${selector ? ` for ${selector}` : ""}`)
  }

  return { written, failed }
}


// Execute the CLI only when this file is run directly,
// not when its functions are imported by another module or test.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)

  if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
    console.log("Usage: node bin/registry-reconcile.js [BARTOC registry ID or URI]")
    process.exitCode = args.length > 1 ? 1 : 0
  } else {
    try {
      const { written, failed } = await reconcileRegistries({
        selector: args[0],
      })

      console.log(`Reconciled ${written} snapshot(s), ${failed} failed.`)

      // Signal partial failures without interrupting reconciliation.
      if (failed) {
        process.exitCode = 1
      }
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
