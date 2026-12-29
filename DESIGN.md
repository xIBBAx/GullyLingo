---
name: Gully Lingo
description: One sheet of white paper, one blue pen, and the person in front of you in full colour.
source: src/theme.js, src/styles, src/stage/pen.ts, src/stage/lens.ts, src/stage/frames.js, src/pen-marks.json
---

## The idea

You are holding a sheet of paper and a ballpoint. The street around you is a drawing you are making. The person you are talking to is real, so they are painted, in colour. When you say a line the street gets some of its own colour too. After thirty lessons nothing on it is blue any more.

## Colour

White paper, black ink, one blue pen. Colours live in `src/theme.js` and nowhere else, and the build refuses a raw colour in a stylesheet.

Blue is the pen. It draws the street, it writes the words a learner says, and it fills the one button that matters on a page. Colour from the painting belongs to a person, to the glass that was ordered, and to a street you have practised in.

## Type

Anek, by Ek Type in Mumbai, is one design drawn for Latin and all ten scripts here. Width says who is talking. Compact is a spoken line. Wide and light is the app’s own voice. Text is regular, bold is for controls. Nothing is underlined and nothing is italic. There are four sizes, and the two large ones also follow the height of the window, because most laptops show a page about 730 pixels tall.

## Composition

There are no cards, no panels and no boxes. Words lie on the same sheet as the drawing. Every block of words with `data-clear` gets blank paper around it, and the pen draws up to that edge and stops. So the picture is never darkened, faded or covered to make a word readable. The drawing gives way.

A wide page has words and drawing side by side, with a place set by hand for each scene in `src/stage/frames.js`. On any other page `frameInGap` measures the blank paper between the words and fits the painting into it, from the hair to the hands. Both know nothing about particular devices.

One large word can stand in the street. It is the word the page is about: चाय, ₹20, 21, मुंबई. It stands behind the person and in front of the houses, and it never touches the title.

`Shelf` is the edge of the counter. An object stands on it once the learner has asked for it. `Steady` shows alternatives in one cell, so changing words never moves a neighbour.

## The pen

`src/stage/pen.ts` is a shader that draws like a hand. Shadows are hatched in the direction the light falls, edges are pressed harder, far things are drawn lighter than near ones. It draws the living film, not a filter over a photo of it, so the steam and the leaves are ink too.

The same pen makes every mark a learner decides with. The dropdown is a word in a sentence. Its list opens with the chosen line exactly over the word you tapped. A tick, a ring and the arrows are strokes, drawn by `scripts/draw-pen.py` and kept in `src/pen-marks.json`. There are no borrowed icons.

## Sound

There are no speaker, play or pause icons. The words are the control, and they light up in reading order while they are said. Ravi’s pause is drawn from the recording and lasts as long as his silence does.

## Motion

Something moves only when it has a reason. You scroll, so you walk, and what is near passes faster than what is far. You arrive, so the street is drawn. You leave, so it is lifted off the paper. A voice plays, so its words colour as they are said and the street takes on some colour with it.

Nothing chases the pointer, tilts, shakes, bounces or bursts. If an effect can be taken away and nobody would miss what it said, it is taken away. Scrolling is a little slower than the wheel asks, so there is time to look. Reduced motion and **Hold still** stop all of it and lose no meaning.

## Without the pen

If a device can’t draw this at a steady pace, asks for less motion or asks to save data, it gets finished drawings made with the same pen. Every page works without WebGL, and the first drawing is in the HTML before any script arrives.

## The mark

GULLY LINGO fills the shape of Mohan’s kettle and the Y pours. GL is the short form for phones, tabs and app icons. Use ink on paper. Leave a clear space as wide as the G around it.

## Avoid

Cards, pills, borders, borrowed icons, gradients as decoration, dark shade under words, glass panels, scores without evidence, confetti, and any object that doesn’t do a job.
