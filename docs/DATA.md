# Data and API

Everything is generated from `data/` by `npm run build`. Files are served from GitHub (raw) and from the website.

| File | What it holds |
| --- | --- |
| [`dist/free-ai.json`](../dist/free-ai.json) | Every public entry with `display_status`, `bot_checked_at` and `page_url`, plus categories, counts and the graveyard. |
| [`dist/providers.json`](../dist/providers.json) | LLM API providers only, flattened for gateways: base URL, keyless, limits, `ninerouterx_id`. |
| [`dist/llms.txt`](../dist/llms.txt) | Plain index for language models and agents ([llmstxt.org](https://llmstxt.org)). |
| [`dist/9routerx/`](../dist/9routerx/) | `builtin.json` (providers 9RouterX already ships) and `free-pack-NN.9routerx.json` import files. |
| [`dist/badges/`](../dist/badges/) | shields.io endpoint badges. |
| `status/health.json` | Daily bot results per entry: HTTP codes, API check, watched-page hash, consecutive failures. |

Raw URL pattern: `https://raw.githubusercontent.com/yanstd888/awesome-free-ai/main/dist/free-ai.json`.

## Entry fields

See [`schema/provider.schema.json`](../schema/provider.schema.json); every field has a description. Fields that matter most to consumers:

- `display_status`: what to show. `active` (verified within 60 days), `changed`, `unverified`, `down` (bot failed 3 days in a row).
- `free_type`: `permanent`, `credits`, `trial`, `open-source`.
- `limits`: published limits as text, or `null`.
- `requires.credit_card` / `requires.phone`: `true`, `false`, or `null` (not stated).
- `api.base_url`, `api.openai_compatible`, `api.keyless`.

## Stability

`id` values never change once published. New optional fields may be added at any time; removing or renaming a field bumps `version` in the JSON files.
