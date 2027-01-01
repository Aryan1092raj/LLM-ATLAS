import { toWorkload } from "./WorkloadFields";
import { workloadCost } from "../lib/rankings";

test("uncached and cached input add up, and each is billed at its own price", () => {
  const workload = toWorkload({ input: "2", cached: "8", output: "2" });
  expect(workload).toEqual({ input: 10, cached: 8, output: 2 });
  const price = { input_price_per_m: 1, output_price_per_m: 5, cache_read_price_per_m: 0.1 };
  expect(workloadCost({ pricing: [price] }, workload)).toBeCloseTo(2 * 1 + 8 * 0.1 + 2 * 5);
});
