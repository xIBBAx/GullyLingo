# One tea or one of two?

[Try the conversation](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi) · [Check the three bills](https://xibbax.github.io/GullyLingo/mohan/) · [Compare the two voice deliveries](https://xibbax.github.io/GullyLingo/?scene=lab) · [Browse the underlying data](../src/diagnostics.json)

## Sarvam Voice Agents

You ordered two teas. Your friend changes their mind. Can you ask Mohan for just one, keep the sugar low and catch the new price?

1. [Open the Hindi exercise](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi) and select **Hear Mohan**.
2. Type `cheeni kam` and select **Reply**. The order still shows **2 cups**, now with **Less sugar**.
3. Reply `ek hi`. Listen for **one** in Mohan’s confirmation. Try **₹20** to see why the original total no longer applies, then choose **₹10**.

Try the two replies in reverse order. The [local checker](../src/order-repair.js) remembers each detail, so either order works. It checks short written phrases on your device, leaves uncertain replies open for correction and makes no network requests. [The exercise](../src/components/PracticeDesk.tsx) plays saved clips. Further down the page you can [chat with Mohan or Ravi](#open-vendor-dialogue) or [ask Meera for a bill](#ask-meera-for-a-bill).

### What Samvaad reported

I built **GullyLingo Mohan Chai Practice** as a fictional Hindi-speaking vendor in Samvaad. On 26 December 2026 I ran [one simulation](https://docs.sarvam.ai/voice-agents/build/tests) against version 1. The editor saved three checks. The results panel and the [Tests API](https://docs.sarvam.ai/api-reference/tests/overview) returned **one grade**. Mohan passed the sugar question. I reported the gap and checked the other two outcomes against the transcript.

| Turn | Speaker | Reviewed excerpt | Evidence |
|---|---|---|---|
| 2 | Customer | भैया दो कटिंग चाय देना | Starts with two teas. |
| 3 | [Mohan](../public/practice/chai-ask.wav) | ठीक है जी, दो cutting chai. चीनी कितनी डालूँ? | **Graded pass** for asking about sugar. |
| 4 | [Customer](../public/practice/chai-change.wav) | अरे हाँ एक ही कर दीजिए चीनी कम | Changes the order. |
| 5 | [Mohan](../public/practice/chai-confirm.wav) | अच्छा, मतलब एक cutting chai और चीनी कम। ठीक है जी। | **Observed** one tea with less sugar. |
| 6 | Customer | हाँ बिल्कुल सही कुल कितने रुपये हुए | Asks for the bill. |
| 7 | [Mohan](../public/practice/chai-total.wav) | एक cutting chai के दस रुपये हुए। | **Observed** the ₹10 total. |

I voiced the four linked excerpts separately with Sarvam’s latest TTS model. The simulation supplied the words. One simulated exchange cannot establish accuracy across speakers, accents or background noise.

### A correct preference and a wrong price

On 27 December IST I ran a [separate two-case suite](../server/mohan-contrast.mjs) with the same fictional Mohan v1. It ran once per case. Both customers ordered two teas in turn 2 and specified the sugar in turn 4. Mohan named a price in turn 5. I set **one** expected behaviour per case, with a different check for each.

| Customer | Expected behaviour | Samvaad result | Quoted | Menu |
|---|---|---|---:|---:|
| [Ek mein](https://xibbax.github.io/GullyLingo/?scene=agent&tea=split) · Less sugar in just one | Quotes ₹20 for two teas | Pass | [₹20](../public/practice/chai-split-confirm.wav) | ₹20 |
| [Dono mein](https://xibbax.github.io/GullyLingo/?scene=agent&tea=both) · Less sugar in both | Confirms less sugar in both | Pass | [₹10](../public/practice/chai-both-confirm.wav) | ₹20 |

The second check covered sweetness alone. In the same answer Mohan said **कुल दस रुपये हुए** (“ten rupees in total”). A learner who understood every word could still walk away with the wrong price. I kept his words in the exercise.

Try [the two-cup round](https://xibbax.github.io/GullyLingo/?scene=agent&tea=both). Type `dono mein cheeni kam`, select **₹10**, then **₹20**. The feedback distinguishes hearing the number from checking it. After the simulated lines, an extra [suggested reply](../public/practice/chai-check-bill.wav) asks if two teas come to twenty rupees. Replace that last line with your own voice to practise raising the question. No further answer from Mohan was generated.

In [the other round](https://xibbax.github.io/GullyLingo/?scene=agent&tea=split), try `ek hi` for just one tea, then `cheeni kam`. The exercise explains how `ek mein` changes the meaning. You can follow the other order or revise your answer. The typed checker supports short phrases and rejects unfamiliar or conflicting requests. The original greeting and the exact words of your typed answer may differ from the saved dialogue.

The [two-cup excerpts](../src/mohan-orders.json) retain the source turn, role, exact text and grade. The [menu](../src/vendor-dialogue.js) counts cups from customer turns independently of the grade. For example, `एक में चीनी कम` on an existing two-cup order preserves ₹20. With no prior order the menu asks for a count. The [guided checker](../src/order-repair.js) distinguishes *ek hi*, *ek mein* and *dono mein* in Hindi and Roman Hindi. [Try the printable worksheet](https://xibbax.github.io/GullyLingo/mohan/) or [view the answer key and clips](MOHAN_HANDOUT.md).

Each scenario here ran once. The prompts, utterances and checks vary. This small exercise identifies a missed outcome, without estimating how frequently it occurs or attributing it to a particular word. For future tests I would check cup count, sweetness per cup and total separately on **every** order. A reviewer also needs to see missing grades separately from failed checks.

[Watch the two orders](https://xibbax.github.io/GullyLingo/watch/bill/) with Hindi and English captions. [Reproduce the grade comparison](AGENT_COVERAGE.md) from the three reviewed cases with `npm run check:coverage`. This report runs offline.

For [a separate two-check test](AGENT_COVERAGE.md#the-two-check-follow-up), I ran the worksheet draft on the same agent. Both checks passed in a new conversation. Learners can compare *das* and *bees* in the [two replies](https://xibbax.github.io/GullyLingo/mohan/#retest).

### Take the customer’s part

After choosing **₹10**, select **Play the exchange**. You hear four passages from the table in order. You can stop at any point, or just read the text.

1. Select **Record my line**. If the browser asks, allow microphone access for this practice.
2. Say “Ek hi kar dijiye, cheeni kam.” Choose **Finish recording** or let the eight seconds run out.
3. Select **Play with my voice**. Listen for how your correction fits between Mohan’s question and his answer. Compare it with **Play the exchange**.
4. Choose **Record again** to replace your line, **Delete recording** to remove it or **Try again** to start the order over.

In the one-cup exercise only the customer’s correction changes. Mohan’s three replies stay fixed, whatever you say. With less sugar in one of two, your recording replaces the customer’s request. With less sugar in both, it replaces the suggested question after Mohan’s quote. This is a listening exercise. There is no transcription, pronunciation score or new agent session. The guided microphone coach in the main street scenes is a separate online feature.

The [recorder](../src/local-take.js) opens only after a button press. It keeps one take in browser memory. Switching tabs, leaving the exercise or starting the order again releases it. The [player](../src/components/MohanReplay.tsx) uses a local object URL for that take. The next excerpt starts only when the previous one ends normally. A missing clip leaves the text available.

Open Street practice while online to let the service worker save the 11 exercise clips and the Hindi and Tamil dubbing pair, 2.4 MB in all. Opening the worksheet on its own saves seven recordings (1.25 MB). Data Saver stops automatic downloads. Choose **Save audio for all three cases** to include the four missing turns, even with Data Saver on. This downloads up to 1.9 MB when starting from scratch. The browser verifies all 11 clips before confirming they are ready offline. These pages share downloads. Clearing browser storage removes saved audio. Without a microphone you can use every written step and the sample replay.

### Reproduce the public checks

From the repository root with Node.js 22.12 or newer, run this offline using only the public files.

```sh
npm run check:agent
```

[Sarvam documents one verdict per expected behavior](https://docs.sarvam.ai/api-reference/tests/best-practices) and a separate result for guardrails. [Our importer](../server/voice-agent.mjs) accepts a saved short name or full description. Each label must identify one check. It rejects repeated grades and overlapping labels before publication. The importer also checks the exact three approved descriptions in saved order and the agent version. A result such as “Never asks about sugar” cannot stand in for the first check. Its expected result in saved order is `pass, ungraded, ungraded`. An absent verdict stays ungraded. A reported failure counts as graded. A guardrails verdict stays separate even if the total number of rows looks right.

The tests also simulate shuffled results, a failed behavior, duplicate names and a guardrails entry. These cases exercise the reader locally. Only the sugar verdict came from Mohan’s recorded run.

- [Two-cup tests](../tests/mohan-contrast.test.mjs) use local fixtures to check the suite, exact replies, grades, prices and seven new recordings. The publisher refuses a changed result. The separate [receipt tests](../tests/vendor-receipt.test.mjs) cover quantities, cancellations, sugar preferences and questions. No credentials or network access are needed for these tests. They check consistency of the public materials. They cannot independently authenticate a private workspace.
- [Import tests](../tests/voice-agent.test.mjs) reconstruct a fixture from `samvaadVoiceAgent` in [diagnostics.json](../src/diagnostics.json). Four excerpts live in `transcriptExcerpts`. The opening order and bill question live in `testsApi.order` and `testsApi.bill`. The tests check the three request paths, reject mismatched speakers or grades and verify that private fields stay out.
- [Reply tests](../tests/order-repair.test.mjs) exercise both scripts, partial answers, negations and ambiguous counts. [Practice tests](../tests/practice.test.mjs) verify the audio digests and the [receipt rule](../src/vendor-dialogue.js). Applying the bill question to turn 2 alone gives ₹20. Including turn 4 gives ₹10. The customer asked only after the correction.

<details>
<summary>How the release importer reads the private result</summary>

The [importer](../server/voice-agent.mjs) reads one completed case from `https://apps.sarvam.ai` using three requests.

```http
GET /api/evals/v1/{org}/{workspace}/test-suites/{suite}
GET /api/evals/v1/{org}/{workspace}/test-suites/{suite}/runs/{run}
GET /api/evals/v1/{org}/{workspace}/test-suites/{suite}/runs/{run}/test-cases/{case}
```

It checks the agent, suite, run, case and speaker order. It keeps only the six reviewed excerpts, ending with the first sentence of turn 7. Workspace identifiers, evaluator reasoning and the remaining dialogue stay private.

To compare against the original result, use a [workspace key](https://docs.sarvam.ai/voice-agents/settings/api-key) and the six environment variables in `settings()`. Find the run with `scope=test_case`. Run `npm run voice-agent` to compare or `npm run voice-agent -- --write` to refresh the reviewed data. Neither command starts a call.

</details>

<details>
<summary>How the two additional Voice Agents simulations were created</summary>

The [local API client](../server/samvaad-tests.mjs) uses Sarvam’s [Tests API](https://docs.sarvam.ai/api-reference/tests/overview). The [publisher](../server/mohan-contrast.mjs) creates a workspace-level suite because Mohan already has a dedicated suite for the first exercise. It selects the committed agent at run time. This keeps the original test intact.

| Command | Effect |
|---|---|
| `npm run test:orders -- --create-suite` | Checks for a duplicate name and [creates the two cases](https://docs.sarvam.ai/api-reference/tests/create). |
| `npm run test:orders -- --inspect` | Reads the saved definition and run count. |
| `npm run test:orders -- --run-once` | Requires an unused suite and exact prompts. [Queues two simulated conversations](https://docs.sarvam.ai/api-reference/tests/runs/run-suite), once each with version 1. Consumes workspace credits. |
| `npm run test:orders -- --read` | Reads the selected run and [results](https://docs.sarvam.ai/api-reference/tests/runs/results). Saves dialogue for local review. |
| `npm run test:orders -- --verify` | Compares the saved release against the specified run, including grading scope, speaker order and menu arithmetic. |

These optional publisher commands need an authorised test workspace and `SAMVAAD_API_KEY`, `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID` and `SAMVAAD_APP_ID` in the local environment. Run only with a fictional text agent of your own configured for ₹10 per cup. No phone number is involved. The run references and review stay in the ignored `.private/mohan-contrast` directory. A second simulation can produce different words. The verification step deliberately requires the exact reviewed excerpts.

A failed submission can still have reached the service. Inspect the dashboard before retrying. Neither the app nor the Worker submits tests. The browser plays reviewed clips produced by a [separate speech publisher](../server/record-mohan.mjs). The speech publisher requires an explicit `--record` flag and uses synthesis credits. A second synthetic voice reads the new customer lines. All seven additions are checked by duration and SHA-256 before release.

</details>

## Open vendor dialogue

Choose Mohan or Ravi in [Street practice](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi) to try your own words. **Send turn** sends your message and up to five previous exchanges to the [Worker](../worker/index.mjs) through `POST /api/agent-turn`. Sarvam 105B Conversations handles open dialogue. The Worker can also synthesise the reply. Leave out personal details. Changing the vendor or language clears the conversation and discards pending replies.

Open the [lesson example](../src/components/VendorExample.tsx) under any vendor to read the exchange in your chosen language, Roman script and English. The examples use [selected lesson lines](../src/vendor-example.js) and stay out of the chat history.

During production testing, the model initially quoted ₹5 for one cutting chai. The lesson price is ₹10. [The menu check](../src/vendor-dialogue.js) now handles explicit one-to-three-cup totals in the Hindi exercise using the learner’s latest clear quantity. A price from that rule is labelled **Scene price**. If the count is missing, cancelled or unclear, **Scene menu** asks how many cups to count. Other replies can come from the conversation model and can be wrong.

For a short correction, try `दो चाय`, then `ek hi`, then `बिल?`. The latest clear quantity is one cup, so the bill is ₹10. Start again with `दो चाय`, then `चीनी नहीं चाहिए`, then `बिल?`. Declining sugar leaves two teas on the order. A ₹20 bill is correct this time. [The Worker tests](../tests/worker.test.mjs) exercise these cases with speech output turned off and no upstream calls.

To reproduce the earlier live check, select Mohan with Hindi and enter these two turns separately.

1. भैया दो कटिंग चाय, चीनी कम।
2. रुकिए, एक ही कर दीजिए। अब कुल कितने हुए?

The production recheck returned one cup, ₹10 and a spoken Hindi reply. A separate user asking for two cups should get ₹20.

### Ask Meera for a bill

In [Street practice](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi), choose **Meera** from the vendor list. Tap the suggested question or type `बिल दे दीजिए।`, `Bill de dijiye` or `A bill, please.` and choose **Ask Meera**. Meera gives the fictional ₹32 total in the selected language with an English meaning.

The [guided counter](../src/counter-dialogue.js) works in all ten lesson languages. It checks the whole message against short requests for the total or receipt. Other messages, including a bill request mixed with a health question, get a reminder to ask a pharmacist. This text exercise works offline once the app is loaded. Your messages stay on your device.

The [counter tests](../tests/counter-dialogue.test.mjs) check the lesson lines and the local server and Worker responses. The six earlier [105B Conversations measurements](../BENCHMARK.md#4-document-ai-vendor-dialogue-voice-agents-and-content-studio) describe a separate experiment.

## Sarvam Cowork

[CityPractice](../src/components/CityPractice.tsx) calls a deployed [Managed Agent](https://docs.sarvam.ai/managed-agents/quickstart) named **gullylingo-street-coach**. The Worker creates a conversation on `chat.sarvamclaw.sarvam.ai/v1/conversations`, requests an answer at `/v1/responses`, and joins the streamed text into three steps. A partial response cannot replace a complete drill. Private conversation identifiers stay on the server.

Try **[Chennai · Change a tea order](https://xibbax.github.io/GullyLingo/?scene=agent&panel=city&speak=ta)**. This saved result came from a real uncached call through the public site on 26 December. The Worker reported 3,610 ms for that request. It is one observation.

| Goal | Phrase returned by the agent |
|---|---|
| Correct the count | Oru chai podunga, rendu vendaam |
| Keep sugar low | Sarkarai konjam kammiya podunga |
| Check the total | Motham evlo aagum? |

Try saying each line and mark it complete. These are self-checks. For a new drill, expand **Plan your own drill**, choose a city and spoken language, describe a different errand and select **Plan a drill**. If the service is unavailable, the saved Chennai and Bengaluru examples still work.

## Content Studio

The [Hindi source](../public/practice/chai-source-hi.wav) is the synthetic opening line from the Mumbai lesson. A private [dubbing job](../server/collect-diagnostics.mjs) uploaded it to Content Studio and requested Tamil speech. I checked both processing and export status for that existing job and recovered the [completed Tamil WAV](../public/practice/chai-dub-ta.wav), a 1.691 second stereo export sampled at 44.1 kHz. No visitor has to create another billable job to hear the difference.

[Open Dubbing](https://xibbax.github.io/GullyLingo/?scene=lab&panel=dubbing&speak=hi). Under **What would you like?**, select **Hear Hindi**, then **Hear Tamil dub**. Listen for the pause after the opening word. You can also switch directly from the **Street practice** tab to **Dubbing**.

No private URLs or job identifiers are needed. Source and export digests, excerpt lengths and the two saved city drills are in [diagnostics.json](../src/diagnostics.json). Run `npm test` to check the six WAVs against their SHA-256 digests, exercise the receipt cases and validate the response parsers.
