# GullyLingo

**Practice ordering chai in Hindi at a playable Mumbai street stall.** A solo project by [Ibrahim Sultan](https://ibrahimsultan.com/), an AI/ML systems engineer and WebGL developer in Mumbai, for the Sarvam Year-End Hackathon 2026.

![A Mumbai chai stall and three useful phrases by Ibrahim Sultan](public/share.png)

You’re at Mohan’s counter. Can you order one cutting chai, ask for less sugar and find out what you owe? Try your own words, hear the difference between two deliveries and leave with a phrase card for your phone. You can complete the lesson without a microphone or an account.

## Run locally

Install Node.js 22.12 or newer with npm, then run these commands from the repository root.

~~~sh
npm ci
npm run build
npm start
~~~

Open [127.0.0.1:4173](http://127.0.0.1:4173/). Without service configuration, choose **Pick a phrase** to play in text practice mode. The app labels practice feedback. Free replies, synthesis and transcription require a configured server. For development, `npm run dev` rebuilds on save. Refresh after edits. Use `npm test` for local tests with no paid calls.

## Try one conversation

1. Tap play or compare **Textbook** and **Street**. Both use the same Hindi words. Press **1×** to slow down, then again to speed up.
2. Speak for up to ten seconds and check the transcript before sending. You can also type or pick a phrase. Try asking for two coffees and see what happens.
3. If Mohan understands the request, the scene advances. If a detail is off, hear the example, compare your recording and try again. Two successful choices bring the tea to the counter.
4. Ask the price. Replay your three phrases, choose the delivery you prefer and save the illustrated card. It contains only the authored examples.

Mohan speaks Hindi. The prompt shows Hindi script, romanization and English. The coach accepts intent in Hindi, English, Hinglish, Marathi, Tamil and Kannada. Recognition may vary by language or environment. An accepted request is a check of meaning, never a grade on accent.

## Three Sarvam products

| Product | Observable job | Code |
|---|---|---|
| Sarvam's latest TTS model | Voices Mohan and the examples. Compare pace and pitch with the same speaker, text and language. | [Speech and cache](server/sarvam.mjs) |
| Saaras | Transcribes a microphone reply for the player to review and correct. | [Recorder and replay](src/main.js) |
| Sarvam 105B | Checks a reply against the current goal and suggests a correction or a politeness cue. | [Intent criteria](src/lesson.js) |

The model decides whether a reply fits. The scenario controls Mohan’s lines and price. Both vocal settings change together, so a preference cannot isolate either variable. The playback speed control uses your browser and never asks for an extra synthesis. Preferences stay in this tab. **Voice comparison** at the end lets you replay each pair, compare durations at 1×, vote or report no difference, and copy the results without your recording.

## A result we could use

For “Cheeni kitni daalun?”, the Street preset produced a file 121 ms longer than Textbook. A file can include pauses. I moved the learner’s speed control to local playback so a tap reliably slows down the same clip. [Read the six-clip benchmark and its limits](BENCHMARK.md). Run `npm run benchmark` to inspect locally warmed clips without making any network requests.

## Server setup

Use the environment on the Node server or an ignored `.private/.env.local` file. Alternatively set `SARVAM_ENV_FILE` to an absolute path to a private env file. Restart the server after changes. Supply compatible speech access through your own account. No model access or credentials are included.

| Server variable | Supply |
|---|---|
| SARVAM_API_KEY | Your own server credential |
| SARVAM_TTS_MODEL | A speech model supporting Hindi, WAV, pace and pitch |
| SARVAM_TTS_SPEAKER | A speaker supported by that model |
| SARVAM_STT_MODEL | saaras:v4 |
| SARVAM_LLM_MODEL | sarvam-105b |
| PUBLIC_ORIGIN | Optional HTTPS site origin after deployment for canonical links and the social image |
| PORT and HOST_BIND | Optional. Defaults are 4173 and 127.0.0.1 |

The Node server serves the built app and same-origin APIs. Keep service configuration out of Vite client variables. Microphone access requires localhost or HTTPS. Voice replies go to Sarvam for transcription. Confirmed replies go to Sarvam for coaching. Avoid personal information. The app keeps microphone audio in memory for comparison and releases it on a new turn. Synthesized lesson WAVs live under the ignored `.private/audio/` directory. Grading uses a bounded in-memory cache keyed by a digest of the turn and reply.

Speech requests are restricted to authored phrases. The server deduplicates identical requests, validates input and limits upstream calls per process to 36 generations, 90 transcriptions and 120 grading requests. Restarts reset those limits. Before opening this demonstration server to public traffic, add HTTPS, durable rate and spending controls, a trusted proxy policy and compatible speech access. A static host alone cannot run the APIs.

## Rendering and credits

[The street](src/street.js) uses original procedural Three.js geometry, canvas-painted Hindi signs and a facial rig. The renderer merges stationary props, caps pixel density and skips idle frames. The lesson loads before the 3D scene and includes a still fallback and a reduced motion mode.

Figtree is distributed under its [SIL Open Font License](licenses/Figtree-OFL.txt). Three.js uses the [MIT license](licenses/Three-LICENSE.txt). Built with AI coding assistance by [Ibrahim Sultan](https://ibrahimsultan.com/). [GitHub profile](https://github.com/xIBBAx).
