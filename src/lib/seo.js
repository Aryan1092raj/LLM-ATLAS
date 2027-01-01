import { FAMILY_CONTENT } from "../data/familyContent";
import { blendedCost, fmtContext, fmtParams, fmtPrice, pickHeadlineBenchmark } from "./format";
import { hasUsefulData } from "./catalog";
import { comparePair, findModels, findPair, pairPath, topPairs } from "./compare";
import { FAQS } from "../data/faqContent";
import { METHODOLOGY_CONTENT } from "../data/methodologyContent";
import { API_BASE, API_ENDPOINTS, API_NOTES, API_SAMPLES } from "../data/apiContent";
import { NEAR_TOP_RANGE, RANKINGS, rankModels, nearTop } from "./rankings";
import { describeArchitecture } from "./architecture";
import { huggingFaceFilesUrl } from "./huggingFace";
import { measurementsFor, measurementRows } from "./measurements";
import { ANSWER_PAGES, answerFor, leaderSentence, overlapSentence } from "./answers";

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
    description: "When LLMs were released or first listed, grouped by architecture family."
  },
  "/methodology": {
    title: "Methodology & Scoring — LLM Atlas",
    heading: "Methodology",
    description: "How LLM Atlas collects prices and benchmark scores, reads Arena intervals, computes workload cost and assigns registry tiers."
  },
  "/developers": {
    title: "Free LLM Data API — LLM Atlas",
    heading: "Free API",
    description: "Free JSON API for LLM prices, benchmark scores and architectures. No key or account needed."
  },
  "/changelog": {
    title: "Data Changelog — LLM Atlas",
    heading: "Data changelog",
    description: "Log of data pipeline runs, model additions and benchmark updates."
  },
  ...ANSWER_PAGES
};

const NOT_FOUND = {
  status: 404,
  noindex: true,
  title: "Page Not Found — LLM Atlas",
  description: "This page does not exist.",
  body: () => `<h1>Page not found</h1>${siteLinks()}`
};

