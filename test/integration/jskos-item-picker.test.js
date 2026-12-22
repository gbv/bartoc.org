// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { nextTick } from "vue"
import JskosItemPicker from "../../vue/components/JskosItemPicker.vue"

const ItemSelectStub = {
  props: [
    "search",
    "placeholder",
    "showTree",
    "treeConcepts",
    "treeLoadNarrower",
    "resolve",
  ],
  emits: ["select"],
  template: `
    <div data-testid="item-select">
      <button
        data-testid="select-item"
        @click="$emit('select', { uri: 'http://example.org/a', prefLabel: { en: 'A' } })">
        select
      </button>
    </div>
  `,
}

const ItemSelectedStub = {
  props: ["modelValue", "view", "orderable", "removable"],
  emits: ["update:modelValue"],
  template: `
    <div data-testid="item-selected">
      {{ JSON.stringify(modelValue) }}
    </div>
  `,
}

function createProvider(overrides = {}) {
  return {
    loadTop: vi.fn().mockResolvedValue([
      { uri: "http://example.org/top" },
    ]),
    loadSelected: vi.fn().mockImplementation(async (value) => value || []),
    search: vi.fn().mockResolvedValue(["", [], [], []]),
    loadNarrower: vi.fn(),
    toModel: vi.fn((items) => items.map(({ uri }) => ({ uri }))),
    ...overrides,
  }
}

async function mountPicker(props = {}) {
  const provider = props.provider || createProvider()

  const wrapper = mount(JskosItemPicker, {
    props: {
      modelValue: [],
      provider,
      ...props,
    },
    global: {
      stubs: {
        ItemSelect: ItemSelectStub,
        ItemSelected: ItemSelectedStub,
      },
    },
  })

  await nextTick()
  await nextTick()

  return { wrapper, provider }
}

describe("JskosItemPicker", () => {
  it.each([true, false, undefined])("honors display options in the tree and selected item: %s", async hideNotation => {
    const txt = { uri: "http://example.org/txt", notation: ["TXT"], prefLabel: { en: "TXT" } }
    const provider = createProvider({ loadTop: async () => [txt], loadSelected: async () => [txt] })
    const options = hideNotation === undefined ? {} : { showNotation: !hideNotation }
    const wrapper = mount(JskosItemPicker, { props: { provider, modelValue: [{ uri: txt.uri }], itemNameOptions: options } })
    await flushPromises()
    await wrapper.get(".jskos-vue-itemSelect-tree button").trigger("click")
    const expected = hideNotation ? "TXT" : "TXT TXT"
    expect(wrapper.get(".jskos-vue-conceptTree [data-uri]").text().replace(/\s+/g, " ")).toBe(expected)
    expect(wrapper.get(".jskos-vue-itemSelected-cell").text().replace(/\s+/g, " ")).toBe(expected)
    wrapper.unmount()
  })

  it.each([false, true])("keeps selections when closing and reopening the tree (multiple=%s)", async multiple => {
    const root = { uri: "http://example.org/document", prefLabel: { en: "Document" }, narrower: [null] }
    const txt = { uri: "http://example.org/txt", prefLabel: { en: "TXT" }, broader: [{ uri: root.uri }], narrower: [] }
    const provider = createProvider({
      loadTop: async () => [root],
      loadNarrower: async concept => {
        concept.narrower = [txt]
      },
    })
    const wrapper = mount(JskosItemPicker, { props: { provider, multiple } })
    await flushPromises()
    await wrapper.get(".jskos-vue-itemSelect-tree button").trigger("click")
    const arrow = () => wrapper.get(`[data-uri='${root.uri}'] .jskos-vue-conceptTree-arrow`)
    await arrow().trigger("click")
    await flushPromises()
    await wrapper.get(`[data-uri='${txt.uri}']`).trigger("click")
    await flushPromises()
    expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([[{ uri: txt.uri }]])
    await wrapper.setProps({ modelValue: [{ uri: txt.uri }] })
    await arrow().trigger("click")
    expect(wrapper.find(`[data-uri='${txt.uri}']`).exists()).toBe(false)
    await arrow().trigger("click")
    expect(wrapper.find(`[data-uri='${txt.uri}']`).exists()).toBe(true)
    expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([[{ uri: txt.uri }]])
    await wrapper.get(`[data-uri='${txt.uri}']`).trigger("click")
    await flushPromises()
    expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([[]])
    wrapper.unmount()
  })

  it("loads top concepts and initial selected items on create", async () => {
    const modelValue = [{ uri: "http://example.org/a" }]
    const { wrapper, provider } = await mountPicker({ modelValue })

    expect(provider.loadTop).toHaveBeenCalledTimes(1)
    expect(provider.loadSelected).toHaveBeenCalledWith(modelValue)
    expect(wrapper.vm.treeConcepts).toEqual([{ uri: "http://example.org/top" }])
    expect(wrapper.vm.selected).toEqual(modelValue)
  })

  it("does not load or pass tree concepts when the tree is hidden", async () => {
    const provider = createProvider()
    const { wrapper } = await mountPicker({
      provider,
      showTree: false,
    })

    expect(provider.loadTop).not.toHaveBeenCalled()
    expect(wrapper.getComponent(ItemSelectStub).props("treeConcepts")).toBe(null)
    expect(wrapper.getComponent(ItemSelectStub).props("treeLoadNarrower")).toBe(null)
  })

  it("hides edit controls when readonly", async () => {
    const { wrapper, provider } = await mountPicker({
      modelValue: [{ uri: "http://example.org/a" }],
      readonly: true,
    })

    const selected = wrapper.getComponent(ItemSelectedStub)
    expect(wrapper.findComponent(ItemSelectStub).exists()).toBe(false)
    expect(selected.props("orderable")).toBe(false)
    expect(selected.props("removable")).toBe(false)
    expect(provider.loadTop).not.toHaveBeenCalled()
  })

  it("adds a selected item and emits update:modelValue", async () => {
    const { wrapper, provider } = await mountPicker()

    await wrapper.get("[data-testid='select-item']").trigger("click")
    await nextTick()

    expect(wrapper.vm.selected).toEqual([
      { uri: "http://example.org/a", prefLabel: { en: "A" } },
    ])

    expect(provider.toModel).toHaveBeenCalled()
    expect(wrapper.emitted("update:modelValue")).toBeTruthy()
    expect(wrapper.emitted("update:modelValue").at(-1)).toEqual([
      [{ uri: "http://example.org/a" }],
    ])
  })

  it("does not add the same item twice", async () => {
    const { wrapper } = await mountPicker()

    await wrapper.get("[data-testid='select-item']").trigger("click")
    await nextTick()
    await wrapper.get("[data-testid='select-item']").trigger("click")
    await nextTick()

    expect(wrapper.vm.selected).toHaveLength(1)
  })

  it("updates selected when modelValue changes externally", async () => {
    const provider = createProvider({
      loadSelected: vi.fn().mockImplementation(async (value) => [
        ...value,
        { uri: "http://example.org/full" },
      ]),
    })

    const { wrapper } = await mountPicker({ provider, modelValue: [] })

    await wrapper.setProps({
      modelValue: [{ uri: "http://example.org/b" }],
    })
    await nextTick()
    await nextTick()

    expect(provider.loadSelected).toHaveBeenLastCalledWith([
      { uri: "http://example.org/b" },
    ])
    expect(wrapper.vm.selected).toEqual([
      { uri: "http://example.org/b" },
      { uri: "http://example.org/full" },
    ])
  })
})
