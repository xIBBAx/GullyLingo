# Gully Lingo Live Inference Proxy (Cloudflare Workers)

Lightweight, zero-dependency Cloudflare Worker that gives public visitors and judges on `https://xibbax.github.io/GullyLingo/` access to live speech, text, image and planning services while keeping `SARVAM_API_KEY`, `SARVAM_TTS_MODEL`, and `SARVAM_TTS_SPEAKER` strictly inside encrypted Cloudflare Worker secrets.

## Credit & Security Guardrails
- **Encrypted Secrets Only:** Zero API keys or preview model identifiers exist in source code, `wrangler.jsonc`, or client bundles.
- **Strict Origin Allowlist & App Header:** Only accepts browser requests from `https://xibbax.github.io` and local dev ports with `X-GullyLingo: 1`.
- **Deterministic KV Caching (`BUDGET_KV`):** Identical custom TTS phrases, grades, Prism checks, translations, and transliterations are cached for 7 days to reduce repeat requests. The local usage allowance still applies.
- **Daily Global Budget Cap & Per-IP Rate Limits:** Tracks weighted daily credit units (`DAILY_UNIT_CAP = 600` / day) and per-IP rolling limits (`35 live requests / 10 min`, `6 photo scans / hour`, `25 custom TTS / hour`, `6 Cowork drills / hour`).
- The public build offers 360 on-demand scene recordings and bundled sample cards. Saving a city in Pocket prepares 35 recordings, or 41 with a second Indian language for hints. An unavailable live coach falls back to saved phrase matching, where available. A failed microphone check offers a recording comparison on the device.
- The Worker filters model responses with `cleanTextGuard`. Scanner responses exclude provider job IDs and file URLs.

## Endpoints
- `GET /api/status` — Live readiness & remaining daily budget percentage
- `GET /api/capabilities` — 11-product catalog of live services and saved production workflows
- `POST /api/live-turn` runs Saaras and Dictate in parallel. The coach grades the Dictate transcript when available, with Saaras as backup. Script detection runs once per distinct transcript, alongside 105B and Prism. For a successful guided turn, speech synthesis reads the scene acknowledgement. The recording of the same line is available if synthesis fails.
- `POST /api/scan-menu` — Live Document AI street menu / auto card / pharmacy receipt upload -> Mayura translation & spoken Romanization -> instant playable round
- `POST /api/say-custom` — Live Voice Lab custom street phrase synthesis (up to 120 chars, Textbook vs. Street) returning WAV for PCM waveform & silence-padding inspection
- `POST /api/say`, `/api/listen`, `/api/dictate`, `/api/grade`, `/api/decide`, `/api/translate`, `/api/transliterate`, `/api/detect-language`, `/api/culture`, `/api/similarity`, `/api/agent-turn`


### City practice and saved examples

- `POST /api/cowork-plan` takes a city, spoken language code and fictional goal. Cowork returns a three-step drill through Managed Agents. The Worker sends no conversation IDs to the browser.
- `POST /api/agent-turn` accepts a message of up to 200 characters and up to ten recent history entries. Mohan and Ravi use Sarvam 105B Conversations for open dialogue. A Hindi tea bill can come from the lesson menu.
- [Meera’s guided counter](../docs/STREET_PRACTICE.md#ask-meera-for-a-bill) runs in the browser. A direct request to `/api/agent-turn` with `scene: "pharmacy"` still goes through the Worker’s readiness, validation and quota checks. The [same local rules](../src/counter-dialogue.js) ignore history and return `source: "guided-counter"` with either the fictional ₹32 receipt or a reminder to ask a pharmacist. Even with `speak: true`, the Worker makes no model or synthesis request for this scene.
- The [Voice Agents practice round](../docs/STREET_PRACTICE.md) replays excerpts from three Samvaad tests. The local publisher checks the customer and vendor roles, the exact words and the expected verdicts before release. The Worker’s scene menu checks the latest clear count independently. Content Studio dubbing runs privately during asset preparation. Both use saved examples in the browser. Job creation and arbitrary job status lookups are not public Worker operations.

Usage limits are best effort. KV counters are eventually consistent. A cached response may still consume a local request allowance. Keep secrets in Cloudflare secret bindings. Do not commit credentials.
