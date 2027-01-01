import { API_ENDPOINTS } from "../data/apiContent";
import openapi from "../../public/openapi.json";
import { onRequest } from "../../functions/api/v1/_middleware";
import { describePage } from "./seo";

// jsdom has no fetch classes, so this stands in for the Workers Response.
beforeEach(() => {
  global.Response = class {
    constructor(body, { status = 200, headers = {} } = {}) {
      this.body = body;
      this.status = status;
      this.headers = new Map(headers instanceof Map ? headers : Object.entries(headers));
    }
  };
});
afterEach(() => { delete global.Response; });

test("every documented endpoint and parameter is in the OpenAPI file", () => {
  for (const { path, params, example } of API_ENDPOINTS) {
    const known = (openapi.paths[path].get.parameters || []).map((p) => p.name);
    expect(params.map(([name]) => name).sort()).toEqual([...known].sort());
    const url = new URL(example, "https://site.dev");
    expect(url.pathname).toBe(path);
    for (const name of url.searchParams.keys()) expect(known).toContain(name);
  }
});

test("the developers page has crawlable endpoint text", () => {
  const html = describePage("/developers", null).body();
  for (const { path } of API_ENDPOINTS) expect(html).toContain(path);
});

test("preflight requests are allowed without running the endpoint", async () => {
  const next = jest.fn();
  const res = await onRequest({ request: { method: "OPTIONS" }, next });
  expect(next).not.toHaveBeenCalled();
  expect(res.status).toBe(204);
  expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(res.headers.get("Access-Control-Allow-Headers")).toBe("*");
});

test("other websites can read error responses", async () => {
  const next = async () => new Response("{}", { status: 500, headers: { "Content-Type": "application/json" } });
  const res = await onRequest({ request: { method: "GET" }, next });
  expect(res.status).toBe(500);
  expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(res.headers.get("Content-Type")).toBe("application/json");
});
