// @vitest-environment jsdom
import { mount } from "@vue/test-utils"
import { expect, it } from "vitest"
import CollectionList from "../../vue/components/CollectionList.vue"
import { collectionRegistries } from "../fixtures/collections.js"

const endpoint = "https://collections.example.org/api?scope=curated&key=a+b#source"
const mountList = (collections = collectionRegistries) => mount(CollectionList, { props: { collections, endpoint } })
const names = wrapper => wrapper.findAll("a[href^='/collections?']").map(link => link.text())

it("shows sorted collections, membership counts and accessible descriptions with encoded links", () => {
  const wrapper = mountList()
  expect(names(wrapper)).toEqual(["Alpha Science", "Empty Collection", "Metadata Only", "Zeta Health"])
  expect(wrapper.findAll("tbody td:last-child").map(cell => cell.text())).toEqual(["2", "0", "Unknown", "12"])
  const link = wrapper.get("a[href^='/collections?']")
  expect(wrapper.get(`#${link.attributes("aria-describedby")}`).text()).toBe(collectionRegistries[1].definition.en[0])
  const url = new URL(link.attributes("href"), "http://localhost")
  expect([...url.searchParams]).toEqual([["endpoint", endpoint], ["uri", collectionRegistries[1].uri]])
  expect(link.attributes("target")).toBeUndefined()
})

it("falls back to other languages, notation or URI and accepts string descriptions", () => {
  const wrapper = mountList([
    { uri: "collection:bio", prefLabel: { de: "Biologie" }, definition: { en: "A description from MOD" } },
    { uri: "collection:notation", notation: ["ABC"] },
    { uri: "collection:unlabelled" },
  ])
  expect(names(wrapper)).toEqual(["ABC", "Biologie", "collection:unlabelled"])
  const link = wrapper.get("a[href*='collection%3Abio']")
  expect(wrapper.get(`#${link.attributes("aria-describedby")}`).text()).toBe("A description from MOD")
})

it("searches names and descriptions, clears search and distinguishes empty results", async () => {
  const wrapper = mountList()
  const search = wrapper.get("input[type='search']")
  for (const query of ["ALPHA", "GEOLOGY", "GEOWISSENSCHAFTEN"]) {
    await search.setValue(query)
    expect(names(wrapper)).toEqual(["Alpha Science"])
    expect(wrapper.get("[role='status']").text()).toMatch(/1 of 4/)
  }
  await search.setValue("no match")
  expect(names(wrapper)).toEqual([])
  expect(wrapper.text()).toMatch(/no matching collections/i)
  await wrapper.findAll("button").find(button => /clear/i.test(button.text())).trigger("click")
  expect(search.element.value).toBe("")
  expect(names(wrapper)).toHaveLength(4)
  await wrapper.setProps({ collections: [] })
  expect(wrapper.text()).toMatch(/no collections found/i)
})

it("sorts names and numeric counts in both directions, keeping unknown counts last", async () => {
  const wrapper = mountList()
  const [name, count] = wrapper.findAll("th")
  await name.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Zeta Health", "Metadata Only", "Empty Collection", "Alpha Science"])
  await count.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Empty Collection", "Alpha Science", "Zeta Health", "Metadata Only"])
  await count.get("button").trigger("click")
  expect(names(wrapper)).toEqual(["Zeta Health", "Alpha Science", "Empty Collection", "Metadata Only"])
  expect(count.attributes("aria-sort")).toBe("descending")
})
