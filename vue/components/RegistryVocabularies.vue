<template>
  <div>
    <span
      v-if="status === 'loading'"
      role="status"
      :aria-label="`Loading terminologies listed in ${registryUri}`">
      <BartocLoadingIndicator size="sm" />
    </span>

    <template v-else-if="status === 'ready'">
      <template v-if="terminologyCount === null">
        Collection membership information is not available.
      </template>
      <template v-else-if="terminologyCount">
        <ul
          v-if="terminologies.length"
          class="registry-vocabulary-list">
          <li
            v-for="terminology in terminologies"
            :key="terminology.uri">
            <a
              v-if="terminologyUrl(terminology)"
              :href="terminologyUrl(terminology)">
              <item-name
                :item="displayMember(terminology)"
                :notation="false"
                :draggable="false" />
            </a>
            <template v-else>
              <item-name
                :item="terminology"
                :notation="false"
                :draggable="false" />
              <a
                v-if="externalCollection && externalMemberUrl(terminology)"
                :href="externalMemberUrl(terminology)"
                target="_blank"
                rel="noopener noreferrer"
                :aria-label="`Open ${jskos.prefLabel(terminology)} in a new tab`"
                title="Homepage">
                <FontAwesomeIcon
                  :icon="faArrowUpRightFromSquare"
                  style="width: var(--cc-font-size-sm); height: var(--cc-font-size-sm); margin-inline-start: var(--cc-space-xs)"
                  aria-hidden="true" />
              </a>
            </template>
          </li>
        </ul>

        <button
          v-if="externalCollection && terminologyCount > terminologies.length"
          type="button"
          class="cc-button cc-button-action"
          @click="expanded = true">
          show all ({{ terminologyCount }})
        </button>
        <a
          v-else-if="terminologyCount > terminologies.length"
          :href="searchUrl"
          class="cc-button cc-button-action">
          show all ({{ terminologyCount }})
        </a>
      </template>

      <template v-else-if="externalCollection">
        No terminologies listed in this collection.
      </template>
      <template v-else>
        No terminologies listed in BARTOC yet.
        <a :href="searchUrl">search in BARTOC</a>
      </template>
    </template>

    <a
      v-else
      :href="searchUrl">
      search in BARTOC
    </a>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue"
import { ItemName } from "jskos-vue"
import jskos from "jskos-tools"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import { faArrowUpRightFromSquare } from "@fortawesome/free-solid-svg-icons"
import { createMatcher, getIdentifiers } from "../../src/identifiers.js"
import { isBartocUri, safeHref } from "../../src/uri.js"
import BartocLoadingIndicator from "./BartocLoadingIndicator.vue"

const props = defineProps({
  registryUri: {
    type: String,
    required: true,
  },
  externalCollection: {
    type: Boolean,
    default: false,
  },
  schemes: {
    type: Array,
    default: null,
  },
})
const emit = defineEmits(["count"])

const previewLimit = 10
const bartocRegistryUri = "http://bartoc.org/en/node/2054"
const isBartocRegistry = computed(() => props.registryUri === bartocRegistryUri)
// The server renders the search link before the browser starts the preview request.
const requestStatus = ref("idle")
const status = computed(() => props.externalCollection ? "ready" : requestStatus.value)
const fetchedTerminologies = ref([])
const fetchedCount = ref(0)
const reconciledMembers = ref(new Map())
const expanded = ref(false)
// Missing membership stays unknown; it must never fall back to a BARTOC request.
const terminologyCount = computed(() => props.externalCollection
  ? (props.schemes?.length ?? null)
  : fetchedCount.value)
const terminologies = computed(() => props.externalCollection
  ? (props.schemes || []).slice(0, expanded.value ? undefined : previewLimit)
  : fetchedTerminologies.value)

// Keep the existing search entry point available even when the preview cannot load.
const searchUrl = computed(() =>
  isBartocRegistry.value
    ? "/vocabularies"
    : `/vocabularies?${new URLSearchParams({ partOf: props.registryUri }).toString()}`,
)

function displayMember(terminology) {
  return reconciledMembers.value.get(terminology) || terminology
}

function terminologyUrl(terminology) {
  // Only successful reconciliation establishes a local BARTOC link.
  if (props.externalCollection && !reconciledMembers.value.has(terminology)) {
    return ""
  }
  const href = safeHref(displayMember(terminology).uri)
  const id = href.match(/^http:\/\/bartoc\.org\/en\/node\/([1-9][0-9]*)$/)?.[1]
  return id ? `/en/node/${id}` : href
}

function externalMemberUrl(terminology) {
  for (const value of [terminology.url, terminology.uri]) {
    const href = safeHref(value)
    if (/^https?:\/\//i.test(href)) {
      return href
    }
  }
  return ""
}

function responseTotalCount(response) {
  const value = response.headers?.get("X-Total-Count")
  if (value === null || value === undefined) {
    return null
  }

  const count = Number(value)
  return Number.isInteger(count) && count >= 0 ? count : null
}

// Load a small preview from the API. The X-Total-Count header tells us whether
// the preview is complete or should link to the full BARTOC search result.
async function loadTerminologies() {
  try {
    const params = new URLSearchParams()
    // BARTOC itself lists all vocabularies, not only records with partOf=2054.
    if (!isBartocRegistry.value) {
      params.set("partOf", props.registryUri)
    }
    params.set("limit", String(previewLimit))
    const response = await fetch(`/api/voc?${params.toString()}`)
    const items = await response.json()

    fetchedTerminologies.value = Array.isArray(items)
      ? items.filter(terminology => terminology?.uri)
      : []
    fetchedCount.value = responseTotalCount(response) ?? terminologies.value.length
    emit("count", terminologyCount.value)
    requestStatus.value = "ready"
  } catch {
    // Fall back to the plain search link when the preview cannot be loaded.
    requestStatus.value = "failed"
  }
}

async function reconcileMembers() {
  const identifiers = [...new Set((props.schemes || []).flatMap(getIdentifiers))]
  // The API separates identifiers with a pipe and cannot query literal pipes.
  if (!identifiers.length || identifiers.some(id => id.includes("|"))) {
    return
  }
  try {
    const params = new URLSearchParams({ uri: identifiers.join("|"), limit: "1000" })
    const response = await fetch(`/api/voc?${params}`)
    if (!response.ok) {
      return
    }
    const records = await response.json()
    // An incomplete result could turn an ambiguous match into a unique one.
    if (Array.isArray(records) && responseTotalCount(response) === records.length) {
      const match = createMatcher(records)
      const byUri = new Map(records.map(record => [record.uri, record]))
      const members = new Map()
      for (const scheme of props.schemes) {
        const matches = match(scheme)
        if (matches.length === 1 && isBartocUri(matches[0])) {
          const record = byUri.get(matches[0])
          // Use BARTOC labels for display while preserving the original member.
          members.set(scheme, {
            ...scheme,
            uri: record.uri,
            prefLabel: jskos.prefLabel(record, { fallbackToUri: false }) ? record.prefLabel : scheme.prefLabel,
          })
        }
      }
      reconciledMembers.value = members
      emit("count", props.schemes.filter(scheme => members.has(scheme)).length)
    }
  } catch {
    // Keep the original members available when reconciliation fails.
  }
}

onMounted(() => {
  if (props.externalCollection) {
    reconcileMembers()
    return
  }
  requestStatus.value = "loading"
  loadTerminologies()
})
</script>

<style scoped>
.registry-vocabulary-list {
  padding-left: 0;
  list-style: none;
}
</style>
