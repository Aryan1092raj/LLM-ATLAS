import { useEffect } from "react";
import { describePage } from "../lib/seo";

// Creates the tag when it is missing, removes it when the value is empty.
function setTag(tag, [key, name], valueKey, value) {
  let el = document.head.querySelector(`${tag}[${key}="${name}"]`);
  if (!value) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement(tag);
    el.setAttribute(key, name);
    document.head.append(el);
  }
  el.setAttribute(valueKey, value);
}

/** Keeps the title and link-preview tags in step with the route. Waits until the data is loaded. */
export function usePageMetadata(pathname, catalog) {
  useEffect(() => {
    if (!catalog.data) return;
    const { title, description, canonical } = describePage(pathname, catalog);
    const url = canonical && window.location.origin + canonical;

    document.title = title;
    setTag("meta", ["name", "description"], "content", description);
    setTag("link", ["rel", "canonical"], "href", url);
    setTag("meta", ["property", "og:title"], "content", title);
    setTag("meta", ["property", "og:description"], "content", description);
    setTag("meta", ["property", "og:url"], "content", url);
    setTag("meta", ["name", "twitter:title"], "content", title);
    setTag("meta", ["name", "twitter:description"], "content", description);
  }, [pathname, catalog]);
}
