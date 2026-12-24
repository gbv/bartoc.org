<template>
  <p>
    Terminology content is not stored in BARTOC but retrieved live from data sources listed in BARTOC.
  </p>
  <p
    v-if="isSourceLoading"
    class="cc-concept-loading"
    role="status">
    <BartocLoadingIndicator size="sm" />
    Loading data source…
  </p>
  <p
    v-if="conceptError"
    class="cc-form-feedback--invalid"
    role="alert">
    {{ conceptError }}
  </p>
  <div
    v-if="displayedSourceOption"
    :class="{ 'cc-concept-browser--details-only': showConceptDetails && !activeSource.concepts.length }">
    <div class="cc-concept-controls">
      <div class="cc-concept-field cc-concept-field--search">
        <div
          v-if="!sourceError && activeSource?.registry.has.suggest"
          class="cc-concept-search-label"
          role="group"
          aria-labelledby="concept-search-label">
          <span id="concept-search-label">Search</span>
          <ItemSelect
            :key="activeSource.sourceOption.index"
            :search="searchConcepts"
            :types="activeSource.types"
            placeholder="Search concepts…"
            @select="selectConcept" />
        </div>
        <template v-else>
          <span class="cc-concept-field-label">Search</span>
          <span class="cc-message--warning">{{ sourceError ? "Terminology search unavailable!" : "Terminology search not supported!" }}</span>
        </template>
      </div>
      <!-- One terminology may provide the same concepts through several APIs. -->
      <div class="cc-concept-field cc-concept-field--source">
        <div v-if="sourceOptions.length > 1">
          <label
            for="concept-api">
            Data source
          </label>
          <select
            id="concept-api"
            class="cc-form-control"
            :value="displayedSourceOption.index"
            :disabled="isSourceLoading"
            @change="changeSource">
            <option
              v-for="option in sourceOptions"
              :key="option.index"
              :value="option.index"
              :disabled="!option.supported"
              :title="option.endpoint.url">
              {{ sourceOptionLabel(option) }}
            </option>
          </select>
        </div>
        <div v-else>
          <span
            class="cc-concept-field-label">
            Data source
          </span>
          <ServiceLink
            :scheme="scheme"
            :endpoint="displayedSourceOption.endpoint" />
        </div>
        <p
          v-if="sourceError"
          class="cc-message--warning"
          role="alert">
          Failed to load vocabulary!&nbsp;
          <button
            type="button"
            class="cc-button cc-button-secondary cc-button-sm"
            :disabled="isSourceLoading"
            @click="retrySource">
            Retry
          </button>
        </p>
      </div>
    </div>
    <!-- Keep the concept tree visible while reading the selected concept. -->
    <div
      v-if="showSourceContent && (activeSource.concepts.length || showConceptDetails)"
      class="cc-concept-workspace"
      :class="{ 'cc-concept-workspace--split': activeSource.concepts.length && showConceptDetails }">
      <section
        v-if="activeSource.concepts.length"
        class="cc-concept-panel">
        <label>Browse concepts</label>
        <ConceptTree
          :key="activeSource.sourceOption.index"
          ref="conceptTree"
          v-model="selectedConcept"
          class="cc-concept-tree"
          :concepts="activeSource.concepts"
          :registry="activeSource.registry"
          :scheme="activeSource.scheme"
          :item-list-options="treeOptions" />
      </section>
      <section
        v-if="showConceptDetails"
        class="cc-concept-panel">
        <label>Selected Concept</label>
        <div class="cc-concept-details">
          <ConceptDetails
            :concept="selectedConcept"
            :scheme="activeSource.scheme"
            :display="displayOptions"
            :registry="activeSource.registry"
            @update:concept="selectConcept" />
        </div>
      </section>
    </div>
  </div>
  <!-- Show registered APIs when none of them can provide vocabulary search. -->
  <div v-else-if="sourcesInitialized && !sourceError && (scheme.API || []).length">
    <div class="cc-concept-controls">
      <div class="cc-concept-field cc-concept-field--search">
        <span class="cc-concept-field-label">Search</span>
        <span>Terminology search not supported</span>
      </div>
      <div class="cc-concept-field cc-concept-field--source">
        <span class="cc-concept-field-label">Data source</span>
        <ul>
          <li
            v-for="endpoint in scheme.API"
            :key="endpoint.url">
            <ServiceLink
              :scheme="scheme"
              :endpoint="endpoint" />
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, shallowRef, watch } from "vue"
import { ConceptTree, ItemSelect } from "jskos-vue"
import jskos from "jskos-tools"
import BartocLoadingIndicator from "./BartocLoadingIndicator.vue"
import ConceptDetails from "./ConceptDetails.vue"
import ServiceLink from "./ServiceLink.vue"
import { apiTypesScheme, registryForScheme, sortConcepts } from "../utils.js"

