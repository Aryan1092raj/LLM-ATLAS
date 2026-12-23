import { FAMILY_CONTENT } from "../data/familyContent";
import { blendedCost, fmtContext, fmtParams, fmtPrice, pickHeadlineBenchmark } from "./format";
import { hasUsefulData } from "./catalog";
import { comparePair, findModels, findPair, pairPath, topPairs } from "./compare";

/**
 * Titles, descriptions and crawlable HTML for every route.
 * The browser uses the titles; functions/[[path]].js uses all of it.
 */
export const STATIC_PAGES = {
  "/": {
    title: "LLM Pricing, Benchmarks & Architecture Comparison — LLM Atlas",
    heading: "Compare LLM pricing, benchmarks and architectures",
    description: "Compare API prices, Arena scores, context windows and architectures for hundreds of LLMs from OpenAI, Anthropic, Google, Meta, DeepSeek, Qwen and more."
  },
  "/compare": {
    title: "Compare LLMs Side by Side — LLM Atlas",
    heading: "Compare LLMs side by side",
    description: "Put up to four LLMs side by side: architecture, context window, benchmark scores and API pricing."
  },
  "/finder": {
    title: "Best LLM for Your Budget — LLM Atlas",
    heading: "Best LLM for your budget",
    description: "Enter a monthly budget and token volume to see the highest rated LLMs that fit, with current API prices and context windows."
  },
  "/calculator": {
    title: "LLM API Cost Calculator — LLM Atlas",
    heading: "LLM API cost calculator",
    description: "Estimate the monthly API cost of every major LLM from your input and output token volume."
  },
  "/explore": {
    title: "3D LLM Map: Price vs Quality vs Context — LLM Atlas",
    heading: "3D model map",
    description: "Rotate an interactive 3D map of LLMs plotted by API price, Arena score and context window, and spot the best value models."
  },
  "/families": {
    title: "LLM Architecture Families Explained — LLM Atlas",
    heading: "LLM architecture families",
    description: "How dense, mixture-of-experts, hybrid SSM, looped and multimodal LLM architectures differ, and which models use them."
  },
  "/timeline": {
    title: "LLM Release Timeline — LLM Atlas",
    heading: "LLM release timeline",
    description: "Release history of frontier LLMs from 2023 to today, grouped by architecture family."
  },
  "/methodology": {
    title: "Methodology & Scoring — LLM Atlas",
    heading: "Methodology",
    description: "How LLM Atlas collects prices and benchmark scores, and how the efficiency score and value frontier are calculated."
  },
  "/changelog": {
    title: "Data Changelog — LLM Atlas",
    heading: "Data changelog",
    description: "Log of data pipeline runs, model additions and benchmark updates."
  }
};

const NOT_FOUND = {
  status: 404,
  noindex: true,
  title: "Page Not Found — LLM Atlas",
  description: "This page does not exist.",
  canonical: "/",
  body: () => `<h1>Page not found</h1>${siteLinks()}`
};

