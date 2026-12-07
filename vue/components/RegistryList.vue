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
        <span class="registry-filter-count">({{ filter.items.length }})</span>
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

    <table
      v-if="filteredRegistries.length"
      class="cc-table cc-table--divided cc-table--hover registry-list-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Function</th>
          <th>Description</th>
          <th class="registry-terminologies-count">
            Terminologies in BARTOC / harvested
          </th>
          <th>API</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="registry in filteredRegistries"
          :key="registry.uri">
          <td>
            <a :href="registryUrl(registry)">
              {{ registryLabel(registry) }}
            </a>
            <a
              v-if="registry.url"
              :href="registry.url"
              class="registry-homepage-link"
              :aria-label="`${registryLabel(registry)} homepage`"
              title="Homepage">
              <font-awesome-icon icon="arrow-up-right-from-square" />
            </a>
          </td>

          <td>
            {{ functionTitle(registry) }}
          </td>

          <td class="registry-description">
            {{ registryDescription(registry) }}
          </td>

          <td class="registry-terminologies-count">
            <span
              v-if="isTerminologyCountLoading(registry)"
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
import { LoadingIndicator } from "jskos-vue"

library.add(faArrowUpRightFromSquare, faMagnifyingGlass)

// Shared table settings.
const fullRepositoryType = "http://bartoc.org/full-repository"
const descriptionLength = 100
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

// Check whether a registry count request is still pending.
function isTerminologyCountLoading(registry) {
  return pendingTerminologyCountUris.has(registry.uri)
}

// Sort registries by their display label.
function sortByLabel(items) {
  return [...items].sort((a, b) => registryLabel(a).localeCompare(registryLabel(b)))
}

// Registry function groups.
// Check whether a registry stores full terminologies.
function hasFullRepositoryType(registry) {
  return registry.type?.includes(fullRepositoryType)
}

// Return the filter id for a registry.
function registryFunction(registry) {
  if (!hasFullRepositoryType(registry)) {
    return "metadata-registries"
  }

  return registry.services?.length
    ? "terminology-services"
    : "terminology-repositories"
}


// Keep descriptions short in the table.
// Normalize and shorten text.
function abbreviateText(text) {
  const normalized = text.replace(/\s+/g, " ").trim().replace(/^"|"$/g, "")
  if (normalized.length <= descriptionLength) {
    return normalized
  }

  return `${normalized.slice(0, descriptionLength).trim()}...`
}

// Pick the English description text.
function registryDescription(registry) {
  const description = registry.definition?.en?.[0] || registry.scopeNote?.en?.[0] || ""
  return description ? abbreviateText(description) : ""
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

const functionFilters = computed(() => [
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
].map(filter => ({
  ...filter,
  items: sortByLabel(matchingRegistries.value.filter(registry =>
    registryFunction(registry) === filter.id,
  )),
})))

// Find the filter metadata for a registry.
function functionFilter(registry) {
  const functionId = registryFunction(registry)
  return functionFilters.value.find(filter => filter.id === functionId)
}

// Return the label shown in the Function column.
function functionTitle(registry) {
  return functionFilter(registry)?.label || ""
}

const filteredRegistries = computed(() =>
  sortByLabel(matchingRegistries.value.filter(registry =>
    activeFilters[registryFunction(registry)],
  )),
)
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

.registry-homepage-link {
  display: inline-block;
  margin-left: var(--cc-space-sm);
  font-size: 0.875em;
}

.registry-description {
  max-width: 30rem;
  color: var(--cc-color-muted);
}

.registry-terminologies-count {
  text-align: right;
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
