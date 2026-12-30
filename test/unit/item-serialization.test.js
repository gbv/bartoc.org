import { describe, expect, it } from "vitest"
import { canonicalItemCopy } from "../../src/itemSerialization.js"
import { rdfResponseContentType, rdfSerialize } from "../../src/rdf.js"
import { deriveEditionRecord } from "../../src/editions.js"
import { storedTheSoz2004, storedTheSozMain } from "../fixtures/editions.js"
import fields from "../../data/fields.json"
import { modelFields } from "../../vue/utils/modelFields.js"

const context = "https://gbv.github.io/jskos/context.json"

function storedItem() {
  return {
    uri: "http://bartoc.org/en/node/294",
    prefLabel: { en: "Stored version" },
    type: ["http://www.w3.org/2004/02/skos/core#ConceptScheme"],
    versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
    created: "2024-01-01",
    modified: "2024-02-01",
    creator: [{ uri: "https://example.org/users/creator" }],
    contributor: [{ uri: "https://example.org/users/contributor" }],
    _versionOfBacklink: [{ uri: "http://bartoc.org/en/node/999" }],
  }
}

describe("canonical item serialization", () => {
  it("uses plain text only for an inline N-Triples preview", () => {
    expect(rdfResponseContentType("nt")).toBe("application/n-triples")
    expect(rdfResponseContentType("nt", true)).toBe("text/plain")
    expect(rdfResponseContentType("rdfxml", true)).toBe("application/rdf+xml")
  })

  it("copies raw relations and removes computed presentation fields", () => {
    const stored = storedItem()

    const serialized = canonicalItemCopy(stored, context)

    expect(serialized).toEqual({
      uri: stored.uri,
      prefLabel: { en: "Stored version" },
      type: stored.type,
      versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      created: "2024-01-01",
      modified: "2024-02-01",
      creator: [{ uri: "https://example.org/users/creator" }],
      contributor: [{ uri: "https://example.org/users/contributor" }],
      "@context": context,
    })
    expect(serialized).not.toBe(stored)
    expect(serialized.versionOf).not.toBe(stored.versionOf)
    expect(stored).toHaveProperty("_versionOfBacklink")
    expect(stored).not.toHaveProperty("@context")
  })

  it("keeps inherited values out of saved data", () => {
    const stored = structuredClone(storedTheSoz2004)
    const { effectiveItem } = deriveEditionRecord(stored, storedTheSozMain)
    const serialized = canonicalItemCopy(stored, context)

    expect(effectiveItem.prefLabel.en).toBe("Thesaurus for the Social Sciences 3.0")
    expect(effectiveItem.type).toEqual(storedTheSozMain.type)
    expect(serialized.version).toBe("3.0")
    expect(serialized.type).toEqual(storedTheSoz2004.type)
    expect(serialized).not.toHaveProperty("prefLabel")
  })

  it("does not mutate stored data during RDF serialization", async () => {
    const stored = storedItem()
    const original = structuredClone(stored)

    await rdfSerialize(stored, "nt")

    expect(stored).toEqual(original)
  })

  it.each(["nt", "rdfxml"])("removes record metadata from %s", async (format) => {
    const rdf = await rdfSerialize(storedItem(), format)

    expect(rdf).not.toMatch(/(?:dct:|terms\/)(created|modified|creator|contributor)/)
    expect(rdf).not.toContain("https://example.org/users/creator")
    expect(rdf).not.toContain("https://example.org/users/contributor")
  })

  it("includes the stored item in RDF/XML serialization", async () => {
    const xml = await rdfSerialize(storedItem(), "rdfxml")

    expect(xml).toContain("<skos:ConceptScheme rdf:about=\"http://bartoc.org/en/node/294\">")
    expect(xml).toContain("Stored version")
    expect(xml).toContain("http://bartoc.org/en/node/21133")
  })

  it("documents field mappings and matches representative RDF export predicates", async () => {
    const row = field => modelFields.find(entry => entry.field === field)
    const predicates = field => row(field).mappings[0].predicates
    expect(row("Title").description).toBe(fields.title.description.en)
    expect(row("Title").mappings.map(({ property, predicates }) => [property, predicates[0].label])).toEqual([
      ["prefLabel", "skos:prefLabel"], ["altLabel", "skos:altLabel"],
    ])
    const [inverse] = predicates("Additional links")
    expect(inverse).toMatchObject({ label: "dct:subject", inverse: true, exported: true })
    expect(predicates("Based on")).toEqual([])
    expect(predicates("Resource URI")[0].uri).toBe("@id")
    const [access] = predicates("Publication URL")
    expect(access).toMatchObject({ label: "dcat:accessURL", exported: false })

    const item = storedItem()
    const related = "https://example.org/related"
    const rdf = await rdfSerialize({
      ...item,
      subjectOf: [{ uri: related }],
      distributions: [{ download: "https://example.org/file", accessURL: "https://example.org/page" }],
    }, "nt")
    expect(rdf).toContain(`<${related}> <${inverse.uri}> <${item.uri}> .`)
    expect(rdf).toContain(`<${predicates("Direct download")[0].uri}> "https://example.org/file"`)
    expect(rdf).not.toContain(access.uri)
  })
})
