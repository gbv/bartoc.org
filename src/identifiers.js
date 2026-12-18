// Ignore empty or malformed values, but keep valid identifiers unchanged for exact matching.
export function getIdentifiers(item) {
  const identifiers = [item?.uri]

  if (Array.isArray(item?.identifier)) {
    identifiers.push(...item.identifier)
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
