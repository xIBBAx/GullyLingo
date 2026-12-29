# How the street films are made

The street is drawn live, in ink, from short painted films. Nobody sees the films themselves.

## What is in a film

Each file in `public/scenes/<place>/` is a silent loop with three pictures in every frame:

1. the painting, in its own colours. It fills the upper two thirds
2. below it on the left, at half the size, who stands in front, as a white shape
3. below it on the right, at half the size, how near everything is, from black for far to white for near

`src/stage/lens.ts` reads all three from one video frame, so they can’t drift apart. `src/stage/pen.ts` draws the first as ink, leaves the person from the second in colour, and uses the third for the walk, so near things pass faster than far ones.

## Which films there are

`src/stage/moods.js` is the only list. The app, the tests and the packaging read it. A place always has an `idle` film. Mohan also listens. Ravi listens, and he frowns when the fare is wrong. If somebody has no film for a mood, the idle one keeps running.

| Size | Who gets it |
| --- | --- |
| `mobile` | Windows up to 820 pixels wide. It shows less of the street and more of the person |
| `desktop` | Everybody else |
| `desktop-1440` | Large sharp screens with a fast connection and enough memory |

A device that drops frames on the large film goes back to the smaller one for the visit. With data saving on, no film is loaded at all and the drawing is made from one still picture, `plate-desktop.avif` or `plate-mobile.avif`, with the same three parts.

## Where the pictures come from

The paintings and their movement were made with Flow, Kling and ChatGPT from my own descriptions and corrected by hand. On my computer, [IS-Net](https://github.com/xuebinqin/DIS) cut out the people and [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) measured the distances. Both are under the Apache 2.0 licence, and neither is part of the app.

`src/stage/lens-scenes.js` says where things are in each painting: the face, the glass, and the point you walk towards. `src/stage/frames.js` says how a painting lies on the page.

## Rules

- No sound in these files. Voices are separate recordings.
- A loop ends where it began. The step from its last frame to its first is no larger than the largest step inside it.
- H.264 with the index at the front, so it starts before it has finished loading.
- Films never belong to the offline copy. Without a connection the pen draws from the still picture.
- Finished drawings for devices without WebGL are made by the same shader and saved as `poster-*`.
