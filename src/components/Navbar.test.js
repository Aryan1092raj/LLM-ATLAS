import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Navbar from "./Navbar";

test("marks the active item as the current page", () => {
  const items = [{ id: "models", label: "Models", to: "/models" }, { id: "learn", label: "Learn", to: "/families" }];
  render(<MemoryRouter><Navbar items={items} activeId="learn" /></MemoryRouter>);
  const [desktop] = screen.getAllByText("Learn");
  expect(desktop.closest("a")).toHaveAttribute("aria-current", "page");
  expect(screen.getAllByText("Models")[0].closest("a")).not.toHaveAttribute("aria-current");
});
