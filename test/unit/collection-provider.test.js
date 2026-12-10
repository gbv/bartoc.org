import { afterEach, expect, it, vi } from "vitest"
import axios from "axios"
import { applyTs4NfdiWorkaround } from "../../vue/utils/collectionProvider.js"

const source = {
  api: "http://bartoc.org/api-type/mod",
  endpoint: "https://terminology.services.base4nfdi.de/api-gateway/",
}

afterEach(() => vi.unstubAllEnvs())

it("overrides Accept and skips additional SDK parameters for TS4NFDI in development", async () => {
  vi.stubEnv("DEV", true)
  const provider = { axios: axios.create() }
  applyTs4NfdiWorkaround(provider, source)
  let request
  await provider.axios.get("/collections/", {
    headers: { Accept: "application/json" },
    adapter: async config => {
      request = config
      return { data: [], status: 200, statusText: "OK", headers: {}, config }
    },
  })
  expect(request._skipAdditionalParameters).toBe(true)
  expect(request.headers.get("Accept")).toBe("*/*")
})

it.each([
  { dev: false, service: source },
  { dev: true, service: { ...source, endpoint: "https://other.example/" } },
  { dev: true, service: { ...source, api: "http://bartoc.org/api-type/jskos" } },
])("leaves other providers and production unchanged: %j", ({ dev, service }) => {
  vi.stubEnv("DEV", dev)
  const provider = { axios: axios.create() }
  const use = vi.spyOn(provider.axios.interceptors.request, "use")
  applyTs4NfdiWorkaround(provider, service)
  expect(provider.axios.defaults._skipAdditionalParameters).toBeUndefined()
  expect(use).not.toHaveBeenCalled()
})
