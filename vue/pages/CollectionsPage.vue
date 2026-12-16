<template>
  <h1 v-if="!uri">
    Terminology Collections
  </h1>
  <p v-if="!uri">
    BARTOC can access lists of terminologies from selected
    <a href="/registries">terminology registries</a> and from the following sources.
    Some of them allow to curate your own collection.
  </p>
  <p v-if="uri">
    <a :href="collectionsUrl">Back to collections</a>
  </p>
  <p v-if="!sources.length">
    <em>No collection sources have been configured!</em>
  </p>
  <template v-else-if="uri">
    <p
      v-if="selectedIndex < 0"
      role="alert">
      Select a configured data source to view this collection.
    </p>
    <ItemPage
      v-else-if="selectedCollection"
      :item="selectedCollection"
      :title="jskos.prefLabel(selectedCollection, { language: 'en', fallbackToUri: false }) || selectedCollection.notation?.[0] || selectedCollection.uri"
      external-collection />
    <p
      v-else-if="collections !== null"
      role="status">
      Collection not found in the selected source.
    </p>
  </template>
  <CollectionList
    v-else
    :collections="collections"
    :endpoint="sourceUrl(sources[selectedIndex]) || ''">
    <template #source>
      <label
        for="collection-source"
        class="cc-visually-hidden">Data source</label>
      <select
        id="collection-source"
        v-model="selectedIndex"
        class="cc-form-control"
        @change="changeSource">
        <option :value="-1">
          Select a source
        </option>
        <option
          v-for="(source, index) in sources"
          :key="index"
          :value="index"
          :title="sourceUrl(source)">
          {{ jskos.prefLabel(source, { fallbackToUri: false }) || sourceUrl(source) }}
        </option>
      </select>
    </template>
  </CollectionList>
  <p
    v-if="loading"
    class="collections-loading"
    role="status">
    <BartocLoadingIndicator />
    Loading collections…
  </p>
  <p
    v-else-if="error"
    class="cc-form-feedback--invalid"
    role="alert">
    {{ error }}
  </p>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { cdk, addAllProviders } from "cocoda-sdk"
import jskos from "jskos-tools"
import BartocLoadingIndicator from "../components/BartocLoadingIndicator.vue"
import CollectionList from "../components/CollectionList.vue"
import ItemPage from "./ItemPage.vue"

addAllProviders()

defineOptions({ name: "CollectionsPage" })

const props = defineProps({
  sources: { type: Array, default: () => [] },
  endpoint: { type: String, default: "" },
  uri: { type: String, default: "" },
})

// Resolve the URL against configured sources during SSR and hydration.
const selectedIndex = ref(props.sources.findIndex(source => sourceUrl(source) === props.endpoint))
const collections = ref(null)
const loading = ref(false)
const error = ref("")
let requestId = 0

// Only display a record whose URI exactly matches the requested collection.
const selectedCollection = computed(() => collections.value?.find(collection => collection.uri === props.uri))
const collectionsUrl = computed(() => {
  const endpoint = sourceUrl(props.sources[selectedIndex.value])
  return endpoint ? `/collections?${new URLSearchParams({ endpoint })}` : "/collections"
})

// External requests start only after hydration. Ignore results after unmounting.
onMounted(loadCollections)
onBeforeUnmount(() => requestId++)

async function loadCollections() {
  const request = ++requestId
  collections.value = null
  error.value = ""
  loading.value = false
  const source = props.sources[selectedIndex.value]
  if (!source) {
    return
  }

  loading.value = true
  try {
    if (!source.api || !source.endpoint) {
      throw new Error("This source does not support loading collections.")
    }
    const provider = cdk.initializeRegistry(source)
    await provider.init()
    if (request !== requestId) {
      return
    }
    if (!provider.has.registries || (props.uri && typeof provider.getRegistry !== "function")) {
      throw new Error("This source does not support loading collections.")
    }
    // Keep the same result shape for list and single-record requests.
    const result = props.uri
      ? [await provider.getRegistry({ registry: { id: props.uri } })].filter(Boolean)
      : await provider.getRegistries()
    if (!Array.isArray(result)) {
      throw new Error("The source returned invalid collection data.")
    }
    // A previous source can finish after the currently selected source.
    if (request === requestId) {
      collections.value = result
    }
  } catch (e) {
    if (request === requestId) {
      if (props.uri && e.response?.status === 404) {
        collections.value = []
      } else {
        error.value = `Could not load collections. ${e.message}`
      }
    }
  } finally {
    if (request === requestId) {
      loading.value = false
    }
  }
}

// Services and distributions identify their source through different properties.
function sourceUrl(source) {
  return source?.endpoint || source?.accessURL || source?.download
}

// Share the selected source using the same URL convention as the concept browser.
function changeSource() {
  const url = new URL(window.location.href)
  const endpoint = sourceUrl(props.sources[selectedIndex.value])
  if (endpoint) {
    url.searchParams.set("endpoint", endpoint)
  } else {
    url.searchParams.delete("endpoint")
  }
  window.history.replaceState(null, "", url)
  loadCollections()
}
</script>

<style scoped>
.collections-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--cc-space-sm);
  margin-block: var(--cc-space-xl);
  color: var(--cc-color-muted);
}
</style>
