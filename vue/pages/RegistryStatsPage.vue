<template>
  <h1>Registry Statistics</h1>

  <p v-if="!summary">
    Registry harvesting statistics are currently unavailable.
  </p>
  <template v-else>
    <p>
      {{ harvestedCount }} of
      <a href="/registries">{{ summary.registryCount }} registries</a>
      have been harvested to match terminologies in BARTOC at
      <time
        :datetime="summary.generatedAt"
        data-allow-mismatch="text">{{ formatTimestamp(summary.generatedAt) }}</time>
      (<a
        href="/data/registry-reports/summary.json"
        target="_blank"
        rel="noopener noreferrer">report in JSON</a>).
      Workflows to further synchronize these registries with BARTOC are being worked on.
    </p>

    <div class="registry-stats-table">
      <table class="cc-table cc-table--divided cc-table--hover">
        <thead>
          <tr>
            <th scope="col">
              Registry
            </th>
            <th scope="col">
              API type
            </th>
            <th
              scope="col"
              class="numeric">
              Terminologies
            </th>
            <th
              scope="col"
              class="numeric">
              Matched
            </th>
            <th
              scope="col"
              class="numeric">
              Ambiguous
            </th>
            <th
              scope="col"
              class="numeric">
              Matched %
            </th>
            <th scope="col">
              Details
            </th>
            <th scope="col">
              Harvested
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in summary.rows"
            :key="row.file">
            <th scope="row">
              <a
                :href="`/en/node/${row.uri.split('/').pop()}`"
                target="_blank"
                rel="noopener noreferrer">{{ row.title }}</a>
            </th>
            <td>{{ apiName(row.api) }}</td>
            <td class="numeric">
              {{ row.total }}
            </td>
            <td class="numeric">
              {{ row.matched }}
            </td>
            <td class="numeric">
              {{ row.ambiguous }}
            </td>
            <td class="numeric">
              {{ row.matchRate === null ? "—" : `${row.matchRate.toFixed(2)}%` }}
            </td>
            <td>
              <a
                :href="`/data/reconciled/${row.file}`"
                target="_blank"
                rel="noopener noreferrer">JSON</a>
            </td>
            <td>
              <time
                :datetime="row.created"
                data-allow-mismatch="text">{{ formatTimestamp(row.created) }}</time>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
</template>

<script setup>
import { computed } from "vue"
import { formatTimestamp } from "../utils/formatTimestamp.js"

defineOptions({ name: "RegistryStatsPage" })

const props = defineProps({
  summary: {
    type: Object,
    default: null,
  },
})

const harvestedCount = computed(() => new Set(props.summary?.rows.map(row => row.uri)).size)

function apiName(uri) {
  const type = uri.split("/").pop()
  return type === "skosmos" ? "Skosmos" : type.toUpperCase()
}
</script>

<style scoped>
.registry-stats-table {
  overflow-x: auto;
}

.registry-stats-table table {
  min-width: max-content;
}

.registry-stats-table .numeric {
  text-align: right;
}

.registry-stats-table tbody th {
  font-weight: var(--cc-font-weight-light);
}
</style>
