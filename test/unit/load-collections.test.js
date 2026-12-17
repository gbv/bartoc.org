import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { AxiosError } from "axios"
import { cdk } from "cocoda-sdk"
import { loadCollections } from "../../vue/utils/loadCollections.js"

const source = { api: "http://bartoc.org/api-type/mod", endpoint: "https://example.org/api/" }
const initialize = cdk.initializeRegistry.bind(cdk)
const uri = "https://example.org/collection"
let adapter

beforeEach(() => {
  adapter = vi.fn(async config => ({
    data: [{ "@id": uri, label: "Example", terminologies: [] }], headers: {}, config, status: 200,
  }))
  vi.spyOn(cdk, "initializeRegistry").mockImplementation(config => {
    const provider = initialize(config)
    provider.axios.defaults.adapter = adapter
    return provider
  })
})
afterEach(() => vi.restoreAllMocks())

it("applies the optional lookup timeout to SDK HTTP requests without mutating the source", async () => {
  const collections = await loadCollections(source, "", { timeout: 5000 })
  expect(collections).toHaveLength(1)
  expect(collections[0]).toMatchObject({ uri, schemes: [] })
  expect(adapter).toHaveBeenCalledTimes(1)
  expect(adapter.mock.calls[0][0].timeout).toBe(5000)
  expect(source).not.toHaveProperty("timeout")
})

it.each([403, 500])("propagates HTTP %i without retrying the reverse lookup", async status => {
  adapter.mockImplementation(async config => {
    throw new AxiosError(`HTTP ${status}`, "ERR_BAD_RESPONSE", config, {}, { status, config })
  })
  await expect(loadCollections(source, "", { timeout: 5000 })).rejects.toMatchObject({ code: status })
  expect(adapter).toHaveBeenCalledTimes(1)
})

it("propagates a timeout instead of returning an empty list", async () => {
  adapter.mockImplementation(async config => {
    throw new AxiosError("timeout of 5000ms exceeded", "ECONNABORTED", config, {})
  })
  await expect(loadCollections(source, "", { timeout: 5000 })).rejects.toMatchObject({
    relatedError: { code: "ECONNABORTED" },
  })
  expect(adapter).toHaveBeenCalledTimes(1)
})

it("accepts a successful empty list without a count header", async () => {
  adapter.mockImplementation(async config => ({ data: [], headers: {}, config, status: 200 }))
  expect(await loadCollections(source, "", { timeout: 5000 })).toHaveLength(0)
  expect(adapter).toHaveBeenCalledTimes(1)
})
