import express from "express"
import request from "supertest"
import { expect, it } from "vitest"
import createCollectionsRoute from "../../routes/collections.js"

it("passes configured sources and decoded query parameters to the SSR page", async () => {
  const app = express()
  const sources = [{ endpoint: "https://example.org/collections/" }]
  app.use(createCollectionsRoute({ sources, render: async (_req, res, locals) => res.json(locals) }))
  const endpoint = sources[0].endpoint
  const uri = "https://example.org/collection?subject=earth&language=en#terms"
  const response = await request(app).get("/collections").query({ endpoint, uri }).expect(200)
  expect(response.body.vuePage).toBe("collections")
  expect(response.body.vuePageProps).toEqual({ sources, endpoint, uri })
})

it("defaults missing configuration and rejects non-string query parameters", async () => {
  const app = express()
  app.use(createCollectionsRoute({ render: async (_req, res, locals) => res.json(locals.vuePageProps) }))
  for (const query of ["", "?endpoint=a&endpoint=b&uri[x]=value"]) {
    const response = await request(app).get(`/collections${query}`).expect(200)
    expect(response.body).toEqual({ sources: [], endpoint: "", uri: "" })
  }
})
