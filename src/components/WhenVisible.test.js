import { act, render, screen } from "@testing-library/react";
import WhenVisible from "./WhenVisible";

afterEach(() => { delete window.IntersectionObserver; });

test("mounts its children only when they come near the screen", () => {
  let report;
  window.IntersectionObserver = class {
    constructor(callback) { report = callback; }
    observe() {}
    disconnect() {}
  };
  render(<WhenVisible height={100}><p>Chart</p></WhenVisible>);
  act(() => report([{ isIntersecting: false }]));
  expect(screen.queryByText("Chart")).toBeNull();
  act(() => report([{ isIntersecting: true }]));
  expect(screen.getByText("Chart")).toBeInTheDocument();
});

test("shows its children at once in a browser that cannot watch scrolling", () => {
  render(<WhenVisible height={100}><p>Chart</p></WhenVisible>);
  expect(screen.getByText("Chart")).toBeInTheDocument();
});
