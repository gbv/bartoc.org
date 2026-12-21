// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { renderToString } from "vue/server-renderer"
import { createSSRApp, ref } from "vue"
import { cdk } from "cocoda-sdk"
import CollectionsPage from "../../vue/pages/CollectionsPage.vue"
import ItemAccess from "../../vue/components/ItemAccess.vue"
import RegistryVocabularies from "../../vue/components/RegistryVocabularies.vue"
import ItemPage from "../../vue/pages/ItemPage.vue"
import { collectionRegistries } from "../fixtures/collections.js"

vi.mock("cocoda-sdk", () => ({ cdk: { initializeRegistry: vi.fn() }, addAllProviders: vi.fn() }))

const sources = [
  { prefLabel: { en: "Example service" }, api: "http://bartoc.org/api-type/mod", endpoint: "https://example.org/collections/" },
  { prefLabel: { en: "Another service" }, api: "http://bartoc.org/api-type/mod", endpoint: "https://other.example/collections/" },
  { prefLabel: { en: "Published collections" }, accessURL: "https://example.org/collections.json" },
  { download: "https://example.org/download.json" },
]
const detailProps = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
let provider
enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => [] }))
  provider = {
    init: vi.fn().mockResolvedValue(),
    has: { registries: true },
    axios: { interceptors: { response: { use: vi.fn() } } },
    getRegistries: vi.fn().mockResolvedValue(collectionRegistries),
    getRegistry: vi.fn().mockResolvedValue(collectionRegistries[1]),
  }
  cdk.initializeRegistry.mockReset().mockReturnValue(provider)
})
afterEach(() => {
  window.history.replaceState(null, "", "/")
  vi.unstubAllGlobals()
})

it("does not request data without configured sources", () => {
  const wrapper = mount(CollectionsPage)
  expect(wrapper.text()).toMatch(/no collection sources/i)
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
})

it("restores configured service and distribution URLs", async () => {
  for (const [index, source] of sources.entries()) {
    const endpoint = source.endpoint || source.accessURL || source.download
    const wrapper = mount(CollectionsPage, { props: { sources, endpoint } })
    expect(wrapper.get("select").element.value).toBe(String(index))
    await flushPromises()
    wrapper.unmount()
  }
})

it.each([
  [null, detailProps.uri],
  ["", ""],
  ["", detailProps.uri],
  ["https://unconfigured.example/collections/", ""],
  ["https://unconfigured.example/collections/", detailProps.uri],
])("never queries an unconfigured endpoint: %s, collection: %s", async (endpoint, uri) => {
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint, uri } })
  await flushPromises()
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  expect(wrapper.get("select").element.value).toBe("-1")
  expect(wrapper.find("[role='alert']").exists()).toBe(Boolean(uri))
})

it("reloads on source changes, clears old data and synchronizes the URL", async () => {
  window.history.replaceState(null, "", "/collections?other=value#sources")
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(collectionRegistries.length)
  let resolve
  provider.getRegistries.mockReturnValueOnce(new Promise(done => {
    resolve = done
  }))
  await wrapper.get("select").setValue("1")
  expect(wrapper.find("tbody").exists()).toBe(false)
  expect(wrapper.find("[role='status']").exists()).toBe(true)
  const url = new URL(window.location.href)
  expect(url.searchParams.get("endpoint")).toBe(sources[1].endpoint)
  expect(url.searchParams.get("other")).toBe("value")
  expect(url.hash).toBe("#sources")
  await flushPromises()
  expect(cdk.initializeRegistry).toHaveBeenLastCalledWith(sources[1])
  resolve([])
  await flushPromises()
  expect(wrapper.text()).toMatch(/no collections found/i)
  expect(wrapper.find("[role='alert']").exists()).toBe(false)
  await wrapper.get("select").setValue("-1")
  expect(new URL(window.location.href).searchParams.has("endpoint")).toBe(false)
  expect(provider.getRegistry).not.toHaveBeenCalled()
})

