import { describe, expect, it } from "vitest"
import { getLiveItemFindings, mergeItemFindings } from "../../src/itemQuality.js"

const conceptScheme = "http://www.w3.org/2004/02/skos/core#ConceptScheme"

function validItem(overrides = {}) {
  return {
    uri: "http://bartoc.org/en/node/123",
    prefLabel: { en: "Test vocabulary" },
    definition: { en: ["English abstract"] },
    type: [conceptScheme, "http://w3id.org/nkos/nkostype#thesaurus"],
    extent: "100 concepts",
    license: [{ uri: "https://example.org/license" }],
    url: "https://example.org/vocabulary",
    publisher: [{
      uri: "https://example.org/publisher",
      prefLabel: { en: "Example publisher" },
    }],
    subject: [{ uri: "http://bartoc.org/en/node/1" }],
    FORMAT: [{ uri: "http://bartoc.org/en/Format/json" }],
    languages: ["en"],
    notationExamples: ["EXAMPLE"],
    ...overrides,
  }
}

function findingByCode(findings, code) {
  return findings.find(finding => finding.code === code)
}

describe("item quality findings", () => {
  it.each([
    ["  ([A-Z])\\1  ", ["AA", "BB"], false],
    ["A|B", ["AB"], true],
    ["A", ["A\n"], true],
    ["[A-Z", ["ABC"], false],
    ["[A-Z]+", [], false],
    [undefined, ["ABC"], false],
  ])("checks notation examples against %j", (notationPattern, notationExamples, mismatch) => {
    const findings = getLiveItemFindings(validItem({ notationPattern, notationExamples }))
    expect(findingByCode(findings, "notation-examples-mismatch")?.level).toBe(mismatch ? "warning" : undefined)
  })

  it.each([undefined, null, "", "  ", "  [A-Z]+  ", "\\d+", "(a+)+$"])("accepts optional or syntactically valid notation pattern %j", notationPattern => {
    expect(findingByCode(getLiveItemFindings(validItem({ notationPattern })), "validation-errors")).toBeUndefined()
  })

  it.each(["[A-Z", "\\ ", 42, {}])("reports invalid notation pattern %j", notationPattern => {
    expect(findingByCode(getLiveItemFindings(validItem({ notationPattern })), "validation-errors")).toMatchObject({
      level: "error",
      messages: [{
        message: "Enter a valid regular expression for the notation pattern.",
        position: { jsonpointer: "/notationPattern" },
      }],
    })
  })

  it("marks live quality checks as warnings and validation findings as errors", () => {
    const findings = getLiveItemFindings(validItem({
      license: undefined,
      publisher: [{ uri: "invalid", prefLabel: { en: "Example publisher" } }],
    }))

    expect(findingByCode(findings, "no-license")).toMatchObject({
      jsonpointer: "/license",
      level: "warning",
      status: "issue",
    })
    expect(findingByCode(findings, "validation-errors")).toMatchObject({
      level: "error",
      status: "issue",
      messages: [{
        message: "Publisher URI must be a valid HTTP(S) URL!",
        position: { jsonpointer: "/publisher/0" },
      }],
    })
  })

  it("preserves positions for repeated validation messages", () => {
    const findings = getLiveItemFindings(validItem({
      API: [{ url: "invalid" }, { url: "also-invalid" }],
    }))

    expect(findingByCode(findings, "validation-errors").messages).toEqual([
      {
        message: "Enter a complete URL starting with http:// or https://.",
        position: { jsonpointer: "/API/0/url" },
      },
      {
        message: "Enter a complete URL starting with http:// or https://.",
        position: { jsonpointer: "/API/1/url" },
      },
    ])
  })

  it("keeps a reported problem as an issue when it is still detected live", () => {
    const live = getLiveItemFindings(validItem({ license: undefined }))
    const findings = mergeItemFindings([{ type: ["no-license"] }], live)

    expect(findingByCode(findings, "no-license")).toMatchObject({
      level: "warning",
      status: "issue",
    })
  })

  it("marks a reported problem as fixed when its live check now passes", () => {
    const findings = mergeItemFindings([
      { type: ["no-format"] },
      { type: ["validation-errors"] },
    ], getLiveItemFindings(validItem()))

    expect(findingByCode(findings, "no-format")).toMatchObject({
      level: "warning",
      status: "fixed",
    })
    expect(findingByCode(findings, "validation-errors")).toMatchObject({
      level: "error",
      status: "fixed",
    })
  })

  it("keeps a reported problem as an issue when no live check exists", () => {
    const findings = mergeItemFindings([
      { type: ["external-quality-rule"] },
    ], getLiveItemFindings(validItem()))

    expect(findingByCode(findings, "external-quality-rule")).toMatchObject({
      title: "external-quality-rule",
      status: "issue",
    })
  })
})