const props = defineProps({
  scheme: {
    type: Object,
    required: true,
  },
})

const sourceTimeout = 30000

// The last source that loaded the vocabulary successfully.
const activeSource = shallowRef(null)

// ConceptTree component instance.
const conceptTree = ref(null)

// The concept selected in search, the tree, details, or the page URL.
const selectedConcept = ref(null)

// True after the first source check has finished.
const sourcesInitialized = ref(false)

// Hide old content while a source is being checked.
const isSourceLoading = ref(false)

// The source requested by the user, even if it could not be loaded.
const selectedSourceOption = shallowRef(null)

// A source error means that the selected API cannot load this vocabulary.
const sourceError = ref(false)

// A concept error means that the API works but cannot return the requested concept.
const conceptError = ref("")

// Readable labels for the API type URIs stored in the terminology record.
const apiTypeLabels = ref({})

// Display options defined by the terminology.
const displayOptions = computed(() => props.scheme.DISPLAY || {})

// Show the source chosen by the user, including one that failed to load.
const displayedSourceOption = computed(() => (
  selectedSourceOption.value || activeSource.value?.sourceOption
))

// Do not show content from the previous source while another source fails or loads.
const showSourceContent = computed(() => (
  Boolean(activeSource.value) && !isSourceLoading.value && !sourceError.value
))
const showConceptDetails = computed(() => (
  showSourceContent.value && selectedConcept.value?.uri && !conceptError.value
))

// Keep unsupported endpoints visible so users can see every registered source.
const sourceOptions = computed(() => (props.scheme.API || [])
  .map((endpoint, index) => ({
    endpoint,
    index,
    label: endpointLabel(endpoint, index),
    supported: Boolean(registryForScheme(schemeForEndpoint(props.scheme.uri, endpoint))),
  }))
  // List usable sources first while keeping the registered order in each group.
  .sort((first, second) => Number(second.supported) - Number(first.supported)))

// Disable drag and drop in both the tree and its items.
// Show concept notations unless the terminology asks to hide them.
const treeOptions = computed(() => ({
  draggable: false,
  itemNameOptions: {
    draggable: false,
    showNotation: !displayOptions.value.hideNotation,
  },
}))

// ItemSelect only receives search, so it does not add another concept tree.
async function searchConcepts(search, types = []) {
  const [query, labels = [], descriptions = [], uris = []] = await activeSource.value.registry.suggest({
    search,
    types,
    scheme: activeSource.value.scheme,
  })

  // Keep all OpenSearch Suggest columns aligned when an API omits descriptions.
  return [
    query,
    labels,
    labels.map((_, index) => descriptions[index] || ""),
    uris,
  ]
}

