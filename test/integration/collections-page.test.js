// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { renderToString } from "vue/server-renderer"
import { createSSRApp, ref } from "vue"
import { cdk } from "cocoda-sdk"
import CollectionsPage from "../../vue/pages/CollectionsPage.vue"
import ItemPage from "../../vue/pages/ItemPage.vue"
import { collectionRegistries } from "../fixtures/collections.js"

vi.mock("cocoda-sdk", () => ({ cdk: { initializeRegistry: vi.fn() }, addAllProviders: vi.fn() }))

const sources = [
  { prefLabel: { en: "Example service" }, api: "http://bartoc.org/api-type/mod", endpoint: "https://example.org/collections/" },
  { prefLabel: { en: "Another service" }, api: "http://bartoc.org/api-type/mod", endpoint: "https://other.example/collections/" },
  { prefLabel: { en: "Published collections" }, accessURL: "https://example.org/collections.json" },
  { download: "https://example.org/download.json" },
]

let provider
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => [] }))
  provider = {
    init: vi.fn().mockResolvedValue(),
    has: { registries: true },
    getRegistries: vi.fn().mockResolvedValue(collectionRegistries),
    getRegistry: vi.fn().mockResolvedValue(collectionRegistries[1]),
  }
  cdk.initializeRegistry.mockReset().mockReturnValue(provider)
})

afterEach(() => {
  window.history.replaceState(null, "", "/")
  vi.unstubAllGlobals()
})

it("shows the introduction and empty state without configured sources", () => {
  const wrapper = mount(CollectionsPage)

  expect(wrapper.get("h1").text()).toBe("Terminology Collections")
  expect(wrapper.get("p").text()).toBe(
    "BARTOC can access lists of terminologies from selected terminology registries and from the following sources. Some of them allow to curate your own collection.",
  )
  expect(wrapper.get("a").attributes("href")).toBe("/registries")
  expect(wrapper.text()).toContain("No collection sources have been configured!")
  expect(wrapper.find("select").exists()).toBe(false)
})

it.each(sources)("restores a configured service or distribution: %j", source => {
  const endpoint = source.endpoint || source.accessURL || source.download
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint } })

  expect(wrapper.get("select").element.selectedOptions[0].textContent.trim())
    .toBe(source.prefLabel?.en || endpoint)
})

it.each(["", "https://unconfigured.example/collections/"])(
  "leaves selection empty without a configured endpoint: %j",
  endpoint => {
    const wrapper = mount(CollectionsPage, { props: { sources, endpoint } })
    expect(wrapper.get("select").element.value).toBe("-1")
    expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  },
)

it("updates the source and loads its collections without dropping other URL parameters", async () => {
  window.history.replaceState(null, "", "/collections?other=value#sources")
  const wrapper = mount(CollectionsPage, { props: { sources } })

  await wrapper.get("select").setValue("1")
  const url = new URL(window.location.href)
  expect(url.searchParams.get("endpoint")).toBe(sources[1].endpoint)
  expect(url.searchParams.get("other")).toBe("value")
  expect(url.hash).toBe("#sources")
  await flushPromises()
  expect(cdk.initializeRegistry).toHaveBeenLastCalledWith(sources[1])
  expect(wrapper.findAll("tbody tr")).toHaveLength(4)

  await wrapper.get("select").setValue("0")
  expect(new URL(window.location.href).searchParams.get("endpoint")).toBe(sources[0].endpoint)
  await wrapper.get("select").setValue("-1")
  expect(new URL(window.location.href).searchParams.has("endpoint")).toBe(false)
  expect(wrapper.find("table").exists()).toBe(false)
})

