<template>
  <p style="border-top: 1px solid var(--cc-border-color)">
    Basic information about the vocabulary:
  </p>
  <form-row
    v-if="item.uri"
    :label="'URI'">
    <a :href="item.uri">{{ item.uri }}</a>
  </form-row>
  <form-row
    id="field-pref-label"
    field="title"
    :label="'Title'">
    <InheritableTitleEditor
      ref="inheritableTitleEditor"
      v-model="item.prefLabel"
      v-model:alt-label="item.altLabel"
      :source="versionMainSource"
      :version="item.version" />
  </form-row>
  <form-row
    field="abbreviation"
    label="Abbreviation">
    <AbbreviationEditor
      ref="abbreviationEditor"
      v-model="item.notation"
      :source="versionMainSource" />
  </form-row>
  <form-row
    field="identifier"
    label="Identifier">
    <list-editor v-model="item.identifier" />
  </form-row>
  <form-row
    id="field-definition"
    field="definition"
    label="Abstracts">
    <InheritableAbstractsEditor
      ref="inheritableAbstractsEditor"
      v-model="item.definition"
      :source="versionMainSource"
      :require-english="requireEnglish" />
    <div
      v-if="!requireEnglish"
      class="editor-help-text">
      An English abstract is optional because this terminology is an edition of another BARTOC terminology.
    </div>
  </form-row>
  <!-- Media values are objects, so they need their own editor. -->
  <form-row
    id="field-media"
    field="media"
    :label="'Media'">
    <media-editor v-model="item.media" />
  </form-row>
  <form-row
    id="field-languages"
    field="languages"
    :label="'Languages'">
    <InheritableLanguagesEditor
      ref="inheritableLanguagesEditor"
      v-model="item.languages"
      :source="versionMainSource" />
  </form-row>
  <form-row
    id="field-extent"
    field="size"
    :label="'Size'">
    <input
      v-model="item.extent"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    id="field-type"
    field="kosTypes"
    :label="'KOS Types'">
    <InheritableKosTypesEditor
      ref="inheritableKosTypesEditor"
      v-model="selectedKosTypes"
      :source="versionMainSource"
      :provider="kosTypeProvider" />
  </form-row>
  <form-row
    id="field-subject"
    field="subjects"
    :label="'Subjects'">
    <InheritableSubjectsEditor
      ref="inheritableSubjectsEditor"
      v-model="item.subject"
      :source="versionMainSource" />
  </form-row>
  <form-row
    field="version"
    :label="'Version'">
    <input
      v-model.trim="item.version"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    v-if="showVersionOfEditor"
    id="field-version-of"
    field="versionOf"
    :label="'Edition of'">
    <terminology-relation-editor
      v-model="item.versionOf"
      :multiple="false"
      placeholder="Select another terminology from BARTOC" />
  </form-row>
  <form-row
    id="field-based-on"
    field="basedOn"
    :label="'Based on'">
    <terminology-relation-editor
      v-model="item.basedOn"
      :multiple="true"
      placeholder="Select another terminology from BARTOC" />
  </form-row>
  <form-row
    id="field-replaced-by"
    field="replacedBy"
    :label="'Replaced by'">
    <terminology-relation-editor
      v-model="item.replacedBy"
      :multiple="true"
      placeholder="Select another terminology from BARTOC" />
  </form-row>

  <hr>
  <p>How the vocabulary is made available:</p>
  <form-row
    :label="'Created'"
    field="created">
    <input
      v-model="item.startDate"
      type="text"
      class="cc-form-control"
      maxlength="4">
  </form-row>
  <form-row
    id="field-license"
    field="license"
    :label="'License'">
    <jskos-item-picker
      v-model="item.license"
      :provider="licenseProvider"
      placeholder="Search licenses…" />
  </form-row>
  <form-row
    id="field-url"
    field="url"
    :label="'URL'">
    <input
      v-model="item.url"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    field="additionalLinks"
    :label="'Additional links'">
    <list-editor
      :model-value="item.subjectOf.map((s) => s.url)"
      @update:modelValue="item.subjectOf = $event.map((url) => ({ url }))" />
  </form-row>
  <form-row
    id="field-distributions"
    field="distributions"
    label="Distributions">
    <DistributionsEditor
      v-model="item.distributions"
      :format-provider="formatProvider"
      :format-item-name-options="formatItemNameOptions" />
  </form-row>
  <form-row
    id="field-api"
    field="api"
    :label="'Vocabulary services'">
    <endpoints-editor v-model="item.API" />
  </form-row>
  <form-row
    field="issueTracker"
    :label="'Issue tracker'">
    <list-editor
      :model-value="item.issueTracker.map((tracker) => tracker.uri)"
      @update:modelValue="item.issueTracker = $event.map((uri) => ({ uri }))" />
  </form-row>
  <form-row
    id="field-format"
    field="formats"
    :label="'Formats'">
    <jskos-item-picker
      v-model="item.FORMAT"
      :provider="formatProvider"
      :item-name-options="formatItemNameOptions"
      placeholder="Search format types…" />
  </form-row>
  <form-row
    field="access"
    :label="'Access'">
    <set-select
      v-model="item.ACCESS"
      :options="access" />
  </form-row>
  <form-row
    id="field-publisher"
    field="publisher"
    :label="'Publisher'">
    <publisher-editor v-model="item.publisher" />
  </form-row>
  <form-row
    field="address"
    :label="'Address'">
    <address-editor v-model="item.ADDRESS" />
  </form-row>
  <form-row
    field="contact"
    label="Contact">
    <input
      v-model="item.CONTACT"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    field="listedIn"
    label="Listed In">
    <jskos-item-picker
      v-model="item.partOf"
      :provider="registryProvider"
      placeholder="Search registries…"
      :show-tree="false" />
  </form-row>
  <form-row
    field="displayOptions"
    label="Display options">
    <div class="editor-display-option">
      <input
        id="hideNotation"
        v-model="item.DISPLAY.hideNotation"
        type="checkbox">
      <div>
        <label for="hideNotation">hide notation</label>
        it is only used as internal identifier
      </div>
    </div>
    <div class="editor-display-option">
      <input
        id="numericalNotation"
        v-model="item.DISPLAY.numericalNotation"
        type="checkbox">
      <div>
        <label for="numericalNotation">numerical notation</label>
      </div>
    </div>
  </form-row>
  <hr>
  <p>Relevant only if concept notations are mapped to concept URIs:</p>
  <form-row
    field="namespace"
    :label="'namespace'">
    <input
      v-model="item.namespace"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    id="field-notation-pattern"
    field="notationPattern"
    :label="'notation pattern'">
    <input
      v-model="item.notationPattern"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    field="uriPattern"
    :label="'URI pattern'">
    <input
      v-model="item.uriPattern"
      type="text"
      class="cc-form-control">
  </form-row>
  <form-row
    id="field-notation-examples"
    field="exampleNotations"
    :label="'example notations'">
    <InheritableNotationExamplesEditor
      ref="inheritableNotationExamplesEditor"
      v-model="item.notationExamples"
      :source="versionMainSource" />
    Please use comma to separate multiple notations.
  </form-row>
  <hr>
  <p>
    By saving you agree to publish the vocabulary metadata as public domain. All
    metadata is editable by the community of
    <a href="/contact">the BARTOC.org editors</a>.
  </p>
  <div class="editor-actions-row">
    <div class="action-group">
      <button
        v-if="auth"
        class="cc-button cc-button-primary"
        @click="saveItem">
        save
      </button>
      <button
        v-else
        class="cc-button cc-button-danger"
        @click="saveItem">
        authentification required!
      </button>
      <button
        class="cc-button cc-button-secondary"
        onclick="location.reload()">
        reset
      </button>
    </div>
    <div class="action-group">
      <input
        id="showJSKOS"
        v-model="showJSKOS"
        type="checkbox"><label
          for="showJSKOS">show JSKOS record</label>
    </div>
  </div>
  <div
    v-if="error"
    class="editor-error-row">
    <div
      class="cc-message cc-message--warning"
      role="alert">
      <p>error {{ error.status }}: {{ error.message }}</p>
      <p
        v-if="error.html"
        v-html="error.html" />
    </div>
  </div>
  <pre v-show="showJSKOS">{{ jskosPreview }}</pre>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref, toRaw } from "vue"
