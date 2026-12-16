// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { renderToString } from "vue/server-renderer"
import { createSSRApp, ref } from "vue"
import { Tab, Tabs } from "jskos-vue-tabs"
import { cdk } from "cocoda-sdk"
import CollectionsPage from "../../vue/pages/CollectionsPage.vue"
import CollectionList from "../../vue/components/CollectionList.vue"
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
    expect(wrapper.getComponent(CollectionList).props("endpoint")).toBe(endpoint)
    await flushPromises()
    wrapper.unmount()
  }
})

it.each(["", "https://unconfigured.example/collections/"])("never queries an unconfigured endpoint: %s", async endpoint => {
  for (const uri of ["", detailProps.uri]) {
    const wrapper = mount(CollectionsPage, { props: { sources, endpoint, uri } })
    await flushPromises()
    expect(cdk.initializeRegistry).not.toHaveBeenCalled()
    if (uri) {
      expect(wrapper.find("[role='alert']").exists()).toBe(true)
      expect(wrapper.get("a[href='/collections']").exists()).toBe(true)
    } else {
      expect(wrapper.get("select").element.value).toBe("-1")
    }
    wrapper.unmount()
  }
})

it("reloads on source changes, clears old data and synchronizes the URL", async () => {
  window.history.replaceState(null, "", "/collections?other=value#sources")
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint } })
  await flushPromises()
  expect(wrapper.getComponent(CollectionList).props("collections")).toEqual(collectionRegistries)
  let resolve
  provider.getRegistries.mockReturnValueOnce(new Promise(done => {
    resolve = done
  }))
  await wrapper.get("select").setValue("1")
  expect(wrapper.getComponent(CollectionList).props("collections")).toBeNull()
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
  expect(wrapper.getComponent(CollectionList).props("collections")).toBeNull()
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
  expect(wrapper.getComponent(CollectionList).props("collections")).toEqual(collectionRegistries)
  expect(wrapper.getComponent(CollectionList).props("endpoint")).toBe(sources[1].endpoint)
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
  const page = wrapper.getComponent(ItemPage)
  expect(page.props("item")).toEqual(collection)
  expect(page.props("title")).toBe(collection.prefLabel.en)
  expect(page.props("resourcePath")).toBe("")
  expect(wrapper.text()).toContain(collection.definition.en)
  expect(wrapper.find("a[href^='/edit']").exists()).toBe(false)
  expect(wrapper.find("a[href^='/api/data']").exists()).toBe(false)
  expect(wrapper.find("a[href*='format=']").exists()).toBe(false)
  expect(fetch).not.toHaveBeenCalled()

  const backUrl = new URL(wrapper.get("a[href^='/collections']").attributes("href"), window.location.origin)
  expect([...backUrl.searchParams]).toEqual([["endpoint", detailProps.endpoint]])
  expect(backUrl.hash).toBe("")
  wrapper.unmount()
  window.history.replaceState(null, "", backUrl)
  const list = mount(CollectionsPage, { props: { sources, ...Object.fromEntries(backUrl.searchParams) } })
  await flushPromises()
  expect(list.getComponent(CollectionList).props("collections")).toEqual(collectionRegistries)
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

it("keeps Back to collections available during detail loading and errors", async () => {
  let reject
  provider.getRegistry.mockReturnValue(new Promise((_resolve, fail) => {
    reject = fail
  }))
  const wrapper = mount(CollectionsPage, { props: detailProps })
  await flushPromises()
  expect(wrapper.find("[role='status']").exists()).toBe(true)
  const back = wrapper.get("a[href^='/collections']").attributes("href")
  reject(new Error("Service unavailable"))
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.find("[role='status']").exists()).toBe(false)
  expect(wrapper.get("a[href^='/collections']").attributes("href")).toBe(back)
})

it("hydrates without external SSR requests and renders the detail after retrieval", async () => {
  let resolve
  provider.getRegistry.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  const container = document.createElement("div")
  await renderToString(createSSRApp(CollectionsPage, { sources, endpoint: detailProps.endpoint }))
  container.innerHTML = await renderToString(createSSRApp(CollectionsPage, detailProps))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const back = container.querySelector("a[href^='/collections']")
  expect(back).not.toBeNull()
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  const app = createSSRApp(CollectionsPage, detailProps)
  try {
    app.mount(container)
    await flushPromises()
    expect(container.querySelector("a[href^='/collections']")).toBe(back)
    resolve(collectionRegistries[1])
    await flushPromises()
    expect(container.textContent).toContain(collectionRegistries[1].prefLabel.en)
    expect(container.querySelector("a[href^='/collections']")).toBe(back)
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
  expect(wrapper.getComponent(Tabs).props("modelValue")).toBe(1)
  await wrapper.findAll(".jskos-vue-tabs-header-item")[2].trigger("click")
  expect(window.location.hash).toBe("#identifiers")
  expect(window.location.search).toBe(`?${query}`)
  window.location.hash = "#quality"
  window.dispatchEvent(new Event("hashchange"))
  await flushPromises()
  expect(wrapper.getComponent(Tabs).props("modelValue")).toBe(0)
  expect(window.location.hash).toBe("#about")
})

it.each(collectionRegistries.slice(1))("restores #terminologies with known or unknown membership: $uri", async collection => {
  provider.getRegistry.mockResolvedValue(collection)
  window.history.replaceState(null, "", "/collections#terminologies")
  const wrapper = mount(CollectionsPage, { props: { ...detailProps, uri: collection.uri } })
  await flushPromises()
  const title = wrapper.findAllComponents(Tab).at(-1).props("title")
  expect(title).toBe(collection.schemes ? `Terminologies (${collection.schemes.length})` : "Terminologies")
  expect(wrapper.getComponent(Tabs).props("modelValue")).toBe(3)
  expect(window.location.hash).toBe("#terminologies")
  expect(fetch).not.toHaveBeenCalled()
})
