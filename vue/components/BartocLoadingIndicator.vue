// TODO Evaluate the need for this component, maybe it is better in bartoc-components instead of here?
<template>
  <LoadingIndicator
    class="bartoc-loading-indicator"
    :style="indicatorStyle"
    aria-hidden="true" />
</template>

<script setup>
import { computed } from "vue"
import { LoadingIndicator } from "jskos-vue"

const props = defineProps({
  size: { type: String, default: "lg", validator: value => ["sm", "lg"].includes(value) },
})

// Override jskos-vue's inline sizes with BARTOC tokens.
const indicatorStyle = computed(() => {
  const small = props.size === "sm"
  const width = small ? "var(--cc-space-lg)" : "var(--cc-space-xxl)"
  return {
    width,
    height: width,
    borderWidth: small ? "var(--cc-border-width-strong)" : "var(--cc-space-xs)",
  }
})
</script>

<style scoped>
.bartoc-loading-indicator {
  --jskos-vue-loadingIndicator-primary-color: var(--cc-border-color-control);
  --jskos-vue-loadingIndicator-secondary-color: var(--cc-color-primary);
  flex-shrink: 0;
  animation-duration: 1s;
}
</style>
