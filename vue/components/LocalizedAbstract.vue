<template>
  <template
    v-for="entry in paragraphs"
    :key="entry.key">
    <p
      :lang="entry.first ? entry.language : undefined"
      :class="entry.first ? 'language-tag' : undefined">
      {{ entry.text }}
    </p>
  </template>
</template>

<script setup>
import { computed } from "vue"

defineOptions({ name: "LocalizedAbstract" })

const props = defineProps({
  abstract: {
    type: Object,
    default: () => ({}),
  },
})

// Accept string and array values; show one language tag per source value.
const paragraphs = computed(() => Object.entries(props.abstract || {}).flatMap(
  ([language, values]) => [].concat(values || []).flatMap((value, valueIndex) =>
    String(value).split(/\n+/).map((text, paragraphIndex) => ({
      key: `${language}-${valueIndex}-${paragraphIndex}`,
      language,
      text,
      first: paragraphIndex === 0,
    })),
  ),
))
</script>
