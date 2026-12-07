<template>
  <div>
    <!-- TODO: set registryCount and repositoryCount via Vue -->
    <p>
      BARTOC knows about <a href="/registries"><!--%= registryCount %--> terminology registries</a>,
      including itself.
      <!--%= repositoryCount %--> some registries
      also provide access to full terminologies
      either via an API (terminology <b>service</b>) or by other means
      (terminology <b>repository</b>).<sup><a href="#poster">*</a></sup>
    </p>

    <div class="registry-list-controls">
      <div class="registry-list-search">
        <label
          for="registry-search"
          class="cc-visually-hidden">Search registries</label>
        <font-awesome-icon
          icon="magnifying-glass"
          class="registry-search-icon"
          aria-hidden="true" />
        <input
          id="registry-search"
          v-model="searchQuery"
          type="search"
          class="cc-form-control"
          placeholder="Search registries…">
      </div>
      <label
        for="registry-api"
        class="cc-visually-hidden">Filter by API type</label>
      <select
        id="registry-api"
        v-model="selectedApi"
        class="cc-form-control registry-api-filter">
        <option value="">
          All API types
        </option>
        <option value="no-api">
          No API
        </option>
        <option
          v-for="api in apiTypes"
          :key="api"
          :value="api">
          {{ apiTypeLabels[api] || api.split("/").pop() }}
        </option>
      </select>
    </div>

    <div
      class="registry-list-filters"
      role="group"
      aria-label="Filter registries by function">
      <label
        v-for="filter in functionFilters"
        :key="filter.id"
        class="registry-filter-option"
        :title="filter.description">
        <input
          v-model="activeFilters[filter.id]"
          type="checkbox"
          :aria-label="`${filter.title}: ${filter.description}`"
          :title="filter.description">
        {{ filter.title }}
        <span class="registry-filter-count">({{ functionCounts[filter.id] }})</span>
      </label>
    </div>

    <div class="registry-list-results">
      <span
        v-if="registriesLoaded"
        class="registry-result-count">
        Showing {{ filteredRegistries.length }} of {{ registries.length }} registries
      </span>
      <button
        v-if="filtersChanged"
        type="button"
        class="registry-clear-filters"
        @click="clearFilters">
        Clear filters
      </button>
      <a
        href="/stats/registries"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Registry Statistics (opens in a new tab)">Registry Statistics</a>
    </div>

    <div
      v-if="filteredRegistries.length"
      class="registry-list-table-scroll">
      <table class="cc-table cc-table--divided cc-table--hover registry-list-table">
        <colgroup>
          <col class="registry-column-name">
          <col class="registry-column-function">
          <col class="registry-column-count">
          <col class="registry-column-api">
        </colgroup>
        <thead>
          <tr>
            <th
              scope="col"
              :aria-sort="sortColumn === 'name' ? sortDirection : undefined">
              <button
                type="button"
                class="registry-sort-button"
                @click="sortBy('name')">
                <span>Name</span>
                <Arrow
                  v-if="sortColumn === 'name'"
                  :direction="sortDirection === 'ascending' ? 'up' : 'down'"
                  aria-hidden="true" />
              </button>
            </th>
            <th scope="col">
              Function
            </th>
            <th
              scope="col"
              class="registry-terminologies-count"
              :aria-sort="sortColumn === 'count' ? sortDirection : undefined">
              <button
                type="button"
                class="registry-sort-button"
                aria-label="Sort by BARTOC terminology count"
                aria-describedby="registry-count-sort-help"
                @click="sortBy('count')">
                <span>Terminologies in BARTOC / harvested</span>
                <Arrow
                  v-if="sortColumn === 'count'"
                  :direction="sortDirection === 'ascending' ? 'up' : 'down'"
                  aria-hidden="true" />
              </button>
              <span
                id="registry-count-sort-help"
                class="registry-tooltip"
                role="tooltip">Sort by the number of terminologies in BARTOC. Harvested totals are not included.</span>
            </th>
            <th scope="col">
              API
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(registry, registryIndex) in filteredRegistries"
            :key="registry.uri">
            <td class="registry-name-cell">
              <a
                class="registry-name-link"
                :href="registryUrl(registry)"
                :aria-describedby="registryDescription(registry) ? `registry-description-${registryIndex}` : undefined">{{ registryLabel(registry) }}</a>
              <a
                v-if="registry.url"
                :href="registry.url"
                class="registry-homepage-link"
                :aria-label="`${registryLabel(registry)} homepage`"
                title="Homepage"><font-awesome-icon icon="arrow-up-right-from-square" /></a>
              <span
                v-if="registryDescription(registry)"
                :id="`registry-description-${registryIndex}`"
                class="registry-tooltip"
                role="tooltip">{{ registryDescription(registry) }}</span>
            </td>

            <td>
              {{ functionTitle(registry) }}
            </td>

            <td class="registry-terminologies-count">
              <span
                v-if="pendingTerminologyCountUris.has(registry.uri)"
                role="status"
                :aria-label="`Loading terminology count for ${registryLabel(registry)}`">
                <loading-indicator
                  class="registry-count-loading-indicator"
                  size="lg"
                  aria-hidden="true" />
              </span>
              <a
                v-else
                :href="terminologiesUrl(registry)"
                :aria-label="`Show terminologies listed by ${registryLabel(registry)}`">
                {{ terminologiesLabel(registry) }}
              </a>
              <span
                v-for="(harvest, index) in harvestedTotals.get(registry.uri) || []"
                :key="`${harvest.api}-${index}`">
                {{ index ? ", " : " / " }}
                <a href="/stats/registries">{{ harvest.total.toLocaleString() }}</a>
                <span v-if="harvestedTotals.get(registry.uri).length > 1">
                  ({{ apiTypeLabels[harvest.api] || harvest.api.split("/").pop() }})
                </span>
              </span>
            </td>

            <td>
              <template v-if="registry.services?.length">
                <span
                  v-for="(api, index) in registry.services"
                  :key="`${registry.uri}-service-${index}`">
                  <br v-if="index">
                  <a :href="api.endpoint">
                    {{ apiTypeLabels[api.api] || "API" }}
                  </a>
                </span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p
      v-if="registriesLoaded && !filteredRegistries.length"
      class="registry-list-empty">
      No registries found.
    </p>

    <hr>
    <p>
      <a
        href="/registries?format=jskos"
        class="cc-button cc-button-action">
        Download full list of registries
      </a>
      in JSKOS format.
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from "vue"
import { library } from "@fortawesome/fontawesome-svg-core"
import { faArrowUpRightFromSquare, faMagnifyingGlass } from "@fortawesome/free-solid-svg-icons"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import { Arrow, LoadingIndicator } from "jskos-vue"

