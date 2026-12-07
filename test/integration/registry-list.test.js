// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import RegistryList from "../../vue/components/RegistryList.vue"

const catalogType = "http://www.w3.org/ns/dcat#Catalog"
const fullRepositoryType = "http://bartoc.org/full-repository"
const registriesUrl = "/api/registries?limit=1000"
const summaryUrl = "/data/registry-reports/summary.json"

const metadataRegistryUri = "http://bartoc.org/en/node/1"
const terminologyServiceUri = "http://bartoc.org/en/node/2"
const terminologyRepositoryUri = "http://bartoc.org/en/node/3"

const metadataCountUrl = "/api/voc?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F1&limit=0"
const terminologyRepositoryCountUrl = "/api/voc?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F3&limit=0"
const metadataVocabulariesUrl = "/vocabularies?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F1"
const terminologyServiceVocabulariesUrl = "/vocabularies?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F2"
const terminologyRepositoryVocabulariesUrl = "/vocabularies?partOf=http%3A%2F%2Fbartoc.org%2Fen%2Fnode%2F3"

function makeMetadataRegistry() {
  return {
    uri: metadataRegistryUri,
    prefLabel: { en: "Metadata Registry" },
    definition: {
      en: ["A metadata registry lists and describes terminologies for discovery."],
    },
    type: [catalogType],
    url: "https://metadata.example",
  }
}

function makeTerminologyService() {
  return {
    uri: terminologyServiceUri,
    prefLabel: { en: "Terminology Service" },
    definition: {
      en: ["A terminology service provides API access to terminologies."],
    },
    type: [catalogType, fullRepositoryType],
    url: "https://service.example",
    services: [
      {
        api: "http://bartoc.org/api-type/jskos",
        endpoint: "https://service.example/api",
      },
    ],
    COUNT: 12,
  }
}

function makeTerminologyRepository() {
  return {
    uri: terminologyRepositoryUri,
    prefLabel: { en: "Terminology Repository" },
    definition: {
      en: ["A terminology repository contains full terminologies."],
    },
    type: [catalogType, fullRepositoryType],
    url: "https://repository.example",
  }
}

function makeRegistries() {
  return [
    makeMetadataRegistry(),
    makeTerminologyService(),
    makeTerminologyRepository(),
  ]
}

function countResponse(count) {
  return {
    headers: {
      get(name) {
        if (name !== "X-Total-Count" || count === undefined) {
          return null
        }

        return String(count)
      },
    },
  }
}

