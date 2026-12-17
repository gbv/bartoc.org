// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createSSRApp } from "vue"
import { renderToString } from "vue/server-renderer"
import { Tabs } from "jskos-vue-tabs"
import { cdk } from "cocoda-sdk"
import ItemPage from "../../vue/pages/ItemPage.vue"
import ItemAccess from "../../vue/components/ItemAccess.vue"
import { collectionRegistries } from "../fixtures/collections.js"

vi.mock("cocoda-sdk", () => ({ cdk: { initializeRegistry: vi.fn() }, addAllProviders: vi.fn() }))

const source = { api: "http://bartoc.org/api-type/mod", endpoint: "https://example.org/api/?language=en&view=all" }
const item = {
  uri: "http://bartoc.org/en/node/123",
  identifier: [collectionRegistries[1].schemes[0].uri],
  type: ["http://www.w3.org/2004/02/skos/core#ConceptScheme"],
}
const pageProps = { title: "Terminology", item, collectionSources: [source] }
let provider
enableAutoUnmount(afterEach)
beforeEach(() => {
  window.history.replaceState(null, "", "/en/node/123")
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }))
  provider = {
    init: vi.fn().mockResolvedValue(),
    has: { registries: true },
    axios: { interceptors: { response: { use: vi.fn() } } },
    setRetryConfig: vi.fn(),
    getRegistries: vi.fn().mockResolvedValue([collectionRegistries[1]]),
  }
  cdk.initializeRegistry.mockReset().mockReturnValue(provider)
})
afterEach(() => vi.unstubAllGlobals())

function collectionLinks(wrapper) {
  return wrapper.findAll("a[href^='/collections?']")
}

it("waits for Access, matches identifiers and keeps results across tab switches", async () => {
  const original = structuredClone(item)
  const wrapper = mount(ItemPage, { props: pageProps })
  await flushPromises()
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const tabs = wrapper.getComponent(Tabs)
  tabs.vm.activateTab(1)
  await flushPromises()
  const link = collectionLinks(wrapper)[0]
  const url = new URL(link.attributes("href"), window.location.origin)
  expect([...url.searchParams]).toEqual([["endpoint", source.endpoint], ["uri", collectionRegistries[1].uri]])
  expect(link.text()).toBe(collectionRegistries[1].prefLabel.en)
  tabs.vm.activateTab(0)
  await flushPromises()
  tabs.vm.activateTab(1)
  await flushPromises()
  expect(provider.getRegistries).toHaveBeenCalledTimes(1)
  expect(fetch).not.toHaveBeenCalled()
  expect(item).toEqual(original)
})

it("hydrates a direct #access link without SSR lookup and loads after mounting", async () => {
  window.history.replaceState(null, "", "/en/node/123#access")
  let resolve
  provider.getRegistries.mockReturnValue(new Promise(done => {
    resolve = done
  }))
  const container = document.createElement("div")
  container.innerHTML = await renderToString(createSSRApp(ItemPage, pageProps))
  expect(cdk.initializeRegistry).not.toHaveBeenCalled()
  const warn = vi.spyOn(console, "warn")
  const error = vi.spyOn(console, "error")
  const app = createSSRApp(ItemPage, pageProps)
  try {
    app.mount(container)
    await flushPromises()
    expect(container.querySelector("[role='status']").textContent).toMatch(/loading collections/i)
    resolve([collectionRegistries[1]])
    await flushPromises()
    expect(container.querySelector("a[href^='/collections?']")).not.toBeNull()
    expect(window.location.hash).toBe("#access")
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  } finally {
    app.unmount()
    warn.mockRestore()
    error.mockRestore()
  }
})

it("deduplicates within each source and preserves source order and matches on partial failure", async () => {
  const sources = [source, { ...source, endpoint: "https://second.example/api/" }, { ...source, endpoint: "https://failed.example/api/" }]
  let resolve
  cdk.initializeRegistry.mockImplementation(config => ({
    ...provider,
    getRegistries: () => config.endpoint === source.endpoint
      ? new Promise(done => {
        resolve = done
      })
      : config.endpoint === sources[1].endpoint
        ? Promise.resolve([collectionRegistries[1]])
        : Promise.reject(new Error("Offline")),
  }))
  const wrapper = mount(ItemAccess, { props: { item, active: true, collectionSources: sources } })
  await flushPromises()
  resolve([collectionRegistries[1], collectionRegistries[1]])
  await flushPromises()
  expect(collectionLinks(wrapper).map(link => new URL(link.attributes("href"), window.location.origin).searchParams.get("endpoint")))
    .toEqual(sources.slice(0, 2).map(source => source.endpoint))
  expect(wrapper.get("[role='status']").text()).toMatch(/unavailable/i)
})

it("hides successful empty results but indicates unknown membership and failed retrieval", async () => {
  for (const [result, unavailable] of [[[], false], [[collectionRegistries[0]], false], [[collectionRegistries[2]], false], [[collectionRegistries[3]], true], [null, true]]) {
    if (result === null) {
      provider.getRegistries.mockRejectedValueOnce(new Error("Offline"))
    } else {
      provider.getRegistries.mockResolvedValueOnce(result)
    }
    const wrapper = mount(ItemAccess, { props: { item, active: true, collectionSources: [source] } })
    await flushPromises()
    expect(wrapper.text().includes("In Collection")).toBe(unavailable)
    expect(collectionLinks(wrapper)).toHaveLength(0)
    wrapper.unmount()
  }
})

it("does not look up registries, external collection details or unconfigured pages", async () => {
  for (const props of [
    { item: { ...item, type: ["http://www.w3.org/ns/dcat#Catalog"] } },
    { externalCollection: true },
    { collectionSources: [] },
  ]) {
    const wrapper = mount(ItemPage, {
      props: {
        ...pageProps,
        ...props,
      },
      global: { stubs: { RegistryVocabularies: true } },
    })
    wrapper.getComponent(Tabs).vm.activateTab(1)
    await flushPromises()
    expect(cdk.initializeRegistry).not.toHaveBeenCalled()
    wrapper.unmount()
  }
})
