#!/usr/bin/env node

import { generateReports } from "../src/registryReport.js"

const args = process.argv.slice(2)

if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
  console.log("Usage: node bin/registry-report.js [BARTOC registry ID or URI]")
  process.exitCode = args.length > 1 ? 1 : 0
} else {
  try {
    const report = await generateReports({ selector: args[0] })
    console.log(`Registries: ${report.registries}`)
    console.log(`Terminologies: ${report.total}`)
    console.log(`Matched: ${report.matched}`)
    console.log(`Unmatched: ${report.unmatched}`)
    console.log(`Ambiguous: ${report.ambiguous}`)
    console.log(`Distinct unambiguous BARTOC matches: ${report.distinctMatches}`)
    console.log(`Reports written to ${report.output}`)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
