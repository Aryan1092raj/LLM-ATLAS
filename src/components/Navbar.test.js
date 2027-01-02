import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Navbar from "./Navbar";

test("marks the active item as the current page", () => {
  const items = [{ id: "models", label: "Models", to: "/models" }, { id: "learn", label: "Learn", to: "/families" }];
  render(<MemoryRouter><Navbar items={items} activeId="learn" /></MemoryRouter>);
  const [desktop] = screen.getAllByText("Learn");
  expect(desktop.closest("a")).toHaveAttribute("aria-current", "page");
  expect(screen.getAllByText("Models")[0].closest("a")).not.toHaveAttribute("aria-current");
});

test("the open menu keeps keyboard focus, and Escape returns it to the button", () => {
  const { container } = render(<MemoryRouter><Navbar items={[{ id: "a", label: "A", to: "/a" }, { id: "b", label: "B", to: "/b" }]} /></MemoryRouter>);
  const burger = screen.getByRole("button", { name: "Open menu" });
  const [first, last] = container.querySelectorAll(".nav__sheet-link");
  const press = (key, shiftKey = false) => fireEvent.keyDown(document.activeElement, { key, shiftKey });

  fireEvent.click(burger);
  expect(first).toHaveFocus();
  press("Tab");
  expect(last).toHaveFocus();
  press("Tab");
  expect(burger).toHaveFocus();
  press("Tab", true);
  expect(last).toHaveFocus();
  press("Escape");
  expect(burger).toHaveFocus();
  expect(burger).toHaveAttribute("aria-expanded", "false");
});
