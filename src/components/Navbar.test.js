import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Navbar from "./Navbar";

const items = [
  { id: "models", label: "Models", to: "/models" },
  { id: "more", label: "More", items: [{ id: "timeline", label: "Timeline", to: "/timeline" }] }
];

test("the More menu opens, and closes on Escape, an outside click and a link click", () => {
  render(<MemoryRouter><Navbar items={items} activeId="timeline" /></MemoryRouter>);
  const button = screen.getByRole("button", { name: "More" });
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  expect(isOpen()).toBe(false);

  fireEvent.click(button);
  expect(isOpen()).toBe(true);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(isOpen()).toBe(false);
  expect(button).toHaveFocus();

  fireEvent.click(button);
  fireEvent.pointerDown(document.body);
  expect(isOpen()).toBe(false);

  fireEvent.click(button);
  fireEvent.click(screen.getByRole("link", { name: "Timeline" }));
  expect(isOpen()).toBe(false);
});
