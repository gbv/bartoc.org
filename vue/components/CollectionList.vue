<template>
  <div class="collection-list">
    <div class="collection-list-controls">
      <div class="collection-list-search">
        <label
          :for="`${id}-search`"
          class="cc-visually-hidden">Search collections</label>
        <!-- Size the SSR icon before Vite loads the component and icon styles. -->
        <FontAwesomeIcon
          :icon="faMagnifyingGlass"
          class="collection-search-icon"
          style="width: var(--cc-font-size-sm); height: var(--cc-font-size-sm)"
          aria-hidden="true" />
        <input
          :id="`${id}-search`"
          v-model="search"
          :disabled="collections === null"
          type="search"
          class="cc-form-control"
          placeholder="Search collections…">
      </div>
      <div
        v-if="$slots.source"
        class="collection-list-source">
        <slot name="source" />
      </div>
    </div>
    <div
      v-if="collections !== null"
      class="collection-list-results">
      <span role="status">Showing {{ filteredRows.length }} of {{ collections.length }} collections</span>
      <button
        v-if="search"
        type="button"
        @click="search = ''">
        Clear search
      </button>
    </div>

    <table
      v-if="filteredRows.length"
      class="cc-table cc-table--divided cc-table--hover">
      <thead>
        <tr>
          <th
            v-for="(label, column) in columns"
            :key="column"
            scope="col"
            :aria-sort="sortColumn === column ? sortDirection : undefined">
            <button
              type="button"
              @click="sortBy(column)">
              {{ label }}
              <Arrow
                v-if="sortColumn === column"
                :direction="sortDirection === 'ascending' ? 'up' : 'down'"
                aria-hidden="true" />
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, index) in filteredRows"
          :key="row.uri">
          <td>
            <a
              :href="row.href"
              :title="row.description || undefined"
              :aria-describedby="row.description ? `${id}-description-${index}` : undefined">{{ row.name }}</a>
            <span
              v-if="row.description"
              :id="`${id}-description-${index}`"
              class="cc-visually-hidden">{{ row.description }}</span>
          </td>
          <td>{{ row.count ?? "Unknown" }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else-if="collections !== null">
      {{ collections.length ? "No matching collections found." : "No collections found." }}
    </p>
  </div>
</template>

<script setup>
import { computed, ref, useId } from "vue"
import { Arrow } from "jskos-vue"
import jskos from "jskos-tools"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import { faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons"

const props = defineProps({
  collections: { type: Array, default: null },
  endpoint: { type: String, required: true },
})

const id = useId()
const columns = { name: "Name", count: "Terminologies" }
const search = ref("")
const sortColumn = ref("name")
const sortDirection = ref("ascending")

// Prepare display values once; keep all languages available for text search.
const rows = computed(() => (props.collections || []).map(collection => {
  const name = jskos.prefLabel(collection, { language: "en", fallbackToUri: false }) ||
    collection.notation?.[0] || collection.uri
  const description = jskos.languageMapContent(collection, "definition", { language: "en" }) ||
    jskos.languageMapContent(collection, "scopeNote", { language: "en" }) || []
  return {
    uri: collection.uri,
    href: `/collections?${new URLSearchParams({ endpoint: props.endpoint, uri: collection.uri })}`,
    name,
    description: description.join(" "),
    // Missing membership is unknown; an explicitly empty list has zero members.
    count: Array.isArray(collection.schemes) ? collection.schemes.length : null,
    searchText: [name, ...Object.values(collection.prefLabel || {}),
      ...Object.values(collection.definition || {}).flat(),
      ...Object.values(collection.scopeNote || {}).flat()].join(" ").toLowerCase(),
  }
}))

const filteredRows = computed(() => {
  const query = search.value.trim().toLowerCase()
  return rows.value.filter(row => row.searchText.includes(query)).sort((a, b) => {
    const byName = a.name.localeCompare(b.name)
    const direction = sortDirection.value === "ascending" ? 1 : -1
    if (sortColumn.value === "name") {
      return direction * byName
    }
    // Keep unknown counts last in both sort directions.
    if (a.count === null || b.count === null) {
      return a.count === b.count ? byName : a.count === null ? 1 : -1
    }
    return direction * (a.count - b.count) || byName
  })
})

function sortBy(column) {
  sortDirection.value = sortColumn.value === column && sortDirection.value === "ascending"
    ? "descending" : "ascending"
  sortColumn.value = column
}
</script>

<style scoped>
.collection-list {
  --jskos-vue-arrow-color: var(--cc-color-muted);
}

.collection-list-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cc-space-sm);
}

.collection-list-search {
  position: relative;
  flex: 2 1 20rem;
  max-width: 24rem;
  min-width: 0;
}

.collection-list-search input {
  padding-inline-start: var(--cc-space-xl);
}

.collection-search-icon {
  position: absolute;
  top: 50%;
  inset-inline-start: var(--cc-space-sm);
  color: var(--cc-color-muted);
  pointer-events: none;
  transform: translateY(-50%);
}

.collection-list-source {
  flex: 1 1 14rem;
  max-width: 16rem;
  min-width: 0;
}

.collection-list-results {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cc-space-sm);
  margin-block: var(--cc-space-sm);
  color: var(--cc-color-muted);
  font-size: var(--cc-font-size-sm);
}

.collection-list button {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.collection-list button:hover {
  text-decoration: underline;
}

.collection-list th button {
  display: inline-flex;
  align-items: center;
  gap: var(--cc-space-xs);
}

.collection-list th:last-child,
.collection-list td:last-child {
  text-align: center;
}

.collection-list td:first-child {
  overflow-wrap: anywhere;
}
</style>
