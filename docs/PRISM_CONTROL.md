# Would 40 out of 40 require the transcript?

**Two rules that ignore the words also scored 40/40.** In the [listening study](LISTENING_STUDY.md), every saved Prism intent verdict matched the expected answer. The study design makes that outcome possible from the scene alone. We cannot tell from these matches how Prism used the text.

Take the [mixed Bengali clip](../public/practice/study/bn-codemix.wav). Saaras wrote “Sugar Comb”. Prism’s four choices covered cutting chai with less sugar, coffee, an auto meter and an unclear or unrelated request. Every tea-stall example asked for cutting chai with less sugar. Even with Bengali held out, the Hindi, Gujarati and Punjabi examples all point to that answer.

| Scene | Recorded matches | First criterion key | Scene alone, one language held out |
|---|---|---|---|
| Mumbai chai stall | 16/16 | 16/16 | 16/16 |
| Bengaluru auto stand | 16/16 | 16/16 | 16/16 |
| Pharmacy | 8/8 | 8/8 | 8/8 |
| **Total** | **40/40** | **40/40** | **40/40** |

## How the comparison works

Each of ten languages has one native-script prompt and one mixed prompt. Saaras and Dictate each transcribed the same 20 synthetic clips. Their text was identical on eight clips, leaving **32 distinct strings** across the 40 records. Each language contributes four records with the same target.

The [collector](../server/run-field-study.mjs) supplied the scene, language and transcript alongside four criteria. These two offline controls use the [original prompt definitions](../server/field-study-pairs.mjs).

1. **First criterion key.** Pick the first key in the criteria object as written by the client. The target occupies that position for all ten prompts. [Sarvam documents that Prism canonicalises options](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism), so this rule only diagnoses the dataset and cannot explain how Prism chose its answer.
2. **Scene alone.** Hold out all four records for one language. Find the target shared by the other languages in that scene and predict it for the held-out language. Repeat for each language. A missing or divided vote counts as a miss.

The [published rows](../src/field-study.json) preserve a match flag and confidence for each intent decision. They omit the raw choice. This check recounts the flags and scores both rules against the original targets. It leaves the separate first-try understanding estimates untouched. No human comprehension or model behaviour was measured anew.

A stronger test would keep the scene and choices fixed while varying the requested action, rotate the target position and compare responses with and without the transcript. Those comparisons remain untested.

## Reproduce offline

Run these commands from the repository root with Node 22.12 or later. They need no credentials, dependencies or downloads.

```sh
node scripts/prism-control.mjs
node --test tests/prism-control.test.mjs
```

The [checker](../scripts/prism-control.mjs) verifies the saved pairs and prompt definitions against SHA-256 digests. The [tests](../tests/prism-control.test.mjs) change copies in memory to check that a changed verdict, a reordered choice or a conflicting target affects the corresponding count.
