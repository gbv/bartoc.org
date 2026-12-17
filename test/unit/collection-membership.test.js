import { expect, it } from "vitest"
import { getIdentifiers } from "../../src/identifiers.js"
import { containsTerminology, findCollections } from "../../src/collectionMembership.js"
import { collectionRegistries } from "../fixtures/collections.js"

it("extracts valid identifiers unchanged", () => {
  expect(getIdentifiers({ uri: "id:one", identifier: ["id:one", " id:two ", " ", null, 42] }))
    .toEqual(["id:one", "id:one", " id:two "])
  expect(getIdentifiers(null)).toEqual([])
  expect(getIdentifiers({ identifier: "id:one" })).toEqual([])
})

it("matches primary and alternative identifiers in either direction", () => {
  const collection = { schemes: [{ uri: "scheme:one", identifier: ["id:one"] }] }
  for (const terminology of [
    { uri: "scheme:one" }, { identifier: ["scheme:one"] },
    { uri: "id:one" }, { identifier: ["id:one"] },
  ]) {
    expect(containsTerminology(collection, terminology)).toBe(true)
  }
})

it("requires exact identifiers, without normalization or inherited membership", () => {
  const uri = "http://example.org/vocabulary"
  const collection = { schemes: [{ uri, prefLabel: { en: "Example" }, notation: ["EX"] }] }
  for (const value of ["id:other", uri.toUpperCase(), uri.replace("http:", "https:"), `${uri}/`, ` ${uri} `]) {
    expect(containsTerminology(collection, { uri: value })).toBe(false)
  }
  expect(containsTerminology(collection, {
    prefLabel: { en: "Example" }, notation: ["EX"], versionOf: [{ uri }], basedOn: [{ uri }],
  })).toBe(false)
})

it("ignores missing, empty and malformed membership", () => {
  for (const schemes of [undefined, null, [], {}, [null, "id:one", { identifier: "id:one" }]]) {
    expect(containsTerminology({ schemes }, { uri: "id:one" })).toBe(false)
  }
  expect(findCollections(null, { uri: "id:one" })).toEqual([])
  expect(findCollections([null, {}, { schemes: [{ uri: "id:one" }] }], null)).toEqual([])
})

it("returns matching collections once, preserving order, metadata and inputs", () => {
  const terminology = { uri: "bartoc:one", identifier: ["id:one", "id:one"] }
  const collections = [
    { ...collectionRegistries[0], schemes: [null, { uri: "id:one" }, { identifier: ["id:one", "id:one"] }] },
    collectionRegistries[2],
    { ...collectionRegistries[1], schemes: [{ uri: "bartoc:one" }] },
    collectionRegistries[3],
  ]
  const original = structuredClone({ collections, terminology })
  expect(findCollections(collections, terminology)).toEqual([collections[0], collections[2]])
  expect(findCollections(collections, { uri: "id:unknown" })).toEqual([])
  expect({ collections, terminology }).toEqual(original)
})
