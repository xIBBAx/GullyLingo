---
name: Gully Lingo
description: A silver street, a sheet of paper lying on it and one thing in colour, the thing you asked for.
source: src/theme.js, src/styles/frame.css, src/styles/voice.css, src/stage/lens.ts, src/pen-marks.json
---

## The idea

The street is silver, like a film still. The page is plain. The one object in colour is what the learner has just asked for, set down in front of them. Blue ink belongs to words the learner says, like a school ballpoint, and to nothing else.

## Colour

Colours live in `src/theme.js` and nowhere else. Black is for actions. Grey is for waiting. The build refuses a raw colour in a stylesheet.

## Type

Anek, by Ek Type in Mumbai, is one design drawn for Latin and all ten scripts here. Width says who is talking. Compact is a spoken line. Wide and light is the app’s own title. Text is regular, with bold for emphasis and links. Nothing is underlined and nothing is italic.

## Composition

The street fills the screen and the lesson is a sheet of paper lying on it. A sheet has a head, a middle and a shelf. The head and the shelf never move. Screens may style what is inside, but only `frame.css` places the street, the sheet and the navigation.

Scrolling walks down the street. The street stays, the paper passes. Every stop has one thing to do and stands in its own painting.

Every word on the street lies on paper: a slip, a board, a ticket, a bill. The picture is never darkened to make a word readable. If a word is hard to read, it needs a better piece of paper.

`Shelf` is the edge of the counter. An object stands on it once the learner has asked for it. `Steady` shows alternatives in one cell, so changing words never moves a neighbour.

## Sound

There are no speaker, play or pause icons. The words are the control, and they light up in reading order while they are said. Ravi’s pause is drawn from the recording.

## The pen

Everything the learner decides is in the same blue pen. The dropdown is a word in a sentence, written in blue. Its list opens with the chosen line exactly over the word you tapped. A tick, a ring and the arrows are strokes of that pen, drawn by `scripts/draw-pen.py` and kept in `src/pen-marks.json`. There are no borrowed icons.

Languages are chosen from ten tea signs. You don’t need to know the name of a script to recognise the word on the stall you buy from.

## The lens

`src/stage/lens.ts` looks at a painting through a lens. It knows how far away everything is, so it can move a little, focus on the speaker and let the street behind them go soft. Light follows the recording that is playing and only ever adds to the picture. A tap sends a wave of light down the street, near things first. A still picture tells the same story.

## Motion

Motion shows cause. A glass leaves because the order changed. Paper behaves like paper. A board swings when you walk past it, a slip is handed over, a ticket is punched and the hole is a real hole. Every scroll and every tap gets an answer, and it is the thing you touched that answers. Reduced motion removes all of it and loses no meaning.

## The mark

GULLY LINGO fills the shape of Mohan’s kettle and the Y pours. GL is the short form for phones, tabs and app icons. Use ink on the page and paper over a picture. Leave a clear space as wide as the G around it.

## Avoid

Cards, pills, borrowed icons, gradients as decoration, glass panels, scores without evidence, confetti, and any object that doesn’t do a job.
