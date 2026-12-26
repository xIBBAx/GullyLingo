---
name: GullyLingo
description: A short conversation on an Indian street, with time to listen and try again.
colors:
  paper: "#fbf6eb"
  forest: "#194d39"
  ink: "#132e24"
  ink-muted: "#445e52"
  paper-subtle: "#efe9dc"
typography:
  display:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "2.625rem"
    fontWeight: 400
    lineHeight: 1.12
  title:
    fontFamily: "Newsreader, Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: "Atkinson Hyperlegible Next, Nirmala UI, Noto Sans, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.48
  label:
    fontFamily: "Atkinson Hyperlegible Next, Nirmala UI, Noto Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  control: "5px"
spacing:
  small: "8px"
  regular: "16px"
components:
  reply:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0.75rem 1.2rem"
---

## Overview

A scene opens with a person asking a question. Keep their eyes, hands and the object of the errand in view. Let the learner hear the question and try one useful reply from the first screen. They can reveal alternatives, type or speak when ready.

## Colors

Use paper for reading and forest for the main action. Use ink for text, muted ink for secondary information and the darker paper for grouped results. Use a shade of ink behind light captions on footage. Let the original street paintings carry their full color. Test contrast on the brightest moving frame and on the still image.

## Typography

Use Newsreader for a spoken line in Roman letters and Atkinson Hyperlegible Next for directions, meanings and controls. Where system coverage is missing, use the bundled Noto Sans faces for the nine Indic scripts. Preserve vowel signs and give each script room above and below the line. Use the language tag of the words, including Latin script for transliteration.

Keep the four sizes above. On small screens reduce display text to 32 or 28 pixels and titles to 22. Use regular and bold. Keep the italic cut of Newsreader for the learner’s line. The film page uses its own four responsive sizes.

## Layout

The stage carries the vendor, their words and playback. The paper below it carries the immediate task, the learner’s line and the action, in that order. Keep the question and answer on the same phone screen where space permits. On narrow screens stack the parts and let labels wrap.

In Street practice keep Mohan’s speech on the picture, the changing order on paper and the reply beside it on large screens. Put the two short choices side by side on a phone. Reserve enough space for the longest replay line so that Stop stays under the learner’s finger. Keep the latest vendor reply and input visible together.

## Elevation & Depth

Keep the controls on a flat reading surface. Distinguish groups with space, alignment and occasional thin rules. A modal has one backdrop and an obvious close control.

## Shapes

Use a small corner radius for text fields and actions. Reserve round controls for playback and pause. Use simple symbols alongside words when their meaning would otherwise be unclear.

## Components

- Show the vendor’s question with the speaker and meaning. The waveform represents the recorded question in its selected delivery. A confirmation has its own replay.
- Show the reply in Roman letters, local script and translation. Selecting a different line changes the phrase that plays and the response that gets sent.
- Describe the current order in words. Preserve details across partial corrections. Ask for the bill after the quantity and sugar are clear.
- Use direct price questions for fare cards and uploaded material. Save ordering language for a food menu.
- Offer motion controls. Use stills when motion is reduced. Keep the scene functional with audio off and the microphone denied.

## Do's and Don'ts

- Test from 320 pixels through desktop, including landscape and zoom. Check keyboard focus, text wrapping and browser history after a change of language.
- Keep interactive targets easy to reach. Preserve the focused control when a request fails.
- Never imply a learner was graded on speech when they chose a phrase or checked their own recall.
- Avoid tiny captions, decorative badges, progress scores without evidence and new effects over a face.
