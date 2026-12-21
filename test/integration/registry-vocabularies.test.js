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
    expect(wrapper.get("a[href='/en/node/18606']").attributes("target")).toBeUndefined()
  })

  it("links to all terminologies with the total count", async () => {
    const wrapper = await mountRegistryVocabularies(async () =>
      response([vocabulary()], 25),
    )

    expect(wrapper.get(`a[href='${searchUrl}']`).text()).toBe("show all (25)")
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

  it("counts all reconciled members and expands the preview without another request", async () => {
    let resolve
    vi.stubGlobal("fetch", vi.fn(() => new Promise(done => {
      resolve = done
    })))
    const collection = collectionRegistries[0]
    const schemes = collection.schemes
    const page = mount(ItemPage, { props: {
      title: "External collection", externalCollection: true,
      item: collection,
    } })
    const wrapper = page.getComponent(RegistryVocabularies)
    await flushPromises()

    expect(page.text()).toContain("Terminologies (12)")
    resolve(response([{ uri: "http://bartoc.org/en/node/18607", identifier: [schemes.at(-1).uri] }], 1))
    await flushPromises()
    expect(page.text()).toContain("Terminologies (1 of 12 in BARTOC)")
    expect(wrapper.findAll("a")).toHaveLength(10)
    await wrapper.get("button").trigger("click")
    expect(wrapper.findAll("a").map(link => link.attributes("href")))
      .toEqual([...schemes.slice(0, -1).map(scheme => scheme.uri), "/en/node/18607"])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("reconciles all member identifiers in one batch and links only unique exact matches", async () => {
    const envo = "http://purl.obolibrary.org/obo/envo.owl"
    const ppeo = "http://purl.org/ppeo/PPEO.owl"
    const schemes = [
      { uri: "https://example.org/envo", identifier: [envo], prefLabel: { en: "ENVO" } },
      { uri: "https://example.org/unmatched", url: "https://example.org/home", prefLabel: { en: "Unmatched" } },
      { uri: ppeo, identifier: [envo], prefLabel: { en: "PPEO" } },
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
    const links = wrapper.findAll("a")
    expect(links.map(link => [link.attributes("href"), link.attributes("target"), link.text()])).toEqual([
      ["/en/node/562", undefined, "Environment Ontology"],
      [schemes[1].url, "_blank", ""],
      [ppeo, "_blank", ""],
    ])
    expect(links[1].attributes("aria-label")).toContain("Unmatched")
    expect(links[2].attributes("aria-label")).toContain("PPEO")
    expect(links[1].attributes("rel")).toBe("noopener noreferrer")
    expect(wrapper.text()).toContain("Unmatched")
    expect(wrapper.text()).toContain("PPEO")
    expect(schemes).toEqual(original)
  })

  it.each([
    ["HTTP", 1], ["truncated", 2], ["missing count", undefined], ["network", null],
  ])("keeps original links on %s lookup failure", async (failure, count) => {
    const scheme = vocabulary()
    const records = [scheme]
    vi.stubGlobal("fetch", failure === "network"
      ? vi.fn().mockRejectedValue(new Error("Offline"))
      : vi.fn().mockResolvedValue({ ...response(records, count), ok: failure !== "HTTP" }))
    const page = mount(ItemPage, { props: {
      title: "External collection", externalCollection: true,
      item: { ...collectionRegistries[1], schemes: [scheme] },
    } })
    await flushPromises()
    expect(page.text()).toContain("Terminologies (1)")
    expect(page.getComponent(RegistryVocabularies).get("a").attributes("href")).toBe(scheme.uri)
  })

})
