# A correction at the chai stall

[Try the conversation](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi) · [Compare the two voice deliveries](https://xibbax.github.io/GullyLingo/?scene=lab) · [Browse the underlying data](../src/diagnostics.json)

A memorized phrase helps when you walk up to a counter. What happens when you order two teas and a friend changes their mind? This exercise asks the learner to change the quantity while keeping the request for less sugar. Then it checks whether the learner has understood the price.

## Sarvam Voice Agents

I built **GullyLingo Mohan Chai Practice** in Samvaad. Its role is a fictional Hindi-speaking chai seller. It should clarify missing preferences, accept corrections and calculate the total at ₹10 per cup. It has no tools for placing orders, calling people or collecting money.

On 26 December 2026 I used the [Voice Agents test simulator](https://docs.sarvam.ai/voice-agents/build/tests) to run the scenario once. A simulated customer asked for two cutting chais, corrected the order to one with less sugar and asked how much to pay.

| What the learner needs to hear | Excerpt from the test transcript | Evidence |
|---|---|---|
| A question about sweetness | ठीक है जी, दो cutting chai. चीनी कितनी डालूँ? | The automated report graded this check as passed. |
| A correction | अरे हाँ एक ही कर दीजिए चीनी कम | The simulated customer changed their mind. |
| Confirmation of the new count and sweetness | अच्छा, मतलब एक cutting chai और चीनी कम। ठीक है जी। | Both details are in the returned transcript. |
| A matching price | एक cutting chai के दस रुपये हुए। | The transcript gives the correct total. |

The editor retained three expected behaviors. Both the results panel and the [Tests API](https://docs.sarvam.ai/api-reference/tests/overview) returned one grade. I reported the mismatch and counted only the sugar question as a pass. This is a single simulated conversation. It gives no estimate of accuracy across people, accents or background noise.

### The test is part of the build

The private [import step](../server/voice-agent.mjs) makes three read-only requests to the Voice Agents Tests API. It checks the suite, then the completed run and its per-case results. It pins the three references to this agent so a different conversation cannot be substituted. It never starts a call. The resulting [lesson data](../src/diagnostics.json) ships with the site.

The recorded dialogue has a useful property. You can put the customer's real opening line and later correction through the same [receipt logic](../src/vendor-dialogue.js) as the open chat and check that the amount changes. The first question below is a counterfactual check. The customer asked for the total only after the correction.

| Source in the simulated conversation | What the app checks |
|---|---|
| Turn 2, भैया दो कटिंग चाय देना | Two cutting chais would cost ₹20. |
| Turn 4, अरे हाँ एक ही कर दीजिए चीनी कम | The correction replaces the count with one. |
| Turn 6, हाँ बिल्कुल सही कुल कितने रुपये हुए | A price question triggers the receipt rule. |
| Turn 7, एक cutting chai के दस रुपये हुए। | The calculated ₹10 matches Mohan's reply. |

The importer accepts only six reviewed excerpts in the expected speaker order. It keeps the first sentence of the price answer and excludes other dialogue, private run IDs, workspace details and evaluator reasoning. If a speaker, excerpt, grade or amount changes, import stops for review. The [test suite](../tests/voice-agent.test.mjs) exercises those failure paths without spending credits.

To recheck the original run with workspace access, set `SAMVAAD_API_KEY`, `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID`, `SAMVAAD_TEST_SUITE_ID`, `SAMVAAD_RUN_ID` and `SAMVAAD_TEST_CASE_ID` in a private process. Use a [Voice Agents workspace key](https://docs.sarvam.ai/voice-agents/settings/api-key). For a single-test execution, list runs with `scope=test_case`. Use `npm run voice-agent` to check the local exercise. The optional `-- --write` flag refreshes reviewed lesson data. Neither command runs during a visitor session. No credential is needed to play or run `npm test`.

The [interactive exercise](../src/components/PracticeDesk.tsx) uses those transcript excerpts. I separately synthesized [the question](../public/practice/chai-ask.wav), [correction](../public/practice/chai-change.wav), [confirmation](../public/practice/chai-confirm.wav) and [price](../public/practice/chai-total.wav) with Sarvam’s latest TTS model. The learner hears the same examples on every attempt and can try both wrong answers without starting a live call.

## Open vendor dialogue

The separate **Try your own words** form sends the current conversation to the [Worker](../worker/index.mjs) through `POST /api/agent-turn`. It uses Sarvam 105B Conversations and TTS. A new chat starts empty. A saved example never enters its history. Switching vendor or language discards pending replies. Each request includes at most the five latest exchange pairs.

During production testing, the model initially quoted ₹5 for one cutting chai. The lesson price is ₹10. [The menu check](../src/vendor-dialogue.js) now handles explicit one-to-three-cup totals in the Hindi exercise using the learner’s latest clear quantity. A price from that rule is labelled **Scene price**. Other replies still come from the conversation model and can be wrong.

To reproduce, select Mohan with Hindi and enter these two turns separately.

1. भैया दो कटिंग चाय, चीनी कम।
2. रुकिए, एक ही कर दीजिए। अब कुल कितने हुए?

The production recheck returned one cup, ₹10 and a spoken Hindi reply. A separate user asking for two cups should get ₹20. Language practice uses fictional prices and does not provide medical advice.

## Sarvam Cowork

[CityPractice](../src/components/CityPractice.tsx) calls a deployed [Managed Agent](https://docs.sarvam.ai/managed-agents/quickstart) named **gullylingo-street-coach**. The Worker creates a conversation on `chat.sarvamclaw.sarvam.ai/v1/conversations`, requests an answer at `/v1/responses`, and joins the streamed text into three steps. A partial response cannot replace a complete drill. Private conversation identifiers stay on the server.

Try **Chennai · Change a tea order**. This saved result came from a real uncached call through the public site on 26 December. The Worker reported 3,610 ms for that request. It is one observation.

| Goal | Phrase returned by the agent |
|---|---|
| Correct the count | Oru chai podunga, rendu vendaam |
| Keep sugar low | Sarkarai konjam kammiya podunga |
| Check the total | Motham evlo aagum? |

Try saying each line and mark it complete. These are self-checks. For a new drill, choose a city and spoken language, describe a different errand and select **Plan a drill**. If the service is unavailable, the saved Chennai and Bengaluru examples still work.

## Content Studio

The [Hindi source](../public/practice/chai-source-hi.wav) is the synthetic opening line from the Mumbai lesson. A private [dubbing job](../server/collect-diagnostics.mjs) uploaded it to Content Studio and requested Tamil speech. I checked both processing and export status for that existing job and recovered the [completed Tamil WAV](../public/practice/chai-dub-ta.wav), a 1.691 second stereo export sampled at 44.1 kHz. No visitor has to create another billable job to hear the difference.

Open **What would you like?** in Street practice and play the pair. No private URLs or job identifiers are needed. Source and export digests, excerpt lengths and the two saved city drills are in [diagnostics.json](../src/diagnostics.json). Run `npm test` to check the six WAVs against their SHA-256 digests, exercise the receipt cases and validate the response parsers.