// Remove the protocol and trailing slash to make source names easier to scan.
function endpointLabel(endpoint, index) {
  return endpoint.url?.replace(/^https?:\/\//, "").replace(/\/$/, "")
    || endpoint.type
    || `API ${index + 1}`
}

// Combine the endpoint address with its registered API type and support status.
function sourceOptionLabel(sourceOption) {
  const apiType = apiTypeLabels.value[sourceOption.endpoint.type]
  const type = apiType ? ` (${apiType})` : ""

  return `${sourceOption.label}${type}`
}

// API entries contain type URIs. Resolve their readable labels from BARTOC.
async function loadApiTypeLabels() {
  const registry = registryForScheme(apiTypesScheme)
  const types = [...new Set(
    (props.scheme.API || []).map(endpoint => endpoint.type).filter(Boolean),
  )]

  if (!registry || !types.length) {
    return
  }

  const concepts = await registry.getConcepts({
    concepts: types.map(uri => ({ uri })),
  }).catch(() => [])

  apiTypeLabels.value = Object.fromEntries(
    concepts.map(concept => [concept.uri, jskos.prefLabel(concept)]),
  )
}

// A concept can be selected outside the tree, for example from search results,
// the details panel, or the page URL.
// Update the selection first, then open the concept and its hierarchy in ConceptTree.
async function selectConcept(concept) {
  selectedConcept.value = concept

  if (concept?.uri) {
    await nextTick()
    await conceptTree.value?.navigateToUri(concept)
  }
}

// Load a concept from the active source before showing its details.
async function selectConceptFromSource(uri) {
  const reference = { uri, inScheme: [activeSource.value.scheme] }
  const concepts = await activeSource.value.registry
    .getConcepts({ concepts: [reference] })
    .catch(() => null)

  if (!concepts?.[0]) {
    selectedConcept.value = null
    conceptError.value = `The concept ${uri} was not found in the selected data source.`
    return
  }

  conceptError.value = ""
  await selectConcept(concepts[0])
}

// Allow the parent page to clear the selection when leaving the Content tab.
defineExpose({ selectConcept })

// Give cocoda-sdk one API entry so it cannot select a different endpoint.
// Remove a cached registry because it may belong to another endpoint.
function schemeForEndpoint(uri, endpoint) {
  const scheme = { ...props.scheme, uri, API: [endpoint] }
  delete scheme._registry
  return scheme
}

// A service may know the scheme by its main URI or by an identifier.
// Try each URI until the selected endpoint accepts one.
async function resolveSource(sourceOption) {
  const possibleUris = [props.scheme.uri, ...(props.scheme.identifier || [])]

  for (const uri of possibleUris) {
    const scheme = schemeForEndpoint(uri, sourceOption.endpoint)
    const registry = registryForScheme(scheme)

    if (!registry) {
      continue
    }

    // Initialize the provider before checking which API features are available.
    try {
      await registry.init()
    } catch {
      continue
    }

    if (!registry.has.suggest && !registry.has.top) {
      continue
    }

    // Search-only APIs do not provide top concepts for a tree.
    // Basic concept data is enough here; details are loaded after selection.
    const concepts = registry.has.top
      ? await registry.getTop({ scheme, params: { properties: "" } }).catch(() => null)
      : []

    // A failed URI may be known by another identifier.
    if (!concepts) {
      continue
    }

    // Some providers need their local vocabulary ID for later requests.
    scheme.VOCID = registry._jskos?.schemes?.[0]?.VOCID
    sortConcepts(concepts, props.scheme)

    return {
      sourceOption,
      registry,
      scheme,
      types: [],
      // A new array makes ConceptTree reset its top concepts.
      concepts: [...concepts],
    }
  }

  return null
}

// Stop waiting without cancelling the request still handled by cocoda-sdk.
function withSourceTimeout(promise) {
  let timeout
  const expired = new Promise((_, reject) => {
    timeout = setTimeout(reject, sourceTimeout)
  })

  return Promise.race([promise, expired])
    .finally(() => clearTimeout(timeout))
}

// Type filters are optional and must not delay normal searching.
async function loadSourceTypes(source) {
  const { registry, scheme, sourceOption } = source
  if (!registry.has.suggest || !registry.has.types) {
    return
  }
  try {
    const types = await registry.getTypes({ scheme })
    if (Array.isArray(types) && activeSource.value === source && selectedSourceOption.value === sourceOption) {
      activeSource.value = { ...source, types }
    }
  } catch {
    // Keep search available without type filters.
  }
}

// Find the source before replacing the current browser data.
async function activateSource(sourceOption) {
  isSourceLoading.value = true
  sourceError.value = false
  conceptError.value = ""

  try {
    const resolvedSource = await withSourceTimeout(resolveSource(sourceOption)).catch(() => null)

    if (!resolvedSource) {
      return null
    }

    const selectedUri = selectedConcept.value?.uri
    activeSource.value = resolvedSource
    selectedSourceOption.value = sourceOption
    loadSourceTypes(resolvedSource)

    if (selectedUri) {
      // Reload details because another source may return different data.
      await selectConceptFromSource(selectedUri)
    }

    return resolvedSource
  } finally {
    isSourceLoading.value = false
  }
}

// Select one source and keep the choice in the URL even when loading fails.
async function selectSource(sourceOption) {
  selectedSourceOption.value = sourceOption
  updateSourceUrl(sourceOption)

  if (!await activateSource(sourceOption)) {
    selectedSourceOption.value = sourceOption
    sourceError.value = true
    return false
  }

  return true
}

// Read the selected option from the data source dropdown.
async function changeSource(event) {
  const sourceOption = sourceOptions.value.find(
    ({ index }) => index === Number(event.target.value),
  )

  if (!sourceOption) {
    return
  }

  await selectSource(sourceOption)
}

// Retry the source that is still selected in the dropdown.
async function retrySource() {
  if (selectedSourceOption.value) {
    await selectSource(selectedSourceOption.value)
  }
}

// Store the endpoint URL so a shared link can open the same data source.
function updateSourceUrl(sourceOption) {
  const url = new URL(window.location.href)
  url.searchParams.set("endpoint", sourceOption.endpoint.url)
  window.history.replaceState({}, "", url)
}

// Keep the selected concept in the URL without adding browser history entries.
function updateConceptUrl(concept) {
  const url = new URL(window.location.href)

  if (concept?.uri) {
    url.searchParams.set("uri", concept.uri)
    if (sourceOptions.value.length > 1) {
      url.searchParams.set("endpoint", activeSource.value.sourceOption.endpoint.url)
    }
  } else {
    url.searchParams.delete("uri")
  }

  window.history.replaceState({}, "", url)
}

watch(selectedConcept, concept => {
  if (concept?.uri) {
    conceptError.value = ""
  }
  updateConceptUrl(concept)
})

async function initializeBrowser() {
  loadApiTypeLabels()

  // Read the selected concept and data source from the URL.
  const urlParams = new URLSearchParams(window.location.search)
  const selectedUri = urlParams.get("uri")
  const requestedSource = urlParams.get("endpoint")
  const requestedOption = sourceOptions.value.find(
    option => option.endpoint.url === requestedSource,
  )
  const supportedOptions = sourceOptions.value.filter(option => option.supported)
  const sourceCandidates = requestedOption?.supported
    ? [requestedOption, ...supportedOptions.filter(option => option !== requestedOption)]
    : supportedOptions

  try {
    // Try the requested endpoint first, then fall back to other working sources.
    for (const sourceOption of sourceCandidates) {
      if (await activateSource(sourceOption)) {
        if (selectedUri) {
          await selectConceptFromSource(selectedUri)
        }
        if (requestedSource && sourceOption.endpoint.url !== requestedSource) {
          updateSourceUrl(sourceOption)
        }
        break
      }
    }

    // A supported API may still be unavailable or not contain this vocabulary.
    if (!activeSource.value && sourceCandidates.length) {
      selectedSourceOption.value = sourceCandidates[0]
      sourceError.value = true
    }
  } finally {
    // Do not show the API fallback while the first source is still loading.
    sourcesInitialized.value = true
  }
}

onMounted(initializeBrowser)
</script>

<style scoped>
.cc-concept-field {
  max-width: 30rem;
  margin-bottom: var(--cc-space-md);
}
.cc-concept-controls {
  display: flex;
  justify-content: space-between;
  gap: var(--cc-space-md);
}
.cc-concept-field--search {
  flex: 0 1 50%;
  max-width: 50%;
}
.cc-concept-field--source {
  flex: 0 1 22rem;
}
.cc-concept-field--source > label,
.cc-concept-field-label,
.cc-concept-search-label > span {
  display: block;
  margin-bottom: var(--cc-space-xs);
  font-weight: var(--cc-font-weight-bold);
}
.cc-concept-search-label {
  display: block;
}
.cc-concept-field--search :deep(.jskos-vue-itemSuggest) {
  height: auto;
}
.cc-concept-field--search :deep(.jskos-vue-itemSuggest-results) {
  position: static;
}
.cc-concept-field--search :deep(.jskos-vue-itemSuggest-typeOptions) {
  position: static;
}
.cc-concept-field--search :deep(.jskos-vue-itemSuggest-inputRow) {
  align-items: flex-start;
}
.cc-concept-field--search :deep(.jskos-vue-itemSuggest-inputRow > input) {
  box-sizing: border-box;
  min-height: 2.375rem;
  padding: .375rem .75rem;
  border: 1px solid var(--cc-border-color-control);
  border-radius: var(--cc-radius-sm);
  font-size: var(--cc-font-size-base);
  line-height: 1.5;
}
.cc-concept-help {
  display: block;
  margin-top: var(--cc-space-xs);
}
.cc-concept-loading {
  display: flex;
  align-items: center;
  gap: var(--cc-space-xs);
}
.cc-concept-source-name {
  display: block;
}
.cc-concept-workspace--split {
  display: flex;
}
.cc-concept-panel {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  min-width: 0;
}
@media (min-width: 40rem) {
  .cc-concept-browser--details-only {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: auto 1fr;
    align-items: start;
    column-gap: var(--cc-space-md);
  }
  .cc-concept-browser--details-only > .cc-concept-controls {
    display: contents;
  }
  .cc-concept-browser--details-only .cc-concept-field--search {
    grid-row: 1 / 3;
    max-width: none;
  }
  .cc-concept-browser--details-only .cc-concept-field--source {
    justify-self: end;
    width: min(100%, 22rem);
  }
  .cc-concept-browser--details-only > .cc-concept-workspace {
    grid-column: 2;
    min-width: 0;
  }
}
.cc-concept-tree {
  flex: 1 1 auto;
  max-height: 32rem;
  overflow-y: auto;
}
.cc-concept-details {
  flex: 1 1 auto;
  padding: var(--cc-space-sm);
}
.cc-concept-tree,
.cc-concept-details {
  border: 1px solid var(--cc-border-color-strong);
  background: var(--cc-color-surface);
}
.cc-concept-workspace--split .cc-concept-panel + .cc-concept-panel .cc-concept-details {
  border-left: 0;
}
</style>
