import { onRequest as architectures } from "../../functions/api/v1/architectures";
import { onRequest as benchmarks } from "../../functions/api/v1/benchmarks";
import { onRequest as models } from "../../functions/api/v1/models";
import { onRequest as feed } from "../../functions/feed.xml";

beforeEach(() => {
  global.Response = class {
    constructor(body, { status = 200, headers = {} } = {}) { Object.assign(this, { body, status, headers }); }
  };
});
afterEach(() => { delete global.Response; });

const call = (handler, path, asset) => handler({ request: { url: `https://x.dev${path}` }, env: { ASSETS: { fetch: async () => asset } } });

test.each([["architectures", architectures], ["benchmarks", benchmarks], ["models", models]])("%s reports a data file that did not load", async (name, handler) => {
  const res = await call(handler, `/api/v1/${name}`, { ok: false, status: 503 });
  expect(res.status).toBe(500);
  expect(JSON.parse(res.body).error).toBe("data.json returned HTTP 503");
});

test("an unknown architecture is not cached", async () => {
  const res = await call(architectures, "/api/v1/architectures?model=nope", { ok: true, json: async () => ({ companies: {} }) });
  expect(res.status).toBe(404);
  expect(res.headers["Cache-Control"]).toBe("no-store");
});

test("the feed escapes its error text", async () => {
  const res = await call(feed, "/feed.xml", { ok: true, json: async () => { throw new Error("Unexpected token '<'"); } });
  expect(res.status).toBe(500);
  expect(res.body).toBe("<error>Unexpected token &apos;&lt;&apos;</error>");
});
