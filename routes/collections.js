import express from "express"

// Render configured sources without requesting external collection data.
export default function createCollectionsRoute({ sources = [], render }) {
  const router = express.Router()

  router.get("/collections", (req, res, next) => render(req, res, {
    title: "Terminology Collections",
    vuePage: "collections",
    vuePageProps: {
      sources,
      endpoint: req.query.endpoint === undefined ? null : typeof req.query.endpoint === "string" ? req.query.endpoint : "",
      uri: typeof req.query.uri === "string" ? req.query.uri : "",
    },
  }).catch(next))

  return router
}
