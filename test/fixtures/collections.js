export const collectionRegistries = [
  {
    uri: "https://collections.example.org/health",
    type: ["http://www.w3.org/ns/dcat#Catalog"],
    prefLabel: { en: "Zeta Health" },
    schemes: Array.from({ length: 12 }, (_, index) => ({ uri: `https://vocab.example.org/health/${index}` })),
  },
  {
    uri: "https://collections.example.org/science?language=en&subject=earth#terms",
    type: ["http://www.w3.org/ns/dcat#Catalog"],
    prefLabel: { en: "Alpha Science", de: "Naturwissenschaften" },
    definition: {
      en: ["A curated collection of geology vocabularies."],
      de: ["Ausgewählte Geowissenschaften."],
    },
    schemes: [{ uri: "https://vocab.example.org/geology" }, { uri: "https://vocab.example.org/geography" }],
  },
  {
    uri: "https://collections.example.org/empty",
    type: ["http://www.w3.org/ns/dcat#Catalog"],
    prefLabel: { en: "Empty Collection" },
    scopeNote: { en: ["No terminologies have been added yet."] },
    schemes: [],
  },
  {
    uri: "https://collections.example.org/metadata-only",
    type: ["http://www.w3.org/ns/dcat#Catalog"],
    prefLabel: { en: "Metadata Only" },
  },
]
