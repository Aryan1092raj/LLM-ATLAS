import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import { radarBenchmarks } from "../lib/format";
import RankingsPage from "./RankingsPage";

const model = (id, score, extra, price) => ({
  id,
  name: id.toUpperCase(),
  companyName: "Acme",
  companyKey: "acme",
  benchmarks: [{ benchmark_name: "Arena-ELO", score, source_url: "https://example.com/board", fetched_at: "2027-01-01", ...extra }],
  pricing: price ? [{ provider: "openrouter", fetched_at: "2027-01-01", ...price }] : []
});

const models = [
  model("low", 1200, { score_lower: 1190, score_upper: 1210 }, { input_price_per_m: 1, output_price_per_m: 1 }),
  model("top", 1400, { score_lower: 1390, score_upper: 1410, sample_count: 12345, published_at: "2026-12-30" }, { input_price_per_m: 2, output_price_per_m: 10 }),
  model("close", 1395, { score_lower: 1385, score_upper: 1405 })
];

const open = (path) =>
  render(
    <DataContext.Provider value={{ allModels: models }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/rankings" element={<RankingsPage />} />
          <Route path="/rankings/:slug" element={<RankingsPage />} />
        </Routes>
      </MemoryRouter>
    </DataContext.Provider>
  );
const bodyRows = () => screen.getAllByRole("row").slice(1);

test("lists models best first and marks only those that overlap the leader", () => {
  open("/rankings/overall");
  const [first, second, third] = bodyRows();
  expect(within(first).getByRole("link", { name: "TOP" })).toHaveAttribute("href", "/model/top");
  expect(first).toHaveTextContent("1390 to 1410");
  expect(first).toHaveTextContent((12345).toLocaleString());
  expect(first).toHaveTextContent("$8.00");
  expect(first).not.toHaveTextContent("No clear lead");
  expect(second).toHaveTextContent("No clear lead");
  expect(second).toHaveTextContent("No current price");
  expect(third).not.toHaveTextContent("No clear lead");
});

test("shows the source, the publish date and the Arena credit", () => {
  open("/rankings/overall");
  expect(screen.getByText(/Published .*2026/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Source data" })).toHaveAttribute("href", "https://example.com/board");
  expect(screen.getByRole("link", { name: /CC BY 4.0/ })).toBeInTheDocument();
});

test("prices the workload from the URL", () => {
  open("/rankings/overall?price=workload&input=1&output=1");
  expect(bodyRows()[0]).toHaveTextContent("$12.00");
});

test("says when a board has no rows", () => {
  open("/rankings/agents");
  expect(screen.getByText("No scores on this board yet.")).toBeInTheDocument();
  expect(screen.queryByRole("table")).toBeNull();
});

test("best value reads the workload from the URL and reacts to edits", () => {
  open("/rankings/value?input=1&output=0");
  expect(bodyRows()).toHaveLength(1);
  expect(bodyRows()[0]).toHaveTextContent("TOP");
  fireEvent.click(screen.getByRole("button", { name: "Best at each price" }));
  expect(bodyRows()).toHaveLength(2);
  expect(bodyRows()[0]).toHaveTextContent("$1.00");
  fireEvent.change(screen.getByLabelText(/Uncached input tokens/), { target: { value: "3" } });
  expect(bodyRows()[0]).toHaveTextContent("$3.00");
});

test("the radar leaves out Arena category and agent boards", () => {
  const benchmarks = ["MMLU", "Arena-ELO", "Arena-ELO-Math", "Arena-ELO-Coding", "Arena-Agent"].map((benchmark_name) => ({ benchmark_name, score: 1 }));
  expect(radarBenchmarks([{ benchmarks }])).toEqual(["Arena-ELO", "MMLU"]);
});
