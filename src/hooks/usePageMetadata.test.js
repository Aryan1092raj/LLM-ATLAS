import { renderHook } from "@testing-library/react";
import { describePage } from "../lib/seo";
import { usePageMetadata } from "./usePageMetadata";

jest.mock("../lib/seo", () => ({ describePage: jest.fn() }));

const PAGES = {
  "/a": { title: "Page A", description: "About A", canonical: "/a" },
  "/b": { title: "Page B", description: "About B", canonical: "/b" },
  "/missing": { title: "Not found", description: "No page here" }
};
const catalog = { data: {} };
const attr = (selector, name) => document.head.querySelector(selector)?.getAttribute(name);

beforeEach(() => {
  describePage.mockImplementation((path) => PAGES[path]);
  document.head.innerHTML = '<meta name="description" content="old"><link rel="canonical" href="https://old.dev/">';
  document.title = "Start";
});

test("sets every tag and updates them on navigation", () => {
  const { rerender } = renderHook(({ path }) => usePageMetadata(path, catalog), { initialProps: { path: "/a" } });
  rerender({ path: "/b" });

  expect(document.title).toBe("Page B");
  expect(attr('link[rel="canonical"]', "href")).toBe(`${window.location.origin}/b`);
  expect(attr('meta[property="og:url"]', "content")).toBe(`${window.location.origin}/b`);
  for (const tag of ['property="og:title"', 'name="twitter:title"']) expect(attr(`meta[${tag}]`, "content")).toBe("Page B");
  for (const tag of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
    expect(attr(`meta[${tag}]`, "content")).toBe("About B");
  }
  expect(document.head.querySelectorAll('link[rel="canonical"], meta[name="description"]')).toHaveLength(2);
});

test("removes the canonical link on a 404 and adds it back after", () => {
  const { rerender } = renderHook(({ path }) => usePageMetadata(path, catalog), { initialProps: { path: "/missing" } });
  expect(document.title).toBe("Not found");
  expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();

  rerender({ path: "/a" });
  expect(attr('link[rel="canonical"]', "href")).toBe(`${window.location.origin}/a`);
});

test("leaves the page alone until the data is loaded", () => {
  renderHook(() => usePageMetadata("/a", { data: null }));
  expect(document.title).toBe("Start");
});
