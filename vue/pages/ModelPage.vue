<template>
  <h1>Data Model</h1>
  <p>
    The Data Model of BARTOC is based on cataloguing and data standards such
    as the <a href="/en/node/21205">IFLA Library Reference Model</a>,
    RDF, <a href="/en/node/18274">SKOS</a>,
    and <a href="/en/Format/JSKOS">JSKOS</a>.
  </p>
  <section>
    <h3>Entities</h3>
    <dl>
      <dt>Terminology</dt>
      <dd>A controlled set of concepts</dd>
      <dt>Concept</dt>
      <dd>An unique entry of a terminology</dd>
      <dt>(Terminology) Edition</dt>
      <dd>An edition of terminology. A terminology can have multiple editions.</dd>
      <dt>(Terminology) Registry</dt>
      <dd>
        A managed set of terminologies. Two specific types of registries exist:
        <dl>
          <dt>Terminology Repository</dt>
          <dd>Stores terminology content</dd>
          <dt>Terminology Service</dt>
          <dd>Provides access to terminology content via APIs</dd>
        </dl>
      </dd>
      <dt>(Terminology) Collection</dt>
      <dd>A set of terminologies from a terminology registry</dd>
      <dt>(Terminology) Collection</dt>
      <dd>A set of terminologies from a terminology registry</dd>
      <dt>(Terminology) Publication</dt>
      <dd>
        An individual release of a terminology, identified by a publication identifier, download URL, or service API
        A terminology and each of its editions can have multiple publications.
      </dd>
    </dl>
    <p />
  </section>

  <section>
    <h3>Encoding in JSKOS and RDF</h3>
    <p>
      The BARTOC data model is encoded in JSKOS
      and transformed to RDF.
    </p>
  </section>

  <section>
    <h3>Publications</h3>
    <ul>
      <li>
        Voß, Jakob; Ledl, Andreas and Balakrishnan, U.: Uniform description and access to Knowledge Organization Systems with BARTOC and JSKOS. In: Proceedings of TOTh conference 2016
        <a href="https://doi.org/10.5281/zenodo.438019">https://doi.org/10.5281/zenodo.438019</a>
      </li>
    </ul>
  </section>
</template>

<script setup>
defineOptions({ name: "ModelPage" })
</script>
