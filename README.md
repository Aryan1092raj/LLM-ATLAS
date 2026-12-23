# LLM Atlas

[![CI](https://github.com/Google-Developers-Group-IIT-MANDI/LLM-ATLAS/actions/workflows/ci.yml/badge.svg)](https://github.com/Google-Developers-Group-IIT-MANDI/LLM-ATLAS/actions/workflows/ci.yml)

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

The weekly job (`.github/workflows/weekly-data.yml`) commits `public/data.json` only when model data changed. To run the pipeline yourself:

```bash
pip install -r requirement.txt
python3 pipeline/run.py
```

## API

| Endpoint | Returns |
|---|---|
| [`/api/v1/models`](https://llm-atlas.pages.dev/api/v1/models) | All models as JSON |
| [`/api/v1/live-prices`](https://llm-atlas.pages.dev/api/v1/live-prices) | Current OpenRouter prices by model id |
| [`/data.json`](https://llm-atlas.pages.dev/data.json) | The full dataset |
| [`/feed.xml`](https://llm-atlas.pages.dev/feed.xml) | RSS feed of new models |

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
