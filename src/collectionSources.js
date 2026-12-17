// Only these public fields are needed to select and initialize collection sources.
export function publicCollectionSources(sources) {
  return sources.map(({ prefLabel, api, endpoint, accessURL, download }) => ({
    prefLabel, api, endpoint, accessURL, download,
  }))
}
