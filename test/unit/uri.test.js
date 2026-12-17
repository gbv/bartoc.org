import { describe, expect, it } from "vitest"
import { isBartocUri, normalizeUri, safeHref } from "../../src/uri.js"

describe("URI utilities", () => {
  it("normalizes editable string values", () => {
    expect(normalizeUri("  http://bartoc.org/en/node/123  ")).toBe(
      "http://bartoc.org/en/node/123",
    )
    expect(normalizeUri(null)).toBe("")
    expect(normalizeUri({})).toBe("")
  })

  it.each([
    ["a canonical BARTOC URI", "http://bartoc.org/en/node/123", true],
    ["an HTTPS URI", "https://bartoc.org/en/node/123", false],
    ["an external URI", "https://example.org/123", false],
    ["a URI with whitespace", " http://bartoc.org/en/node/123 ", false],
    ["a non-string value", null, false],
  ])("identifies %s", (_, value, expected) => {
    expect(isBartocUri(value)).toBe(expected)
  })

  it("allows web, email and internal navigation, including protocol casing and surrounding spaces", () => {
    for (const href of [
      "http://example.org", "HTTPS://example.org", "MAILTO:editor@example.org",
      "/en/node/123", "?endpoint=example", "#access", "./collections", "../collections",
      "/collections?uri=javascript%3Aalert(1)",
    ]) {
      expect(safeHref(` ${href} `)).toBe(href)
    }
  })

  it("rejects unsafe protocols, bare identifiers and control characters", () => {
    for (const href of [
      "javascript:alert(1)", " JaVaScRiPt:alert(1) ", "java\tscript:alert(1)",
      "java\nscript:alert(1)", "\u0000https://example.org", "https://example.org/\u007f",
      "https://example.org/\u0085", "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)", "file:///etc/passwd", "ftp://example.org", "urn:isbn:123",
      "//example.org", " //example.org ", "///example.org",
      "/\\example.org", "\\/example.org", "\\\\example.org",
      "chebi", "", null, {},
    ]) {
      expect(safeHref(href)).toBe("")
    }
  })
})
