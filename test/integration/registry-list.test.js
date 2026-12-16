// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createSSRApp } from "vue"
import { renderToString } from "vue/server-renderer"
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
  it("keeps introductory counts independent of sorting, search and filters", async () => {
    const wrapper = await mountList()
    const introduction = wrapper.get("p")
    const text = introduction.text()
    expect(text).toContain("3 terminology registries")
    expect(text).toContain("2 of these registries also provide access to full terminologies")
    expect(introduction.get("a[href='/registries']").text()).toBe("3 terminology registries")
    expect(introduction.get("a[href='/collections']").text()).toBe("external terminology collections")
    expect(introduction.get("a[href='/stats/registries']").text()).toBe("harvested regularly")
    expect(introduction.findAll("b").map(label => label.text())).toEqual(["service", "repository"])

    await wrapper.get("thead th button").trigger("click")
    await wrapper.get("#registry-search").setValue("service")
    await wrapper.get("#registry-api").setValue("http://bartoc.org/api-type/jskos")
    await wrapper.findAll(".registry-list-filters input")[1].setValue(false)
    expect(wrapper.text()).toContain("Showing 0 of 3 registries")
    expect(introduction.text()).toBe(text)
  })

  it.each([
    [[], "0 terminology registries", "0 of these registries also provide"],
    [[makeTerminologyService()], "1 terminology registry", "1 of these registries also provides"],
  ])("handles zero and singular introductory counts (%j)", async (registries, registryText, repositoryText) => {
    const wrapper = await mountList(registries)
    expect(wrapper.get("p a[href='/registries']").text()).toBe(registryText)
    expect(wrapper.get("p").text()).toContain(repositoryText)
  })

  it("keeps generic text and navigation during SSR and initial loading", async () => {
    let resolve
    vi.stubGlobal("fetch", vi.fn(url => url === registriesUrl
      ? new Promise(done => {
        resolve = done
      })
      : Promise.resolve({ ok: false })))
    const html = await renderToString(createSSRApp(RegistryList))
    expect(fetch).not.toHaveBeenCalled()
    expect(html).toContain("Some of these registries")

    const wrapper = mount(RegistryList)
    const introduction = wrapper.get("p")
    expect(introduction.text()).toContain("Some of these registries also provide")
    expect(introduction.text()).not.toMatch(/\d/)
    expect(introduction.findAll("a").map(link => link.attributes("href")))
      .toEqual(["/registries", "/collections", "/stats/registries"])
    resolve({ json: async () => makeRegistries() })
    await flushPromises()
    expect(introduction.text()).toContain("3 terminology registries")
    wrapper.unmount()
  })

  it("shows function checkboxes with descriptions and counts", async () => {
    const wrapper = await mountList()
    const checkboxes = wrapper.findAll(".registry-list-filters input[type='checkbox']")

    expect(fetch).toHaveBeenCalledWith(registriesUrl)
    expect(checkboxes.map(input => input.element.checked)).toEqual([true, true, true])
    expect(wrapper.findAll(".registry-filter-option").map(label => label.text())).toEqual([
      "Metadata Registries (1)",
      "Terminology Services (1)",
      "Terminology Repositories (1)",
    ])
    expect(wrapper.findAll(".registry-filter-option").map(label => label.attributes("title"))).toEqual([
      "List and describe terminologies.",
      "Provide access to terminologies via an API.",
      "Contain full terminologies.",
    ])
    expect(checkboxes.map(input => input.attributes("aria-label"))).toEqual([
      "Metadata Registries: List and describe terminologies.",
      "Terminology Services: Provide access to terminologies via an API.",
      "Terminology Repositories: Contain full terminologies.",
    ])
    expect(wrapper.text()).toContain("Showing 3 of 3 registries")
  })

  it("renders the compact registry table", async () => {
    const registries = makeRegistries()
    registries[1].definition.en = ["\"A terminology service provides API access to terminologies.\""]
    const wrapper = await mountList(registries)

    expect(wrapper.find("thead").findAll("th").map(th =>
      th.find("button").exists() ? th.get("button").text() : th.text(),
    )).toEqual([
      "Name",
      "Function",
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
    const descriptionId = wrapper.get("a[href='/en/node/2']").attributes("aria-describedby")
    expect(wrapper.get(`#${descriptionId}`).attributes("role")).toBe("tooltip")
    expect(wrapper.get(`#${descriptionId}`).text()).toBe(
      "A terminology service provides API access to terminologies.",
    )
    const sortHelpId = wrapper.get("button[aria-label='Sort by BARTOC terminology count']")
      .attributes("aria-describedby")
    expect(wrapper.get(`#${sortHelpId}`).attributes("role")).toBe("tooltip")
    expect(wrapper.get(`#${sortHelpId}`).text()).toContain("Harvested totals are not included.")
    expect(wrapper.get("p a[href='/stats/registries']").text()).toBe("harvested regularly")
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
    expect(wrapper.find("[role='status']").exists()).toBe(false)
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
    const countCell = row => row.findAll("td")[2]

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

    expect(wrapper.get("[role='status']").attributes("aria-label")).toBe(
      "Loading terminology count for Metadata Registry",
    )
    expect(wrapper.get("[role='status'] .bartoc-loading-indicator").exists()).toBe(true)

    expect(fetch).toHaveBeenCalledWith(metadataCountUrl)
  })

  it("sorts by name by default and reverses the order on click", async () => {
    const wrapper = await mountList()
    const names = () => wrapper.findAll("tbody tr td:first-child a:first-child").map(link => link.text())
    const nameHeader = wrapper.findAll("thead th")[0]

    expect(names()).toEqual(["Metadata Registry", "Terminology Repository", "Terminology Service"])
    expect(nameHeader.attributes("aria-sort")).toBe("ascending")
    await nameHeader.get("button").trigger("click")
    expect(names()).toEqual(["Terminology Service", "Terminology Repository", "Metadata Registry"])
    expect(nameHeader.attributes("aria-sort")).toBe("descending")
  })

  it("sorts BARTOC counts as numbers and updates when a count arrives", async () => {
    const registries = makeRegistries()
    registries[2].COUNT = 2
    let finishCount
    vi.stubGlobal("fetch", vi.fn(async url => {
      if (url === registriesUrl) {
        return { json: async () => registries }
      }
      if (url === summaryUrl) {
        return { ok: false }
      }
      if (url === metadataCountUrl) {
        return new Promise(resolve => {
          finishCount = resolve
        })
      }
      return countResponse()
    }))

    const wrapper = mount(RegistryList)
    await flushPromises()
    const names = () => wrapper.findAll("tbody tr td:first-child a:first-child").map(link => link.text())
    const countHeader = wrapper.findAll("thead th")[2]

    await countHeader.get("button").trigger("click")
    expect(names()).toEqual(["Terminology Repository", "Terminology Service", "Metadata Registry"])
    finishCount(countResponse(5))
    await flushPromises()
    expect(names()).toEqual(["Terminology Repository", "Metadata Registry", "Terminology Service"])

    await countHeader.get("button").trigger("click")
    expect(names()).toEqual(["Terminology Service", "Metadata Registry", "Terminology Repository"])
    expect(countHeader.attributes("aria-sort")).toBe("descending")
  })

  it("filters registries by multiple selected functions", async () => {
    const wrapper = await mountList()
    const checkboxes = wrapper.findAll(".registry-list-filters input[type='checkbox']")

    await checkboxes[1].setValue(false)

    expect(wrapper.findAll("tbody tr td:first-child a:first-child").map(link => link.text())).toEqual([
      "Metadata Registry",
      "Terminology Repository",
    ])
    expect(wrapper.text()).toContain("Showing 2 of 3 registries")

    await checkboxes[0].setValue(false)
    expect(wrapper.findAll("tbody tr")).toHaveLength(1)
    expect(wrapper.text()).toContain("Showing 1 of 3 registries")
  })

  it("searches names, abbreviations and full descriptions without case sensitivity", async () => {
    const registries = makeRegistries()
    registries[0].notation = ["MREG"]
    registries[0].definition.en = [`${"Registry information. ".repeat(16)}Special keyword`]
    const wrapper = await mountList(registries)
    const search = wrapper.get("input[placeholder='Search registries…']")
    const checkboxes = wrapper.findAll(".registry-list-filters input[type='checkbox']")
    const counts = () => wrapper.findAll(".registry-filter-count").map(count => count.text())

    await search.setValue("terminology service")
    expect(wrapper.findAll("tbody tr")).toHaveLength(1)
    expect(counts()).toEqual(["(0)", "(1)", "(0)"])
    await checkboxes[1].setValue(false)
    expect(counts()).toEqual(["(0)", "(1)", "(0)"])
    expect(wrapper.text()).toContain("Showing 0 of 3 registries")

    await search.setValue("mreg")
    expect(wrapper.findAll("tbody tr")[0].text()).toContain("Metadata Registry")
    expect(counts()).toEqual(["(1)", "(0)", "(0)"])
    await search.setValue("SPECIAL KEYWORD")
    expect(wrapper.findAll("tbody tr")[0].text()).toContain("Metadata Registry")
    expect(wrapper.text()).toContain("Showing 1 of 3 registries")
    const tooltip = wrapper.get(".registry-name-cell .registry-tooltip").text()
    expect(tooltip).toMatch(/…$/)
    expect(tooltip).not.toContain("Special keyword")

    await search.setValue("no match")
    expect(counts()).toEqual(["(0)", "(0)", "(0)"])
    expect(checkboxes.map(input => input.element.checked)).toEqual([true, false, true])
    expect(wrapper.text()).toContain("Showing 0 of 3 registries")
    expect(wrapper.text()).toContain("No registries found.")
  })

  it("filters by API type, including registries with no API", async () => {
    const registries = makeRegistries()
    registries[0].services = [{ api: "http://bartoc.org/api-type/ols", endpoint: "https://metadata.example/api" }]
    registries[1].services.push({ api: "http://bartoc.org/api-type/skosmos", endpoint: "https://service.example/skosmos" })
    const wrapper = await mountList(registries)
    const api = wrapper.get("#registry-api")
    const counts = () => wrapper.findAll(".registry-filter-count").map(count => count.text())

    expect(api.findAll("option").map(option => option.text())).toEqual([
      "All API types", "No API", "JSKOS API", "OLS API", "Skosmos API",
    ])
    await api.setValue("http://bartoc.org/api-type/skosmos")
    expect(wrapper.findAll("tbody tr")[0].text()).toContain("Terminology Service")
    expect(counts()).toEqual(["(0)", "(1)", "(0)"])

    await api.setValue("http://bartoc.org/api-type/ols")
    await wrapper.findAll(".registry-list-filters input[type='checkbox']")[0].setValue(false)
    expect(counts()).toEqual(["(1)", "(0)", "(0)"])
    expect(wrapper.text()).toContain("Showing 0 of 3 registries")

    await api.setValue("no-api")
    expect(wrapper.findAll("tbody tr")[0].text()).toContain("Terminology Repository")
    await wrapper.get("#registry-search").setValue("metadata")
    expect(counts()).toEqual(["(0)", "(0)", "(0)"])
  })

  it("clears search, API and function filters together", async () => {
    const wrapper = await mountList()
    const clear = () => wrapper.find(".registry-clear-filters")
    const checkboxes = wrapper.findAll(".registry-list-filters input[type='checkbox']")

    expect(clear().exists()).toBe(false)
    await wrapper.get("#registry-search").setValue("service")
    await wrapper.get("#registry-api").setValue("no-api")
    await checkboxes[0].setValue(false)
    expect(clear().exists()).toBe(true)

    await clear().trigger("click")
    expect(wrapper.get("#registry-search").element.value).toBe("")
    expect(wrapper.get("#registry-api").element.value).toBe("")
    expect(checkboxes.map(input => input.element.checked)).toEqual([true, true, true])
    expect(wrapper.text()).toContain("Showing 3 of 3 registries")
    expect(clear().exists()).toBe(false)
  })
})