async function mountList(registries = makeRegistries(), counts = {}, summary = null) {
  vi.stubGlobal("fetch", vi.fn(async url => {
    if (url === registriesUrl) {
      return {
        json: async () => registries,
      }
    }

    if (url === summaryUrl) {
      return { ok: Boolean(summary), json: async () => summary }
    }

    return countResponse(counts[url])
  }))

  const wrapper = mount(RegistryList)
  await flushPromises()
  return wrapper
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("RegistryList", () => {
  it("shows toggle buttons for registry functions", async () => {
    const wrapper = await mountList()

    expect(fetch).toHaveBeenCalledWith(registriesUrl)
    expect(wrapper.findAll("button").map(button => button.text())).toEqual([
      "Metadata Registries 1",
      "Terminology Services 1",
      "Terminology Repositories 1",
    ])
    expect(wrapper.findAll("button").map(button => button.attributes("title"))).toEqual([
      "List and describe terminologies.",
      "Provide access to terminologies via an API.",
      "Contain full terminologies.",
    ])
    expect(wrapper.findAll("button").map(button => button.attributes("aria-label"))).toEqual([
      "Metadata Registries: List and describe terminologies.",
      "Terminology Services: Provide access to terminologies via an API.",
      "Terminology Repositories: Contain full terminologies.",
    ])
    expect(wrapper.findAll(".registry-filter-button")).toHaveLength(3)
    expect(wrapper.findAll(".registry-filter-count").map(count => count.text())).toEqual([
      "1",
      "1",
      "1",
    ])

    expect(wrapper.text()).toContain(
      "Registries can be filtered by function.",
    )
  })

  it("renders the compact registry table", async () => {
    const wrapper = await mountList()

    expect(wrapper.find("thead").findAll("th").map(th => th.text())).toEqual([
      "Name",
      "Function",
      "Description",
      "Terminologies in BARTOC / harvested",
      "API",
    ])

    expect(wrapper.get("a[href='/en/node/2']").text()).toBe(
      "Terminology Service",
    )
    expect(wrapper.get("a[href='https://service.example']").attributes("title")).toBe(
      "Homepage",
    )
    expect(
      wrapper.get(`a[href='${terminologyServiceVocabulariesUrl}']`).text(),
    ).toBe(
      "12",
    )
    expect(
      wrapper.get(`a[href='${terminologyServiceVocabulariesUrl}']`).attributes("aria-label"),
    ).toBe(
      "Show terminologies listed by Terminology Service",
    )
    expect(wrapper.get("a[href='https://service.example/api']").text()).toBe(
      "JSKOS API",
    )
    expect(wrapper.text()).toContain(
      "A terminology service provides API access to terminologies.",
    )
    expect(wrapper.findAll(".registry-description")).toHaveLength(3)
    expect(wrapper.get("a[href='/stats/registries']").text()).toBe("Registry Statistics")
  })

  it("loads terminology counts for registries", async () => {
    const wrapper = await mountList(makeRegistries(), {
      [metadataCountUrl]: 4,
      [terminologyRepositoryCountUrl]: 0,
    })

    expect(fetch).toHaveBeenCalledWith(metadataCountUrl)
    expect(
      wrapper.get(`a[href='${metadataVocabulariesUrl}']`).text(),
    ).toBe(
      "4",
    )
    expect(
      wrapper.get(`a[href='${terminologyRepositoryVocabulariesUrl}']`).text(),
    ).toBe(
      "0",
    )
    expect(wrapper.find(".registry-count-loading").exists()).toBe(false)
    expect(wrapper.findAll("tbody a[href='/stats/registries']")).toHaveLength(0)
  })

  it("keeps harvested totals separate by registry URI and API type", async () => {
    const summary = { rows: [
      { uri: metadataRegistryUri, api: "http://bartoc.org/api-type/ols", total: 9 },
      { uri: metadataRegistryUri, api: "http://bartoc.org/api-type/skosmos", total: 14 },
      { uri: terminologyServiceUri, api: "http://bartoc.org/api-type/jskos", total: 517 },
    ] }
    const wrapper = await mountList(makeRegistries(), { [metadataCountUrl]: 4 }, summary)
    const rows = wrapper.findAll("tbody tr")
    const countCell = row => row.findAll("td")[3]

    expect(countCell(rows[0]).get(`a[href='${metadataVocabulariesUrl}']`).text()).toBe("4")
    expect(countCell(rows[0]).findAll("a[href='/stats/registries']").map(link => link.text()))
      .toEqual(["9", "14"])
    expect(countCell(rows[1]).find("a[href='/stats/registries']").exists()).toBe(false)
    expect(countCell(rows[2]).findAll("a[href='/stats/registries']").map(link => link.text()))
      .toEqual(["517"])
  })

  it("shows a loading indicator while terminology counts load", async () => {
    const neverFinishedCountRequest = new Promise(() => {})

    vi.stubGlobal("fetch", vi.fn(async url => {
      if (url === registriesUrl) {
        return {
          json: async () => [makeMetadataRegistry()],
        }
      }

      return neverFinishedCountRequest
    }))

    const wrapper = mount(RegistryList)
    await flushPromises()

    expect(wrapper.get(".registry-count-loading").attributes("role")).toBe("status")
    expect(wrapper.get(".registry-count-loading").attributes("aria-label")).toBe(
      "Loading terminology count for Metadata Registry",
    )
    expect(wrapper.get(".registry-count-loading .jskos-vue-loadingIndicator").exists()).toBe(true)

    expect(fetch).toHaveBeenCalledWith(metadataCountUrl)
  })

  it("filters registries by function", async () => {
    const wrapper = await mountList()

    await wrapper.findAll("button")[1].trigger("click")

    const rows = wrapper.findAll("tbody tr").map(row => row.text())

    expect(rows.some(row => row.includes("Metadata Registry"))).toBe(true)
    expect(rows.some(row => row.includes("Terminology Service"))).toBe(false)
    expect(rows.some(row => row.includes("Terminology Repository"))).toBe(true)
  })

  it("shows an empty state", async () => {
    const wrapper = await mountList([])

    expect(wrapper.text()).toContain("No registries found.")
    expect(wrapper.get(".registry-list-empty").exists()).toBe(true)
  })
})
