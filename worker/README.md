# GullyLingo Live Inference Proxy (Cloudflare Workers)

Lightweight, zero-dependency Cloudflare Worker that gives public visitors and judges on `https://xibbax.github.io/GullyLingo/` safe, real-time access to all 10 Sarvam AI products while keeping `SARVAM_API_KEY`, `SARVAM_TTS_MODEL`, and `SARVAM_TTS_SPEAKER` strictly inside encrypted Cloudflare Worker secrets.

## Credit & Security Guardrails
- **Encrypted Secrets Only:** Zero API keys or preview model identifiers exist in source code, `wrangler.jsonc`, or client bundles.
- **Strict Origin Allowlist & App Header:** Only accepts browser requests from `https://xibbax.github.io` and local dev ports with `X-GullyLingo: 1`.
- **Deterministic KV Caching (`BUDGET_KV`):** Identical custom TTS phrases, grades, Prism checks, translations, and transliterations are cached for 7 days so repeated plays cost 0 credits.
- **Daily Global Budget Cap & Per-IP Rate Limits:** Tracks weighted daily credit units (`DAILY_UNIT_CAP = 600` / day) and per-IP rolling limits (`35 live requests / 10 min`, `6 photo scans / hour`, `25 custom TTS / hour`, `2 Content Studio dub jobs / day`).
- **Seamless Static Fallback:** If a visitor hits a rate limit or goes offline, the GullyLingo frontend automatically falls back to the 360 verified offline WAV clips and pre-scanned Document AI cards with zero broken UI.
- **NDA & Secret Output Guard:** Every text response passes through `cleanTextGuard` before leaving the Worker.

## Endpoints
- `GET /api/status` — Live readiness & remaining daily budget percentage
- `GET /api/capabilities` — 10-product Sarvam AI catalog
- `POST /api/live-turn` — Unified real-time voice pipeline (parallel Saaras + Dictate -> Text-LID -> parallel Sarvam 105B + Prism -> Voice Agents + live TTS reply) with per-stage latency telemetry
- `POST /api/scan-menu` — Live Document AI street menu / auto card / pharmacy receipt upload -> Mayura translation & spoken Romanization -> instant playable round
- `POST /api/say-custom` — Live Voice Lab custom street phrase synthesis (up to 120 chars, Textbook vs. Street) returning WAV for PCM waveform & silence-padding inspection
- `POST /api/say`, `/api/listen`, `/api/dictate`, `/api/grade`, `/api/decide`, `/api/translate`, `/api/transliterate`, `/api/detect-language`, `/api/culture`, `/api/similarity`, `/api/agent-turn`, `/api/dub`