const modelPath = (m) => `/model/${encodeURIComponent(m.id)}`;
const companyPath = (c) => `/company/${encodeURIComponent(c.key)}`;

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function decode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** `catalog` comes from buildCatalog. Pass null while the data is missing: unknown ids are then not judged. */
export function describePage(pathname, catalog) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const page = STATIC_PAGES[path.toLowerCase()];
  if (page) {
    const canonical = path.toLowerCase();
    return { status: 200, ...page, canonical, body: () => staticBody(canonical, page, catalog) };
  }
  if (path === "/admin") {
    return { status: 200, noindex: true, title: "Admin — LLM Atlas", description: "", canonical: "/admin", body: () => "" };
  }

  const pairText = path.match(/^\/compare\/([^/]+)$/)?.[1];
  if (pairText) {
    if (!catalog) return { status: 200, ...STATIC_PAGES["/compare"], canonical: path, body: () => "" };
    const pair = findPair(decode(pairText) || "", catalog.allModels);
    if (!pair) return NOT_FOUND;
    const [a, b] = pair;
    return {
      status: 200,
      title: `${a.name} vs ${b.name}: Price, Score & Context — LLM Atlas`,
      description: comparePair(a, b).join(" "),
      canonical: pairPath(a, b),
      crumbs: [["Compare LLMs", "/compare"], [`${a.name} vs ${b.name}`, pairPath(a, b)]],
      body: () => `<h1>${escapeHtml(a.name)} vs ${escapeHtml(b.name)}</h1><p>${escapeHtml(comparePair(a, b).join(" "))}</p>${modelTable(pair)}${siteLinks()}`
    };
  }

  const [, kind, rest] = path.match(/^\/(model|company|family)\/(.+)$/) || [];
  const id = rest && decode(rest);
  if (!id) return NOT_FOUND;

  if (kind === "family") {
    if (!Object.hasOwn(FAMILY_CONTENT, id)) return NOT_FOUND;
    const family = FAMILY_CONTENT[id];
    return {
      status: 200,
      title: `${family.title} Explained: LLM Architecture — LLM Atlas`,
      description: family.subtitle,
      canonical: `/family/${id}`,
      crumbs: [["Architecture families", "/families"], [family.title, `/family/${id}`]],
      body: () => familyBody(family, catalog)
    };
  }

  if (!catalog) return { status: 200, ...STATIC_PAGES["/"], canonical: path, body: () => "" };

  if (kind === "company") {
    const company = catalog.companies.find((c) => c.key === id);
    if (!company) return NOT_FOUND;
    return {
      status: 200,
      title: `${company.name} Models: Pricing, Benchmarks & Context — LLM Atlas`,
      description: `All ${company.models.length} ${company.name} models tracked by LLM Atlas, with API pricing, context windows, benchmark scores and architecture.`,
      canonical: companyPath(company),
      crumbs: [[company.name, companyPath(company)]],
      body: () => `<h1>${escapeHtml(company.name)} models</h1>${modelTable(company.models)}${siteLinks()}`
    };
  }

  const model = catalog.findModel(id);
  if (!model) return NOT_FOUND;
  return {
    status: 200,
    noindex: !hasUsefulData(model),
    title: `${model.name} Pricing, Benchmarks & Specs — LLM Atlas`,
    description: modelSummary(model),
    canonical: modelPath(model),
    api: `/api/v1/models?id=${encodeURIComponent(model.id)}`,
    crumbs: [[model.companyName, companyPath({ key: model.companyKey })], [model.name, modelPath(model)]],
    body: () => modelBody(model, catalog)
  };
}

/** Tells readers and agents how fresh the page is and where to get the same data as JSON. */
export function dataNote(page, catalog) {
  const updated = catalog?.data?.last_updated?.slice(0, 10);
  if (!updated) return "";
  return `<p>Data updated <time datetime="${escapeHtml(updated)}">${escapeHtml(updated)}</time>. ${link(page.api || "/api/v1/models?sort=score&limit=20", "Get this data as JSON")}.</p>`;
}

/** Breadcrumb JSON-LD, safe to place inside a script element. */
export function breadcrumbJson(origin, crumbs) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [["Home", "/"], ...crumbs].map(([name, path], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: origin + path
    }))
  }).replace(/</g, "\\u003c");
}

function modelSummary(model) {
  const price = model.pricing?.[0];
  const context = model.architecture_specs?.context_window;
  const score = pickHeadlineBenchmark(model.benchmarks);
  const facts = [
    price && `${price.delisted ? "is no longer listed by its provider and last cost" : "costs"} ${fmtPrice(price.input_price_per_m)} input and ${fmtPrice(price.output_price_per_m)} output per 1M tokens`,
    context && `has a ${fmtContext(context)} token context window`,
    score != null && `scores ${Math.round(score)} on the Arena leaderboard`
  ].filter(Boolean);
  const list = facts.length > 1 ? `${facts.slice(0, -1).join(", ")} and ${facts[facts.length - 1]}` : facts[0];
  return list
    ? `${model.name} by ${model.companyName} ${list}.`
    : `Specs and architecture of ${model.name} by ${model.companyName}.`;
}

