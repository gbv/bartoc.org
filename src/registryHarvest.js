import fs from "node:fs/promises"
import path from "node:path"

import { cdk, addAllProviders } from "cocoda-sdk"

import config from "../config/index.js"

addAllProviders()

const supported = new Set(["jskos", "ols", "skosmos"].map(name =>
  `http://bartoc.org/api-type/${name}`,
))

const ignore = new Set([
  "http://bartoc.org/en/node/2054", // BARTOC
  "http://bartoc.org/en/node/18926", // coli-conc
  "http://bartoc.org/en/node/18943", // BARTOC Skosmos
  "http://bartoc.org/en/node/18935", // NFDI4Ing is now a TIB collection
])

export async function harvestRegistry(registry, service, createService = config => cdk.initializeRegistry(config)) {
  const { api, endpoint } = service
  const type = api.split("/").pop()
  const provider = createService({ api, endpoint, timeout: 30000 })
  provider.logRequest = url => console.log(url)
  const schemes = type === "jskos"
    ? await provider.getSchemes({ params: { limit: 9999 } })
    : await provider.getSchemes()

  if (!Array.isArray(schemes) || !schemes.length) {
    throw new Error("The service returned no terminologies")
  }

  return {
    uri: registry.uri,
    services: [{ api, endpoint }],
    created: new Date().toISOString(),
    schemes: schemes.map(scheme => {
      const record = { ...scheme }
      delete record._registry
      return record
    }),
  }
}

export async function harvestRegistries({
  selector,
  fetchImpl = fetch,
  createService,
  destination = path.resolve("data/harvested"),
} = {}) {
  const fromFile = selector?.endsWith(".json")
  let registries
  if (fromFile) {
    const registry = JSON.parse(await fs.readFile(selector, "utf8"))
    if (typeof registry?.uri !== "string" || Array.isArray(registry)) {
      throw new Error("The JSON file must contain one registry object with a URI")
    }
    registries = [registry]
  } else {
    const url = new URL("registries?limit=1000", config.backend.api).href
    const response = await fetchImpl(url)
    if (!response.ok) {
      throw new Error(`Could not load registries (${response.status} ${response.statusText})`)
    }
    registries = await response.json()
    if (!Array.isArray(registries)) {
      throw new Error("The registries API did not return an array")
    }
  }

  const result = { registries: 0, harvested: 0, failed: 0 }

  for (const registry of registries) {
    const id = registry.uri?.replace(/\/$/, "").split("/").pop()
    if (registry.endDate || ignore.has(registry.uri) ||
        (selector && !fromFile && selector !== registry.uri && selector !== id)) {
      continue
    }
    const seen = new Set()
    const services = registry.services?.filter(({ api, endpoint }) => {
      if (!supported.has(api) || !endpoint || seen.has(api)) {
        return false
      }
      seen.add(api)
      return true
    }) || []
    if (!services.length) {
      continue
    }
    result.registries++

    for (const { api, endpoint } of services) {
      const type = api.split("/").pop()
      const file = path.join(destination, `${id}-${type}.json`)

      console.log(`${registry.prefLabel?.en || registry.uri}: ${endpoint}`)

      try {
        const snapshot = await harvestRegistry(registry, { api, endpoint }, createService)
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temporary = `${file}.tmp`
        await fs.writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`)
        await fs.rename(temporary, file)

        result.harvested++
        console.log(`${snapshot.schemes.length} terminologies written to ${file}`)
      } catch (error) {
        result.failed++
        console.error(`${registry.uri} ${endpoint}: ${error.message}`)
      }
    }
  }

  if (selector && !result.registries) {
    throw new Error(`No supported registry found for ${selector}`)
  }
  return result
}