import {
  loadConcepts,
  fetchJson,
  trimItemIdentifiers,
  createConceptApiProvider,
  createRegistryProvider,
} from "../utils.js"
import {
  cleanupItem,
  CONCEPT_SCHEME_TYPE,
  conceptPickerModel,
  itemError as validateItem,
  normalizeEditableItem,
  hasValidVersionOf,
  kosTypeUris,
} from "../utils/itemEditor.js"
import { saveVocabularyItem } from "../utils/itemEditorSave.js"

import FormRow from "./FormRow.vue"
import InheritableAbstractsEditor from "./InheritableAbstractsEditor.vue"
import InheritableKosTypesEditor from "./InheritableKosTypesEditor.vue"
import InheritableLanguagesEditor from "./InheritableLanguagesEditor.vue"
import InheritableNotationExamplesEditor from "./InheritableNotationExamplesEditor.vue"
import InheritableSubjectsEditor from "./InheritableSubjectsEditor.vue"
import InheritableTitleEditor from "./InheritableTitleEditor.vue"
import ListEditor from "./ListEditor.vue"
import MediaEditor from "./MediaEditor.vue"
import AddressEditor from "./AddressEditor.vue"
import EndpointsEditor from "./EndpointsEditor.vue"
import JskosItemPicker from "./JskosItemPicker.vue"
import PublisherEditor from "./PublisherEditor.vue"
import SetSelect from "./SetSelect.vue"
import TerminologyRelationEditor from "./TerminologyRelationEditor.vue"
import AbbreviationEditor from "./AbbreviationEditor.vue"
import DistributionsEditor from "./DistributionsEditor.vue"

