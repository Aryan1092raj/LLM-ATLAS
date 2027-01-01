import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ModelCard from "./ModelCard";

const model = (pricing) => ({
  id: "example/model",
  name: "Example Model",
  companyName: "Example",
  family: "dense",
  pricing
});

test("shows a compact checked date beside the starting price", () => {
  render(<MemoryRouter><ModelCard model={model([{ input_price_per_m: 2, fetched_at: "2027-01-01" }])} /></MemoryRouter>);
  expect(screen.getByText("checked Jan 1, 2027")).toBeInTheDocument();
});

test("shows an unknown date, while delisted pricing has no date", () => {
  const { rerender } = render(<MemoryRouter><ModelCard model={model([{ input_price_per_m: 2 }])} /></MemoryRouter>);
  expect(screen.getByText("check date unknown")).toBeInTheDocument();
  rerender(<MemoryRouter><ModelCard model={model([{ delisted: true, input_price_per_m: 2, fetched_at: "2027-01-01" }])} /></MemoryRouter>);
  expect(screen.getByText("No longer listed")).toBeInTheDocument();
  expect(screen.queryByText(/checked/)).not.toBeInTheDocument();
});
