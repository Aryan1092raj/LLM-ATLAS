import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LearnLayout from "./LearnLayout";

test("the Learn tabs switch pages and mark the current one", () => {
  render(
    <MemoryRouter initialEntries={["/families"]}>
      <Routes>
        <Route element={<LearnLayout />}>
          <Route path="/families" element={<p>families page</p>} />
          <Route path="/timeline" element={<p>timeline page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
  expect(screen.getByRole("link", { name: "Families" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByRole("link", { name: "Timeline" }));
  expect(screen.getByText("timeline page")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Timeline" })).toHaveAttribute("aria-current", "page");
  expect(screen.getByRole("link", { name: "Families" })).not.toHaveAttribute("aria-current");
});