const modelPath = (m) => `/model/${encodeURIComponent(m.id)}`;
const companyPath = (c) => `/company/${encodeURIComponent(c.key)}`;

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function canonicalUrlTag(origin, page) {
  return page.canonical ? `<meta property="og:url" content="${escapeHtml(origin + page.canonical)}">` : "";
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
      canonical: pairPath(a, b, catalog.allModels),
      crumbs: [["Compare LLMs", "/compare"], [`${a.name} vs ${b.name}`, pairPath(a, b, catalog.allModels)]],
      body: () => `<h1>${escapeHtml(a.name)} vs ${escapeHtml(b.name)}</h1><p>${escapeHtml(comparePair(a, b).join(" "))}</p>${modelTable(pair)}${siteLinks()}`
    };
  }

  if (path === "/rankings" || path === "/rankings/value" || path.startsWith("/rankings/")) {
    const slug = path.slice("/rankings/".length);
    if (path !== "/rankings" && slug !== "value" && !Object.hasOwn(RANKINGS, slug)) return NOT_FOUND;
    const page = rankingPage(path, slug, catalog);
    return page;
  }
  if (path === "/models") return { status: 200, title: "LLM Model Registry — LLM Atlas", description: "Browse the searchable registry of language models and their sources, tier, task and known metadata.", canonical: "/models", body: () => `<h1>LLM model registry</h1><p>The registry groups tracked and community models by source and tier. Search and filter the full registry in the interactive view.</p>${siteLinks()}` };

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
      noindex: !company.models.some(hasUsefulData),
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
export function dataNote(page, catalog, pricesFetchedAt = catalog?.data?.live_prices_fetched_at) {
  const updated = catalog?.data?.last_updated?.slice(0, 10);
  if (!updated) return "";
  const prices = pricesFetchedAt ? ` Prices fetched <time datetime="${escapeHtml(pricesFetchedAt)}">${escapeHtml(pricesFetchedAt)}</time>.` : "";
  return `<p>Data updated <time datetime="${escapeHtml(updated)}">${escapeHtml(updated)}</time>.${prices} ${link(page.api || "/api/v1/models?sort=score&limit=20", "Get this data as JSON")}.</p>`;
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

const link = (href, text) => `<a href="${escapeHtml(/^(https?:\/\/|\/)/i.test(String(href)) ? href : "#")}">${escapeHtml(text)}</a>`;
const list = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const table = (head, rows) =>
  `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;

function siteLinks() {
  const extras = [["/rankings", "Rankings"], ["/models", "Model registry"], ["/rankings/value", "Best value"]];
  return `<nav>${list([...Object.entries(STATIC_PAGES).map(([path, p]) => [path, p.heading]), ...extras].map(([path, heading]) => link(path, heading)))}</nav>`;
}

function modelTable(models) {
  return table(
    ["Model", "Context", "Input / 1M", "Output / 1M", "Arena score"],
    models.map((m) => {
      const price = m.pricing?.[0]?.delisted ? null : m.pricing?.[0];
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
  if (Object.hasOwn(ANSWER_PAGES, path)) return answerBody(path, page, catalog);
  let html = `<h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.description)}</p>`;
  if (path === "/families") html += list(Object.values(FAMILY_CONTENT).map((f) => `${link(`/family/${f.id}`, f.title)}: ${escapeHtml(f.subtitle)}`));
  if (catalog && ["/", "/compare"].includes(path)) {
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
    html += `<h2>Comparisons of top rated models</h2>${list(topPairs(catalog.allModels).map(([a, b]) => link(pairPath(a, b, catalog.allModels), `${a.name} vs ${b.name}`)))}`;
  }
  if (catalog && path === "/") html += `<h2>Companies</h2>${list(catalog.companies.map((c) => link(companyPath(c), c.name)))}`;
  if (path === "/") html += `<h2>Frequently asked questions</h2>${FAQS.map(({ question, answer, link: [to, label] }) => `<h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)} ${link(to, label)}</p>`).join("")}`;
  if (path === "/methodology") html += methodologyBody();
  if (path === "/developers") html += developersBody();
  if (path === "/calculator" && catalog) html += calculatorBody(catalog);
  if (path === "/changelog" && catalog) html += changelogBody(catalog);
  if (path === "/explore") html += `<p>The interactive map plots models by price, Arena score and context window. Models without all three values are not shown.</p>`;
  return html + siteLinks();
}

function answerBody(path, page, catalog) {
  const answer = catalog && answerFor(path, catalog.allModels, catalog.measurements);
  if (!answer) return `<h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(page.description)}</p>${siteLinks()}`;
  const rows = answer.rows.map(({ model, cells }) => [link(modelPath(model), model.name), ...cells.map(escapeHtml)]);
  return `<h1>${escapeHtml(page.heading)}</h1><p>${escapeHtml(answer.lead)}</p><p>${link(...answer.tool)}</p>${table(answer.head, rows)}${answer.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join("")}${answer.arena === false ? "" : `<p>${link("https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "Arena scores: LMArena leaderboard dataset, CC BY 4.0")}</p>`}${siteLinks()}`;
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

function developersBody() {
  const samples = API_SAMPLES.map(([label, code]) => `<h3>${escapeHtml(label)}</h3><pre><code>${escapeHtml(code)}</code></pre>`).join("");
  const endpoints = API_ENDPOINTS.map(({ path, title, text, params, example }) =>
    `<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p><pre><code>GET ${escapeHtml(API_BASE + path)}</code></pre>${params.length ? table(["Parameter", "Meaning"], params.map((row) => row.map(escapeHtml))) : ""}<p>${link(example, "Open an example")}</p></section>`).join("");
  return `${API_NOTES.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}<h2>Quick start</h2>${samples}${endpoints}<p>${link("/openapi.json", "OpenAPI file")}</p><p>${link("https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "Arena scores: LMArena leaderboard dataset, CC BY 4.0")}</p>`;
}

function methodologyBody() {
  return METHODOLOGY_CONTENT.map(({ title, paragraphs }) => `<section><h2>${escapeHtml(title)}</h2>${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}${title === "Headline score" ? `<p>${link("https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "Arena scores: LMArena leaderboard dataset, CC BY 4.0")}</p>` : ""}</section>`).join("");
}

function calculatorBody(catalog) {
  const model = catalog.findModel("openai/gpt-4o");
  const p = model?.pricing?.find((row) => row.provider?.toLowerCase() === "openrouter") || model?.pricing?.[0];
  const example = p && p.input_price_per_m != null && p.output_price_per_m != null
    ? `<p>Example using ${escapeHtml(model.name)} at its stored OpenRouter rates: 10M input tokens at ${fmtPrice(p.input_price_per_m)} per million plus 2M output tokens at ${fmtPrice(p.output_price_per_m)} per million costs ${fmtPrice(10 * p.input_price_per_m + 2 * p.output_price_per_m)} a month.</p>`
    : "";
  return `<p>Monthly cost = input tokens in millions × input price per million + output tokens in millions × output price per million. The calculator takes uncached and cached input separately. Cached input, such as the same repo context sent again, uses the provider's cache read price, or the regular input price when none is published.</p>${example}<p>Live prices come from OpenRouter and can differ from the model maker's own price.</p>`;
}

function changelogBody(catalog) {
  const added = catalog.allModels.filter((m) => m._added_at).reduce((groups, model) => {
    const day = String(model._added_at).slice(0, 10);
    (groups[day] ||= []).push(model);
    return groups;
  }, {});
  const groups = Object.entries(added).sort(([a], [b]) => b.localeCompare(a));
  return `<p>Last dataset update: ${escapeHtml(catalog.data?.last_updated || "Unknown")}.</p>${groups.length ? groups.map(([day, models]) => `<section><h2>${escapeHtml(day)}</h2>${list(models.map((m) => link(modelPath(m), m.name)))}</section>`).join("") : "<p>No model addition dates are recorded.</p>"}`;
}

function rankingPage(path, slug, catalog) {
  if (path === "/rankings") {
    const rows = catalog ? rankModels(catalog.allModels, RANKINGS.overall.benchmark) : [];
    return { status: 200, noindex: Boolean(catalog) && !rows.length, title: "LLM Rankings — LLM Atlas", description: "Rank language models by Arena overall, coding, math, writing, instruction following and agent benchmarks.", canonical: path, body: () => `<h1>LLM rankings</h1><p>Each board uses its own benchmark scale. Agent scores are separate from Arena ELO.</p>${list([...Object.entries(RANKINGS).map(([key, entry]) => link(`/rankings/${key}`, entry.heading)), link("/rankings/value", "Best value models")])}${rows.length ? `<h2>Best LLMs overall</h2>${rankingTable(rows, false)}` : catalog ? "<p>The overall board has no rows yet.</p>" : ""}${siteLinks()}` };
  }
  if (!catalog) return { status: 200, title: "LLM Rankings — LLM Atlas", description: "Rankings from published language model benchmarks.", canonical: path, body: () => "" };
  if (slug === "value") {
    const rows = nearTop(catalog.allModels, "Arena-ELO", { input: 10, output: 2 });
    return { status: 200, noindex: !rows.length, title: "Best Value LLMs — LLM Atlas", description: `The cheapest LLMs that score within ${NEAR_TOP_RANGE} points of the top Arena score, with monthly cost.`, canonical: path, body: () => `<h1>Best value LLMs</h1><p>Models within ${NEAR_TOP_RANGE} points of the top Arena score, cheapest first for 10M input and 2M output tokens a month.</p>${rows.length ? table(["Model", "Arena score", "Monthly cost"], rows.slice(0, 25).map(({ model, row, cost }) => [link(modelPath(model), model.name), escapeHtml(row.score), fmtPrice(cost)])) : "<p>No scored models have usable pricing yet.</p>"}${siteLinks()}` };
  }
  const entry = RANKINGS[slug];
  const rows = rankModels(catalog.allModels, entry.benchmark);
  const isAgent = entry.benchmark === "Arena-Agent";
  return { status: 200, noindex: !rows.length, title: `${entry.heading} — LLM Atlas`, description: rows.length ? leaderSentence(rows, entry.topic, entry.benchmark) : `Ranked models for ${entry.topic}.`, canonical: path, body: () => `<h1>${escapeHtml(entry.heading)}</h1>${rows.length ? `<p>${escapeHtml(`${leaderSentence(rows, entry.topic, entry.benchmark)} ${overlapSentence(rows)}`.trim())}</p>` : ""}<p>Ranked by ${escapeHtml(entry.benchmark)}. ${isAgent ? "Agent scores use a separate scale and are not compared with Arena ELO." : "Overlapping intervals mean no clear lead; non-overlapping intervals mean a clear lead, not a significance test."}</p>${rows.length ? rankingTable(rows, isAgent) : "<p>This board has no rows yet.</p>"}${entry.benchmark.startsWith("Arena-") ? `<p>${link("https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset", "Arena scores: LMArena leaderboard dataset, CC BY 4.0")}</p>` : ""}${siteLinks()}` };
}

function rankingTable(rows, isAgent) {
  return table(["#", "Model", "Score", "Interval", isAgent ? "Sessions" : "Votes", ...(isAgent ? ["Median cost/task"] : []), "Price", "Source", "Published"], rows.slice(0, 25).map(({ model, row }, i) => {
    const price = model.pricing?.[0]?.delisted ? null : model.pricing?.[0];
    return [i + 1, link(modelPath(model), model.name), escapeHtml(row.score), row.score_lower == null || row.score_upper == null ? "—" : `${escapeHtml(row.score_lower)}–${escapeHtml(row.score_upper)}`, row.sample_count == null ? "—" : escapeHtml(row.sample_count), ...(isAgent ? [row.cost_per_task_p50 == null ? "—" : `$${Number(row.cost_per_task_p50).toFixed(4)}`] : []), price ? `${fmtPrice(price.input_price_per_m)} in / ${fmtPrice(price.output_price_per_m)} out` : "—", row.source_url ? link(row.source_url, row.source || "Source") : escapeHtml(row.source || "—"), escapeHtml(row.published_at || "—")];
  }));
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
    model.hugging_face_repo && ["Download", link(huggingFaceFilesUrl(model.hugging_face_repo), `${model.hugging_face_repo} on Hugging Face`)],
    ["License", a.license == null ? "Not stated" : a.license]
  ]
    .filter(Boolean)
    .map(([k, v]) => [k, ["Company", "Architecture family", "Download"].includes(k) ? v : escapeHtml(v)]);
  const siblings = catalog.allModels.filter((m) => m.companyKey === model.companyKey && m.id !== model.id && hasUsefulData(m));

  let html = `<h1>${escapeHtml(model.name)}</h1><p>${escapeHtml(modelSummary(model))}</p><h2>Specs</h2>${table(["Spec", "Value"], specs)}`;
  if (model.pricing?.length) {
    html += `<h2>Pricing per 1M tokens</h2>${table(
      ["Provider", "Input", "Output", "Cache read", "Cache write", "Checked"],
      model.pricing.map((p) => [escapeHtml(p.provider) + (p.delisted ? " (no longer listed)" : ""), fmtPrice(p.input_price_per_m), fmtPrice(p.output_price_per_m), p.cache_read_price_per_m == null ? "—" : fmtPrice(p.cache_read_price_per_m), p.cache_write_price_per_m == null ? "—" : fmtPrice(p.cache_write_price_per_m), escapeHtml(p.fetched_at || "—")])
    )}`;
  }
  for (const { title, head, rows, note, source } of measurementRows(measurementsFor(model, catalog.measurements))) {
    html += `<h2>${escapeHtml(title)}</h2>${table(head, rows.map((row) => row.map(escapeHtml)))}<p>${escapeHtml(note)} ${link(source, "Source")}</p>`;
  }
  if (model.benchmarks?.length) {
    html += `<h2>Benchmarks</h2>${table(
      ["Benchmark", "Score", "Interval", "Votes", "Source", "Published"],
      model.benchmarks.map((b) => [escapeHtml(b.benchmark_name), escapeHtml(Math.round(b.score * 100) / 100), b.score_lower == null || b.score_upper == null ? "—" : `${escapeHtml(b.score_lower)}–${escapeHtml(b.score_upper)}`, b.sample_count == null ? "—" : escapeHtml(b.sample_count), b.source_url ? link(b.source_url, b.source || "Source") : escapeHtml(b.source || "—"), escapeHtml(b.published_at || "—")])
    )}`;
  }
  const architecture = describeArchitecture(model);
  html += `<h2>Architecture notes</h2>${list(architecture.text.map(escapeHtml))}${architecture.components.length ? `<h3>Published components</h3>${table(["Component", "Value"], architecture.components.map((c) => [escapeHtml(c.label), escapeHtml(c.value)]))}` : ""}`;
  if (siblings.length) html += `<h2>More ${escapeHtml(model.companyName)} models</h2>${list(siblings.slice(0, 12).map((m) => link(modelPath(m), m.name)))}`;
  return html + siteLinks();
}
