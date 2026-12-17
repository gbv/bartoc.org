import { getIdentifiers } from "./identifiers.js"

// Membership is explicit: any shared URI or alternative identifier is enough.
export function containsTerminology(collection, terminology) {
  if (!Array.isArray(collection?.schemes)) {
    return false
  }

  const identifiers = new Set(getIdentifiers(terminology))
  return collection.schemes.some(scheme =>
    getIdentifiers(scheme).some(id => identifiers.has(id)),
  )
}

// Filtering preserves collection metadata and order, with one result per matching entry.
export function findCollections(collections, terminology) {
  return Array.isArray(collections)
    ? collections.filter(collection => containsTerminology(collection, terminology))
    : []
}
