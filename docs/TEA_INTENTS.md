# Which cup did they mean?

[In the listening study](PRISM_CONTROL.md), a rule that ignored the transcript could match all 40 target intents. This follow-up keeps the scene and the prior order fixed. It varies the customer’s actual request.

## Results on 27 December 2026

**“bas ek cup, meetha kam rakhiyo”** asks for just one cup with less sugar. Sarvam Prism picked two less-sweet teas with a confidence of 0.867. At Mohan’s ₹10 per cup, accepting that answer would double the bill. The local checker kept one. [Try the line yourself](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi).

| Method | Correct of 12 complete | Missed | Wrong order | Asked again on 4 unclear or unsupported |
| --- | ---: | ---: | ---: | ---: |
| Sarvam Prism | 11 | 0 | 1 | 3 |
| Local 4.12 retest | 9 | 3 | 0 | 4 |
| Always ask again | 0 | 12 | 0 | 4 |
| First client key | 3 | 3 | 6 | 1 |

The two methods agreed with the reference on the same 11 replies. Prism alone matched three more. The local checker alone matched the other two. Here are all five disagreements.

| ID | Reply | Intended outcome | Local 4.12 | Prism | Prism confidence |
| --- | --- | --- | --- | --- | ---: |
| r08 | दोनों देना, बस एक चाय कम मीठी रखना। | Less sugar in one of two | Ask again | Less sugar in one of two | 0.945 |
| r10 | एक में sugar बिल्कुल नहीं, दूसरी जैसी रोज़ बनाते हो। | Ask again | Ask again | Less sugar in one of two | 0.469 |
| r13 | bas ek cup, meetha kam rakhiyo | One tea | One tea | Less sugar in both | 0.867 |
| r14 | इसमें चीनी कम डालो, उस वाली में हमेशा जितनी। | Less sugar in one of two | Ask again | Less sugar in one of two | 0.924 |
| r17 | kam chini ki do chai laga do | Less sugar in both | Ask again | Less sugar in both | 0.947 |

In r10, the customer wanted **no sugar** in one cup. That order lies outside the three offered choices. A little sugar would still be wrong. In r08 and r14, Prism understood a contrast that the local grammar missed. The useful next step for a learner is to compare the three spoken options before choosing. The saved practice round keeps the draft on the device. It never sends an uncertain answer to Prism for automatic confirmation.

The confidence values above are the returned fields, rounded to three decimals. This sample is too small to calibrate them or set a cutoff. [The saved decisions](tea-intent-answers.json) preserve the original values. [The frozen plan and scorer](https://github.com/xIBBAx/GullyLingo/blob/7bd607e5e066aae765bb37301155a254ba1097ad/scripts/tea-intents.mjs) predate collection. This is a separate text experiment from the audio study.

Run the following offline to recompute every count and inspect all 16 rows.

```sh
node scripts/tea-intents.mjs --score docs/tea-intent-answers.json
```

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
