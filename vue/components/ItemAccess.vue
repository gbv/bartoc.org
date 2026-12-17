<template>
  <table class="cc-table">
    <tbody>
      <MetadataRow
        v-if="item.url"
        :field="isRegistry ? '' : 'url'"
        source-field="url"
        icon="home"
        label="Homepage">
        <ExternalLink :url="item.url" />
      </MetadataRow>

      <MetadataListRow
        :field="isRegistry ? '' : 'additionalLinks'"
        source-field="subjectOf"
        label="Links"
        :items="item.subjectOf">
        <template #item="{ item: link }">
          <ExternalLink
            :url="link.url"
            :label="link.label" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="issueTracker"
        label="Issue tracker"
        :items="item.issueTracker">
        <template #item="{ item: tracker }">
          <ExternalLink :url="tracker.uri" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="access"
        label="Access"
        :items="item.ACCESS"
        list-style="inline">
        <template #item="{ item: access }">
          <ItemLink :item="access" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        :field="isRegistry ? '' : 'license'"
        label="License"
        :items="item.license"
        :list-style="isRegistry ? 'unstyled' : 'inline'">
        <template #item="{ item: license }">
          <ItemLink
            :item="license"
            :base="isRegistry ? '' : '/vocabularies?license='" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        :field="isRegistry ? '' : 'publisher'"
        label="Publisher"
        :items="item.publisher">
        <template #item="{ item: publisher }">
          <ItemLink
            :item="publisher"
            :base="isRegistry ? '' : '/vocabularies/?field=publisher_en&search='" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="address"
        label="Address"
        :items="address" />

      <MetadataRow
        v-if="!isRegistry && item.CONTACT"
        field="contact"
        label="Contact">
        {{ item.CONTACT }}
      </MetadataRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="formats"
        label="Format"
        :items="item.FORMAT"
        list-style="inline">
        <template #item="{ item: format }">
          <ItemLink :item="format" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="distributions"
        label="Downloads"
        :items="downloadDistributions"
        :preview-limit="5">
        <template #item="{ item: distribution }">
          <span :title="distribution.download">
            <ExternalLink
              :url="distribution.download"
              :label="downloadLabel(distribution)" />
          </span>
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="distributions"
        label="Publication URLs"
        :items="accessDistributions"
        :preview-limit="5">
        <template #item="{ item: distribution }">
          <ExternalLink :url="distribution.accessURL" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        :field="isRegistry ? '' : 'api'"
        :label="isRegistry ? 'Services (API)' : 'Data sources'"
        :items="item.services || item.API">
        <template #item="{ item: service }">
          <ServiceLink
            :scheme="{ uri: item.uri }"
            :endpoint="service" />
        </template>
      </MetadataListRow>

      <MetadataListRow
        v-if="!isRegistry"
        field="listedIn"
        label="Part of"
        :items="item.partOf">
        <template #item="{ item: terminology }">
          <ItemLink :item="terminology" />
        </template>
      </MetadataListRow>

      <MetadataRow
        v-if="lookupState === 'loading' || lookupState === 'incomplete' || collectionMatches.length"
        label="In Collection">
        <ul
          v-if="collectionMatches.length"
          class="collection-memberships">
          <li
            v-for="{ collection, href } in collectionMatches"
            :key="href">
            <a :href="href">{{ jskos.prefLabel(collection, { language: 'en', fallbackToUri: false }) || collection.notation?.[0] || collection.uri }}</a>
          </li>
        </ul>
        <span
          v-if="lookupState === 'loading'"
          role="status">
          <BartocLoadingIndicator size="sm" />
          Loading collections…
        </span>
        <small
          v-else-if="lookupState === 'incomplete'"
          class="collection-availability"
          role="status">Some collection information is unavailable.</small>
      </MetadataRow>
    </tbody>
  </table>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue"
import jskos from "jskos-tools"
import { findCollections } from "../../src/collectionMembership.js"
import BartocLoadingIndicator from "./BartocLoadingIndicator.vue"
import ExternalLink from "./ExternalLink.vue"
import ItemLink from "./ItemLink.vue"
import MetadataListRow from "./MetadataListRow.vue"
import MetadataRow from "./MetadataRow.vue"
import ServiceLink from "./ServiceLink.vue"
import { downloadLabel } from "../utils/downloadLabel.js"
import { loadCollections } from "../utils/loadCollections.js"

defineOptions({ name: "ItemAccess" })

const props = defineProps({
  item: { type: Object, required: true },
  isRegistry: { type: Boolean, default: false },
  externalCollection: { type: Boolean, default: false },
  collectionSources: { type: Array, default: () => [] },
  active: { type: Boolean, default: false },
})

const lookupState = ref("idle")
const collectionMatches = ref([])

// Tabs stay mounted while hidden. Start once, after hydration and Access activation.
onMounted(() => watch(() => props.active, async active => {
  if (!active || lookupState.value !== "idle" || props.isRegistry ||
      props.externalCollection || !props.collectionSources.length) {
    return
  }
  lookupState.value = "loading"
  const results = await Promise.all(props.collectionSources.map(async source => {
    try {
      return { source, collections: await loadCollections(source, "", { timeout: 5000 }) }
    } catch {
      return { source, collections: null }
    }
  }))

  const matches = new Map()
  let incomplete = false
  // Keep configured source order, regardless of which request finishes first.
  for (const { source, collections } of results) {
    if (!collections) {
      incomplete = true
      continue
    }
    incomplete ||= collections.some(collection => !Array.isArray(collection?.schemes))
    const endpoint = source.endpoint || source.accessURL || source.download
    for (const collection of findCollections(collections, props.item)) {
      if (typeof collection.uri !== "string" || !collection.uri.trim()) {
        incomplete = true
        continue
      }
      const href = `/collections?${new URLSearchParams({ endpoint, uri: collection.uri })}`
      if (!matches.has(href)) {
        matches.set(href, { collection, href })
      }
    }
  }
  collectionMatches.value = [...matches.values()]
  lookupState.value = incomplete ? "incomplete" : "complete"
}, { immediate: true }))

const downloadDistributions = computed(() =>
  (props.item.distributions || [])
    .filter(distribution => distribution?.download),
)
const accessDistributions = computed(() =>
  (props.item.distributions || [])
    .filter(distribution => distribution?.accessURL),
)

const address = computed(() => [
  "street",
  "ext",
  "locality",
  "region",
  "code",
  "country",
].map(field => props.item.ADDRESS?.[field]).filter(Boolean))

</script>

<style scoped>
.collection-memberships {
  margin-top: 0;
  padding-left: 0;
  list-style: none;
}

.collection-availability {
  color: var(--cc-color-muted);
}
</style>