library.add(faArrowUpRightFromSquare, faMagnifyingGlass)

// Shared table settings.
const fullRepositoryType = "http://bartoc.org/full-repository"
const apiTypeLabels = { // TODO: use live API types vocabulary instead of hard-coding here
  "http://bartoc.org/api-type/jskos": "JSKOS API",
  "http://bartoc.org/api-type/noterms": "NoTerms API",
  "http://bartoc.org/api-type/ols": "OLS API",
  "http://bartoc.org/api-type/ontoportal": "OntoPortal API",
  "http://bartoc.org/api-type/reconciliation": "Reconciliation API",
  "http://bartoc.org/api-type/skohub": "SkoHub",
  "http://bartoc.org/api-type/skosmos": "Skosmos API",
  "http://bartoc.org/api-type/sparql": "SPARQL endpoint",
  "http://bartoc.org/api-type/tematres": "TemaTres API",
  "http://bartoc.org/api-type/webservice": "Web service",
  "http://bartoc.org/api-type/xtree": "xTree API",
}

const registries = ref([])
const registriesLoaded = ref(false)
const searchQuery = ref("")
const selectedApi = ref("")
const harvestedTotals = ref(new Map())
const pendingTerminologyCountUris = reactive(new Set())
const terminologyCountBatchSize = 5
const sortColumn = ref("name")
const sortDirection = ref("ascending")

onMounted(() => {
  fetch("/api/registries?limit=1000").then(res => res.json()).then(async res => {
    registries.value = res
    registriesLoaded.value = true
    await loadTerminologyCounts()
  })
  loadHarvestedTotals()
})

// The summary has one total per registry and API type; keep separate services separate.
async function loadHarvestedTotals() {
  try {
    const response = await fetch("/data/registry-reports/summary.json")
    if (!response.ok) {
      return
    }

    const { rows } = await response.json()
    if (!Array.isArray(rows)) {
      return
    }

    const totals = new Map()
    for (const { uri, api, total } of rows) {
      if (typeof uri !== "string" || typeof api !== "string" || !Number.isInteger(total)) {
        continue
      }
      if (!totals.has(uri)) {
        totals.set(uri, [])
      }
      totals.get(uri).push({ api, total })
    }
    harvestedTotals.value = totals
  } catch {
    // Keep the existing BARTOC counts if the report is unavailable.
  }
}

// Show the registry list first. Then load terminology counts in small batches.
async function loadTerminologyCounts() {
  const pendingRegistries = registries.value.filter(registry =>
    !Number.isInteger(registry.COUNT),
  )

  pendingRegistries.forEach(registry => {
    pendingTerminologyCountUris.add(registry.uri)
  })

  for (let offset = 0; offset < pendingRegistries.length; offset += terminologyCountBatchSize) {
    const batch = pendingRegistries.slice(offset, offset + terminologyCountBatchSize)
    await Promise.all(batch.map(loadTerminologyCount))
  }
}

