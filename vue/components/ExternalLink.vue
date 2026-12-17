<template>
  <a
    v-if="href"
    :href="href"
    :target="isExternal ? '_blank' : undefined"
    :rel="isExternal ? 'noopener noreferrer' : undefined">
    {{ label || url }}
  </a>
  <span v-else-if="url">{{ label || url }}</span>
</template>

<script setup>
import { computed } from "vue"
import { safeHref } from "../../src/uri.js"

defineOptions({ name: "ExternalLink" })

const props = defineProps({
  url: {
    type: String,
    default: "",
  },
  label: {
    type: String,
    default: "",
  },
})

const href = computed(() => safeHref(props.url))
const isExternal = computed(() => /^https?:/i.test(href.value))
</script>
