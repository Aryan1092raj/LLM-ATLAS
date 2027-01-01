import React from "react";
import { render, screen } from "@testing-library/react";
import PricingCard, { estimatePriceForTenDollars } from "./PricingCard";

test("estimates tokens and English words for ten dollars", () => {
  expect(estimatePriceForTenDollars(10)).toEqual({ tokens: 1_000_000, words: 750_000 });
  expect(estimatePriceForTenDollars(0)).toBeNull();
  expect(estimatePriceForTenDollars(null)).toBeNull();
});

test("shows an unknown check date and links the provider source", () => {
  render(<PricingCard pricing={[{ provider: "openrouter", input_price_per_m: 10, output_price_per_m: 20, fetched_at: null }]} />);
  expect(screen.getByText("check date unknown")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "OpenRouter" })).toHaveAttribute("href", "https://openrouter.ai/models");
  expect(screen.getByText(/\$10 buys about 1\.0M input tokens/)).toBeInTheDocument();
});
