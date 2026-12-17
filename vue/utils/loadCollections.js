import { cdk, addAllProviders } from "cocoda-sdk"

addAllProviders()

export async function loadCollections(source, uri = "", { timeout } = {}) {
  if (!source.api || !source.endpoint) {
    throw new Error("This source does not support loading collections.")
  }
  // The SDK uses the source timeout for its Axios instance, including init().
  const provider = cdk.initializeRegistry(timeout ? { ...source, timeout } : source)
  if (timeout) {
    // Optional metadata should not wait for the SDK's automatic retries.
    provider.setRetryConfig({ count: 0 })
  }
  await provider.init()
  if (!provider.has.registries || (uri && typeof provider.getRegistry !== "function")) {
    throw new Error("This source does not support loading collections.")
  }
  if (!uri && source.api === "http://bartoc.org/api-type/mod") {
    // SDK 3.9.2 drops empty arrays unless its internal count metadata is present.
    provider.axios.interceptors.response.use(data => {
      if (Array.isArray(data) && data.length === 0) {
        data._totalCount ??= 0
      }
      return data
    })
  }
  const result = uri
    ? [await provider.getRegistry({ registry: { id: uri } })].filter(Boolean)
    : await provider.getRegistries()
  if (!Array.isArray(result)) {
    throw new Error("The source returned invalid collection data.")
  }
  return result
}
