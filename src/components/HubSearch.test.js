import { fireEvent, render, screen } from "@testing-library/react";
import HubSearch from "./HubSearch";

const answer = (body, ok = true) => {
  global.fetch = jest.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body }));
};

test("lists only models the registry does not have, and only after a click", async () => {
  answer([{ id: "acme/known", downloads: 9 }, { id: "acme/new", downloads: 1200, pipeline_tag: "text-generation" }]);
  render(<HubSearch query="acme & co" knownIds={new Set(["acme/known"])} />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByRole("link", { name: /acme\/new/ })).toHaveAttribute("href", "https://huggingface.co/acme/new");
  expect(screen.queryByText(/acme\/known/)).toBeNull();
  expect(new URL(fetch.mock.calls[0][0]).searchParams.get("search")).toBe("acme & co");
});

test("says so when Hugging Face fails", async () => {
  answer({}, false);
  render(<HubSearch query="acme" knownIds={new Set()} />);
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByText(/did not answer/)).toBeInTheDocument();
});