it("loads the configured URL source after mounting, keeping SSR independent of requests", async () => {
  const props = { sources, endpoint: sources[0].endpoint }
  const html = await renderToString(createSSRApp(CollectionsPage, props))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const icon = new DOMParser().parseFromString(html, "text/html").querySelector(".collection-search-icon")
  expect(icon.style.width).toBe("var(--cc-font-size-sm)")
  expect(icon.style.height).toBe("var(--cc-font-size-sm)")

  let resolve
  provider.getRegistries.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  const wrapper = mount(CollectionsPage, { props })
  await flushPromises()
  expect(wrapper.text()).toContain("Loading collections…")
  const loader = wrapper.get(".bartoc-loading-indicator")
  expect(loader.element.style.width).toBe("var(--cc-space-xxl)")
  expect(loader.element.style.borderWidth).toBe("var(--cc-space-xs)")
  expect(wrapper.get("input[type='search']").element.disabled).toBe(true)
  expect(cdk.initializeRegistry).toHaveBeenCalledWith(sources[0])
  resolve(collectionRegistries)
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(4)
  expect(wrapper.text()).not.toContain("Loading collections…")
  expect(wrapper.get("input[type='search']").element.disabled).toBe(false)
  expect(provider.getRegistry).not.toHaveBeenCalled()
})

it("clears old results while loading another source, then shows an empty result", async () => {
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(4)
  let resolve
  provider.getRegistries.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  await wrapper.get("select").setValue("1")
  expect(wrapper.find("table").exists()).toBe(false)
  expect(wrapper.text()).toContain("Loading collections…")
  await flushPromises()
  resolve([])
  await flushPromises()
  expect(wrapper.text()).toContain("No collections found.")
  expect(wrapper.find("[role='alert']").exists()).toBe(false)
})

it("shows retrieval failures and unsupported sources without treating them as empty results", async () => {
  provider.getRegistries.mockRejectedValue(new Error("Service unavailable"))
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.text()).not.toContain("No collections found.")
  provider.has.registries = false
  await wrapper.get("select").setValue("1")
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("does not support loading collections")
  expect(provider.getRegistries).toHaveBeenCalledTimes(1)
})

it.each(["success", "failure"])("ignores outdated %s responses after changing sources", async outcome => {
  let resolve, reject
  provider.getRegistries.mockReturnValueOnce(new Promise((done, fail) => {
    resolve = done
    reject = fail
  }))
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  await wrapper.get("select").setValue("1")
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(4)
  if (outcome === "success") {
    resolve([])
  } else {
    reject(new Error("Old source failed"))
  }
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(4)
  expect(wrapper.find("[role='alert']").exists()).toBe(false)
  const link = wrapper.get("tbody a").attributes("href")
  expect(new URL(link, window.location.origin).searchParams.get("endpoint")).toBe(sources[1].endpoint)
})

it("follows collection and back links using the same source and exact collection URI", async () => {
  const list = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  const url = new URL(list.get("tbody a").attributes("href"), window.location.origin)
  list.unmount()
  url.hash = "identifiers"
  window.history.replaceState(null, "", url)

  const props = { sources, ...Object.fromEntries(url.searchParams) }
  const detail = mount(CollectionsPage, { props })
  expect(detail.find("table").exists()).toBe(false)
  await flushPromises()
  expect(detail.get("h1").text()).toBe("Alpha Science")
  expect(provider.getRegistry).toHaveBeenCalledWith({ registry: { id: props.uri } })
  expect(provider.getRegistries).toHaveBeenCalledTimes(1)
  expect(detail.text()).toContain(collectionRegistries[1].uri)
  expect(detail.find("input[type='search']").exists()).toBe(false)
  const back = detail.get("a[href^='/collections']")
  expect(back.text()).toBe("Back to collections")
  expect(back.element.compareDocumentPosition(detail.get("h1").element)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  const backUrl = new URL(back.attributes("href"), window.location.origin)
  expect(backUrl.searchParams.get("endpoint")).toBe(sources[0].endpoint)
  expect(backUrl.searchParams.has("uri")).toBe(false)
  expect(backUrl.hash).toBe("")
  detail.unmount()

  window.history.replaceState(null, "", backUrl)
  const restored = mount(CollectionsPage, { props: { sources, ...Object.fromEntries(backUrl.searchParams) } })
  await flushPromises()
  expect(restored.findAll("tbody tr")).toHaveLength(4)
  expect(restored.get("select").element.value).toBe("0")
})

it.each([undefined, collectionRegistries[1]])("reports missing or non-matching records as not found: %j", async record => {
  provider.getRegistry.mockResolvedValue(record)
  const wrapper = mount(CollectionsPage, { props: {
    sources, endpoint: sources[0].endpoint, uri: `${collectionRegistries[1].uri}/`,
  } })
  await flushPromises()
  expect(wrapper.text()).toContain("Collection not found in the selected source.")
  expect(wrapper.findComponent(ItemPage).exists()).toBe(false)
  expect(wrapper.find("table").exists()).toBe(false)
  expect(provider.getRegistries).not.toHaveBeenCalled()
})

it("treats a detail response with HTTP 404 as not found", async () => {
  provider.getRegistry.mockRejectedValue({ response: { status: 404 } })
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri } })
  await flushPromises()
  expect(wrapper.text()).toContain("Collection not found in the selected source.")
  expect(wrapper.find("[role='alert']").exists()).toBe(false)
  expect(provider.getRegistries).not.toHaveBeenCalled()
})

