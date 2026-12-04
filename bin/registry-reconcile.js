#!/usr/bin/env node

import { reconcileRegistries } from "../src/registryReconcile.js"

const args = process.argv.slice(2)

if (args.length > 1 || args[0] === "--help" || args[0] === "-h") {
  console.log("Usage: node bin/registry-reconcile.js [BARTOC registry ID or URI]")
  process.exitCode = args.length > 1 ? 1 : 0
} else {
  try {
    const { written, failed } = await reconcileRegistries({ selector: args[0] })
    console.log(`Reconciled ${written} snapshot(s), ${failed} failed.`)
    if (failed) {
      process.exitCode = 1
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
