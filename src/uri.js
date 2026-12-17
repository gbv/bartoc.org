const BARTOC_RECORD_URI = /^http:\/\/bartoc\.org\/en\/node\/[1-9][0-9]+$/

/**
 * Normalize user-entered relation URIs without coercing other value types.
 */
export function normalizeUri(value) {
  return typeof value === "string" ? value.trim() : ""
}

/**
 * Identify canonical BARTOC record URIs. Call normalizeUri first when input
 * comes from an editable field where surrounding whitespace is permitted.
 */
export function isBartocUri(value) {
  return typeof value === "string" && BARTOC_RECORD_URI.test(value)
}

/** Allow web, email and internal links without changing stored identifiers. */
export function safeHref(value) {
  // Browsers can ignore control characters when interpreting URL protocols.
  if (typeof value !== "string" || /\p{Cc}/u.test(value)) {
    return ""
  }
  const href = value.trim()
  // Browsers interpret leading slash/backslash pairs as external navigation.
  if (/^[/\\]{2}/.test(href)) {
    return ""
  }
  if (/^(\/|[?#]|\.\.?\/)/.test(href)) {
    return href
  }
  try {
    return ["http:", "https:", "mailto:"].includes(new URL(href).protocol) ? href : ""
  } catch {
    return ""
  }
}
