# Video studio

Push a script to `studio/specs/YYYY-MM-DD_slug.json` on main. GitHub Actions renders a
1080x1920 reel for every store and commits:
- `YYYY/MM/<slug>-<store>.mp4`
- `studio/reports/<slug>.json` (`ok`, `errors`, `voice`, `duration`, `media` URLs, `spec_sha`)
- `studio/reports/<slug>-sheet.jpg` (two frames per scene + every end card)

The report also has `script` and `heard` (the finished voice turned back into text). `heard`
must say the same thing as `script`; spelling, numbers and the brand name may differ. If it
has EXTRA or wrong words, change `music` to another number and push again (new voice take).

Nothing is posted from here. Local test on a Mac: `node studio/build.mjs studio/specs/x.json --voice say`.

## Script
```json
{"stores": ["swansea","nkt","warwick","dartmouth"], "music": 1, "scenes": [ ... ]}
```
`music`: 1-3, optional. First scene `hook` or `photo`, last scene `end`.
Every scene has `say`: a list of short lines. Each line is spoken AND shown as the subtitle.
If a word is pronounced differently: `{"text": "Incell LCD", "speak": "In-cell LCD"}`.

| type | fields | shows |
|---|---|---|
| `hook` | `part` (same names as `swap`), or `device` phone/tablet/laptop/watch with `fx` crack/battery/heat/none | a device with the problem |
| `swap` | `part`, `title`, `labels` [old, out, new] | **the repair itself**: the old part lifts out, the new one goes in, the device works again |
| `photo` | `photo`, `title` (1-2 lines, 2nd is orange), `zoom` in/out | real repair photo, big title |
| `compare` | `photos` [before, after], `labels` | wipe from before to after, SAME device only (`ps5-dust`, `ps5-clean`) |
| `lineup` | `items` 2-3 of `{name,color,border,look}` | devices side by side |
| `layers` | `title`, `color`, `base` orange/glass/light/battery, `labels` (3, front to back, `\|` breaks a line), `tag` | exploded screen |
| `rating` | `title`, `color`, `photo`, `part` or `device`, `meters` `[["Cost",1]]` 0-3 (max 4, optional), `points` 2-4 of `[1 good / 0 bad, text]`, `fx`, `fxAt` | pros, cons, signs |
| `steps` | `title`, `steps` (2-5, max 4 with `photo`), `photo` | numbered list |
| `choose` | `items` 2-3 of `{ask,name,color,photo}` | "if this, then that" cards |
| `question` | `text`, `options` (0-3) | question bubble |
| `end` | `headline` (2 lines) | logo, store, address, phone (filled in automatically) |

`part` for `swap`, `hook` and `rating`: `battery`, `port` (phone charging port), `backglass`, `lens` (phone camera
lens), `screen` (phone), `laptop` (laptop or MacBook screen), `hdmi` (game console HDMI port),
`stick` (handheld console joystick). Give `swap` 3-4 `say` lines: the worn part, taking it out, the
new one going in, the result, with `"at": [0, 1, 2]`. At least 5 seconds. One `swap` per video.

Colors: teal, orange, blue, red, green. Photos: the keys of `studio/photos.json`.
`at` (lineup, rating, steps, choose, layers, photo): which `say` line (from 0) makes each item
appear, e.g. `[1,2,3]`. Use it so that an item shows up exactly when the voice says it.

## What makes it good
- 25-55 seconds: 350-850 spoken characters, 6-10 scenes. Never two scenes of the same type in a row.
- First line = the customer's problem, under 45 characters. No greeting, no logo intro.
- `swap` (animated repair) is for ONE video a month at most. Real repair footage comes first (AGENT.md 0b).
- Animated repair video order that works: `hook` with the `part` → signs (`rating`) → what to try at home
  (`steps`) → `swap` → real photo → `end`. See `examples/charging-port.json`, `console-hdmi.json`.
- One idea per video. Teach something a person can use, then invite them in.
- Short spoken English, 4-9 words per line, at most 64 characters. Lines of one sentence flow on.
- On-screen text does not repeat the subtitle word for word: it is the 2-5 word summary.
- Last spoken line names iFixandRepair and "inside Walmart".
- Use 2-4 real photos that match the line being said.
- Forbidden (the build rejects most of it): prices, discounts, "free", warranty, any time promise
  (same day, minutes, fast repair, while you wait), "original Apple".

Examples: `studio/examples/`.
