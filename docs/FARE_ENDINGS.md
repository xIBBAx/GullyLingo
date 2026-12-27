# Did Ravi agree to the fare?

[Listen in Hindi](https://xibbax.github.io/GullyLingo/?scene=turn&check=deal&speak=hi&hints=en&meter=120) or [try Kannada with Tamil hints](https://xibbax.github.io/GullyLingo/?scene=turn&check=deal&speak=kn&hints=ta&meter=120). The meter reads ₹120. Ravi asks for ₹20 extra, bringing his quote to ₹140. The passenger says they’ll pay the meter fare or find another auto. Listen to Ravi’s last line.

| Hindi ending | What changes |
| --- | --- |
| [अच्छा बैठिए, मीटर से ही चलेंगे।](https://xibbax.github.io/GullyLingo/voices/auto-hi-1-response-street.wav) | **Meter only.** Ravi invites the passenger in and agrees to use the meter. That comes to ₹120 here. |
| [नहीं, फिर आप दूसरा ऑटो ले लीजिए।](https://xibbax.github.io/GullyLingo/practice/ride/hi.wav) | **No deal.** Ravi asks the passenger to find another auto. The negotiation ends without a ride. |

Choose an answer, then select **Hear the other ending**. Only Ravi’s reply changes. **Read conversation** shows the same exchange in the original script and Roman letters. Neither ending accepts the extra ₹20.

## What the recordings reveal

The [ending check](fare-ending-checks.json) pairs an existing agreement with one new synthetic refusal in each of ten languages. The recognizer transcribed each recording once with its language supplied. After Unicode normalization and punctuation removal, the first word matched the scripted “no” in **10 of 10 refusals and 0 of 10 agreements**. This checks one word. Use **Replay last line** to hear what Ravi proposes next.

The raw refusals were shorter in eight languages and longer in Hindi and Bengali. The largest difference was 829 ms in Gujarati. The [player](../src/fare-deal.js) adds trailing silence to equalize playback lengths within each pair. The answer buttons appear at the same time for either ending. The original speech and its rhythm remain intact.

## Finding the price inside a longer sentence

After [comparing two offers](https://xibbax.github.io/GullyLingo/?scene=turn&check=offers&speak=kn&hints=en), select **Hear ₹150** or **Hear ₹20**. In Kannada, the second excerpt includes *ippattu extra*. The word after “twenty” explains why the amount goes on top of the meter.

The [saved word timings](fare-word-times.json) cover two offers in ten languages, each in Street and Textbook delivery. All 40 returned a timed amount. The first Odia request with `or-IN` returned HTTP 400 and no transcript. All four Odia recordings used `od-IN` after that correction, including the retry.

An independent acoustic check compared the final word’s reported end with the end of the last 10 ms window reaching −40 dBFS RMS. All 40 reported times were later. The median absolute difference was 90.5 ms. **39 of 40** fell within 120 ms. The Telugu Textbook surcharge was the exception at 125 ms.

The [20 Street excerpts](../src/fare-price-cues.json) use the word times as a starting point. The cuts were adjusted by ear to include useful neighboring words. In Kannada the recognizer placed “20” at 1,899–2,294 ms. The replay spans 1,862–2,625 ms to include “extra”. The [excerpt player](../src/fare-price.js) fades the first 14 ms and last 22 ms and keeps the full offer available.

## Reproduce the checks

With the public site built in `dist-site`, run these commands from the repository root. They read local files without requesting new speech or transcriptions.

```sh
node scripts/check-fare-words.mjs
node --test tests/fare-deal.test.mjs tests/fare-offers.test.mjs tests/fare-price.test.mjs
```

The [timing script](../scripts/check-fare-words.mjs) checks the archived plan, results and source audio before calculating offsets. The tests cover [both outcomes and audio padding](../tests/fare-deal.test.mjs), [offer arithmetic](../tests/fare-offers.test.mjs) and [the exact replay samples](../tests/fare-price.test.mjs). These checks on synthetic speech leave exact word boundaries and learner comprehension unverified.
