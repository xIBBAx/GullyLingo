# Release checks

On 26 December 2026 I checked [the public app](https://xibbax.github.io/GullyLingo/) from a browser without a signed-in session. These are engineering checks. They measure loading, keyboard and screen layout behaviour, code paths and recorded sound. They do not establish how well people learn or how a particular phone will perform.

## Production 3.2

[Source 1493946](https://github.com/xIBBAx/GullyLingo/commit/1493946b90e37f182bcd29faf527e56bccb46dc4) · [Pages 12c9667](https://github.com/xIBBAx/GullyLingo/commit/12c96676c276544dc3c42128f73a639ecab1b7fa) · [Deployment](https://github.com/xIBBAx/GullyLingo/actions/runs/51915028258)

- Walked through 52 browser states on desktop, tablet and phone. Ran 26 automated axe checks across those states. No reported violations or horizontal page overflow in the checked states.
- On the production Worker, the guided chai exercise accepted speech from a simulated Chromium microphone and returned only the tea order. The scanner extracted five item prices from a test menu. Entering ₹१० completed the ₹10 order.
- Saved the six city packs online, then exercised both sides of all 36 exchanges offline. All 72 recordings decoded. The city cover art remained available in landscape and portrait. The 18 video files and the full audio library stay outside the initial offline download.
- Checked Escape in dialogs and used browser touch emulation. These results still need follow-up with people using screen readers, real microphones and slower devices.

## Homepage loading

The only URL measured was the production homepage. The [eight recorded runs](lighthouse-3.2.json) retain the actual UTC times, screen emulation and throttling parameters from Lighthouse 13.9.1. Scores are out of 100. LCP is the time until the largest visible content appears. TBT is total blocking time, and CLS measures unexpected layout movement.

| Version and profile | Runs | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3.1 mobile | 1 | 75 | 93 | 100 | 100 | 5.801 s | 212 ms | 0.0019 | 1,568,823 |
| 3.2 mobile | 3 | 98 | 100 | 100 | 100 | 1.661 s | 162 ms | 0.0008 | 999,601 |
| 3.1 desktop | 1 | 92 | 93 | 100 | 100 | 0.799 s | 0 ms | 0.1722 | 3,292,277 |
| 3.2 desktop | 3 | 100 | 100 | 100 | 100 | 0.612 s | 1 ms | 0 | 2,640,244 |

Each 3.2 value is the median of the three values in its column. Mobile performance varied between 90 and 99. The earlier build has just one reading per profile, so the difference is directional. Simulated lab scores do not represent real-user data, accessibility certification or search ranking.

To repeat a run against the build currently served, use Lighthouse with a clean Chrome profile. Append `--preset=desktop` for desktop. Check the deployed revision first.

~~~sh
npx lighthouse@13.9.1 https://xibbax.github.io/GullyLingo/ --chrome-flags="--headless=new --disable-extensions --mute-audio" --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=./home.json
~~~

## Check the study on a clone

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run check:study`, `npm run build` and `npm start`. The checks and included example audio work without a Sarvam account. The [listening study](LISTENING_STUDY.md) explains the 44 original samples and four separate replies.
