# GullyLingo

**[Play GullyLingo in your browser](https://xibbax.github.io/GullyLingo/)** · [Try Tamil with Marathi hints](https://xibbax.github.io/GullyLingo/?speak=ta&hints=mr) · [Watch a Hindi round](https://x.com/Ibrahimsultan__/status/2136350541840286016)

I’m [Ibrahim Sultan](https://ibrahimsultan.com/), an AI/ML systems engineer and WebGL developer in Mumbai. I built this little street for the Sarvam Year-End Hackathon 2026. I wanted to practise the part that comes after “one tea, please”, when the person behind the counter asks how much sugar to add.

![Mohan at his Mumbai stall and a Hindi phrase card](public/share.png)

## Your first ₹10 order

1. Listen to Mohan. Order one cutting chai, ask for less sugar and find out what you owe. Try ordering two coffees first to see how the game helps you recover.
2. Tap the language name at the top. Choose what you want to speak and which language you want the hints in. You can change the hints halfway through.
3. Tap **Textbook** and **Street** to hear the same line twice with different timing and pitch. The speed button slows the recording down on your device.
4. Pick a reply, type an example or use **Practise out loud** to compare your own voice with a recording. Choose the phrase you meant to advance. After three turns you can save a phrase card and open **Voice comparison** to test each pair at 1×.

The stall speaks **Hindi, Marathi, Tamil, Kannada, Telugu, Malayalam, Bengali, Gujarati, Punjabi and Odia**. For each, there are three prompts, three examples and three replies, with a second take of every prompt. The hints also come in English. The rest of the interface is in English. Regional phrasing and pronunciation still need feedback from speakers.

## What runs where

The **free site** plays 120 prepared Sarvam clips. It needs no sign-in or microphone. Recordings stay on your device. Guided replies match a short list of phrases, so a perfectly good alternative may need a tap to continue. The expandable transcript under a reply belongs to the recorded example. The game never grades your accent.

The **local server** can transcribe speech and coach replies in your own words. Check the transcript before sending it. The coach decides whether you asked for the right thing and suggests a more natural way to say it. The game controls the scene, the price and Mohan’s lines.

| Sarvam product | What I used it for | Implementation |
|---|---|---|
| Sarvam's latest TTS model | Mohan’s lines and the learner’s examples. Two deliveries of each prompt using the same speaker and words. | [Generation](server/export-voices.mjs) |
| Saaras | The transcript you can correct on the server. On the free site you can see what it heard in each of the 30 example clips. | [Example checks](server/check-examples.mjs) |
| Sarvam 105B | Live coaching on the server. It also checked the meaning of each example transcript. I edited those coaching notes into short practice tips. | [Intent and coaching](server/sarvam.mjs) |
| Mayura / Sarvam Translate | Translated 60 goal and meaning hints so you can practise in one language and get help in another. I corrected translations that changed the task. | [Generator](server/translate.mjs) and [edits](server/guide-review.json) |

## Two things the recordings taught me

In **9 of 30 pairs**, the higher pace setting gave me a longer file. That’s why changing the playback speed reuses the clip. In one Gujarati example, the transcript switched scripts and ran two words together. The coach still understood the order. [See every pair and the limits of the experiment](BENCHMARK.md).

## Run locally

Install Node.js 22.12 or newer with npm, then run these commands from the repository root.

~~~sh
npm ci
npm run build
npm start
~~~

Open [127.0.0.1:4173](http://127.0.0.1:4173/). Without service configuration, choose **Pick a phrase** to play in text practice mode. The app labels practice feedback. Free replies, synthesis and transcription require a configured server. For development, `npm run dev` rebuilds on save. Refresh after edits. Use `npm test` for local tests with no paid calls.

## Server setup

Use the environment on the Node server or an ignored `.private/.env.local` file. Alternatively set `SARVAM_ENV_FILE` to an absolute path to a private env file. Restart the server after changes. Supply compatible speech access through your own account. No model access or credentials are included.

| Server variable | Supply |
|---|---|
| SARVAM_API_KEY | Your own server credential |
| SARVAM_TTS_MODEL | A speech model supporting the chosen languages, WAV, pace and pitch |
| SARVAM_TTS_SPEAKER | A speaker supported by that model |
| SARVAM_STT_MODEL | saaras:v4 |
| SARVAM_LLM_MODEL | sarvam-105b |
| PUBLIC_ORIGIN | Optional HTTPS origin for the local server’s canonical links and share image |
| PORT and HOST_BIND | Optional. Defaults are 4173 and 127.0.0.1 |

The Node server serves the built app and same-origin APIs. Keep service configuration out of Vite client variables. Microphone access requires localhost or HTTPS. Voice replies go to Sarvam for transcription. Confirmed replies go to Sarvam for coaching. Avoid personal information. The app keeps microphone audio in memory for comparison and releases it on a new turn. Synthesized lesson WAVs live under the ignored `.private/audio/` directory. Grading uses a bounded in-memory cache keyed by a digest of the turn and reply.

Speech requests are restricted to authored phrases. The server deduplicates identical requests, validates input and limits upstream calls per process to 36 generations, 90 transcriptions and 120 grading requests. Restarts reset those limits. Before opening this demonstration server to public traffic, add HTTPS, durable rate and spending controls, a trusted proxy policy and compatible speech access. A static host alone cannot run the APIs.

## Build a static copy

The source includes the reviewed hints and example transcripts. To rebuild the voice files with your own compatible access, run `npm run voices`, then `npm run site`. Only publish the contents of `dist-site`. Set `PAGES_URL` to your HTTPS address with a trailing slash before building if you host elsewhere. The release script checks each file’s format, duration and audible span.

`npm run guides` and `npm run check-examples` are optional generation and evaluation commands. The first rewrites the hints with the edits in the review file. The second writes a local report. Review transcripts if the voice changes. On empty caches these tasks can cost up to 60 translations, 30 transcriptions and 30 coaching calls, plus up to 120 syntheses for `npm run voices`. Playing the hosted version makes no paid requests.

## Rendering and credits

[The street](src/street.js) uses original procedural Three.js geometry, canvas-painted Hindi signs and a facial rig. The renderer merges stationary props, caps pixel density and skips idle frames. The lesson loads before the 3D scene and includes a still fallback and a reduced motion mode.

Figtree is distributed under its [SIL Open Font License](licenses/Figtree-OFL.txt). Three.js uses the [MIT license](licenses/Three-LICENSE.txt). Built with AI coding assistance by [Ibrahim Sultan](https://ibrahimsultan.com/). [GitHub profile](https://github.com/xIBBAx).
