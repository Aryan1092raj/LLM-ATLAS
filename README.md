# LLM Atlas

[![CI](https://github.com/Aryan1092raj/LLM-ATLAS/actions/workflows/ci.yml/badge.svg)](https://github.com/Aryan1092raj/LLM-ATLAS/actions/workflows/ci.yml)

Compare large language models by architecture, benchmark score and price. Every number links to its source, and scores are never blended.

**Live site: [llm-atlas.pages.dev](https://llm-atlas.pages.dev)**

## What you can do

- Find top-rated, best-value and open-weight models, or search the full list.
- Compare up to four models side by side.
- Estimate your monthly API cost from your token volume.
- Read how each architecture family works, with interactive diagrams.

## Run it locally

You need Node.js 20+ and Python 3.10+.

```bash
npm install
npm start          # http://localhost:3000
```

Run the checks before you open a pull request:

```bash
npm test
npm run build
python3 -m unittest discover -s pipeline/tests
```

## How the data stays current

| Data | Source | Updated |
|---|---|---|
| Prices | OpenRouter, through `/api/v1/live-prices` | Hourly, no CI |
| New models, context windows | OpenRouter, Hugging Face | Weekly |
| Benchmarks | LMArena, Open LLM Leaderboard | Weekly |
| Architecture specs | Hugging Face `config.json`, model cards, arXiv | On detection, then static |
| Model registry | Hugging Face Hub, OpenRouter, Ollama | Weekly |

The weekly job (`.github/workflows/weekly-data.yml`) commits `public/data.json` only when model data changed. To run the pipeline yourself:

```bash
pip install -r requirement.txt
python3 pipeline/run.py
```

## API

Free, with no key or account. Examples are on the [API page](https://llm-atlas.pages.dev/developers).

| Endpoint | Returns |
|---|---|
| [`/api/v1/models`](https://llm-atlas.pages.dev/api/v1/models) | All models as JSON |
| [`/api/v1/live-prices`](https://llm-atlas.pages.dev/api/v1/live-prices) | Current OpenRouter prices by model id |
| [`/api/v1/architectures`](https://llm-atlas.pages.dev/api/v1/architectures) | Architecture summary for one model or a paged list |
| [`/api/v1/benchmarks`](https://llm-atlas.pages.dev/api/v1/benchmarks) | Results for one benchmark or benchmark names with counts |
| [`/data.json`](https://llm-atlas.pages.dev/data.json) | The full dataset |
| [`/registry.json`](https://llm-atlas.pages.dev/registry.json) | Model registry with sources, tiers and metadata |
| [`/measurements.json`](https://llm-atlas.pages.dev/measurements.json) | Price history, Amazon Bedrock prices and ML.ENERGY results |
| [`/openapi.json`](https://llm-atlas.pages.dev/openapi.json) | OpenAPI 3.1 description |
| [`/llms-full.txt`](https://llm-atlas.pages.dev/llms-full.txt) | Full reference for agents |
| [`/feed.xml`](https://llm-atlas.pages.dev/feed.xml) | RSS feed of new models and price changes. `?company=openai` limits it to one company |

## Project layout

```
functions/   Cloudflare Pages Functions: API, RSS, sitemap, page titles
pipeline/    Python: fetch, match and enrich model data
public/      Static files and the dataset (data.json)
scripts/     Dataset validation
src/         React app
```

## Contributing

Start with an issue labelled `good first issue` and read [CONTRIBUTING.md](CONTRIBUTING.md). Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE). Forked from [Devisri-B/LLM-Architectures](https://github.com/Devisri-B/LLM-Architectures).
