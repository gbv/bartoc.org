#!/usr/bin/env node

import fs from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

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
])

export async function harvestRegistries({
  selector,
  fetchImpl = fetch,
  createService = service => cdk.initializeRegistry(service),
  destination = path.resolve("data/harvested"),
} = {}) {
  const url = new URL("registries?limit=1000", config.backend.api).href
  const response = await fetchImpl(url)
  if (!response.ok) {
    throw new Error(`Could not load registries (${response.status} ${response.statusText})`)
  }
  const registries = await response.json()
  if (!Array.isArray(registries)) {
    throw new Error("The registries API did not return an array")
  }

  const result = { registries: 0, harvested: 0, failed: 0 }

  for (const registry of registries) {
    const id = registry.uri?.replace(/\/$/, "").split("/").pop()
    if (registry.endDate || ignore.has(registry.uri) ||
        (selector && selector !== registry.uri && selector !== id)) {
      continue
    }
    const services = registry.services?.filter(({ api, endpoint }) =>
      supported.has(api) && endpoint,
    ) || []
    if (!services.length) {
      continue
    }
    result.registries++

    for (const [index, { api, endpoint }] of services.entries()) {
      const type = api.split("/").pop()
      const file = path.join(
        destination,
        id,
        `${String(index + 1).padStart(2, "0")}-${type}.json`,
      )

      console.log(`${registry.prefLabel?.en || registry.uri}: ${endpoint}`)

      try {
        const service = createService({ api, endpoint, timeout: 30000 })
        service.logRequest = url => console.log(url)
        const schemes = type === "jskos"
          ? await service.getSchemes({ params: { limit: 9999 } })
          : await service.getSchemes()

        if (!Array.isArray(schemes) || !schemes.length) {
          throw new Error("The service returned no terminologies")
        }

        const snapshot = {
          registry: registry.uri,
          api,
          endpoint,
          harvestedAt: new Date().toISOString(),
          schemes: schemes.map(scheme => {
            const record = { ...scheme }
            delete record._registry
            return record
          }),
        }
        await fs.mkdir(path.dirname(file), { recursive: true })
        const temporary = `${file}.tmp`
        await fs.writeFile(temporary, `${JSON.stringify(snapshot, null, 2)}\n`)
        await fs.rename(temporary, file)

        result.harvested++
        console.log(`${schemes.length} terminologies written to ${file}`)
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

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
    console.log("Usage: node bin/registry-harvest.js [BARTOC registry ID or URI]")
    process.exitCode = args.length > 1 ? 1 : 0
  } else {
    try {
      const result = await harvestRegistries({ selector: args[0] })
      console.log(
        `Harvested ${result.harvested} service(s) from ${result.registries} registry record(s); ${result.failed} failed.`,
      )
      if (result.failed) {
        process.exitCode = 1
      }
    } catch (error) {
      console.error(error.message)
      process.exitCode = 1
    }
  }
}
