#!/usr/bin/env node

import fs from "fs"

import { cdk, addAllProviders } from "cocoda-sdk"
addAllProviders()


// TODO: fectch via API instead of loading local file (only for testing)
// import config from "../config/index.js"
// const api = `http://localhost:${config.port}/api/`
const registries = fs.readFileSync("./data/registries.ndjson", "utf8").toString().split("\n").filter(Boolean).map(line => JSON.parse(line))

// TODO: don't hardcode this list?
const supported = new Set(["jskos", "ols", "skosmos"].map(n => `http://bartoc.org/api-type/${n}`))
const ignore = new Set([
  "http://bartoc.org/en/node/2054", // BARTOC
  "http://bartoc.org/en/node/18926", // coli-conc
  "https://bartoc.org/en/node/18943", // BARTOC Skosmos
  // "http://bartoc.org/en/node/19999", // DANTE
])

for (let registry of registries) {
  if (!registry.services?.length || registry.endDate || ignore.has(registry.uri)) {
    continue
  }

  for (let { api, endpoint } of registry.services) {
    if (!supported.has(api)) {
      continue
    }
    const service = cdk.initializeRegistry({ api, endpoint })
    service.logRequest = url => console.error(url) // for logging/debugging

    console.log("----------------------")
    console.log(`${registry.prefLabel.en} ${endpoint}`)
    console.log("")

    await service.getSchemes()
      .then(schemes => {
        console.log(`${schemes.length} schemes...`)
        for (let scheme of schemes) {
          const name = Object.values(scheme.prefLabel)[0]
          const ids = [scheme.uri, ...(scheme.identifier||[])].filter(Boolean)
          console.log(name, ids)
          // TODO: lookup ID in BARTOC for match
          // Found => adjust listedIn
          // Not found => error report
        }
      })
      .catch(() => {
        console.error("ERROR")
      })
  }
}
