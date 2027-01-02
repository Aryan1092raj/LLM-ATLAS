import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { DataContext } from "../context/DataContext";
import CalculatorPage from "./CalculatorPage";

jest.mock("../hooks/useMeasurements", () => () => ({ fx: { usd_inr: 100, date: "2026-12-31" } }));

const allModels = [{
  id: "acme/one", name: "One", companyName: "Acme", benchmarks: [],
  pricing: [{ provider: "openrouter", input_price_per_m: 1, output_price_per_m: 2, cache_read_price_per_m: 0 }]
}];

const cellsAt = (path) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DataContext.Provider value={{ allModels }}><CalculatorPage /></DataContext.Provider>
    </MemoryRouter>
  );
  return screen.getAllByRole("cell").slice(2).map((cell) => cell.textContent);
};

// The default workload is 2M uncached, 8M cached and 2M output tokens.
test.each([
  ["/calculator", ["$1.00", "Free", "$2.00", "$6.00"]],
  ["/calculator?currency=inr", ["₹100.00", "Free", "₹200.00", "₹600.00"]],
  ["/calculator?currency=inr-gst", ["₹118.00", "Free", "₹236.00", "₹708.00"]],
  ["/calculator?currency=nope", ["$1.00", "Free", "$2.00", "$6.00"]]
])("prices at %s use the chosen currency", (path, expected) => {
  expect(cellsAt(path)).toEqual(expected);
});
