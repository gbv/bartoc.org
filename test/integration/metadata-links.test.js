// @vitest-environment jsdom
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils"
import { afterEach, expect, it, vi } from "vitest"
import ItemAccess from "../../vue/components/ItemAccess.vue"
import ItemIdentifiers from "../../vue/components/ItemIdentifiers.vue"
import RegistryVocabularies from "../../vue/components/RegistryVocabularies.vue"

vi.mock("../../vue/utils.js", () => ({
  apiTypesScheme: { uri: "http://bartoc.org/en/node/20002" },
  registryForScheme: () => ({ getConcepts: async () => [] }),
}))
enableAutoUnmount(afterEach)
afterEach(() => vi.unstubAllGlobals())

it("keeps unsafe collection metadata as text while preserving legitimate metadata links", async () => {
  const item = {
    uri: "javascript:alert(1)",
    namespace: "data:text/html,unsafe",
    url: "javascript:alert(2)",
    subjectOf: [{ url: "https://example.org", label: "Website" }, { url: "mailto:editor@example.org" }],
    license: [
      { uri: "javascript:alert(3)", prefLabel: { en: "Unsafe license" } },
      { uri: "https://example.org/license" },
      { uri: "http://bartoc.org/en/node/18274" },
    ],
    services: [{ api: "http://bartoc.org/api-type/mod", endpoint: "javascript:alert(4)" }],
  }
  const original = structuredClone(item)
  const access = mount(ItemAccess, { props: { item, isRegistry: true } })
  const identifiers = mount(ItemIdentifiers, { props: { item } })
  await flushPromises()

  expect(access.findAll("a").map(link => link.attributes("href"))).toEqual([
    "https://example.org", "mailto:editor@example.org", "https://example.org/license", "/en/node/18274",
  ])
  expect(access.text()).toContain(item.url)
  expect(access.text()).toContain("Unsafe license")
  expect(access.text()).toContain(item.services[0].endpoint)
  expect(identifiers.find("a").exists()).toBe(false)
  expect(identifiers.text()).toContain(item.uri)
  expect(identifiers.text()).toContain(item.namespace)
  expect(item).toEqual(original)
})

it("renders unsafe and unsupported collection members as text, keeping valid member links", () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }))
  const schemes = [
    { uri: "javascript:alert(1)", prefLabel: { en: "Unsafe member" } },
    { uri: "urn:example:scheme", prefLabel: { en: "URN member" } },
    { uri: "https://example.org/terminology", url: "javascript:alert(2)", prefLabel: { en: "Web member" } },
    { uri: "http://bartoc.org/en/node/123", prefLabel: { en: "BARTOC member" } },
    { uri: "mailto:editor@example.org", prefLabel: { en: "Email member" } },
  ]
  const wrapper = mount(RegistryVocabularies, { props: {
    registryUri: "https://example.org/collection", externalCollection: true, schemes,
  } })

  expect(wrapper.text()).toContain("Unsafe member")
  expect(wrapper.text()).toContain("URN member")
  expect(wrapper.findAll("a").map(link => link.attributes("href")))
    .toEqual(["https://example.org/terminology", "http://bartoc.org/en/node/123"])
})
