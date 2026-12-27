# Which cup did they mean?

[In the listening study](PRISM_CONTROL.md), a rule that ignored the transcript could match all 40 target intents. This follow-up keeps the scene and the prior order fixed. It varies the customer’s actual request.

## Plan fixed before collection

Mohan has two teas on order and asks how much sugar to use. One reply changes the count to one. Another changes the sugar in one of the two teas. A third changes the sugar in both. The last option asks for clarification. A cancelled order, no sugar, an incomplete request or a contradiction should never be treated as a completed order with less sugar.

I took the first four eligible IDs for each outcome, sorted by ID, in the [original evaluation list](tea-replies.json). These are **16 synthetic written replies** with AI labels. There are four in Devanagari, six in Roman script and six in mixed script. They have already been used to revise the local checker. That makes its result a retest on familiar data.

Each reply gets one fresh Sarvam Prism decision with the same four descriptions. Within each group, the client rotates the descriptions so each answer appears first once. [Prism puts options into a fixed order](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism). This rotation tests the dataset against a first-key shortcut. Reordering an identical request would add no new language evidence.

The primary measures are the number of the 12 complete orders matched and the number of the four other replies sent back for clarification. A wrong order and a missed order are counted separately. A method that always asks for clarification protects all four unclear cases and completes none. The second transcript-free control always picks the first key sent by the client.

## Check the plan without an account

```sh
node scripts/tea-intents.mjs
node scripts/tea-intents.mjs --requests
node --test tests/tea-intents.test.mjs
```

The [scorer](../scripts/tea-intents.mjs) verifies a digest of the original dataset and one digest per request. Each request hash covers the serialised state and questions. The API receives those two fields and the model name. No trial ID, reference label, local prediction or other visitor’s text is sent.

The [collector](../server/collect-tea-intents.mjs) defaults to a dry run. With your own `SARVAM_API_KEY`, adding `--collect` makes up to 16 calls to [Sarvam’s Decisions API](https://docs.sarvam.ai/api-reference/decisions/systemone) and uses credits. It writes a new local folder under `.private/tea-intents/`. Score that folder’s `answers.json` using `node scripts/tea-intents.mjs --score FILE`. API results can change. A rerun never overwrites an earlier run.

This small, deliberately balanced set cannot estimate how frequently people use each phrase, how well someone would pronounce it or how often the service would understand a real-world conversation.
