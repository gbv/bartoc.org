// @vitest-environment jsdom
import { mount } from "@vue/test-utils"
import { expect, it } from "vitest"
import CollectionList from "../../vue/components/CollectionList.vue"
import { collectionRegistries } from "../fixtures/collections.js"

const endpoint = "https://collections.example.org/api?scope=curated&key=a+b#source"
const mountList = (collections = collectionRegistries) => mount(CollectionList, { props: { collections, endpoint } })
const names = wrapper => wrapper.findAll("tbody td:first-child a").map(link => link.text())

it("renders names, membership counts and description tooltips", () => {
  const wrapper = mountList()
  expect(wrapper.findAll("thead th").map(th => th.text())).toEqual(["Name", "Terminologies"])
  expect(names(wrapper)).toEqual(["Alpha Science", "Empty Collection", "Metadata Only", "Zeta Health"])
  expect(wrapper.findAll("tbody td:last-child").map(td => td.text())).toEqual(["2", "0", "Unknown", "12"])
  expect(wrapper.get("[role='status']").text()).toBe("Showing 4 of 4 collections")
  const link = wrapper.get("tbody a")
  expect(link.attributes("title")).toBe("A curated collection of geology vocabularies.")
  expect(wrapper.get(`#${link.attributes("aria-describedby")}`).text()).toBe(link.attributes("title"))
  expect(wrapper.findAll("tbody a")[1].attributes("title")).toBe("No terminologies have been added yet.")
})

it("uses another language, notation or URI when labels are missing", () => {
  const wrapper = mountList([
    { uri: "https://collections.example.org/bio", prefLabel: { de: "Biologie" } },
    { uri: "https://collections.example.org/notation", notation: ["ABC"] },
    { uri: "https://collections.example.org/unlabelled" },
  ])
  expect(names(wrapper)).toEqual(["ABC", "Biologie", "https://collections.example.org/unlabelled"])
  expect(wrapper.get("tbody a").attributes("title")).toBeUndefined()
})

it("also displays descriptions returned as strings by MOD", () => {
  const wrapper = mountList([{ uri: "collection:example", definition: { en: "A collection description." } }])
  const link = wrapper.get("tbody a")
  expect(link.attributes("title")).toBe("A collection description.")
  expect(wrapper.get(`#${link.attributes("aria-describedby")}`).text()).toBe("A collection description.")
})

it("encodes endpoint and collection URI in same-tab links", () => {
  const wrapper = mountList()
  const link = wrapper.get("tbody a")
  const url = new URL(link.attributes("href"), "http://localhost")
  expect(url.pathname).toBe("/collections")
  expect(url.searchParams.get("endpoint")).toBe(endpoint)
  expect(url.searchParams.get("uri")).toBe(collectionRegistries[1].uri)
  expect(url.hash).toBe("")
  expect(link.attributes("target")).toBeUndefined()
})

it("filters names and descriptions and clears the search", async () => {
  const wrapper = mountList()
  const search = wrapper.get("input[type='search']")
  expect(wrapper.find(".collection-list-results button").exists()).toBe(false)
  for (const query of ["ALPHA", "GEOLOGY", "GEOWISSENSCHAFTEN"]) {
    await search.setValue(query)
    expect(names(wrapper)).toEqual(["Alpha Science"])
    expect(wrapper.get("[role='status']").text()).toBe("Showing 1 of 4 collections")
  }
  await search.setValue("no match")
  expect(wrapper.text()).toContain("No matching collections found.")
  expect(wrapper.get("[role='status']").text()).toBe("Showing 0 of 4 collections")
  expect(wrapper.find("table").exists()).toBe(false)
  await wrapper.get(".collection-list-results button").trigger("click")
  expect(search.element.value).toBe("")
  expect(names(wrapper)).toHaveLength(4)
})

it("sorts names and numeric counts, keeping unknown counts last", async () => {
  const wrapper = mountList()
  const [name, count] = wrapper.findAll("thead th")
  expect(name.attributes("aria-sort")).toBe("ascending")
  await name.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Zeta Health", "Metadata Only", "Empty Collection", "Alpha Science"])
  await count.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Empty Collection", "Alpha Science", "Zeta Health", "Metadata Only"])
  await count.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Zeta Health", "Alpha Science", "Empty Collection", "Metadata Only"])
  expect(count.attributes("aria-sort")).toBe("descending")
  expect(collectionRegistries[0].prefLabel.en).toBe("Zeta Health")
})

it("shows an empty state for an empty source", () => {
  const wrapper = mountList([])
  expect(wrapper.get("[role='status']").text()).toBe("Showing 0 of 0 collections")
  expect(wrapper.text()).toContain("No collections found.")
  expect(wrapper.find("table").exists()).toBe(false)
})
