// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest"
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import RegistryVocabularies from "../../vue/components/RegistryVocabularies.vue"
import ItemPage from "../../vue/pages/ItemPage.vue"
import { collectionRegistries } from "../fixtures/collections.js"

const registryUri = "http://bartoc.org/en/node/18605"
const vocabulariesUrl = "/api/voc?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F18605&limit=10"
const searchUrl = "/vocabularies?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F18605"

const BartocLoadingIndicatorStub = {
  template: "<span data-testid=\"loading-indicator\" />",
}

function vocabulary() {
  return {
    uri: "http://bartoc.org/en/node/18606",
    prefLabel: { en: "Chinese Agricultural Thesaurus" },
  }
}

function response(items, count) {
  return {
    ok: true,
    headers: {
      get(name) {
        if (name !== "X-Total-Count" || count === undefined) {
          return null
        }

        return String(count)
      },
    },
    json: async () => items,
  }
}

async function mountRegistryVocabularies(fetchImpl) {
  vi.stubGlobal("fetch", vi.fn(fetchImpl))

  const wrapper = mount(RegistryVocabularies, {
    props: {
      registryUri,
    },
    global: {
      stubs: {
        BartocLoadingIndicator: BartocLoadingIndicatorStub,
      },
    },
  })

  await flushPromises()
  return wrapper
}

enableAutoUnmount(afterEach)
afterEach(() => {
  vi.unstubAllGlobals()
})

