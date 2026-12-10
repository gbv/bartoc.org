import express from "express"
import request from "supertest"
import { expect, it } from "vitest"
import createCollectionsRoute from "../../routes/collections.js"

it.each([
  { sources: [] },
  { sources: [{ prefLabel: { en: "Example source" }, endpoint: "https://example.org/collections/" }] },
])(
  "passes configured sources and the requested endpoint to the SSR page: %j",
  async ({ sources }) => {
    const app = express()
    app.use(createCollectionsRoute({
      sources,
      render: async (_req, res, locals) => res.json(locals),
    }))
    const endpoint = "https://example.org/collections/"
    const response = await request(app).get("/collections").query({ endpoint }).expect(200)

    expect(response.body).toEqual({
      title: "Terminology Collections",
      vuePage: "collections",
      vuePageProps: { sources, endpoint },
    })
  },
)
