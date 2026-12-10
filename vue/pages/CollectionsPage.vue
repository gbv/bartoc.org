<template>
  <h1>Terminology Collections</h1>
  <p>
    BARTOC can access lists of terminologies from selected
    <a href="/registries">terminology registries</a> and from the following sources.
    Some of them allow to curate your own collection.
  </p>
  <p v-if="!sources.length">
    <em>No collection sources have been configured!</em>
  </p>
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
    <!-- Override jskos-vue's inline sizes with the BARTOC tokens. -->
    <LoadingIndicator
      class="collections-loading-indicator"
      style="width: var(--cc-space-xxl); height: var(--cc-space-xxl); border-width: var(--cc-space-xs)"
      aria-hidden="true" />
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
import { onBeforeUnmount, onMounted, ref } from "vue"
import { cdk, addAllProviders } from "cocoda-sdk"
import { LoadingIndicator } from "jskos-vue"
import jskos from "jskos-tools"
import CollectionList from "../components/CollectionList.vue"
import { applyTs4NfdiWorkaround } from "../utils/collectionProvider.js"

addAllProviders()

defineOptions({ name: "CollectionsPage" })

const props = defineProps({
  sources: { type: Array, default: () => [] },
  endpoint: { type: String, default: "" },
})

// Resolve the URL against configured sources during SSR and hydration.
const selectedIndex = ref(props.sources.findIndex(source => sourceUrl(source) === props.endpoint))
const collections = ref(null)
const loading = ref(false)
const error = ref("")
let requestId = 0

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
    applyTs4NfdiWorkaround(provider, source)
    await provider.init()
    if (request !== requestId) {
      return
    }
    if (!provider.has.registries) {
      throw new Error("This source does not support loading collections.")
    }
    const result = await provider.getRegistries()
    if (!Array.isArray(result)) {
      throw new Error("The source returned invalid collection data.")
    }
    // A previous source can finish after the currently selected source.
    if (request === requestId) {
      collections.value = result
    }
  } catch (e) {
    if (request === requestId) {
      error.value = `Could not load collections. ${e.message}`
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

.collections-loading-indicator {
  --jskos-vue-loadingIndicator-primary-color: var(--cc-border-color-control);
  --jskos-vue-loadingIndicator-secondary-color: var(--cc-color-primary);
  animation-duration: 1s;
}
</style>
