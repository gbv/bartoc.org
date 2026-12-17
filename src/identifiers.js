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
