import { JSDOM } from "jsdom"
import { expect, it } from "vitest"
import { renderVuePage } from "../../vue/entry-server.js"

it("renders registry harvest statistics from the summary on the server", async () => {
  const uri = "http://bartoc.org/en/node/42"
  const created = "2026-12-01T10:00:00.000Z"
  const summary = {
    generatedAt: "2026-12-02T10:00:00.000Z",
    registryCount: 144,
    rows: [
      { uri, title: "Example Registry", api: "http://bartoc.org/api-type/jskos", total: 517,
        matched: 30, ambiguous: 2, matchRate: 5.8, file: "42-jskos.json", created },
      { uri, title: "Example Registry", api: "http://bartoc.org/api-type/ols", total: 9,
        matched: 0, ambiguous: 0, matchRate: 0, file: "42-ols.json", created },
    ],
  }
  const html = await renderVuePage({ page: "registryStats", pageProps: { summary } })
  const document = new JSDOM(html).window.document
  const rows = [...document.querySelectorAll("tbody tr")]

  expect(document.querySelector("h1").textContent).toBe("Registry Statistics")
  expect(document.querySelector("main p").textContent.replace(/\s+/g, " ")).toContain("1 of 144 registries")
  expect(document.querySelector("a[href='/registries']")).not.toBeNull()
  expect([...document.querySelectorAll("thead th")].map(th => th.textContent.trim())).toEqual([
    "Registry", "API type", "Terminologies", "Matched", "Ambiguous", "Matched %", "Details", "Harvested",
  ])
  expect(rows[0].querySelector("th a").getAttribute("href")).toBe("/en/node/42")
  expect(rows.map(row => [...row.cells].slice(0, 7).map(cell => cell.textContent.trim())))
    .toEqual([
      ["Example Registry", "JSKOS", "517", "30", "2", "5.80%", "JSON"],
      ["Example Registry", "OLS", "9", "0", "0", "0.00%", "JSON"],
    ])
  expect(rows[0].querySelector("td a").getAttribute("href")).toBe("/data/reconciled/42-jskos.json")
  expect(rows[0].querySelector("time").getAttribute("datetime")).toBe(created)
  expect(document.querySelector("a[href='/data/registry-reports/summary.json']")).not.toBeNull()
})

it("shows a placeholder when no summary exists", async () => {
  const html = await renderVuePage({ page: "registryStats" })
  const document = new JSDOM(html).window.document

  expect(document.body.textContent).toContain("Registry harvesting statistics are currently unavailable.")
  expect(document.querySelector("table")).toBeNull()
})
