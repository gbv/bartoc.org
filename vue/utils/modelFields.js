import fields from "../../data/fields.json"
import jskos from "../../data/jskos-context-3771694.json"
import bartocContext from "../../static/context.json"

const namespaces = {
  dcat: "http://www.w3.org/ns/dcat#",
  dct: "http://purl.org/dc/terms/",
  foaf: "http://xmlns.com/foaf/0.1/",
  owl: "http://www.w3.org/2002/07/owl#",
  rdf: "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  schema: "http://schema.org/",
  skos: "http://www.w3.org/2004/02/skos/core#",
  void: "http://rdfs.org/ns/void#",
}

const fieldLabels = {
  api: "Vocabulary services",
  definition: "Abstracts",
  kosTypes: "KOS types",
  url: "URL",
  uriPattern: "URI pattern",
  versionOf: "Edition of",
}

// Add identity, membership and nested fields that the editor help does not cover.
const structuralFields = {
  "Resource URI": ["uri", "Identifies the resource in JSKOS and JSON-LD."],
  "Concept membership": ["inScheme", "Terminologies to which a concept belongs."],
  "Collection members": ["schemes", "Terminologies explicitly listed by a collection."],
  "Direct download": ["distributions[].download", "URL of a downloadable file."],
  "Publication URL": ["distributions[].accessURL", "URL of a landing page or service providing access."],
  "Distribution format": ["distributions[].format", "URI of the distribution's data format."],
  "Distribution MIME type": ["distributions[].mimetype", "Internet media type of the distribution."],
  "Distribution version": ["distributions[].version", "Version of this form of the terminology."],
  "Distribution license": ["distributions[].license", "Licenses that apply to the distribution."],
  "Service API type": ["services[].api", "URI identifying the API type or standard."],
  "Service endpoint": ["services[].endpoint", "URL at which the API is available."],
}

function resolveMapping(entry) {
  // Keep the predicate URI for links and record whether it points in reverse.
  const uri = typeof entry === "string" ? entry : entry?.["@reverse"] ?? entry?.["@id"]
  if (!uri) {
    return null
  }
  const namespace = Object.entries(namespaces).find(([, base]) => uri.startsWith(base))
  const label = namespace ? `${namespace[0]}:${uri.slice(namespace[1].length)}` : uri
  return { uri, label, inverse: Boolean(entry?.["@reverse"]) }
}

function propertyMapping(property) {
  // The documented nested fields use context terms such as "download".
  // The parent also needs a mapping for the nested value to appear in the export.
  const term = property.split(".").at(-1)
  const exported = resolveMapping(bartocContext[term])
  const standard = resolveMapping(jskos["@context"][term])
  const predicates = []
  if (exported) {
    predicates.push({ ...exported, exported: true })
  }
  // Show the standard mapping separately only if it differs from BARTOC's.
  if (standard && (standard.uri !== exported?.uri || standard.inverse !== exported?.inverse)) {
    predicates.push({ ...standard, exported: false })
  }
  return { property, predicates }
}

// Keep each JSKOS property paired with its RDF mappings, even for shared fields like Title.
export const modelFields = [
  ...Object.entries(fields).map(([field, { description, jskos }]) => ({
    field: fieldLabels[field] ?? field.replace(/[A-Z]/g, char => ` ${char.toLowerCase()}`).replace(/^./, char => char.toUpperCase()),
    description: description.en,
    mappings: jskos.map(propertyMapping),
  })),
  ...Object.entries(structuralFields).map(([field, [property, description]]) => ({
    field,
    description,
    mappings: [propertyMapping(property)],
  })),
]
