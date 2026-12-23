import { webcrypto } from "crypto";
import { TextEncoder } from "util";
import { onRequestGet } from "../../functions/api/admin/stats";

const PASSWORD = "a-long-enough-password";
const env = { ADMIN_PASSWORD: PASSWORD, CF_ACCOUNT_ID: "acc", CF_API_TOKEN: "tok" };
const call = (envVars, password, days = 7) =>
  onRequestGet({
    env: envVars,
    request: {
      url: `https://site.dev/api/admin/stats?days=${days}`,
      headers: { get: () => (password ? `Bearer ${password}` : null) }
    }
  });

beforeEach(() => {
  Object.defineProperty(global, "crypto", { value: webcrypto, configurable: true });
  global.TextEncoder = TextEncoder;
  global.Response = class {
    constructor(body, init) { this.body = JSON.parse(body); this.status = init.status; }
  };
  const group = { count: 5, sum: { visits: 2 }, dimensions: { date: "2026-01-01", requestPath: "/" } };
  const account = { total: [group], byDay: [group], pages: [group], referrers: [], countries: [], devices: [] };
  global.fetch = jest.fn(async () => ({ status: 200, json: async () => ({ data: { viewer: { accounts: [account] } } }) }));
});

test.each([
  ["no secrets", {}, PASSWORD, 503],
  ["short admin password", { ...env, ADMIN_PASSWORD: "short" }, "short", 503],
  ["no password sent", env, "", 401],
  ["wrong password", env, "wrong", 401]
])("%s is refused without calling Cloudflare", async (_, envVars, password, status) => {
  expect((await call(envVars, password)).status).toBe(status);
  expect(global.fetch).not.toHaveBeenCalled();
});

test("the right password returns the numbers", async () => {
  const resp = await call(env, PASSWORD);
  expect(resp.status).toBe(200);
  expect(resp.body).toMatchObject({
    total: { views: 5, visits: 2 },
    byDay: [{ label: "2026-01-01", views: 5, visits: 2 }],
    pages: [{ label: "/", views: 5, visits: 2 }]
  });
});

test("unknown periods are refused", async () => {
  expect((await call(env, PASSWORD, 9999)).status).toBe(400);
});
