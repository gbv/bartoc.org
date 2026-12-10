// TODO: Remove this development workaround once gbv/cocoda-sdk#112 is fixed.
export function applyTs4NfdiWorkaround(provider, source) {
  if (import.meta.env.DEV &&
      source.api === "http://bartoc.org/api-type/mod" &&
      source.endpoint === "https://terminology.services.base4nfdi.de/api-gateway/") {
    provider.axios.defaults._skipAdditionalParameters = true
    provider.axios.interceptors.request.use(config => {
      config.headers.set("Accept", "*/*")
      return config
    })
  }
}
