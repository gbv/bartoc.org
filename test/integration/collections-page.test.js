// @vitest-environment jsdom
import { mount } from "@vue/test-utils"
import { afterEach, expect, it, vi } from "vitest"
import CollectionsPage from "../../vue/pages/CollectionsPage.vue"

const sources = [
  { prefLabel: { en: "Example service" }, api: "http://bartoc.org/api-type/mod", endpoint: "https://example.org/collections/" },
  { prefLabel: { en: "Published collections" }, accessURL: "https://example.org/collections.json" },
  { download: "https://example.org/download.json" },
]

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
  },
)

it("updates the source URL without fetching data or dropping other URL parameters", async () => {
  const fetch = vi.fn()
  vi.stubGlobal("fetch", fetch)
  window.history.replaceState(null, "", "/collections?other=value#sources")
  const wrapper = mount(CollectionsPage, { props: { sources } })

  await wrapper.get("select").setValue("1")
  const url = new URL(window.location.href)
  expect(url.searchParams.get("endpoint")).toBe(sources[1].accessURL)
  expect(url.searchParams.get("other")).toBe("value")
  expect(url.hash).toBe("#sources")

  await wrapper.get("select").setValue("0")
  expect(new URL(window.location.href).searchParams.get("endpoint")).toBe(sources[0].endpoint)
  await wrapper.get("select").setValue("-1")
  expect(new URL(window.location.href).searchParams.has("endpoint")).toBe(false)
  expect(fetch).not.toHaveBeenCalled()
})
