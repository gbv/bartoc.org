#!/usr/bin/env node

import { harvestRegistries } from "../src/registryHarvest.js"

const args = process.argv.slice(2)
if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
  console.log("Usage: node bin/registry-harvest.js [BARTOC registry ID, URI, or JSON file]")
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
