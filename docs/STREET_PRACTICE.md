# A correction at the chai stall

[Try the conversation](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi) · [Compare the two voice deliveries](https://xibbax.github.io/GullyLingo/?scene=lab) · [Browse the underlying data](../src/diagnostics.json)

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

### Take the customer’s part

After choosing **₹10**, select **Play the exchange**. You hear four passages from the table in order. You can stop at any point, or just read the text.

1. Select **Record my line**. If the browser asks, allow microphone access for this practice.
2. Say “Ek hi kar dijiye, cheeni kam.” Choose **Finish recording** or let the eight seconds run out.
3. Select **Play with my voice**. Listen for how your correction fits between Mohan’s question and his answer. Compare it with **Play the exchange**.
4. Choose **Record again** to replace your line, **Delete recording** to remove it or **Try again** to start the order over.

Only the customer’s correction changes. Mohan’s three replies stay fixed, whatever you say. This is a listening exercise. There is no transcription, pronunciation score or new agent session. The guided microphone coach in the main street scenes is a separate online feature.

The [recorder](../src/local-take.js) opens only after a button press. It keeps one take in browser memory. Switching tabs, leaving the exercise or starting the order again releases it. The [player](../src/components/MohanReplay.tsx) uses a local object URL for that take. The next excerpt starts only when the previous one ends normally. A missing clip leaves the text available.

On a supported browser, open Street practice while online to let the service worker save the four passages and the Hindi and Tamil dubbing pair. Data Saver and browser storage policies can prevent this. Without a microphone you can use every written step and the sample replay.

### Reproduce the public checks

From the repository root with Node.js 22.12 or newer, run this offline using only the public files.

```sh
npm run check:agent
```

[Sarvam documents one verdict per expected behavior](https://docs.sarvam.ai/api-reference/tests/best-practices) and a separate result for guardrails. [Our check](../server/voice-agent.mjs) matches each result to the saved description by name. The public fixture uses shortened labels. Its expected result in saved order is `pass, ungraded, ungraded`. An absent verdict stays ungraded. A reported failure counts as graded. A guardrails verdict stays separate even if the total number of rows looks right.

The tests also simulate shuffled results, a failed behavior, duplicate names and a guardrails entry. These cases exercise the reader locally. Only the sugar verdict came from Mohan’s recorded run.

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

In [Street practice](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi), choose **Meera** from the vendor list. Tap the suggested question or type `बिल दे दीजिए।`, `Bill de dijiye` or `A bill, please.` and choose **Reply**. Meera gives the fictional ₹32 total in the selected language with an English meaning.

The [guided counter](../src/counter-dialogue.js) works in all ten lesson languages. It checks the whole message against short requests for the total or receipt. Other messages, including a bill request mixed with a health question, get a reminder to ask a pharmacist. This text exercise works offline once the app is loaded. Your messages stay on your device.

The [counter tests](../tests/counter-dialogue.test.mjs) check the lesson lines and the local server and Worker responses. The six earlier [105B Conversations measurements](../BENCHMARK.md#4-document-ai-vendor-dialogue-voice-agents-and-content-studio) describe a separate experiment.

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

[Open Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab&speak=hi) and choose **Dubbing**. Under **What would you like?**, select **Hear Hindi**, then **Hear Tamil dub**. Listen for the pause after the opening word. You can also switch directly from the **Street practice** tab to **Dubbing**.

No private URLs or job identifiers are needed. Source and export digests, excerpt lengths and the two saved city drills are in [diagnostics.json](../src/diagnostics.json). Run `npm test` to check the six WAVs against their SHA-256 digests, exercise the receipt cases and validate the response parsers.
