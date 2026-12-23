// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { nextTick } from "vue"
import ItemEditor from "../../vue/components/ItemEditor.vue"
import { imageMedia } from "../helpers/media.js"

const utilsMocks = vi.hoisted(() => ({
  loadConcepts: vi.fn(() => Promise.resolve([])),
  fetchJson: vi.fn(() => Promise.resolve([])),
  trimItemIdentifiers: vi.fn(),
  createConceptApiProvider: vi.fn(() => ({
    loadTop: () => Promise.resolve([]),
    loadSelected: () => Promise.resolve([]),
    search: () => Promise.resolve(["", [], [], []]),
    loadNarrower: () => Promise.resolve(),
    toModel: (items) => items,
  })),
}))

vi.mock("../../vue/utils.js", async (importOriginal) => {
  const actual = await importOriginal()

  return {
    ...actual,
    loadConcepts: utilsMocks.loadConcepts,
    fetchJson: utilsMocks.fetchJson,
    trimItemIdentifiers: utilsMocks.trimItemIdentifiers,
    createConceptApiProvider: utilsMocks.createConceptApiProvider,
  }
})

const FormRowStub = {
  props: ["label"],
  template: `
    <div class="form-row">
      <label v-if="label">{{ label }}</label>
      <slot />
    </div>
  `,
}

const AbstractsEditorStub = {
  props: {
    modelValue: Object,
    requireEnglish: Boolean,
  },
  emits: ["update:modelValue"],
  template: `
    <div data-testid="abstracts-editor">
      <pre data-testid="definition">{{ JSON.stringify(modelValue) }}</pre>
      <pre data-testid="require-english">{{ JSON.stringify(requireEnglish) }}</pre>

      <button
        data-testid="emit-en"
        @click="$emit('update:modelValue', { en: ['English abstract'] })">
        emit en
      </button>

      <button
        data-testid="emit-en-it"
        @click="$emit('update:modelValue', {
          en: ['English abstract'],
          it: ['Abstract italiano']
        })">
        emit en+it
      </button>

      <button
        data-testid="emit-no-en"
        @click="$emit('update:modelValue', {
          it: ['Solo italiano']
        })">
        emit no en
      </button>
    </div>
  `,
}

const conceptSchemeType = "http://www.w3.org/2004/02/skos/core#ConceptScheme"
const thesaurusType = "http://w3id.org/nkos/nkostype#thesaurus"
const optionalEnglishMessage =
  "An English abstract is optional because this terminology is an edition of another BARTOC terminology."

function mountEditor(current = {}, props = {}, options = {}) {
  return mount(ItemEditor, {
    ...options,
    props: {
      current,
      user: null,
      auth: null,
      ...props,
    },
    global: {
      stubs: {
        FormRow: FormRowStub,
        AbstractsEditor: AbstractsEditorStub,
        LabelEditor: true,
        LanguageSelect: true,
        ListEditor: true,
        SubjectEditor: true,
        AddressEditor: true,
        EndpointsEditor: true,
        TerminologyRelationEditor: true,
        ItemSelect: true,
        ItemSelected: true,
        DistributionsEditor: true,
      },
    },
  })
}

function formLabels(wrapper) {
  return wrapper.findAll(".form-row").map(row => row.get("label").text())
}

function stubFailedSave() {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: false,
    status: 500,
    json: async () => ({ message: "Save failed" }),
  })))
}

function stubScrollIntoView() {
  const scrollIntoView = vi.fn()
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: scrollIntoView,
  })
  return scrollIntoView
}