const link = (href, text) => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const table = (head, rows) =>
  `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

function siteLinks() {
  return `<nav>${list(Object.entries(STATIC_PAGES).map(([path, p]) => link(path, p.heading)))}</nav>`;
}

function modelTable(models) {
  return table(
    ["Model", "Context", "Input / 1M", "Output / 1M", "Arena score"],
    models.map((m) => {
      const price = m.pricing?.[0];
      const score = pickHeadlineBenchmark(m.benchmarks);
      const context = m.architecture_specs?.context_window;
      return [
        link(modelPath(m), m.name),
        context ? fmtContext(context) : "—",
        price ? fmtPrice(price.input_price_per_m) : "—",
        price ? fmtPrice(price.output_price_per_m) : "—",
        score == null ? "—" : Math.round(score)
      ];
    })
  );
}

function staticBody(path, page, catalog) {
  let html = `<h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.description)}</p>`;
  if (path === "/families") html += list(Object.values(FAMILY_CONTENT).map((f) => `${link(`/family/${f.id}`, f.title)}: ${escapeHtml(f.subtitle)}`));
  if (catalog && ["/", "/compare", "/calculator", "/explore"].includes(path)) {
    const ranked = catalog.allModels
      .map((m) => ({ m, score: pickHeadlineBenchmark(m.benchmarks) }))
      .filter((r) => r.score != null && blendedCost(r.m) != null)
      .sort((a, b) => b.score - a.score);
    html += `<h2>Top models by Arena score</h2>${modelTable(ranked.slice(0, 30).map((r) => r.m))}`;
  }
  if (catalog && path === "/finder") {
    for (const budget of [10, 50, 200]) {
      const rows = findModels(catalog.allModels, { input: 10, output: 2, budget }).slice(0, 10);
      html += `<h2>Best LLMs under $${budget} a month</h2><p>For 10M input and 2M output tokens.</p>${modelTable(rows.map((r) => r.model))}`;
    }
  }
  if (catalog && path === "/compare") {
    html += `<h2>Comparisons of top rated models</h2>${list(topPairs(catalog.allModels).map(([a, b]) => link(pairPath(a, b), `${a.name} vs ${b.name}`)))}`;
  }
  if (catalog && path === "/") html += `<h2>Companies</h2>${list(catalog.companies.map((c) => link(companyPath(c), c.name)))}`;
  return html + siteLinks();
}

function familyBody(family, catalog) {
  const models = (catalog?.allModels || []).filter((m) => m.family === family.id && hasUsefulData(m));
  return [
    `<h1>${escapeHtml(family.title)}</h1><p>${escapeHtml(family.summary)}</p>`,
    `<h2>Why it matters</h2><p>${escapeHtml(family.whyItMatters)}</p>`,
    `<h2>Strengths</h2>${list(family.pros.map(escapeHtml))}<h2>Trade-offs</h2>${list(family.cons.map(escapeHtml))}`,
    models.length ? `<h2>Models</h2>${modelTable(models.slice(0, 40))}` : "",
    siteLinks()
  ].join("");
}

function modelBody(model, catalog) {
  const a = model.architecture_specs || {};
  const family = FAMILY_CONTENT[model.family];
  const specs = [
    ["Company", link(companyPath({ key: model.companyKey }), model.companyName)],
    family && ["Architecture family", link(`/family/${family.id}`, family.title)],
    a.context_window && ["Context window", `${fmtContext(a.context_window)} tokens`],
    a.params_total && ["Total parameters", fmtParams(a.params_total)],
    a.num_hidden_layers && ["Layers", a.num_hidden_layers],
    a.num_attention_heads && ["Attention heads", a.num_attention_heads],
    a.attention_type && ["Attention", a.attention_type],
    a.license && ["License", a.license]
  ]
    .filter(Boolean)
    .map(([k, v]) => [k, String(v).startsWith("<a ") ? v : escapeHtml(v)]);
  const siblings = catalog.allModels.filter((m) => m.companyKey === model.companyKey && m.id !== model.id && hasUsefulData(m));

  let html = `<h1>${escapeHtml(model.name)}</h1><p>${escapeHtml(modelSummary(model))}</p><h2>Specs</h2>${table(["Spec", "Value"], specs)}`;
  if (model.pricing?.length) {
    html += `<h2>Pricing per 1M tokens</h2>${table(
      ["Provider", "Input", "Output"],
      model.pricing.map((p) => [escapeHtml(p.provider) + (p.delisted ? " (no longer listed)" : ""), fmtPrice(p.input_price_per_m), fmtPrice(p.output_price_per_m)])
    )}`;
  }
  if (model.benchmarks?.length) {
    html += `<h2>Benchmarks</h2>${table(
      ["Benchmark", "Score"],
      model.benchmarks.map((b) => [escapeHtml(b.benchmark_name), escapeHtml(Math.round(b.score * 100) / 100)])
    )}`;
  }
  if (siblings.length) html += `<h2>More ${escapeHtml(model.companyName)} models</h2>${list(siblings.slice(0, 12).map((m) => link(modelPath(m), m.name)))}`;
  return html + siteLinks();
}
