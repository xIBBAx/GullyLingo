# The walk

The home page is one street. Scroll from Mohan’s stall and you walk past Ravi’s auto and Meera’s counter to the station. Each stop is something you do with a Sarvam product, and each has its own link.

| Stop | What you do | Sarvam products |
| --- | --- | --- |
| [Every street has a word for it](https://xibbax.github.io/GullyLingo/?at=signs) | Ten boards hang across the street. Tap one and it turns over. Hear how that language orders one tea. | Text to Speech |
| [Now you order](https://xibbax.github.io/GullyLingo/?at=order) | Order from a live Mohan in your own words, in any language. The glasses are his order. Decide if his sum is right before you pay. | Sarvam 105B, Translate, Transliterate, Text to Speech, Saaras |
| [What does Sarvam see?](https://xibbax.github.io/GullyLingo/?at=sight) | Tap the painting and hear what Document AI wrote about that part. Or keep scrolling, and the camera goes where the words point. | Document AI, Translate, Text to Speech |
| [He pauses before the price](https://xibbax.github.io/GullyLingo/?at=silence) | Listen to Ravi. The page goes blank for as long as he is quiet. Then the paper with his voice is cut where a hurried app would stop, and the ₹20 is on the wrong half. | Text to Speech |
| [One word went wrong](https://xibbax.github.io/GullyLingo/?at=meera) | Find the word a translation changed. The pen crosses it out and the right line goes across the counter. Three lines from [my own test](CHEMIST_STUDY.md). | Translate, Text to Speech |
| [Say anything](https://xibbax.github.io/GullyLingo/?at=say) | Write or say what you need. Hear it in another language, then say it back. | Translate, Text to Speech, Saaras, Token Factory |
| [We asked for one tea](https://xibbax.github.io/GullyLingo/?at=heard) | Hear a Punjabi order for one tea and watch twenty-one arrive. Tap a glass to send it back and the bill strikes it off. | Text to Speech, Saaras, Dictate |
| [Take six lines on the train](https://xibbax.github.io/GullyLingo/?at=station) | Pick a city. Tap a line to hear it and the ticket is punched. Keep all six for when the signal goes. | Text to Speech |
| [Made with eleven Sarvam products](https://xibbax.github.io/GullyLingo/?at=credits) | Tap a name in the credits. It takes you to the place where that product works. | All eleven |

## Now you order

You type or say what you want. If it is English or another Indian language, Sarvam puts it into the one Mohan speaks. If you write Hindi in English letters, it goes back into its own letters first, because a translator reads *do cutting dena* as an instruction to cut.

Sarvam 105B then answers as Mohan and writes down every cup. The page draws those cups and adds them up, but it doesn't say whether his sum is right until you have paid or asked him to count again. [How often he is wrong](ORDER_STUDY.md).

Six lines are saved in all ten languages, so you can order without typing. I wrote them and Sarvam listened to each recording before I kept it.

## Say anything

Your words go to Sarvam Translate, which finds the language by itself. Then the line is spoken, at a normal speed and slowly. When you say it back, Saaras writes down what it heard and the page puts the two lines together. If the letters differ but the meaning may not, Token Factory compares the two sentences. Nothing here grades your accent. **What Sarvam just did** lists each step and how long it took.

Before the line is spoken, the app checks that it still names the same illness and the same person. [A test at the chemist](CHEMIST_STUDY.md) showed why. If you say *I*, you can choose whether a man or a woman is speaking, because many Indian verbs change with it.

The spelling in English letters comes from Sarvam’s transliteration. It sometimes swaps in a word from another language. Odia *lagai* came back as *lagaakar*, and Kannada *nimage* as *Aapnaku*. A learner could not see that. So [a small check](../src/say-guard.js) compares the consonants of both spellings. If they don’t match, the app [spells the line by rule](../src/spell-out.js) instead.

Four lines are saved in all ten languages, so this stop works without the live service. I wrote them. Sarvam translated each one back and listened to each recording before I kept it. No native speaker has checked them yet.

## One tea became twenty-one

In Punjabi, *ikk hi* means “just one”. *Ikki* means twenty-one. I recorded “ਓ ਨਹੀਂ, ਇੱਕ ਹੀ ਦਿਓ ਜੀ” (Oh no, just one please) six times with one voice, at three speeds and two pitches. Saaras and Dictate heard every take without seeing the script.

| Line | Takes | Saaras wrote 21 | Dictate wrote 21 |
| --- | ---: | ---: | ---: |
| ikk hi, just one | 6 | 4 | 4 |
| bas ikk, only one | 6 | 0 | 0 |
| ikki, really twenty-one | 6 | 6 | 6 |

[Every take, with both transcripts](../src/one-or-twenty-one.json). It is one synthetic voice and one sentence, so it cannot say how often this happens to people. It does show that the word you choose matters. The lesson now teaches *bas ikk*.

[Run it yourself](../server/one-or-twenty-one.mjs) with your own key: `node server/one-or-twenty-one.mjs --record`.

## What Sarvam saw

Document AI is made for bills and forms. I gave it the painting of Mohan’s stall instead and asked in ten languages. Between them the ten answers describe the man, the kettle, the sign, the trees and the auto-rickshaw. Three sentences from each answer are on the page, with a voice. I only left out a name it repeated in brackets. In the Kannada answer it read the sign as *Mahan* rather than *Mohan*.

When I asked for Odia as `od-IN`, the code used by Sarvam’s speech and translation services, it answered in English without a warning. With `or-IN` it answered in Odia. Dictate uses `or-IN` too.

[The script](../server/record-sight.mjs) · [The sentences it wrote](../server/sight-lines.json)

## How the street moves

Each painting has a small depth map, made once on my computer with [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) (Apache 2.0). It weighs less than 24 KB. A WebGL2 shader uses it to move the camera a little, keep the speaker in focus and soften what is behind them. The light follows the recording that is playing, sample by sample. When you tap, light runs down the street from your finger and reaches near things first. When Ravi stops talking, the street empties into blank paper, the far end first.

The picture is never darkened. Until 6.2 I put shade behind words to keep them readable. It hid the paintings. Now every word lies on its own piece of paper.

The traveller at the station needed more care. He stands close and turns his head, so one still map can’t follow him. His loop has a map for every fifth frame, 48 of them on one sheet of about 90 KB. The shader blends the two nearest and follows the outline in the film itself. The camera takes smaller steps there and leaves the whole painting sharp, because softening the street behind him also softened half his face.

The street is drawn twice for every frame. First at half size, for the distances and the soft parts, then at full size with the painting’s own detail. That is what lets an ordinary laptop keep up. If a device still can’t, the picture gets a little smaller. If that isn’t enough, the film takes over for the rest of the visit.

The page works without any of this. If the browser has no fast graphics, asks for less motion or is saving data, each stop stands in front of its own still picture. `python scripts/check-walk.py` tests exactly that version, because the test machine has no graphics card.

[Frame rates on two graphics cards, and what I got wrong at first](RELEASE_CHECKS.md#a-slow-computer-told-me-i-was-wrong). I have not measured it on a phone.
