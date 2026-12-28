# At the chemist

I asked Sarvam to translate short sentences you might say to a chemist. The answers read well. Some of them name the wrong person, and some the wrong illness. A learner who can’t read the script would never know.

[Find the wrong word yourself](https://xibbax.github.io/GullyLingo/?at=meera) · [See both charts](https://xibbax.github.io/GullyLingo/?scene=report&study=chemist) · [All 2,420 translations](chemist-study.json)

## A son became a daughter

Sarvam Translate (`sarvam-translate:v1`) has an optional setting for the speaker’s gender, `speaker_gender`. [The documentation](https://docs.sarvam.ai/api-reference/text/translate-text) doesn’t say what happens when you leave it out. In this test it behaved like `Female`. It also changed the people in the sentence, not only the person speaking.

“My son has a fever” came back as “my daughter has a fever” in nine of ten languages.

| `speaker_gender` | Men who became women | Women who became men |
| --- | ---: | ---: |
| Left out | 44 of 80 | 0 of 80 |
| Female | 46 of 80 | 0 of 80 |
| Male | 0 of 80 | 13 of 80 |
| The relative’s own | 0 of 80 | 0 of 80 |

Each row is “My … has a fever” and “My … is at home” for eight relatives in ten languages. Sons and brothers changed almost everywhere. Fathers became mothers in Hindi, Marathi, Kannada and Punjabi. Mayura never swapped a man for a woman, though it turned a sister into a grandmother once in Telugu.

**The fix is one setting.** If the sentence is about a relative, send that relative’s gender. If it is about yourself, send your own. Nothing changed in the 160 sentences that followed this rule.

Try it with your own key.

~~~sh
curl -s https://api.sarvam.ai/translate -H "api-subscription-key: $SARVAM_API_KEY" -H "content-type: application/json" \
  -d '{"input":"My son has a fever.","source_language_code":"en-IN","target_language_code":"hi-IN","model":"sarvam-translate:v1","mode":"formal"}'
# मेरी बेटी को बुखार है।   (my daughter)
# add "speaker_gender":"Male" and it says मेरे बेटे को बुखार है।   (my son)
~~~

## Loose motions became constipation

Ten complaints, three sentences each (“do you have any medicine for …”, “since yesterday” and “my child has …”), in both directions, through both models.

| Sentences that named something else | From English | Into English |
| --- | ---: | ---: |
| Mayura | 11 of 300 | 11 of 300 |
| Sarvam Translate | 0 of 300 | 6 of 300 |

- From English, Mayura wrote **constipation** for loose motions in Tamil, Telugu and Kannada. That is the opposite problem. In Marathi and Bengali it wrote nausea, and in Odia sweating.
- Into English, Sarvam Translate wrote **“The child has a fever”** for a child with loose motions in Tamil, Kannada, Malayalam, Gujarati and Odia.
- In Malayalam a child was vomiting. Mayura wrote **“The kid is throwing a party.”** It did so in three of four tries.
- Ten of the oddest answers were asked four times each. Nine came back the same every time.

I read every flagged answer myself and [listed the ones I counted](../server/chemist-review.json). Near misses are not in the table. “Flu” for fever and “abdominal pain” for a stomach ache are close enough.

## Spelling it in English letters

A learner also needs a spelling they can read. I sent the hundred medicine questions to Sarvam’s transliteration. Its spelling kept every sound in 58 of them. Hindi was right every time. Tamil, Kannada, Malayalam and Odia mostly weren’t. Odia *achhi* (is there) came back as the Hindi *hai*. With `spoken_form` turned off it kept 60, but two lines repeated the same syllable over and over, one of them for 429 letters. [Both spellings of every line](chemist-study.json) are in the data, beside ours.

## What changed in the app

[**Say anything**](https://xibbax.github.io/GullyLingo/?at=say) now does four things with a sentence.

1. It sends whole sentences to Sarvam Translate, with their language and the right speaker setting.
2. [A small check](../src/careful-words.js) looks for ten illnesses and nine family words in both languages. If one changed, it asks again. If it changed twice, the app says so and gives a simple line of its own.
3. If you say *child* and Sarvam picks a daughter, you can change it with one tap.
4. If Sarvam’s spelling says another word, [the app spells the line by rule](../src/spell-out.js). On the 220 lines I had already spelled by hand for the lessons, its letters match mine 92% of the time.

## What this can’t show

I wrote the sentences, and no native speaker has reviewed them. Every sentence was sent once in formal mode on 28 December 2026, apart from the ten repeats. The counts describe these sentences. They are not an error rate for either model, and a later version may answer differently.

~~~sh
node server/chemist-study.mjs            # rebuilds the data from answers you have saved
node server/chemist-study.mjs --record   # asks Sarvam, with your own key and credits
node server/chemist-grid.mjs             # draws the two charts from the data
~~~