describe("ItemEditor", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/edit")
    utilsMocks.loadConcepts.mockClear()
    utilsMocks.fetchJson.mockReset().mockResolvedValue([])
    utilsMocks.trimItemIdentifiers.mockClear()
    utilsMocks.createConceptApiProvider.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    delete HTMLElement.prototype.scrollIntoView
  })

  it("shares the FORMAT vocabulary display settings with both editors", async () => {
    utilsMocks.fetchJson.mockResolvedValue([{ uri: "http://bartoc.org/en/node/20000", DISPLAY: { hideNotation: true } }])
    const w = mountEditor()
    await flushPromises()
    expect(utilsMocks.fetchJson).toHaveBeenCalledTimes(1)
    expect(w.getComponent({ name: "DistributionsEditor" }).props("formatItemNameOptions")).toEqual({ showNotation: false })
    const format = w.get("#field-format").getComponent({ name: "JskosItemPicker" })
    expect(format.props("itemNameOptions")).toEqual({ showNotation: false })
  })

  it("scrolls to and focuses a quality field target", async () => {
    const scrollIntoView = stubScrollIntoView()
    window.history.replaceState({}, "", "/edit?uri=record#field-extent")

    const wrapper = mountEditor({}, {}, { attachTo: document.body })
    await flushPromises()

    const size = wrapper.get("#field-extent")
    expect(size.get("label").text()).toBe("Size")
    expect(wrapper.get("#field-license").get("label").text()).toBe("License")
    expect(wrapper.get("#field-publisher").get("label").text()).toBe("Publisher")
    expect([
      "field-pref-label",
      "field-definition",
      "field-version-of",
      "field-based-on",
      "field-replaced-by",
      "field-api",
      "field-media",
      "field-distributions",
    ].every(id => wrapper.find(`#${id}`).exists())).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" })
    expect(document.activeElement).toBe(size.get("input").element)

    wrapper.unmount()
  })

  it("does not scroll without a field fragment", async () => {
    const scrollIntoView = stubScrollIntoView()

    const wrapper = mountEditor({}, {}, { attachTo: document.body })
    await flushPromises()

    expect(scrollIntoView).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it("initializes fields and passes media to its editor", () => {
    const media = [imageMedia("https://example.org/logo.png")]
    const w = mountEditor({
      notationExamples: ["A", "B"],
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      media,
    })

    expect(w.vm.item.ADDRESS).toEqual({})
    expect(w.vm.item.DISPLAY).toEqual({})
    expect(w.vm.item.notation).toEqual([])
    expect(w.vm.item.identifier).toEqual([])
    expect(w.vm.item.issueTracker).toEqual([])
    expect(w.vm.item.languages).toEqual([])
    expect(w.vm.item.subjectOf).toEqual([])
    expect(w.vm.item.versionOf).toEqual([])
    expect(w.get("[data-testid='notation-examples-editor']").element.value).toBe("A, B")
    expect(w.getComponent({ name: "MediaEditor" }).props("modelValue")).toEqual(media)
  })

  it("maps issue tracker URLs to JSKOS items", async () => {
    const w = mountEditor({
      issueTracker: [{ uri: "https://example.org/issues" }],
    })
    const rows = w.findAll(".form-row")
    const editor = rows[formLabels(w).indexOf("Issue tracker")]
      .getComponent({ name: "ListEditor" })

    expect(editor.props("modelValue")).toEqual(["https://example.org/issues"])

    editor.vm.$emit("update:modelValue", ["https://example.org/bugs"])
    await nextTick()

    expect(w.vm.item.issueTracker).toEqual([
      { uri: "https://example.org/bugs" },
    ])
  })

  it("shows the access selector", () => {
    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
    })
    const rows = w.findAll(".form-row")
    const row = rows[formLabels(w).indexOf("Access")]

    expect(row.getComponent({ name: "SetSelect" }).exists()).toBe(true)
  })

  it("does not save inherited fields without an override", async () => {
    stubFailedSave()

    const w = mountEditor(
      {
        uri: "http://bartoc.org/en/node/294",
        prefLabel: { en: ["Version"] },
        versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      },
      {
        versionMain: {
          uri: "http://bartoc.org/en/node/21133",
          prefLabel: { en: "Main terminology" },
          type: [conceptSchemeType, thesaurusType],
          notation: ["TheSoz"],
          definition: { en: ["Main definition"] },
          languages: ["gsw", "eo"],
          notationExamples: ["A100", "B200"],
          subject: [{
            uri: "http://dewey.info/class/300/",
            inScheme: [{ uri: "http://bartoc.org/en/node/241" }],
          }],
        },
      },
    )

    await w.vm.saveItem()

    const [, options] = fetch.mock.calls.at(-1)
    const savedItem = JSON.parse(options.body)
    expect(savedItem.notation).toBeUndefined()
    expect(savedItem.definition).toBeUndefined()
    expect(savedItem.languages).toBeUndefined()
    expect(savedItem.notationExamples).toBeUndefined()
    expect(savedItem.subject).toBeUndefined()
    expect(savedItem.type).toEqual([conceptSchemeType])

    await w.get("[data-testid='start-override']").trigger("click")
    await w.get("[data-testid='notation-editor']").setValue("")
    expect(w.vm.itemError()).toEqual({
      message: "Enter an abbreviation or use the value from the main record.",
    })
  })

  it("rejects an empty KOS type override", async () => {
    const w = mountEditor(
      {
        uri: "http://bartoc.org/en/node/294",
        prefLabel: { en: ["Version"] },
        type: [conceptSchemeType],
        versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      },
      {
        versionMain: {
          uri: "http://bartoc.org/en/node/21133",
          type: [conceptSchemeType, thesaurusType],
        },
      },
    )
    const rows = w.findAll(".form-row")
    const row = rows[formLabels(w).indexOf("KOS Types")]

    await row.get("[data-testid='start-override']").trigger("click")
    const picker = row.getComponent({ name: "JskosItemPicker" })
    expect(picker.props("provider")).toBe(w.vm.kosTypeProvider)

    picker.vm.$emit("update:modelValue", [])
    await nextTick()

    expect(w.vm.item.type).toEqual([conceptSchemeType])
    expect(w.vm.itemError()).toEqual({
      message: "Select a KOS type or use the value from the main record.",
    })
  })

  it("blocks saving an empty subject override", async () => {
    const w = mountEditor(
      {
        uri: "http://bartoc.org/en/node/294",
        prefLabel: { en: ["Version"] },
        versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      },
      {
        versionMain: {
          uri: "http://bartoc.org/en/node/21133",
          subject: [{
            uri: "http://dewey.info/class/300/",
            inScheme: [{ uri: "http://bartoc.org/en/node/241" }],
          }],
        },
      },
    )

    await w.get("[data-testid='start-override']").trigger("click")
    w.vm.item.subject.splice(0)
    await nextTick()

    expect(w.vm.itemError()).toEqual({
      message: "Select a subject or use the value from the main record.",
    })
  })

  it("edits a deep clone without normalizing or mutating the input record", () => {
    const current = {
      prefLabel: { en: ["Original title"] },
      definition: { en: ["Original abstract"] },
      type: [conceptSchemeType],
    }
    const original = structuredClone(current)
    const w = mountEditor(current)

    expect(current).toEqual(original)

    w.vm.item.prefLabel.en[0] = "Changed title"
    w.vm.item.definition.en[0] = "Changed abstract"

    expect(current).toEqual(original)
  })

  it("shows the Edition of editor by default", () => {
    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
    })

    expect(formLabels(w)).toContain("Edition of")
    expect(w.vm.showVersionOfEditor).toBe(true)
  })

  it("shows Version before Edition of", () => {
    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      version: "3.0",
    })

    const rows = w.findAll(".form-row")
    const labels = formLabels(w)
    const versionIndex = labels.indexOf("Version")

    expect(labels.slice(versionIndex, versionIndex + 2)).toEqual(["Version", "Edition of"])
    expect(rows[versionIndex].get("input").element.value).toBe("3.0")
  })

  it("hides the Edition of editor for base vocabularies with incoming versions", () => {
    const w = mountEditor(
      {
        prefLabel: { en: ["x"] },
        definition: { en: ["English abstract"] },
        type: [conceptSchemeType],
      },
      { hasIncomingVersions: true },
    )
    const labels = formLabels(w)

    expect(labels).not.toContain("Edition of")
    expect(labels).toContain("Version")
    expect(labels).toContain("Based on")
    expect(w.vm.showVersionOfEditor).toBe(false)
  })

  it("keeps the Edition of editor visible when a direct relation already exists", () => {
    const w = mountEditor(
      {
        prefLabel: { en: ["x"] },
        definition: { en: ["English abstract"] },
        type: [conceptSchemeType],
        versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      },
      { hasIncomingVersions: true },
    )

    expect(formLabels(w)).toContain("Edition of")
    expect(w.vm.showVersionOfEditor).toBe(true)
  })

  it("blocks saving versionOf self-references", async () => {
    vi.stubGlobal("fetch", vi.fn())

    const uri = "http://bartoc.org/en/node/18410"
    const w = mountEditor({
      uri,
      prefLabel: { en: ["Title"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      versionOf: [{ uri }],
    })

    await w.vm.saveItem()

    expect(fetch).not.toHaveBeenCalled()
    expect(w.vm.error).toEqual({
      message: "A terminology cannot be an edition of itself.",
    })
  })

  it("blocks saving basedOn self-references", async () => {
    vi.stubGlobal("fetch", vi.fn())

    const uri = "http://bartoc.org/en/node/18410"
    const w = mountEditor({
      uri,
      prefLabel: { en: ["Title"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      basedOn: [{ uri }],
    })

    await w.vm.saveItem()

    expect(fetch).not.toHaveBeenCalled()
    expect(w.vm.error).toEqual({
      message: "A terminology cannot be based on itself.",
    })
  })

  it("blocks saving an invalid notation pattern until corrected", async () => {
    vi.stubGlobal("fetch", vi.fn())
    const w = mountEditor({
      prefLabel: { en: ["Title"] },
      definition: { en: ["English abstract"] },
      notationPattern: "[A-Z",
    })

    await w.vm.saveItem()

    expect(fetch).not.toHaveBeenCalled()
    expect(w.vm.error.message).toBe("Enter a valid regular expression for the notation pattern.")
    await w.get("#field-notation-pattern input").setValue("[A-Z]+")
    expect(w.vm.itemError()).toBeFalsy()
  })

  it("blocks saving invalid API endpoint URLs", async () => {
    vi.stubGlobal("fetch", vi.fn())

    const w = mountEditor({
      prefLabel: { en: ["Title"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      API: [
        { url: "12345", type: "http://bartoc.org/api-type/webservice" },
        { url: "", type: "http://bartoc.org/api-type/webservice" },
      ],
    })

    await w.vm.saveItem()

    expect(fetch).not.toHaveBeenCalled()
    expect(w.vm.error).toEqual({
      message: "Enter a complete URL starting with http:// or https://.",
    })
  })

  it("configures supporting concept sources", async () => {
    mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
    })
    await flushPromises()

    expect(utilsMocks.loadConcepts).toHaveBeenCalledWith(
      "https://api.dante.gbv.de/voc/top",
      "http://uri.gbv.de/terminology/license/",
    )
    expect(utilsMocks.loadConcepts).toHaveBeenCalledWith(
      "/api/voc/top",
      "http://bartoc.org/en/node/20000",
    )
    expect(utilsMocks.loadConcepts).toHaveBeenCalledWith(
      "/api/voc/top",
      "http://bartoc.org/en/node/20001",
    )
    expect(utilsMocks.loadConcepts).toHaveBeenCalledWith("/registries?format=jskos")
    expect(utilsMocks.createConceptApiProvider).toHaveBeenCalledWith({
      schemeUri: "http://uri.gbv.de/terminology/license/",
      topUrl: "https://api.dante.gbv.de/voc/top",
      conceptsUrl: "https://api.dante.gbv.de/data",
      suggestUrl: "https://api.dante.gbv.de/suggest",
      narrowerUrl: "https://api.dante.gbv.de/narrower",
      toModel: expect.any(Function),
    })
  })

  it("uses the concept picker provider for listed-in registries", async () => {
    utilsMocks.loadConcepts.mockImplementation((api) => {
      if (api === "/registries?format=jskos") {
        return Promise.resolve({
          "http://bartoc.org/en/node/2": {
            uri: "http://bartoc.org/en/node/2",
            prefLabel: { en: "Beta Registry" },
            url: "https://beta.example",
          },
          "http://bartoc.org/en/node/1": {
            uri: "http://bartoc.org/en/node/1",
            prefLabel: { en: "Alpha Registry" },
            url: "https://alpha.example",
          },
        })
      }

      return Promise.resolve([])
    })

    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
      partOf: [
        { uri: "http://bartoc.org/en/node/2" },
        { uri: "http://bartoc.org/en/node/missing" },
      ],
    })

    await flushPromises()

    const registryPicker = w.findAllComponents({ name: "JskosItemPicker" })
      .find(component => component.props("provider") === w.vm.registryProvider)

    expect(registryPicker.props("showTree")).toBe(false)

    const selected = await w.vm.registryProvider.loadSelected(w.vm.item.partOf)
    expect(selected).toEqual([
      {
        uri: "http://bartoc.org/en/node/2",
        prefLabel: { en: "Beta Registry" },
        url: "https://beta.example",
      },
      { uri: "http://bartoc.org/en/node/missing" },
    ])
    expect(w.vm.registryProvider.toModel(selected)).toEqual([
      { uri: "http://bartoc.org/en/node/2" },
      { uri: "http://bartoc.org/en/node/missing" },
    ])

    await expect(w.vm.registryProvider.search("alpha")).resolves.toEqual([
      "alpha",
      ["Alpha Registry"],
      ["https://alpha.example"],
      ["http://bartoc.org/en/node/1"],
    ])
  })

  it("parses notation examples", async () => {
    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [conceptSchemeType],
    })

    await w.get("[data-testid='notation-examples-editor']")
      .setValue("A, B, , C")

    expect(w.vm.item.notationExamples).toEqual(["A", "B", "C"])
  })

  it("passes item.definition to AbstractsEditor", () => {
    const w = mountEditor({
      definition: {
        en: ["English text"],
        und: ["Undetermined text"],
      },
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    expect(w.get("[data-testid='definition']").text()).toBe(
      JSON.stringify({
        en: ["English text"],
        und: ["Undetermined text"],
      }),
    )
  })

  it("requires an English abstract for new items", () => {
    const w = mountEditor({
      definition: {},
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    expect(w.get("[data-testid='require-english']").text()).toBe("true")
  })

  it("requires an English abstract for existing items", () => {
    const w = mountEditor({
      uri: "http://bartoc.org/en/node/12345",
      definition: {},
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    expect(w.get("[data-testid='require-english']").text()).toBe("true")
  })

  it("updates the English requirement when versionOf changes", async () => {
    const definition = {
      en: ["English abstract"],
      de: ["Deutsche Zusammenfassung"],
    }
    const w = mountEditor({
      uri: "http://bartoc.org/en/node/294",
      definition,
      prefLabel: { en: ["Previous version"] },
      type: [conceptSchemeType],
    })

    w.vm.item.versionOf = [{ uri: "http://bartoc.org/en/node/21133" }]
    await nextTick()

    expect(w.get("[data-testid='require-english']").text()).toBe("false")
    expect(w.text()).toContain(optionalEnglishMessage)

    w.vm.item.versionOf = []
    await nextTick()

    expect(w.get("[data-testid='require-english']").text()).toBe("true")
    expect(w.vm.item.definition).toEqual(definition)
  })

  it("updates item.definition when AbstractsEditor emits a new value", async () => {
    const w = mountEditor({
      definition: {},
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    await w.get("[data-testid='emit-en-it']").trigger("click")

    expect(w.vm.item.definition).toEqual({
      en: ["English abstract"],
      it: ["Abstract italiano"],
    })
  })

  it("itemError requires at least an English title or abstract", async () => {
    const w = mountEditor({
      definition: {},
      prefLabel: { de: ["x"] },
      type: [conceptSchemeType],
    })

    await w.get("[data-testid='emit-no-en']").trigger("click")

    expect(w.vm.itemError()).toEqual({
      message: "Please provide at least an English title or abstract.",
    })
  })

  it("itemError is ok when there is an English abstract", async () => {
    const w = mountEditor({
      definition: {},
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    await w.get("[data-testid='emit-en']").trigger("click")

    expect(w.vm.itemError()).toBeUndefined()
  })

  it("jskosPreview includes the updated definition", async () => {
    const w = mountEditor({
      definition: {},
      prefLabel: { en: ["x"] },
      type: [conceptSchemeType],
    })

    await w.get("[data-testid='emit-en-it']").trigger("click")

    const preview = JSON.parse(w.vm.jskosPreview)
    expect(preview.definition).toEqual({
      en: ["English abstract"],
      it: ["Abstract italiano"],
    })
  })

  it("cleans empty fields and normalizes relation-like values", () => {
    const w = mountEditor({
      prefLabel: { en: ["x"] },
      definition: { en: ["English abstract"] },
      type: [],
    })

    const cleaned = w.vm.cleanupItem({
      type: [],
      API: [
        { url: "", type: "http://bartoc.org/api-type/webservice" },
        { url: "https://example.org/api", type: "http://bartoc.org/api-type/jskos" },
      ],
      subject: [
        {
          uri: "subject:1",
          inScheme: [{ uri: "scheme:1", prefLabel: { en: "Scheme" } }],
          notation: ["1"],
          prefLabel: { en: "Subject" },
        },
      ],
      definition: {
        "": ["remove me"],
        en: ["English abstract"],
      },
      versionOf: [
        { uri: "" },
        { uri: "vocabulary:previous", prefLabel: { en: "Previous" } },
      ],
      basedOn: [
        { uri: "vocabulary:base", prefLabel: { en: "Base" } },
      ],
      _private: "hidden",
    })

    expect(cleaned).toEqual({
      type: [conceptSchemeType],
      API: [
        { type: "http://bartoc.org/api-type/jskos", url: "https://example.org/api" },
      ],
      subject: [
        {
          uri: "subject:1",
          inScheme: [{ uri: "scheme:1" }],
          notation: ["1"],
        },
      ],
      definition: {
        en: ["English abstract"],
      },
      versionOf: [
        { uri: "vocabulary:previous" },
      ],
      basedOn: [
        { uri: "vocabulary:base" },
      ],
    })
  })

  it("saves an existing item with cleaned JSON and auth headers", async () => {
    stubFailedSave()

    const w = mountEditor(
      {
        uri: "http://bartoc.org/en/node/123",
        prefLabel: { en: ["Title"] },
        definition: { en: ["English abstract"] },
        type: [conceptSchemeType],
        API: [
          { url: "https://example.org/api", type: "http://bartoc.org/api-type/jskos" },
          { url: "", type: "http://bartoc.org/api-type/webservice" },
        ],
      },
      {
        auth: { token: "token-123" },
      },
    )

    await w.vm.saveItem()
    await flushPromises()

    expect(fetch).toHaveBeenCalledWith(
      "/api/voc",
      expect.objectContaining({
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer token-123",
        },
      }),
    )

    const [, options] = fetch.mock.calls.at(-1)
    expect(JSON.parse(options.body)).toMatchObject({
      uri: "http://bartoc.org/en/node/123",
      prefLabel: { en: ["Title"] },
      definition: { en: ["English abstract"] },
      API: [
        { type: "http://bartoc.org/api-type/jskos", url: "https://example.org/api" },
      ],
    })
    expect(utilsMocks.trimItemIdentifiers).toHaveBeenCalled()
    expect(w.vm.error).toMatchObject({
      status: 500,
      message: "Save failed",
    })

    const errorMessage = w.get(".editor-error-row .cc-message")
    expect(errorMessage.classes()).toContain("cc-message--warning")
    expect(errorMessage.attributes("role")).toBe("alert")
  })

  it("saves an edition without a title", async () => {
    stubFailedSave()
    const w = mountEditor({
      uri: "http://bartoc.org/en/node/294",
      version: "3.0",
      versionOf: [{ uri: "http://bartoc.org/en/node/21133" }],
      type: [conceptSchemeType],
    })

    await w.vm.saveItem()
    await flushPromises()

    const [, options] = fetch.mock.calls.at(-1)
    const body = JSON.parse(options.body)
    expect(body.version).toBe("3.0")
    expect(body).not.toHaveProperty("prefLabel")
    expect(w.vm.item.prefLabel).toEqual({})
  })

})
