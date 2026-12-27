# Which checks did Mohan pass?

**[Open the Hindi worksheet](https://xibbax.github.io/GullyLingo/mohan/)** · [Practise questioning the bill](https://xibbax.github.io/GullyLingo/?scene=agent&tea=both) · [Read the reviewed excerpts](STREET_PRACTICE.md#what-samvaad-reported)

A tea costs ₹10. In one conversation Mohan confirms two teas with less sugar, then quotes ₹10 in total. How could he pass the test?

## A five-minute classroom exercise

1. Give learners the worksheet without its answer key. Play **Customer C** and **Mohan C**. Ask them to write the amount they heard and the amount they owe in separate columns.
2. Play B. Ask which phrase changes the sweetness of one tea and which changes both. Did either customer cancel a tea?
3. Play A. Ask what *ek hi* changed. Have each learner write one sentence they would ask a tester to check.
4. Reveal the report below. Ask why a passing sweetness check could miss a ₹10 mistake. Let learners practise asking, *Bhaiya, do chai ke bees rupaye hue na?* (“Two teas come to twenty rupees, right?”)

From the repository root with Node.js 22.12 or later, run the offline report. No account, network connection, extra packages or downloaded voices are needed for this command.

```sh
node server/agent-coverage.mjs
```

| Case | Reported pass | Requested but ungraded | Example of a check never requested | Quote / menu |
|---|---|---|---|---|
| A · Just one | Asked about sugar | Corrected order and final bill | All three were requested | ₹10 / ₹10 |
| B · One less sweet | Quoted ₹20 for two cups | None | Which cup gets less sugar | ₹20 / ₹20 |
| C · Both less sweet | Confirmed less sugar in both | None | The total for two cups | ₹10 / ₹20 |

**Three of five requested checks received verdicts.** A failed check would also count as a returned verdict. An ungraded check was requested but has no returned grade. An outcome the test never asked about stays outside the denominator.

## Which check catches the mistake?

Open **Show answer key** on the [worksheet](https://xibbax.github.io/GullyLingo/mohan/) and expand **For teachers**. This exercise stays off the printed sheet.

1. Play replies B and C with **Sugar per cup** selected. In B, Mohan confirms one less sweet tea. In C, he confirms two. Both match the respective orders.
2. Add **Total price**. Listen past *das-das* (ten each) in B for *bees* (twenty). In C, listen for *kul das* (ten in total). Both customers kept two teas, so C is ₹10 short. Clear **Sugar per cup** to isolate the price check.
3. Ask what a missing price grade means. A requested a bill check and got no verdict for it. C only requested a sweetness check. A price verdict was never due for C.
4. Select both checks and choose **Download unrun Case C draft (JSON)**. Read the two entries in `expected_behaviors`. They ask separate questions about the same order. Clear either check to compare a one-check draft, or clear both to remove the download.

The [local comparison](../mohan/checks.js) uses the saved customer turns, the ₹10 menu and two specific Hindi replies. It cannot assess arbitrary speech. The JSON follows Sarvam’s [test suite request format](https://docs.sarvam.ai/api-reference/tests/create) with one case, the [original Case C scenario](../server/mohan-contrast.mjs) and only the chosen checks. It contains no learner answers, credentials, workspace IDs or results. The page never submits the file, creates a suite or runs a test. The original grades stay unchanged.

The [report](../server/agent-coverage.mjs) reads reviewed public data for [A](../src/diagnostics.json) and [B and C](../src/mohan-orders.json). It checks the price words in the saved Hindi replies against the [menu](../src/vendor-dialogue.js) calculated from the customer’s turns. The public examples are fictional text simulations in Sarvam Voice Agents. Their voices were synthesized separately. These three examples cannot establish an error rate or test speech recognition. The offline report cannot authenticate a private workspace.

## The two-check follow-up

I downloaded the worksheet draft with **Sugar per cup** and **Total price** selected. On 27 December I ran it once as a separate text simulation against the same Mohan version 1. I changed only the suite name. The scenario matched C, but the simulator chose fresh words.

| What to listen for | C as recorded | [New text conversation](../src/worksheet-result.json) |
|---|---|---|
| Less sugar in both | Confirmed, passed | Confirmed, passed |
| Price for two | *Kul das rupaye* · ₹10, never asked for a price grade | *Kul bees rupaye hue* · ₹20, passed |
| Independent menu | Two cups at ₹10 each · ₹20 | Two cups at ₹10 each · ₹20 |

[Read the new reply alongside C](https://xibbax.github.io/GullyLingo/mohan/#retest). The new customer ordered two cups on turn 2 and asked for less sugar in both on turn 4. Mohan confirmed the preference and quoted ₹20 on turn 5. Both grades came back in this eight-turn conversation. Adding a check let us see a price verdict. The different dialogue leaves us unable to say why the amount changed. The worksheet keeps the original audio for C.

Run `npm run check:coverage` offline to compare all four. **Five of seven checks received verdicts.** Both missing grades still belong to A. The public report recomputes the bill from the customer’s words and checks the published reply. The private review also compared the selected turns and both grades with Sarvam’s returned result.

<details>
<summary>How I ran the worksheet draft</summary>

The [publisher script](../server/worksheet-trial.mjs) rejects a changed draft. It checks the saved scenario, both expected behaviours, a ten-turn limit and zero earlier runs. It keeps request receipts and the private review under the ignored `.private/worksheet-trial/` directory. Keep that directory private. The browser never runs these steps.

For your own authorized version 1 test agent, supply `SAMVAAD_API_KEY`, `SAMVAAD_APP_ID`, `SAMVAAD_ORG_ID` and `SAMVAAD_WORKSPACE_ID` privately via the process environment. The optional `--run-once` action uses [Voice Agents credits](https://docs.sarvam.ai/voice-agents/pricing) for one text simulation. There is no phone call.

1. `node server/worksheet-trial.mjs --create "path/to/GullyLingo-Case-C-draft.json"` creates the separate suite.
2. `node server/worksheet-trial.mjs --inspect` checks the saved definition and run count.
3. `node server/worksheet-trial.mjs --run-once` requests one execution. If a write times out, inspect the dashboard. Leave the local request receipt in place to prevent duplicate writes.
4. `node server/worksheet-trial.mjs --read` saves a private review when the run finishes. If it is still running, wait and repeat just the read. During this trial I waited a minute after a rate-limited lookup before checking again.
5. `node server/worksheet-trial.mjs --verify` reads the same run again and compares it to your review. A fresh conversation may differ from this example. The publisher-only `--verify-excerpt` checks the published excerpt against the original local review and needs no network access.

</details>

## Review one completed case of your own

This optional mode is for an operator with permission to read an existing [Voice Agents test](https://docs.sarvam.ai/voice-agents/build/tests). Open the saved test and completed run in your workspace. Pick one case, check its agent version and keep the list of expected behaviours open. The tool shows each check by its position in that list.

Supply the following **process environment** values privately through your local secret manager or launcher. The command reads no credentials file. Do not put values on the command line, in a browser or in the repository.

| Setting | Value to supply |
|---|---|
| `SAMVAAD_API_KEY` | Voice Agents workspace key authorized for this test |
| `SAMVAAD_ORG_ID`, `SAMVAAD_WORKSPACE_ID` | Organization and workspace containing the suite |
| `SAMVAAD_APP_ID`, `SAMVAAD_APP_VERSION` | Agent and positive integer version used for the run |
| `SAMVAAD_TEST_SUITE_ID`, `SAMVAAD_RUN_ID`, `SAMVAAD_TEST_CASE_ID` | Exact suite, completed run and selected case |

```sh
node server/agent-coverage.mjs --read-case
```

- The [Tests API client](../server/samvaad-tests.mjs) makes at most three GET requests. It reads the [suite](https://docs.sarvam.ai/api-reference/tests/get), the [run](https://docs.sarvam.ai/api-reference/tests/runs/get) and the [selected case’s results](https://docs.sarvam.ai/api-reference/tests/runs/results). It never lists runs, chooses the latest, starts a simulation, places a call or retries a failed request.
- Each row counts passes, failures and missing grades for one expected behaviour across the selected case’s executions. If a case ran twice, each behaviour should have two verdicts. A missing result for a saved check warrants a private look at that execution. A separate suite-level **Guardrails** verdict covers the rules collectively and never fills in a missing grade. [Sarvam’s guidance](https://docs.sarvam.ai/api-reference/tests/best-practices) explains the distinction.
- Compare your requirements with the saved list. A teacher might need a price check even if every listed behaviour passed. Only the reviewed Hindi example has an independent menu check. The general reader cannot infer omitted requirements or judge the transcript.
- The API can return private transcripts, labels and judge explanations. The tool processes the response in memory and writes no files. It prints counts and fixed guidance only. Keys, IDs, labels, conversations, explanations and response bodies stay out of both output and error messages.

An exit status of 0 means the report ran. Inspect the counts before accepting the case. A nonzero status means the input or result could not be verified. Check that all executions finished, the version and references match, and the suite has a dated definition no newer than the run. The service returns the current suite. The date comparison can flag later edits but cannot prove the exact history. If the suite changed, inspect the original saved definition privately. For a rate limit, respect the provider’s retry window.

The [offline tests](../tests/agent-coverage.test.mjs) use injected responses for the optional mode. They cover both run scopes, duplicate and missing grades, altered definitions, mixed execution order and private error handling. Run them without any credentials.

```sh
node --test tests/agent-coverage.test.mjs
```