describe("RegistryVocabularies", () => {
  it("loads and renders vocabularies listed by the registry", async () => {
    const wrapper = await mountRegistryVocabularies(async () =>
      response([vocabulary()], 1),
    )

    expect(fetch).toHaveBeenCalledWith(vocabulariesUrl)
    expect(wrapper.get("a[href='/en/node/18606']").text()).toBe(
      "Chinese Agricultural Thesaurus",
    )
    expect(wrapper.get("ul").classes()).toContain("registry-vocabulary-list")
    expect(wrapper.get("a[href='/en/node/18606']").attributes("target")).toBeUndefined()
  })

  it("links to all terminologies with the total count", async () => {
    const wrapper = await mountRegistryVocabularies(async () =>
      response([vocabulary()], 25),
    )

    const link = wrapper.get(`a[href='${searchUrl}']`)
    expect(link.text()).toBe("show all (25)")
    expect(link.classes()).toEqual(expect.arrayContaining([
      "cc-button",
      "cc-button-action",
    ]))
  })

  it("shows an empty state when no vocabularies are listed", async () => {
    const wrapper = await mountRegistryVocabularies(async () =>
      response([], 0),
    )

    expect(wrapper.text()).toContain("No terminologies listed in BARTOC yet.")
    expect(wrapper.get(`a[href='${searchUrl}']`).text()).toBe("search in BARTOC")
  })

  it("keeps a search link when loading fails", async () => {
    const wrapper = await mountRegistryVocabularies(async () => {
      throw new Error("failed")
    })

    expect(wrapper.get(`a[href='${searchUrl}']`).text()).toBe("search in BARTOC")
  })

  it("keeps local registry counts and previews independent of supplied schemes", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([vocabulary()], 25)))
    const wrapper = mount(ItemPage, { props: {
      title: "Local registry",
      item: { ...collectionRegistries[1], uri: registryUri },
    } })
    await flushPromises()

    expect(fetch).toHaveBeenCalledWith(vocabulariesUrl)
    expect(wrapper.text()).toContain("Terminologies (25 in BARTOC)")
    expect(wrapper.get(`a[href='${searchUrl}']`).text()).toBe("show all (25)")
  })

  it("previews and expands explicit membership locally using the existing terminology links", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([], 0)))
    const schemes = [vocabulary(), ...collectionRegistries[0].schemes]
    const wrapper = mount(RegistryVocabularies, { props: { registryUri, externalCollection: true, schemes } })
    await flushPromises()

    expect(wrapper.findAll("a")).toHaveLength(10)
    expect(wrapper.get("a[href='/en/node/18606']").text()).toContain("Chinese Agricultural Thesaurus")
    expect(wrapper.get(`a[href='${schemes[1].uri}']`).exists()).toBe(true)
    expect(wrapper.find("a[href^='/vocabularies']").exists()).toBe(false)
    await wrapper.get("button").trigger("click")
    expect(wrapper.findAll("a").map(link => link.attributes("href")))
      .toEqual(["/en/node/18606", ...collectionRegistries[0].schemes.map(scheme => scheme.uri)])
    for (const link of wrapper.findAll("a")) {
      expect(link.attributes("target")).toBe("_blank")
      expect(link.attributes("rel")).toBe("noopener noreferrer")
      expect(link.text()).toMatch(/opens in a new tab/i)
    }
    expect(wrapper.find("button").exists()).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("reconciles all member identifiers in one batch and links only unique exact matches", async () => {
    const envo = "http://purl.obolibrary.org/obo/envo.owl"
    const ppeo = "http://purl.org/ppeo/PPEO.owl"
    const schemes = [
      { uri: "https://example.org/envo", identifier: [envo], prefLabel: { en: "ENVO" } },
      { uri: "https://example.org/unmatched" },
      { uri: ppeo, identifier: [envo] },
    ]
    const records = [
      { uri: "http://bartoc.org/en/node/562", identifier: [envo], prefLabel: { en: "Environment Ontology" } },
      { uri: "http://bartoc.org/en/node/21153", identifier: [ppeo] },
      { uri: "http://bartoc.org/en/node/999", identifier: [schemes[1].uri.toUpperCase()] },
    ]
    const original = structuredClone(schemes)
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(records, records.length)))
    const wrapper = mount(RegistryVocabularies, { props: { registryUri, externalCollection: true, schemes } })
    await flushPromises()

    expect(fetch).toHaveBeenCalledTimes(1)
    const url = new URL(fetch.mock.calls[0][0], window.location.origin)
    expect(url.pathname).toBe("/api/voc")
    expect(url.searchParams.get("uri").split("|")).toEqual([schemes[0].uri, envo, schemes[1].uri, ppeo])
    expect(wrapper.findAll("a").map(link => link.attributes("href"))).toEqual([
      "/en/node/562", schemes[1].uri, ppeo,
    ])
    expect(wrapper.get("a[href='/en/node/562']").text()).toContain("Environment Ontology")
    expect(schemes).toEqual(original)
  })

  it.each([
    ["HTTP", 1], ["truncated", 2], ["missing count", undefined], ["network", null],
  ])("keeps original links on %s lookup failure", async (failure, count) => {
    const scheme = collectionRegistries[1].schemes[0]
    const records = [{ uri: "http://bartoc.org/en/node/562", identifier: [scheme.uri] }]
    vi.stubGlobal("fetch", failure === "network"
      ? vi.fn().mockRejectedValue(new Error("Offline"))
      : vi.fn().mockResolvedValue({ ...response(records, count), ok: failure !== "HTTP" }))
    const wrapper = mount(RegistryVocabularies, { props: { registryUri, externalCollection: true, schemes: [scheme] } })
    await flushPromises()
    expect(wrapper.get("a").attributes("href")).toBe(scheme.uri)
  })

  it.each([
    [[], /no terminologies/i],
    [undefined, /not available/i],
  ])("distinguishes empty and missing membership (%j) without requesting BARTOC", async (schemes, message) => {
    vi.stubGlobal("fetch", vi.fn())
    const wrapper = mount(RegistryVocabularies, { props: { registryUri, externalCollection: true, schemes } })
    await flushPromises()

    expect(wrapper.text()).toMatch(message)
    expect(wrapper.find("a").exists()).toBe(false)
    expect(wrapper.find("button").exists()).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })
})
