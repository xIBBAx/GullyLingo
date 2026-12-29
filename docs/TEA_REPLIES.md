# Can the app tell which tea gets less sugar?

Two cutting chais are on order. Mohan asks about sugar. On **51 synthetic replies** specifying a complete change, Gully Lingo 4.11 got **4** right. The first revised parser got **24** right, keeping all four and adding 20. It still missed **27**. Both versions deferred all **17** requests that needed clarification.

| Evaluation replies | Original 4.11 | First pass |
|---|---|---|
| Change to one tea with less sugar | 1/16 | 8/16 |
| Keep two, less sugar in just one | 0/18 | 7/18 |
| Keep two, less sugar in both | 3/17 | 9/17 |
| Complete orders missed | 47/51 | 27/51 |
| Wrong choice on a complete order | 0/51 | 0/51 |
| Correctly deferred | 17/17 | 17/17 |
| Confirmed despite needing clarification | 0/17 | 0/17 |

In **r12**, “एक normal, एक कम चीनी।” asks for one regular tea and one with less sugar. The original deferred. The revision correctly kept two teas. In **r02**, “दूसरी cancel कर दो, पहली कम मीठी रखना।” cancels the second tea and asks for less sugar in the first. Both versions missed it.

## What counted

Each call to [applyTeaReply](../src/order-repair.js) starts fresh and receives only the written reply. The three complete outcomes are `one`, `split` and `both`, in table order. A null result counts as `clarify`, even if the parser saved a partial detail. This measures the final choice on one turn. It says nothing about whether a follow-up question was helpful or a later turn would succeed.

Two AI writers independently produced 48 development replies and 72 evaluation replies. Each balanced the four labels across Devanagari, Roman and mixed script. A third AI pass read all 120 texts shuffled, without the writers’ labels. All three used the same model family and can share blind spots. No human participants or human language reviewers took part. There was no microphone, transcription, Sarvam call or other speech service. These counts cannot establish conversational accuracy or how often people use these phrases.

The two readings agreed on **117/120** replies. Exclusions were fixed before scoring. The [full table](tea-replies.json) keeps both readings and marks each excluded prediction `unscored`.

| Set | IDs | Reason |
|---|---|---|
| Development | d19 | Writer chose split, reviewer chose clarify. |
| Evaluation | r55, r72 | Writer chose one, reviewer chose clarify. |
| Evaluation | r01, r23 | Existing text in a [test](../tests/mohan-contrast.test.mjs) and an [order example](../src/mohan-orders.json), respectively. |

The overlap check normalised Unicode to NFC, folded case, collapsed whitespace and trimmed surrounding punctuation. No replies repeated exactly under that check. It also looked for each normalised reply as a substring in existing project text, including longer examples. Similar wording could remain. Agreement can still hide ambiguity. For example, in d23 “बाकी वाली वैसे ही” might mean the usual sweetness or the same as the first tea.

The development set guided implementation. Its scores stay separate. Across 35 complete orders, the original got 2 right and the revision got 32. Both deferred all 12 clarification cases and made zero wrong confirmations.

## What changed after the first pass

In [the lesson](https://xibbax.github.io/GullyLingo/?scene=agent&tea=split), try `ek cutting chai mein cheeni kam`. The word *mein* means “in”. Without it, the customer is changing the count. With it, the customer is talking about the sugar in one of the two teas. A separate review found that the original rule could drop the second tea if a serving included *cutting*. The [regression tests](../tests/tea-phrases.test.mjs) cover this distinction, conflicting counts and the difference between “less tea” and “less sugar”.

After reading the misses, I updated the wording rules and tried the same replies again. **The 4.12 retest** completed 35/51 orders and deferred 16/51. All 17 cases requiring clarification still ended without confirmation. On the development set it completed 31/35 and deferred 12/12 requests needing clarification. It deliberately lost d23, where the reply could mean two different things. No included case produced a wrong confirmation on this retest.

When the checker needs another detail, choose **Compare spoken replies**. Listen to the customer’s three versions, read the translations, then choose one or edit your text. Playing a clip does not place an order.

## Repeat the check offline

Run `npm run check:tea` with Node 22.12 or later. The [checker](../scripts/check-tea.mjs) verifies the table digest, recounts both recorded runs and calls the current parser for each included text. It lists changes by ID. A lost answer includes a new deferral. A wrong or unsafe confirmation fails the check. [Tests](../tests/tea-baseline.test.mjs) verify the original counts and exclusions.

The first candidate’s source hashes were frozen before opening the evaluation replies for tuning. The table includes those hashes and the original commit. Once the misses were visible, any further run on these texts became a **retest**. The command prints that result separately and never rewrites the first pass.

With local Git history, `npm run check:tea -- --verify-original` also checks the SHA-256 digests of the [4.11 parser](https://github.com/xIBBAx/GullyLingo/blob/d6b9189c5dd6c973328139adfde6962376a6254e/src/order-repair.js) and [the first candidate](https://github.com/xIBBAx/GullyLingo/tree/8254ec5bea3e926023111bd98a3b182105b5f489/src) before replaying all 115 included orders with each version. The default command needs neither Git nor a build.