// Load the terminology count for one registry.
async function loadTerminologyCount(registry) {
  try {
    const params = new URLSearchParams({
      partOf: registry.uri,
      limit: "0",
    })

    // Request no rows: jskos-server still returns the total in X-Total-Count.
    const response = await fetch(`/api/voc?${params.toString()}`)
    const countHeader = response.headers?.get("X-Total-Count")

    if (countHeader === null || countHeader === undefined) {
      return
    }

    const count = Number(countHeader)
    if (Number.isInteger(count) && count >= 0) {
      registry.COUNT = count
    }
  } catch {
    // Keep the table usable if a single count request fails.
  } finally {
    pendingTerminologyCountUris.delete(registry.uri)
  }
}


// Small data helpers.

// Pick the best label to show.
function registryLabel(registry) {
  return registry.prefLabel?.en ||
    Object.values(registry.prefLabel || {}).find(Boolean) ||
    registry.notation?.[0] ||
    registry.uri
}

// Build the local registry page URL.
function registryUrl(registry) {
  return `/en/node/${registry.uri.split("/").pop()}`
}

// Build the terminology search URL.
function terminologiesUrl(registry) {
  return `/vocabularies?${new URLSearchParams({ partOf: registry.uri }).toString()}`
}

// Show the count when it is loaded.
function terminologiesLabel(registry) {
  return Number.isInteger(registry.COUNT)
    ? registry.COUNT.toLocaleString()
    : "show"
}

// Return the filter id for a registry.
function registryFunction(registry) {
  if (!registry.type?.includes(fullRepositoryType)) {
    return "metadata-registries"
  }

  return registry.services?.length
    ? "terminology-services"
    : "terminology-repositories"
}


// Pick the English description text.
function registryDescription(registry) {
  const description = registry.definition?.en?.[0] || registry.scopeNote?.en?.[0] || ""
  const text = description.replace(/\s+/g, " ").trim().replace(/^["“](.*)["”]$/, "$1")
  return text.length > 240 ? `${text.slice(0, 240).trimEnd()}…` : text
}

// Toggle state for the table filters.
const activeFilters = reactive({
  "metadata-registries": true,
  "terminology-services": true,
  "terminology-repositories": true,
})

const apiTypes = computed(() => [...new Set(registries.value.flatMap(registry =>
  registry.services?.map(service => service.api).filter(Boolean) || [],
))].sort())

const filtersChanged = computed(() =>
  Boolean(searchQuery.value || selectedApi.value || Object.values(activeFilters).some(selected => !selected)),
)

function clearFilters() {
  searchQuery.value = ""
  selectedApi.value = ""
  for (const id of Object.keys(activeFilters)) {
    activeFilters[id] = true
  }
}

// Text and API filters determine category counts before function checkboxes apply.
const matchingRegistries = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return registries.value.filter(registry => {
    const matchesText = !query || [
      ...Object.values(registry.prefLabel || {}),
      ...(registry.notation || []),
      ...(registry.definition?.en || []),
      ...(registry.scopeNote?.en || []),
    ].join(" ").toLowerCase().includes(query)
    const matchesApi = !selectedApi.value || (selectedApi.value === "no-api"
      ? !registry.services?.length
      : registry.services?.some(service => service.api === selectedApi.value))
    return matchesText && matchesApi
  })
})

const functionFilters = [
  {
    id: "metadata-registries",
    title: "Metadata Registries",
    label: "metadata registry",
    description: "List and describe terminologies.",
  },
  {
    id: "terminology-services",
    title: "Terminology Services",
    label: "terminology service",
    description: "Provide access to terminologies via an API.",
  },
  {
    id: "terminology-repositories",
    title: "Terminology Repositories",
    label: "terminology repository",
    description: "Contain full terminologies.",
  },
]

// Count text and API matches before applying the function checkboxes.
const functionCounts = computed(() => {
  const counts = Object.fromEntries(functionFilters.map(filter => [filter.id, 0]))
  for (const registry of matchingRegistries.value) {
    counts[registryFunction(registry)]++
  }
  return counts
})

// Return the label shown in the Function column.
function functionTitle(registry) {
  return functionFilters.find(filter => filter.id === registryFunction(registry))?.label || ""
}

function sortBy(column) {
  sortDirection.value = sortColumn.value === column && sortDirection.value === "ascending"
    ? "descending" : "ascending"
  sortColumn.value = column
}

