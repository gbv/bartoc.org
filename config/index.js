import defaultsDeep from "lodash.defaultsdeep"
import { cdk } from "cocoda-sdk"
import { validateSparqlEndpoint } from "./utils.js"

// to load local JSON files
import { createRequire } from "module"
const readJSON = createRequire(import.meta.url)

// Load default config
const configDefault = readJSON("./config.default.json")

// Current environment
const env = process.env.NODE_ENV || "development"
// Load environment config
let configEnv
try {
  configEnv = readJSON(`./config.${env}.json`)
} catch (error) {
  configEnv = {}
}
// Load user config
let configUser
try {
  // Don't load user config for test environment
  if (env === "test") {
    throw new Error()
  }
  configUser = readJSON("./config.json")
} catch (error) {
  configUser = {}
}

const config = defaultsDeep({ env }, configEnv, configUser, configDefault)

config.sparqlExamples = configEnv.sparqlExamples ?? configUser.sparqlExamples ?? configDefault.sparqlExamples
// Replace the source list as a whole so an empty array can disable collections.
config.collections = configEnv.collections ?? configUser.collections ?? configDefault.collections
config.sparql = validateSparqlEndpoint(config.sparql)

// Logging functions
config.log = (...args) => {
  if (env !== "test" && config.verbosity) {
    console.log(...args)
  }
}
config.warn = (...args) => {
  if (env !== "test" && config.verbosity) {
    console.warn(...args)
  }
}
config.error = (...args) => {
  if (env !== "test" && config.verbosity) {
    console.error(...args)
  }
}

// Set baseUrl to localhost if not set
if (!config.baseUrl) {
  config.baseUrl = `http://localhost:${config.port}/`
}
if (!config.baseUrl.endsWith("/")) {
  config.baseUrl += "/"
}

config.vue.assetPrefix = env === "development" ? "/" : "/dist/"

// Initalize cocoda-sdk registry to access jskos-server backend
config.registry = cdk.initializeRegistry(config.backend)

export default config
