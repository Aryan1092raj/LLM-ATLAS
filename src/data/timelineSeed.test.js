import { modelDate } from "./timelineSeed";

test("uses only dates we have evidence for", () => {
  expect(modelDate({ id: "anthropic/claude-3-opus", name: "Claude 3 Opus" })).toEqual({ date: "2024-02-29", listed: false });
  expect(modelDate({ id: "acme/one-20260420", name: "One" })).toEqual({ date: "2026-04-20", listed: false });
  expect(modelDate({ id: "acme/one-2024-11-20", name: "One" })).toEqual({ date: "2024-11-20", listed: false });
  expect(modelDate({ id: "acme/two", name: "Two", listed_at: "2026-05-01" })).toEqual({ date: "2026-05-01", listed: true });
  expect(modelDate({ id: "acme/three", name: "Three", _added_at: "2026-07-29" })).toBeNull();
});