const filteredRegistries = computed(() => {
  const items = matchingRegistries.value.filter(registry => activeFilters[registryFunction(registry)])
  return [...items].sort((a, b) => {
    const byName = registryLabel(a).localeCompare(registryLabel(b))
    const direction = sortDirection.value === "ascending" ? 1 : -1
    if (sortColumn.value === "name") {
      return direction * byName
    }

    // Unknown counts stay last while requests are pending or have failed.
    const first = Number.isInteger(a.COUNT) ? a.COUNT : null
    const second = Number.isInteger(b.COUNT) ? b.COUNT : null
    if (first === null) {
      return second === null ? byName : 1
    }
    if (second === null) {
      return -1
    }
    return direction * (first - second) || byName
  })
})
</script>

<style scoped>
.registry-list-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cc-space-sm);
  margin-bottom: var(--cc-space-md);
}

.registry-list-search {
  position: relative;
  flex: 2 1 20rem;
  max-width: 24rem;
  min-width: 0;
}

.registry-list-search .cc-form-control {
  padding-inline-start: var(--cc-space-xl);
}

.registry-search-icon {
  position: absolute;
  top: 50%;
  inset-inline-start: var(--cc-space-sm);
  color: var(--cc-color-muted);
  font-size: var(--cc-font-size-sm);
  pointer-events: none;
  transform: translateY(-50%);
}

.registry-api-filter {
  flex: 1 1 14rem;
  max-width: 16rem;
  min-width: 0;
}

.registry-list-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cc-space-sm) var(--cc-space-lg);
  margin-bottom: var(--cc-space-sm);
}

.registry-filter-option {
  display: inline-flex;
  align-items: center;
  gap: var(--cc-space-xs);
  margin-bottom: 0;
  font-weight: var(--cc-font-weight-light);
  cursor: pointer;
}

.registry-list-results {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--cc-space-sm);
  margin-bottom: var(--cc-space-sm);
}

.registry-list-results a {
  margin-inline-start: auto;
}

.registry-result-count {
  color: var(--cc-color-muted);
  font-size: var(--cc-font-size-sm);
}

.registry-clear-filters {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--cc-color-link);
  font: inherit;
  font-size: var(--cc-font-size-sm);
  cursor: pointer;
}

.registry-clear-filters:hover {
  text-decoration: underline;
}

.registry-list-table th,
.registry-list-table td {
  vertical-align: middle;
}

.registry-list-table {
  table-layout: fixed;
  min-width: 54rem;
}

.registry-column-name { width: 35%; }
.registry-column-function { width: 18%; }
.registry-column-count { width: 29%; }
.registry-column-api { width: 18%; }

.registry-list-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--cc-color-page);
}

.registry-name-cell {
  position: relative;
}

.registry-sort-button {
  --jskos-vue-arrow-color: var(--cc-color-muted);
  display: inline-flex;
  align-items: center;
  gap: var(--cc-space-xs);
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
}

.registry-sort-button > span {
  min-width: 0;
}

.registry-sort-button:hover {
  text-decoration: underline;
}

.registry-sort-button:focus-visible {
  outline: var(--cc-border-width-strong) solid var(--cc-color-primary);
  outline-offset: var(--cc-space-xs);
}

.registry-name-link {
  overflow-wrap: anywhere;
}

.registry-tooltip {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 2;
  display: none;
  width: max-content;
  max-width: min(25rem, calc(100vw - var(--cc-space-xxl)));
  padding: var(--cc-space-sm);
  border: var(--cc-border-width) solid var(--cc-border-color);
  border-radius: var(--cc-radius-sm);
  background: var(--cc-color-surface);
  color: var(--cc-color-text);
  box-shadow: var(--cc-shadow-sm);
  font-size: var(--cc-font-size-sm);
  font-weight: var(--cc-font-weight-light);
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}

.registry-terminologies-count .registry-tooltip {
  right: 0;
  left: auto;
}

.registry-name-link:hover ~ .registry-tooltip,
.registry-name-link:focus ~ .registry-tooltip,
.registry-sort-button:hover ~ .registry-tooltip,
.registry-sort-button:focus ~ .registry-tooltip {
  display: block;
}

.registry-homepage-link {
  margin-inline-start: var(--cc-space-xs);
  font-size: var(--cc-font-size-sm);
}

.registry-list-table .registry-terminologies-count {
  text-align: right;
}

.registry-list-table td:last-child a {
  white-space: nowrap;
}

@media (max-width: 64rem) {
  .registry-list-table-scroll {
    overflow-x: auto;
  }

  .registry-tooltip {
    position: static;
    width: auto;
    max-width: none;
    margin-top: var(--cc-space-xs);
  }
}

.registry-count-loading-indicator {
  --jskos-vue-loadingIndicator-primary-color: var(--cc-color-on-primary);
  --jskos-vue-loadingIndicator-secondary-color: var(--cc-color-primary);
}

.registry-filter-count {
  color: var(--cc-color-muted);
  font-size: var(--cc-font-size-sm);
  font-weight: var(--cc-font-weight-light);
}

.registry-list-empty {
  color: var(--cc-color-muted);
}

</style>