it("distinguishes retrieval errors and unsupported sources from empty results", async () => {
  provider.getRegistries.mockRejectedValue(new Error("Service unavailable"))
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.find("tbody").exists()).toBe(false)
  provider.has.registries = false
  await wrapper.get("select").setValue("1")
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toMatch(/does not support/i)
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
  if (outcome === "success") {
    resolve([])
  } else {
    reject(new Error("Old source failed"))
  }
  await flushPromises()
  expect(wrapper.findAll("tbody tr")).toHaveLength(collectionRegistries.length)
  const link = new URL(wrapper.get("tbody a").attributes("href"), window.location.origin)
  expect(link.searchParams.get("endpoint")).toBe(sources[1].endpoint)
  expect(wrapper.find("[role='alert']").exists()).toBe(false)
})

it("opens a read-only detail directly by URI and returns to the selected source", async () => {
  const collection = { ...collectionRegistries[1], definition: { en: "Abstract from MOD" } }
  provider.getRegistry.mockResolvedValue(collection)
  window.history.replaceState(null, "", `/collections?${new URLSearchParams({ endpoint: detailProps.endpoint, uri: detailProps.uri })}#access`)
  const wrapper = mount(CollectionsPage, {
    props: detailProps,
    global: { provide: { header: { editAccess: ref("allowed") } } },
  })
  await flushPromises()
  expect(provider.getRegistry).toHaveBeenCalledWith({ registry: { id: collection.uri } })
  expect(provider.getRegistries).not.toHaveBeenCalled()
  expect(wrapper.get("h2").text()).toBe(collection.prefLabel.en)
  expect(wrapper.text()).toContain(collection.definition.en)
  expect(wrapper.find("a[href^='/edit']").exists()).toBe(false)
  expect(wrapper.find("a[href^='/api/data']").exists()).toBe(false)
  expect(wrapper.find("a[href*='format=']").exists()).toBe(false)
  expect(fetch).toHaveBeenCalledTimes(1)

  const backUrl = new URL(wrapper.get("a[href^='/collections']").attributes("href"), window.location.origin)
  expect([...backUrl.searchParams]).toEqual([["endpoint", detailProps.endpoint]])
  expect(backUrl.hash).toBe("")
  wrapper.unmount()
  window.history.replaceState(null, "", backUrl)
  const list = mount(CollectionsPage, { props: { sources, ...Object.fromEntries(backUrl.searchParams) } })
  await flushPromises()
  expect(list.findAll("tbody tr")).toHaveLength(collectionRegistries.length)
})