const props = defineProps({
  user: {
    type: Object,
    default: () => undefined,
  },
  auth: {
    type: Object,
    default: () => undefined,
  },
  current: {
    type: Object,
    default: () => ({}),
  },
  versionMain: {
    type: Object,
    default: null,
  },
  hasIncomingVersions: {
    type: Boolean,
    default: false,
  },
})

// Edit a deep copy so normalization and form changes do not mutate props.current.
const item = reactive(normalizeEditableItem(structuredClone(toRaw(props.current))))
const licenses = ref([])
const formats = ref([])
const access = ref([])
const registries = ref([])
const error = ref(null)
const showJSKOS = ref(false)
const inheritableTitleEditor = ref(null)
const abbreviationEditor = ref(null)
const inheritableAbstractsEditor = ref(null)
const inheritableKosTypesEditor = ref(null)
const inheritableLanguagesEditor = ref(null)
const inheritableNotationExamplesEditor = ref(null)
const inheritableSubjectsEditor = ref(null)
const formatScheme = reactive({
  uri: "http://bartoc.org/en/node/20000",
})
const formatItemNameOptions = computed(() => ({
  showNotation: !formatScheme.DISPLAY?.hideNotation,
}))

// Fetch the vocabulary metadata once for both format pickers.
fetchJson(`/api/voc?${new URLSearchParams({ uri: formatScheme.uri })}`).then(records => {
  if (Array.isArray(records)) {
    formatScheme.DISPLAY = records.find(record => record?.uri === formatScheme.uri)?.DISPLAY
  }
})

const registriesLoaded = loadConcepts("/registries?format=jskos").then((set) => {
  registries.value = Array.isArray(set) ? set : Object.values(set || {})
  return registries.value
})

const formatProvider = createConceptApiProvider({
  schemeUri: "http://bartoc.org/en/node/20000",
  topUrl: "/api/voc/top",
  conceptsUrl: "/api/concepts",
  suggestUrl: "/api/concepts/suggest",
  narrowerUrl: "/api/concepts/narrower",
  toModel: conceptPickerModel,
  hideNotation: () => Boolean(formatScheme.DISPLAY?.hideNotation),
})

const kosTypeProvider = createConceptApiProvider({
  schemeUri: "http://w3id.org/nkos/nkostype",
  topUrl: "/api/voc/top",
  conceptsUrl: "/api/concepts",
  suggestUrl: "/api/concepts/suggest",
  narrowerUrl: "/api/concepts/narrower",
  toModel: conceptPickerModel,
})

const licenseProvider = createConceptApiProvider({
  schemeUri: "http://uri.gbv.de/terminology/license/",
  topUrl: "https://api.dante.gbv.de/voc/top",
  conceptsUrl: "https://api.dante.gbv.de/data",
  suggestUrl: "https://api.dante.gbv.de/suggest",
  narrowerUrl: "https://api.dante.gbv.de/narrower",
  toModel: conceptPickerModel,
})

const registryProvider = createRegistryProvider(() => registriesLoaded, {
  toModel: conceptPickerModel,
})

