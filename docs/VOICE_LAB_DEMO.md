# One order, two deliveries

[Watch the 15-second recording with English captions](https://xibbax.github.io/GullyLingo/practice/voice-lab-hindi.mp4) · [Try Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab&speak=hi) · [Caption text](../public/practice/voice-lab-hindi.vtt)

A new arrival might know how to order tea and still miss the words for *less sugar* in a fast exchange. This recording follows a single Hindi order from the chai stall into Voice Lab.

> भैया, एक चाय देना, चीनी थोड़ी कम।
>
> One tea, please. A little less sugar.

## Listen again

1. Open Voice Lab with Hindi selected. Type the line above into **Custom phrase**.
2. Choose **Compare voices**. The current app plays Textbook first, then Street. Replay either take with its own button.
3. Follow the two waveforms. Listen for the pause after “भैया” and the pace of “चीनी थोड़ी कम”.

The browser sends the same words to the [Worker](../worker/index.mjs) twice. The Worker invokes Sarvam's latest TTS model with different pace and pitch settings. [Voice Lab](../src/components/VoiceLabPanel.tsx) plays the returned WAV files and [measures the audio](../src/waveform.js) in the browser.

| Delivery | Pace | Pitch | Recorded clip | Measured silence |
| --- | ---: | ---: | ---: | ---: |
| Street | 1.04 | +0.065 | 2,441 ms | 166 ms |
| Textbook | 0.88 | 0 | 2,896 ms | 120 ms |

In this take the Street clip was 455 ms shorter, including 46 ms more silence. That difference is a reason to listen to the phrasing. Duration alone cannot tell us which voice a listener prefers.

## Recording notes

Captured from the public app on 26 December 2026. Both requests returned HTTP 200 and missed the Worker cache. The video uses 15 continuous seconds of the browser recording. The two original responses are synchronized to playback events at their original speed. The English caption strip is added below the page.

Fresh synthesis requires a connection and an available demo allowance. The same phrase may be served from cache on subsequent runs. Other inputs and later model versions may produce different timings.