it.each(["", "https://unconfigured.example/collections/"])(
  "does not request collection data without a configured endpoint: %j",
  async endpoint => {
    const wrapper = mount(CollectionsPage, { props: { sources, endpoint, uri: collectionRegistries[1].uri } })
    await flushPromises()
    expect(cdk.initializeRegistry).not.toHaveBeenCalled()
    expect(wrapper.get("[role='alert']").text()).toContain("Select a configured data source")
    expect(wrapper.get("a[href='/collections']").text()).toBe("Back to collections")
    expect(wrapper.findComponent(ItemPage).exists()).toBe(false)
  },
)

it("preserves loading and failure feedback for a direct collection link", async () => {
  let reject
  provider.getRegistry.mockReturnValue(new Promise((_resolve, fail) => {
    reject = fail
  }))
  const props = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
  window.history.replaceState(null, "", `/collections?${new URLSearchParams({ endpoint: props.endpoint, uri: props.uri })}#access`)
  const wrapper = mount(CollectionsPage, { props })
  await flushPromises()
  const back = wrapper.get("a[href^='/collections']")
  const backUrl = new URL(back.attributes("href"), window.location.origin)
  expect(backUrl.searchParams.get("endpoint")).toBe(props.endpoint)
  expect(backUrl.searchParams.has("uri")).toBe(false)
  expect(backUrl.hash).toBe("")
  expect(wrapper.get("[role='status']").text()).toContain("Loading collections…")
  expect(wrapper.text()).not.toContain("Collection not found")
  reject(new Error("Service unavailable"))
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.find("[role='status']").exists()).toBe(false)
  expect(wrapper.text()).not.toContain("Collection not found")
  expect(wrapper.get("a[href^='/collections']").element).toBe(back.element)
  wrapper.unmount()

  window.history.replaceState(null, "", backUrl)
  const restored = mount(CollectionsPage, { props: { sources, ...Object.fromEntries(backUrl.searchParams) } })
  await flushPromises()
  expect(restored.findAll("tbody tr")).toHaveLength(4)
  expect(restored.get("select").element.value).toBe("0")
})

it("hydrates a direct collection link before resolving the collection in the browser", async () => {
  const props = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
  let resolve
  provider.getRegistry.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  const container = document.createElement("div")
  container.innerHTML = await renderToString(createSSRApp(CollectionsPage, props))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  expect(container.querySelector("h1")).toBeNull()
  const back = container.querySelector("a[href^='/collections']")
  expect(back).not.toBeNull()
  expect(back.textContent).toBe("Back to collections")
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  const app = createSSRApp(CollectionsPage, props)
  try {
    app.mount(container)
    await flushPromises()
    expect(container.querySelector("a[href^='/collections']")).toBe(back)
    expect(container.querySelector("h1")).toBeNull()
    expect(container.querySelector("[role='status']").textContent).toContain("Loading collections…")
    resolve(collectionRegistries[1])
    await flushPromises()
    expect(container.querySelector("h1").textContent).toBe("Alpha Science")
    expect([...container.querySelectorAll(".jskos-vue-tabs-header-item")].map(tab => tab.textContent.trim()))
      .toEqual(["About", "Access", "Identifiers", "Terminologies (2)"])
    expect(container.querySelector("a[href^='/collections']")).toBe(back)
    expect(provider.getRegistry).toHaveBeenCalledWith({ registry: { id: props.uri } })
    expect(provider.getRegistries).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    warn.mockRestore()
    error.mockRestore()
  }
})

