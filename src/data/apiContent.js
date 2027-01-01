export const API_BASE = "https://llm-atlas.pages.dev";

export const API_NOTES = [
  "Every endpoint is a GET request that returns JSON. You need no account and no API key, and you can call it from a browser on any website.",
  "Prices are in US dollars per 1 million tokens. The models endpoint returns stored prices. The live prices endpoint returns current OpenRouter prices.",
  "Responses can be up to an hour old, so save a copy in your app instead of asking again for every visitor."
];

export const API_ENDPOINTS = [
  {
    path: "/api/v1/models",
    title: "Models",
    text: "Price, benchmark scores, architecture and download link for each model.",
    params: [
      ["q", "Search by name, company or alias"],
      ["id", "One model, by exact id or alias"],
      ["company", "Company name, such as OpenAI"],
      ["family", "Architecture family, such as moe"],
      ["disclosure", "open_weight or closed_undisclosed"],
      ["sort", "score (highest first) or price (cheapest first)"],
      ["limit", "How many to return. Leave it out to get all"],
      ["offset", "How many to skip, for paging"]
    ],
    example: "/api/v1/models?q=claude&sort=score&limit=5"
  },
  {
    path: "/api/v1/benchmarks",
    title: "Benchmarks",
    text: "Scores for one benchmark, highest first. Without a benchmark name, it lists every name you can use.",
    params: [
      ["benchmark", "Exact name, such as Arena-ELO"],
      ["limit", "How many to return. The default is 100"],
      ["offset", "How many to skip, for paging"]
    ],
    example: "/api/v1/benchmarks?benchmark=Arena-ELO&limit=5"
  },
  {
    path: "/api/v1/architectures",
    title: "Architectures",
    text: "How a model is built, as a short summary and a list of components.",
    params: [
      ["model", "One model, by id or alias"],
      ["limit", "How many to return. Leave it out to get all"],
      ["offset", "How many to skip, for paging"]
    ],
    example: "/api/v1/architectures?model=deepseek/deepseek-r1"
  },
  {
    path: "/api/v1/live-prices",
    title: "Live prices",
    text: "Each model id maps to four values: input price, output price, context window and cache read price.",
    params: [],
    example: "/api/v1/live-prices"
  }
];

const QUICK_URL = `${API_BASE}/api/v1/models?sort=score&limit=5`;

export const API_SAMPLES = [
  ["Terminal", `curl "${QUICK_URL}"`],
  ["JavaScript", `const url = "${API_BASE}/api/v1/models";
const res = await fetch(url + "?sort=score&limit=5");
const { models } = await res.json();
console.log(models.map((m) => m.name));`],
  ["Python", `import requests

url = "${API_BASE}/api/v1/models"
res = requests.get(url, params={"sort": "score", "limit": 5})
for model in res.json()["models"]:
    print(model["name"])`]
];
