
// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import DistributionsEditor from "../../vue/components/DistributionsEditor.vue"
import JskosItemPicker from "../../vue/components/JskosItemPicker.vue"

const formatProvider = {
  loadTop: async () => [],
  // Existing format URIs may not be present in the format vocabulary.
  loadSelected: async () => [],
  search: async () => ["", [], [], []],
}

function mountEditor(distributions) {
  return mount(DistributionsEditor, {
    props: { modelValue: distributions, formatProvider },
    global: { stubs: { ItemSelect: true, ItemSelected: true } },
  })
}

function updatedDistributions(wrapper) {
  return wrapper.emitted("update:modelValue").at(-1)[0]
}

function metadataLabels(wrapper) {
  return wrapper.get(".cc-distributions-editor__metadata")
    .findAll("label")
    .map(label => label.text())
}

describe("DistributionsEditor", () => {
  it("shows both URL roles and updates a complete distribution", async () => {
    const distributions = [
      { download: "https://example.org/data.ndjson" },
      {
        accessURL: "https://example.org/landing-page",
        format: "http://format.gbv.de/jskos",
        mimetype: "text/turtle",
      },
    ]
    const wrapper = mountEditor(distributions)

    const urls = wrapper.findAll("input[aria-label^=\"Distribution URL\"]")
    const directDownloads = wrapper.findAll("input[type=\"radio\"][value=\"download\"]")
    const publicationUrls = wrapper.findAll("input[type=\"radio\"][value=\"accessURL\"]")

    expect(urls.map(input => input.element.value)).toEqual([
      "https://example.org/data.ndjson",
      "https://example.org/landing-page",
    ])
    expect(directDownloads.slice(0, 2).map(input => input.element.checked))
      .toEqual([true, false])
    expect(publicationUrls.slice(0, 2).map(input => input.element.checked))
      .toEqual([false, true])

    await urls[1].setValue("https://example.org/new-landing-page")

    expect(updatedDistributions(wrapper)).toEqual([
      distributions[0],
      {
        ...distributions[1],
        accessURL: "https://example.org/new-landing-page",
      },
    ])
  })

  it("moves the URL between roles without losing metadata", async () => {
    const distribution = {
      accessURL: "https://example.org/vocabulary",
      format: "http://format.gbv.de/jskos",
      mimetype: "text/turtle",
      version: "2026-11",
      license: [{ uri: "https://example.org/license" }],
      size: "1.5 MB",
    }
    const wrapper = mountEditor([distribution])
    const { accessURL, ...metadata } = distribution

    expect(metadataLabels(wrapper)).toEqual(["Version", "License"])
    expect(wrapper.findComponent(JskosItemPicker).exists()).toBe(false)

    await wrapper.get("input[type=\"radio\"][value=\"download\"]").setValue()

    const directDownload = [{
      ...metadata,
      download: accessURL,
    }]
    expect(updatedDistributions(wrapper)).toEqual(directDownload)

    await wrapper.setProps({ modelValue: directDownload })
    await flushPromises()
    expect(metadataLabels(wrapper)).toEqual([
      "Format",
      "MIME type",
      "Version",
      "License",
    ])
    expect(wrapper.getComponent({ name: "ItemSelected" }).props("modelValue")).toEqual([{ uri: distribution.format }])

    await wrapper.get("input[type=\"radio\"][value=\"accessURL\"]").setValue()

    expect(updatedDistributions(wrapper)).toEqual([distribution])
  })

  it("selects, replaces and removes a single format URI while preserving metadata", async () => {
    const distribution = {
      download: "https://example.org/vocabulary",
      mimetype: "application/x-ndjson",
      version: "2026-11",
      license: [{ uri: "https://example.org/license" }],
      size: "42",
    }
    const wrapper = mountEditor([distribution])
    await flushPromises()
    const picker = wrapper.getComponent(JskosItemPicker)
    for (const uri of ["http://bartoc.org/en/Format/JSKOS", "http://bartoc.org/en/Format/JSON"]) {
      picker.getComponent({ name: "ItemSelect" }).vm.$emit("select", { uri })
      await flushPromises()
      expect(updatedDistributions(wrapper)).toEqual([{ ...distribution, format: uri }])
      await wrapper.setProps({ modelValue: updatedDistributions(wrapper) })
      expect(picker.getComponent({ name: "ItemSelected" }).props("modelValue")).toEqual([{ uri }])
    }
    picker.getComponent({ name: "ItemSelected" }).vm.$emit("update:modelValue", [])
    await flushPromises()
    expect(updatedDistributions(wrapper)).toEqual([distribution])
  })

  it("adds and removes a complete distribution", async () => {
    const existing = {
      accessURL: "https://example.org/vocabulary",
      format: "http://format.gbv.de/jskos",
    }
    const wrapper = mountEditor([existing])

    expect(
      wrapper.get(".cc-distributions-editor__new input[value=\"accessURL\"]")
        .element.checked,
    ).toBe(true)
    await wrapper.get("input[aria-label=\"New distribution URL\"]")
      .setValue("https://example.org/vocabulary")
    await wrapper.get(".cc-distributions-editor__new input[value=\"download\"]").setValue()
    await flushPromises()
    const format = "http://bartoc.org/en/Format/JSON"
    wrapper.getComponent({ name: "ItemSelect" }).vm.$emit("select", { uri: format })
    await flushPromises()
    await wrapper.get(".cc-distributions-editor__new button").trigger("click")

    expect(updatedDistributions(wrapper)).toEqual([
      existing,
      { download: "https://example.org/vocabulary", format },
    ])

    await wrapper.setProps({ modelValue: updatedDistributions(wrapper) })
    await wrapper.get("button[aria-label=\"Remove distribution 2\"]")
      .trigger("click")

    expect(updatedDistributions(wrapper)).toEqual([existing])
  })
})
