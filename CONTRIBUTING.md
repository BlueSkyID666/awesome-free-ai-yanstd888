# Contributing

Thanks for helping keep the list honest and current. There are three ways to help.

## 1. Report something (no code)

- A service is missing: [add a service](../../issues/new?template=add-service.yml).
- Limits changed or a service is no longer free: [report a change](../../issues/new?template=report-change.yml).

## 2. Add or update an entry (one YAML file)

```bash
git clone https://github.com/yanstd888/awesome-free-ai && cd awesome-free-ai
npm install
npm run new          # asks a few questions and writes data/<category>/<id>.yaml
npm run validate     # schema and curation rules
npm run build        # optional: preview the README and the site in public/
```

Or copy [`data/_template.yaml`](data/_template.yaml) by hand. Read [CURATION.md](CURATION.md) first: every number needs a link to the provider's own page, and unknown values stay `null`.

Commit only the YAML file. You can also edit or add it straight from the GitHub website. After the pull request is merged, a bot regenerates `README*.md`, `dist/` and the website, so leave those files alone.

## 3. Re-verify entries (good first issue)

Every month a bot opens a "Re-verify free terms" issue listing entries that need a fresh check. Pick a few, follow the checklist in [CURATION.md](CURATION.md#verification-checklist-maintainers), and open one PR.

## Translations

Interface text lives in [`i18n/strings.json`](i18n/strings.json). Entry summaries can be translated with an optional `summary_i18n` field:

```yaml
summary_i18n:
  id: API key gratis untuk model open-weight dengan batas harian.
  zh-CN: 提供开源模型的免费 API 密钥，有每日限额。
```

## Code

Scripts are plain Node.js (ESM, Node 20+) in [`scripts/`](scripts/). `npm test` runs validation and the build check. Keep outputs deterministic: the same data must produce byte-identical files.

## Community

Questions and weekly updates: [Telegram @aiclub_id](https://t.me/aiclub_id).
