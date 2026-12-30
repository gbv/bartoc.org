<template>
  <h1>Data Model</h1>

  <section>
    <h2>Overview</h2>
    <p>
      The BARTOC data model is based on cataloguing and data standards such as the
      <a href="/en/node/21205">IFLA Library Reference Model</a>,
      RDF, <a href="/en/node/18274">SKOS</a>,
      and <a href="/en/Format/JSKOS">JSKOS</a>.
      BARTOC catalogues terminologies and registries and can retrieve concepts and
      collections from external services.
    </p>
  </section>

  <section>
    <h2>Entities and relationships</h2>
    <figure class="model-figure">
      <div
        class="model-scroll"
        tabindex="0"
        role="region"
        aria-label="Entity relationship diagram">
        <img
          class="model-entities"
          :src="'/img/model-entities.svg'"
          width="1024"
          height="500"
          alt="An edition is a terminology with exactly one main terminology. Terminologies can have many editions, concepts, distributions and data services. Concepts can belong to several terminologies. Collections include terminologies. Registries are collections. Repositories, terminology services and metadata registries are registries. Terminology services provide data services.">
      </div>
      <figcaption>
        Dashed arrows indicate specialization (“is a”). A cardinality of 0..* means zero or more.
      </figcaption>
    </figure>

    <dl>
      <dt>Terminology</dt>
      <dd>A controlled set of concepts. A terminology may have multiple editions.</dd>
      <dt>Concept</dt>
      <dd>An individually identifiable unit of knowledge represented in a terminology.</dd>
      <dt>Terminology Edition</dt>
      <dd>An individually identifiable version of a terminology, linked to its main record.</dd>
      <dt>Distribution</dt>
      <dd>An available form of a terminology or edition, such as a downloadable file or a publication accessible through a URL.</dd>
      <dt>Data Service</dt>
      <dd>A service providing programmatic access to one or more terminologies or editions.</dd>
      <dt>Publication</dt>
      <dd>A release of a terminology or one of its editions, made available in one or more forms.</dd>
    </dl>
    <p>
      Terminologies and editions can have multiple distributions and data services.
      Publications are currently described through this metadata.
    </p>
    <p>
      An edition links to its main record through <code>versionOf</code>. BARTOC can fill
      missing display values, such as the abstract or notation examples, from the main record.
      These effective values appear on the edition page. The stored JSKOS record keeps
      the edition's own values and its link to the main record.
    </p>
  </section>

  <section>
    <h2>Terminology collections and registries</h2>
    <figure class="model-figure">
      <img
        :src="'/img/model-collections.svg'"
        width="640"
        height="314"
        alt="Registries are a subset of collections. Repositories and services overlap within registries. Metadata registries fall outside both roles. Only collections fall outside registries.">
      <figcaption>A registry can both store complete terminologies and provide access through an API.</figcaption>
    </figure>
    <dl>
      <dt>Terminology Collection</dt>
      <dd>A set of terminologies grouped according to a shared criterion or purpose.</dd>
      <dt>Terminology Registry</dt>
      <dd>A terminology collection curated by an institution and described through publicly available metadata.</dd>
      <dt>Terminology Repository</dt>
      <dd>A terminology registry that stores complete terminologies.</dd>
      <dt>Terminology Service</dt>
      <dd>A terminology registry that provides access to terminologies through an API.</dd>
      <dt>Metadata Registry</dt>
      <dd>A terminology registry that neither stores complete terminologies nor provides API access to their contents.</dd>
    </dl>
    <p>
      BARTOC stores curated <a href="/registries">registries</a> and links terminology records
      to them through <code>partOf</code>. The registry list assigns one display category per
      record. The conceptual roles in the diagram can overlap.
      BARTOC retrieves <a href="/collections">external collections</a> from configured sources,
      using <code>schemes</code> for explicit membership when supplied.
    </p>
  </section>

  <section>
    <h2>Fields and property mappings</h2>
    <p>
      The table lists editor fields and selected structural properties. Linked predicates
      are used by the BARTOC RDF export unless marked “JSKOS context only”.
      “Inverse” identifies a predicate whose subject and object are reversed.
    </p>
    <div
      class="model-scroll"
      tabindex="0"
      role="region"
      aria-label="Field mapping table">
      <table class="cc-table cc-table--divided">
        <thead>
          <tr>
            <th scope="col">
              BARTOC field
            </th>
            <th scope="col">
              JSKOS property
            </th>
            <th scope="col">
              RDF property
            </th>
            <th scope="col">
              Description
            </th>
          </tr>
        </thead>
        <tbody
          v-for="row in modelFields"
          :key="row.field">
          <tr
            v-for="({ property, predicates }, index) in row.mappings"
            :key="property">
            <th
              v-if="index === 0"
              scope="rowgroup"
              :rowspan="row.mappings.length">
              {{ row.field }}
            </th>
            <td><code>{{ property }}</code></td>
            <td>
              <template v-if="predicates.length">
                <div
                  v-for="{ uri, label, inverse, exported } in predicates"
                  :key="label">
                  <template v-if="uri === '@id'">
                    <code>@id</code> (resource identifier)
                  </template>
                  <template v-else>
                    <a :href="uri"><code>{{ label }}</code></a>
                    <small v-if="inverse"> (inverse)</small>
                    <small v-if="!exported"> (JSKOS context only)</small>
                  </template>
                </div>
              </template>
              <span v-else>No mapping in either context</span>
            </td>
            <td
              v-if="index === 0"
              :rowspan="row.mappings.length">
              {{ row.description }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <section>
    <h2>JSKOS and RDF encoding</h2>
    <p>
      BARTOC encodes records in <a href="https://gbv.github.io/jskos/">JSKOS</a> and transforms
      them to RDF using its <a href="/context.json">export context</a>.
      In JSON-LD, <code>uri</code> supplies <code>@id</code>, the identity of the resource.
      RDF exports omit the record-management fields <code>created</code>, <code>modified</code>,
      <code>creator</code> and <code>contributor</code>.
    </p>
    <p>
      These RDF classes describe conceptual correspondences. The current export uses the
      <code>type</code> values supplied on each exported resource for its <code>rdf:type</code>
      statements. For example, an untyped distribution can appear in the export via
      <code>dcat:distribution</code> without an explicit <code>dcat:Distribution</code> type.
    </p>
    <table class="cc-table cc-table--compact cc-table--divided">
      <thead>
        <tr>
          <th scope="col">
            BARTOC entity
          </th>
          <th scope="col">
            Corresponding RDF class
          </th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="{ entity, uri, label } in entityClasses"
          :key="uri">
          <th scope="row">
            {{ entity }}
          </th>
          <td><a :href="uri"><code>{{ label }}</code></a></td>
        </tr>
      </tbody>
    </table>
    <p>
      BARTOC records may still use the legacy <code>API</code> field during the transition to
      JSKOS <code>services</code>. Other BARTOC-specific fields include <code>DISPLAY</code>,
      <code>FORMAT</code> and <code>ACCESS</code>.
    </p>
    <p>
      The export context maps <code>distributions</code> to <code>dcat:distribution</code> and
      exports its mapped child properties. It has no mapping for the <code>services</code>
      parent property, so nested service metadata is absent from the current RDF export.
    </p>
  </section>

  <section>
    <h2>References</h2>
    <ul>
      <li>
        Voß, Jakob, Ledl, Andreas and Balakrishnan, U.
        <a href="https://doi.org/10.5281/zenodo.438019">Uniform description and access to Knowledge Organization Systems with BARTOC and JSKOS</a>.
        In Proceedings of TOTh conference 2016.
      </li>
      <li>
        The mapping table uses a local snapshot of the
        <a href="https://github.com/gbv/jskos/blob/377169495887eda4c02d70226c906c4613a1258a/context.json">official JSKOS context</a>.
        Property definitions were checked against the
        <a href="https://github.com/gbv/jskos/tree/377169495887eda4c02d70226c906c4613a1258a/schemas">schemas at the same revision</a>
        (<code>3771694</code>, after v0.7.1).
      </li>
    </ul>
  </section>
</template>

<script setup>
import { modelFields } from "../utils/modelFields.js"

defineOptions({ name: "ModelPage" })

const entityClasses = [
  { entity: "Terminology or edition", uri: "http://www.w3.org/2004/02/skos/core#ConceptScheme", label: "skos:ConceptScheme" },
  { entity: "Concept", uri: "http://www.w3.org/2004/02/skos/core#Concept", label: "skos:Concept" },
  { entity: "Terminology collection or registry", uri: "http://www.w3.org/ns/dcat#Catalog", label: "dcat:Catalog" },
  { entity: "Distribution", uri: "http://www.w3.org/ns/dcat#Distribution", label: "dcat:Distribution" },
  { entity: "Data service", uri: "http://www.w3.org/ns/dcat#DataService", label: "dcat:DataService" },
]
</script>

<style scoped>
.model-figure {
  margin: 0 0 var(--cc-space-md);
}

.model-figure img {
  display: block;
  max-width: 100%;
  height: auto;
}

.model-entities {
  min-width: 48rem;
}

.model-scroll {
  overflow-x: auto;
}

.model-scroll table {
  min-width: 40rem;
}

.model-scroll :is(th, td) {
  vertical-align: top;
}
</style>
