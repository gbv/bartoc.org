import express from "express"
import request from "supertest"
import { expect, it } from "vitest"
import createCollectionsRoute from "../../routes/collections.js"

it.each([
  { sources: [] },
  { sources: [{ prefLabel: { en: "Example source" }, endpoint: "https://example.org/collections/" }] },
])(
  "passes configured sources, endpoint and collection URI to the SSR page: %j",
  async ({ sources }) => {
    const app = express()
    app.use(createCollectionsRoute({
      sources,
      render: async (_req, res, locals) => res.json(locals),
    }))
    const endpoint = "https://example.org/collections/"
    const uri = "https://example.org/collection?subject=earth&language=en#terms"
    const response = await request(app).get("/collections").query({ endpoint, uri }).expect(200)

    expect(response.body).toEqual({
      title: "Terminology Collections",
      vuePage: "collections",
      vuePageProps: { sources, endpoint, uri },
    })
  },
)

it("ignores non-string query parameters and defaults missing parameters", async () => {
  const app = express()
  app.use(createCollectionsRoute({ render: async (_req, res, locals) => res.json(locals.vuePageProps) }))
  for (const query of ["", "?endpoint=a&endpoint=b&uri[x]=value"]) {
    const response = await request(app).get(`/collections${query}`).expect(200)
    expect(response.body).toEqual({ sources: [], endpoint: "", uri: "" })
  }
})
