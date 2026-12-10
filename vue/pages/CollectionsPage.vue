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
  <div v-else>
    <label for="collection-source">Data source</label>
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
  </div>
</template>

<script setup>
import { ref } from "vue"
import jskos from "jskos-tools"

defineOptions({ name: "CollectionsPage" })

const props = defineProps({
  sources: { type: Array, default: () => [] },
  endpoint: { type: String, default: "" },
})

// Resolve the URL against configured sources during SSR and hydration.
const selectedIndex = ref(props.sources.findIndex(source => sourceUrl(source) === props.endpoint))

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
}
</script>