it("navigates from a detail to the newly selected source's list", async () => {
  const wrapper = mount(CollectionsPage, { props: detailProps })
  await flushPromises()
  const assign = vi.fn()
  const browser = Object.create(window)
  Object.defineProperty(browser, "location", { value: { assign } })
  vi.stubGlobal("window", browser)
  try {
    await wrapper.get("select").setValue("1")
    expect(assign).toHaveBeenCalledWith(`/collections?${new URLSearchParams({ endpoint: sources[1].endpoint })}`)
    expect(provider.getRegistry).toHaveBeenCalledTimes(1)
    expect(provider.getRegistries).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

it.each([undefined, { ...collectionRegistries[1], uri: `${detailProps.uri}/` }, "404"])("handles missing or non-matching collections: %j", async record => {
  if (record === "404") {
    provider.getRegistry.mockRejectedValue({ response: { status: 404 } })
  } else {
    provider.getRegistry.mockResolvedValue(record)
  }
  const wrapper = mount(CollectionsPage, { props: detailProps })
  await flushPromises()
  expect(wrapper.get("[role='status']").text()).toMatch(/not found/i)
  expect(wrapper.findComponent(ItemPage).exists()).toBe(false)
  expect(provider.getRegistries).not.toHaveBeenCalled()
})

it("keeps list navigation available during detail loading and errors", async () => {
  let reject
  provider.getRegistry.mockReturnValue(new Promise((_resolve, fail) => {
    reject = fail
  }))
  const wrapper = mount(CollectionsPage, { props: detailProps })
  await flushPromises()
  expect(wrapper.find("[role='status']").exists()).toBe(true)
  const sourceUrl = wrapper.get("a[href^='/collections']").attributes("href")
  reject(new Error("Service unavailable"))
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.find("[role='status']").exists()).toBe(false)
  expect(wrapper.get("a[href^='/collections']").attributes("href")).toBe(sourceUrl)
})

it.each([
  { mode: "default list", props: { sources } },
  { mode: "detail", props: detailProps },
])("hydrates the $mode without external SSR requests", async ({ props }) => {
  window.history.replaceState(null, "", props.uri
    ? `/collections?${new URLSearchParams({ endpoint: props.endpoint, uri: props.uri })}` : "/collections")
  const historyLength = window.history.length
  let resolve
  const retrieve = props.uri ? provider.getRegistry : provider.getRegistries
  retrieve.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  const container = document.createElement("div")
  container.innerHTML = await renderToString(createSSRApp(CollectionsPage, props))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  const app = createSSRApp(CollectionsPage, props)
  try {
    app.mount(container)
    await flushPromises()
    expect(container.querySelector("select").value).toBe("0")
    expect(window.location.search).toContain(new URLSearchParams({ endpoint: sources[0].endpoint }).toString())
    expect(window.history.length).toBe(historyLength)
    expect(container.querySelector("[role='status']")).not.toBeNull()
    resolve(props.uri ? collectionRegistries[1] : collectionRegistries)
    await flushPromises()
    expect(container.textContent).toContain(collectionRegistries[1].prefLabel.en)
    expect(retrieve).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    warn.mockRestore()
    error.mockRestore()
  }
})

it("synchronizes metadata tabs with the hash while preserving the collection URL", async () => {
  const query = new URLSearchParams({ endpoint: detailProps.endpoint, uri: detailProps.uri }).toString()
  window.history.replaceState(null, "", `/collections?${query}#access`)
  const wrapper = mount(CollectionsPage, { props: detailProps })
  await flushPromises()
  expect(wrapper.getComponent(ItemAccess).isVisible()).toBe(true)
  await wrapper.findAll(".jskos-vue-tabs-header-item")[2].trigger("click")
  expect(window.location.hash).toBe("#identifiers")
  const identifier = wrapper.findAll("a").find(link => link.attributes("href") === detailProps.uri)
  expect(identifier?.isVisible()).toBe(true)
  expect(window.location.search).toBe(`?${query}`)
  window.location.hash = "#quality"
  window.dispatchEvent(new Event("hashchange"))
  await flushPromises()
  expect(window.location.hash).toBe("#about")
})

it.each([
  ["matched", collectionRegistries[1], 2, "Terminologies (2 in BARTOC)"],
  ["unmatched", collectionRegistries[1], 0, "Terminologies (2)"],
  ["empty", collectionRegistries[2], 0, "Terminologies (0)", /no terminologies/i],
  ["unknown", collectionRegistries[3], 0, "Terminologies", /not available/i],
])("restores #terminologies with %s membership", async (_, collection, matched, expectedTitle, message) => {
  const records = (collection.schemes || []).slice(0, matched).map((scheme, index) => ({
    uri: `http://bartoc.org/en/node/${100 + index}`, identifier: [scheme.uri],
  }))
  fetch.mockResolvedValue({ ok: true, headers: new Headers({ "X-Total-Count": String(records.length) }), json: async () => records })
  provider.getRegistry.mockResolvedValue(collection)
  window.history.replaceState(null, "", "/collections#terminologies")
  const wrapper = mount(CollectionsPage, { props: { ...detailProps, uri: collection.uri } })
  await flushPromises()
  const title = wrapper.findAll(".jskos-vue-tabs-header-item").at(-1).text()
  expect(title).toBe(expectedTitle)
  const membership = wrapper.getComponent(RegistryVocabularies)
  expect(membership.isVisible()).toBe(true)
  if (message) {
    expect(membership.text()).toMatch(message)
    expect(membership.find("a, button").exists()).toBe(false)
  }
  expect(window.location.hash).toBe("#terminologies")
  expect(fetch).toHaveBeenCalledTimes(collection.schemes?.length ? 1 : 0)
})