it("renders external collection metadata read-only, including string abstracts from MOD", async () => {
  const collection = {
    ...collectionRegistries[1],
    definition: { en: "First paragraph\nSecond paragraph" },
    url: "https://example.org/science/",
    identifier: ["https://example.org/science/id"],
    created: "2026-01-02T00:00:00Z",
  }
  provider.getRegistry.mockResolvedValue(collection)
  const wrapper = mount(CollectionsPage, {
    props: { sources, endpoint: sources[0].endpoint, uri: collection.uri },
    global: { provide: { header: { editAccess: ref("allowed") } } },
  })
  await flushPromises()

  const page = wrapper.getComponent(ItemPage)
  expect(page.props("item")).toEqual(collection)
  expect(page.props("externalCollection")).toBe(true)
  expect(page.props("resourcePath")).toBe("")
  expect(wrapper.findAll("h1").map(heading => heading.text())).toEqual(["Alpha Science"])
  expect(wrapper.text()).not.toContain("BARTOC can access lists of terminologies")
  expect(wrapper.findAll(".jskos-vue-tabs-header-item").map(tab => tab.text())).toEqual(["About", "Access", "Identifiers", "Terminologies (2)"])
  expect(wrapper.findAll(".abstract-block p").map(p => p.text())).toEqual(["First paragraph", "Second paragraph"])
  expect(wrapper.get("a[href='https://example.org/science/']").exists()).toBe(true)
  expect(wrapper.get("a[href='https://example.org/science/id']").exists()).toBe(true)
  expect(wrapper.find("a[href^='/edit']").exists()).toBe(false)
  expect(wrapper.find("a[href^='/api/data']").exists()).toBe(false)
  expect(wrapper.find("a[href*='format=']").exists()).toBe(false)
  expect(wrapper.findComponent({ name: "RegistryVocabularies" }).exists()).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
  expect(collection.definition.en).toBe("First paragraph\nSecond paragraph")
})

it("restores and switches metadata tabs while preserving the collection URL", async () => {
  const props = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
  const query = new URLSearchParams({ endpoint: props.endpoint, uri: props.uri }).toString()
  window.history.replaceState(null, "", `/collections?${query}#access`)
  const wrapper = mount(CollectionsPage, { props })
  await flushPromises()
  expect(wrapper.get(".jskos-vue-tabs-header-item-active").text()).toBe("Access")

  await wrapper.findAll(".jskos-vue-tabs-header-item")[2].trigger("click")
  expect(window.location.hash).toBe("#identifiers")
  expect(window.location.search).toBe(`?${query}`)

  window.location.hash = "#about"
  window.dispatchEvent(new Event("hashchange"))
  await flushPromises()
  expect(wrapper.get(".jskos-vue-tabs-header-item-active").text()).toBe("About")
})

it.each([
  ["Terminologies (2)", collectionRegistries[1]],
  ["Terminologies (0)", collectionRegistries[2]],
  ["Terminologies", collectionRegistries[3]],
])("restores #terminologies with the tab title %s", async (title, collection) => {
  provider.getRegistry.mockResolvedValue(collection)
  const props = { sources, endpoint: sources[0].endpoint, uri: collection.uri }
  window.history.replaceState(null, "", `/collections?${new URLSearchParams({ endpoint: props.endpoint, uri: props.uri })}#terminologies`)
  const wrapper = mount(CollectionsPage, { props })
  await flushPromises()

  expect(wrapper.get(".jskos-vue-tabs-header-item-active").text()).toBe(title)
  expect(window.location.hash).toBe("#terminologies")
  expect(wrapper.getComponent(ItemPage).props("externalCollection")).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
  expect(provider.getRegistry).toHaveBeenCalledTimes(1)
  expect(provider.getRegistries).not.toHaveBeenCalled()
})

it("falls back to About for the unavailable external quality tab", async () => {
  const props = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
  window.history.replaceState(null, "", `/collections?${new URLSearchParams({ endpoint: props.endpoint, uri: props.uri })}#quality`)
  const wrapper = mount(CollectionsPage, { props, global: { provide: { header: { editAccess: ref("allowed") } } } })
  await flushPromises()
  expect(wrapper.get(".jskos-vue-tabs-header-item-active").text()).toBe("About")
  expect(window.location.hash).toBe("#about")
  expect(fetch).not.toHaveBeenCalled()
})