const selectedKosTypes = computed({
  get: () => kosTypeUris(item).map(uri => ({ uri })),
  set: value => {
    item.type = [CONCEPT_SCHEME_TYPE, ...value.map(({ uri }) => uri)]
  },
})

const showVersionOfEditor = computed(() =>
  !props.hasIncomingVersions || item.versionOf.length > 0,
)

const requireEnglish = computed(() => !hasValidVersionOf(item))

// Use the loaded main record only if it matches the current versionOf.
// This prevents showing values from an old main record after a change.
const versionMainSource = computed(() => {
  if (!hasValidVersionOf(item) || !props.versionMain?.uri) {
    return null
  }

  const targetUri = item.versionOf[0].uri.trim()
  return targetUri === props.versionMain.uri ? props.versionMain : null
})

const jskosPreview = computed(() => {
  // Clone to avoid mutating the live form state.
  const clone = JSON.parse(JSON.stringify(item))
  const cleaned = cleanupItem(clone)
  trimItemIdentifiers(cleaned)
  return JSON.stringify(cleaned, null, 2)
})

// EditPage mounts the editor after hydration, when the browser's normal
// fragment scroll has already run. Repeat it once the target row exists.
onMounted(async () => {
  await nextTick()

  const targetId = window.location.hash.slice(1)
  if (!targetId.startsWith("field-")) {
    return
  }

  const target = document.getElementById(targetId)
  if (!target) {
    return
  }

  target.scrollIntoView?.({ block: "center" })

  // Focus ordinary controls when available. Complex editors still receive
  // the scroll and highlight without requiring changes to their components.
  const control = target.querySelector(
    "input:not([type='hidden']):not([disabled]), textarea:not([disabled]), select:not([disabled])",
  )
  control?.focus({ preventScroll: true })
})

loadConcepts(
  "https://api.dante.gbv.de/voc/top",
  "http://uri.gbv.de/terminology/license/",
).then((set) => {
  licenses.value = set
})

loadConcepts("/api/voc/top", "http://bartoc.org/en/node/20000").then((set) => {
  formats.value = set
})

loadConcepts("/api/voc/top", "http://bartoc.org/en/node/20001").then((set) => {
  access.value = set
})

function itemError() {
  const validationError = validateItem(item)
  if (validationError) {
    return validationError
  }

  return inheritableTitleEditor.value?.validationError()
    || abbreviationEditor.value?.validationError()
    || inheritableAbstractsEditor.value?.validationError()
    || inheritableKosTypesEditor.value?.validationError()
    || inheritableLanguagesEditor.value?.validationError()
    || inheritableSubjectsEditor.value?.validationError()
    || inheritableNotationExamplesEditor.value?.validationError()
}

async function saveItem() {
  error.value = itemError()
  if (error.value) {
    return
  }

  const result = await saveVocabularyItem({
    item,
    auth: props.auth,
    trimItemIdentifiers,
  })

  if (result.ok) {
    window.location.href = `/en/node/${result.item.uri.split("/").pop()}`
  } else {
    error.value = result.error
  }
}

defineExpose({
  item,
  licenses,
  formats,
  access,
  registries,
  error,
  showJSKOS,
  formatScheme,
  formatProvider,
  kosTypeProvider,
  licenseProvider,
  registryProvider,
  selectedKosTypes,
  showVersionOfEditor,
  jskosPreview,
  itemError,
  saveItem,
  cleanupItem,
})
</script>

<style scoped>
.editor-help-text {
  display: block;
  margin-top: var(--cc-space-xs);
  color: var(--cc-color-muted);
}

[id^="field-"] {
  scroll-margin-block-start: var(--cc-space-lg);
}

[id^="field-"]:target {
  background-color: var(--cc-color-accent);
}

.editor-display-option {
  display: flex;
  align-items: baseline;
  gap: var(--cc-space-xs);
}

.editor-actions-row {
  display: flex;
  flex-direction: column;
  flex-wrap: wrap;
  gap: var(--cc-space-sm);
  margin-bottom: var(--cc-space-md);
}

.editor-error-row {
  margin-bottom: var(--cc-space-md);
}

@media (min-width: 36rem) {
  .editor-actions-row {
    flex-direction: row;
  }

  .editor-actions-row > * {
    flex: 1 1 0;
  }

  .editor-actions-row,
  .editor-error-row {
    margin-inline: calc(100% / 6);
  }
}
</style>
