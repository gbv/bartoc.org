<template>
  <a
    v-if="href"
    :href="href">{{ serviceEndpoint }}</a>
  <span v-else>{{ serviceEndpoint }}</span>
  (<item-name :item="apiType" />)
  <a
    v-if="cocoda"
    class="cc-button cc-button-primary cc-button-sm service-link-cocoda"
    :href="cocoda">Cocoda Mapping Tool</a>
</template>

<script setup>
import { onMounted, ref, watch, computed } from "vue"
import { safeHref } from "../../src/uri.js"
import ItemName from "./ItemName.vue"
import { apiTypesScheme, registryForScheme } from "../utils.js"

let registry

const props = defineProps({
  endpoint: {
    type: Object,
    required: true,
  },
  scheme: {
    type: Object,
    required: true,
  },
})

// handle both JSKOS service and deprecated API
const serviceEndpoint = computed(() => props.endpoint?.endpoint || props.endpoint?.url)
const href = computed(() => safeHref(serviceEndpoint.value))
const serviceApi = computed(() => props.endpoint?.endpoint ? props.endpoint.api : props.endpoint?.type)

const cocoda = ref("")
const apiType = ref({})

async function reload() {
  cocoda.value = serviceEndpoint.value?.match(/^https?:\/\/(api\.dante\.gbv\.de|coli-conc\.gbv\.de\/api)\//)
    ? "https://coli-conc.gbv.de/cocoda/app/?fromScheme=" + encodeURIComponent(props.scheme.uri) : ""
  apiType.value = { uri: serviceApi }

  const currentApiType = apiType.value
  registry ||= registryForScheme(apiTypesScheme)
  const result = await registry.getConcepts({ concepts: [currentApiType] })
  if (apiType.value === currentApiType && result.length) {
    apiType.value = result[0]
  }
}

watch(() => props.endpoint, reload, { deep: true })
onMounted(reload)
</script>

<style scoped>
.service-link-cocoda {
  margin-left: var(--cc-space-md);
}
</style>
