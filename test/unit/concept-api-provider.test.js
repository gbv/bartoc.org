// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { createConceptApiProvider } from "../../vue/utils.js"

describe("Concept API provider", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("returns API suggestions", async () => {
    const suggestions = [
      "thes",
      ["Thesaurus"],
      [""],
      ["http://w3id.org/nkos/nkostype#thesaurus"],
    ]
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => suggestions,
    })))

    const provider = createConceptApiProvider({
      schemeUri: "http://w3id.org/nkos/nkostype",
      topUrl: "/api/voc/top",
      conceptsUrl: "/api/concepts",
      suggestUrl: "/api/concepts/suggest",
    })

    await expect(provider.search("thes")).resolves.toEqual(suggestions)
  })

  it("uses labels from JSKOS suggestions when notation is hidden", async () => {
    const uri = "http://bartoc.org/en/Format/TXT"
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ uri, notation: ["TXT"], prefLabel: { en: "TXT" } }],
    }))
    const provider = createConceptApiProvider({
      schemeUri: "http://bartoc.org/en/node/20000",
      suggestUrl: "/api/concepts/suggest",
      hideNotation: () => true,
    })
    expect(await provider.search("TXT")).toEqual(["TXT", ["TXT"], [""], [uri]])
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get("format")).toBe("jskos")
  })
})
