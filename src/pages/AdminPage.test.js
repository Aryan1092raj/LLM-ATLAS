import { fireEvent, render, screen } from "@testing-library/react";
import AdminPage from "./AdminPage";

const reply = (status, body) => {
  global.fetch = jest.fn(async () => ({ ok: status === 200, json: async () => body }));
};
const signIn = (password) => {
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Show visitors" }));
};

test("shows the reason when the password is refused", async () => {
  reply(401, { error: "Wrong password." });
  render(<AdminPage />);
  signIn("nope");
  expect((await screen.findByRole("alert")).textContent).toBe("Wrong password.");
});

test("shows the numbers and loads another period with the same password", async () => {
  const row = { label: "/rankings", views: 1234, visits: 56 };
  reply(200, { days: 7, total: { views: 1234, visits: 56 }, byDay: [{ ...row, label: "2027-01-01" }], pages: [row], referrers: [], countries: [], devices: [] });
  render(<AdminPage />);
  signIn("right-password");
  expect(await screen.findByRole("heading", { name: "Visitors" })).toBeTruthy();
  expect(screen.getByText("/rankings")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "30 days" }));
  expect(global.fetch).toHaveBeenLastCalledWith("/api/admin/stats?days=30", { headers: { Authorization: "Bearer right-password" } });
  await screen.findByText("2027-01-01");
});

test("explains what to switch on when nothing was recorded", async () => {
  reply(200, { days: 7, total: { views: 0, visits: 0 }, byDay: [], pages: [], referrers: [], countries: [], devices: [] });
  render(<AdminPage />);
  signIn("right-password");
  expect((await screen.findByRole("status")).textContent).toMatch(/Web Analytics is off/);
});
