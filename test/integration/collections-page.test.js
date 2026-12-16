// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { renderToString } from "vue/server-renderer"
import { createSSRApp } from "vue"
import { cdk } from "cocoda-sdk"
import CollectionsPage from "../../vue/pages/CollectionsPage.vue"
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

  const props = { sources, ...Object.fromEntries(url.searchParams) }
  const detail = mount(CollectionsPage, { props })
  expect(detail.find("table").exists()).toBe(false)
  await flushPromises()
  expect(detail.get("h2").text()).toBe("Alpha Science")
  expect(provider.getRegistry).toHaveBeenCalledWith({ registry: { id: props.uri } })
  expect(provider.getRegistries).toHaveBeenCalledTimes(1)
  expect(detail.text()).toContain(collectionRegistries[1].uri)
  expect(detail.find("input[type='search']").exists()).toBe(false)
  const back = detail.get("a[href^='/collections']")
  expect(back.text()).toBe("Back to collections")
  const backUrl = new URL(back.attributes("href"), window.location.origin)
  expect(backUrl.searchParams.get("endpoint")).toBe(sources[0].endpoint)
  expect(backUrl.searchParams.has("uri")).toBe(false)
  detail.unmount()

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
  expect(wrapper.find("h2").exists()).toBe(false)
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
    expect(wrapper.find("h2").exists()).toBe(false)
  },
)

it("preserves loading and failure feedback for a direct collection link", async () => {
  let reject
  provider.getRegistry.mockReturnValue(new Promise((_resolve, fail) => {
    reject = fail
  }))
  const wrapper = mount(CollectionsPage, { props: { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri } })
  await flushPromises()
  expect(wrapper.get("[role='status']").text()).toContain("Loading collections…")
  expect(wrapper.text()).not.toContain("Collection not found")
  reject(new Error("Service unavailable"))
  await flushPromises()
  expect(wrapper.get("[role='alert']").text()).toContain("Service unavailable")
  expect(wrapper.find("[role='status']").exists()).toBe(false)
  expect(wrapper.text()).not.toContain("Collection not found")
})

it("hydrates a direct collection link before resolving the collection in the browser", async () => {
  const props = { sources, endpoint: sources[0].endpoint, uri: collectionRegistries[1].uri }
  const container = document.createElement("div")
  container.innerHTML = await renderToString(createSSRApp(CollectionsPage, props))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const heading = container.querySelector("h1")
  const back = container.querySelector("a[href^='/collections']")
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  const app = createSSRApp(CollectionsPage, props)
  try {
    app.mount(container)
    expect(container.querySelector("h1")).toBe(heading)
    expect(container.querySelector("a[href^='/collections']")).toBe(back)
    await flushPromises()
    expect(container.querySelector("h2").textContent).toBe("Alpha Science")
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
