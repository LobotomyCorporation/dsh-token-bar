# dsh-token-bar

[![npm](https://img.shields.io/npm/v/dsh-token-bar.svg)](https://www.npmjs.com/package/dsh-token-bar)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A **per-turn token usage strip** for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web UI. It rides each reply's own icon row — the line that carries copy / branch / usage / timestamp — and draws that turn's cache structure as a grey / yellow / green segmented bar, with a written legend beside it. By the time a reply settles, you have already seen how the turn spent its tokens.

![The per-turn strip in a reply's icon row: grey = uncached input, yellow = cache read, green = output, followed by a legend with each share](docs/screenshot-turn-bar.png)

The whole thing is presentation-layer: no network, no storage, no host routes, no session-log writes, and no modification of any official package file. Zero dependencies — one hand-written bundle that only borrows the platform-provided React.

> **0.2.8 trial release**: this page describes the native capsule hover and detail panel interaction in the currently published version.

English | [中文](README.md)

---

## Why it exists

Mid-run, the questions you actually want answered are per-turn ones: was this turn served almost entirely from cache? Did a fat uncached prefix suddenly appear — usually a sign the prefix got invalidated and this turn is going to cost noticeably more? Is the output share behaving?

DSH already has the answer somewhere: open the usage bubble at the end of a reply and the exact per-turn figures are there. The problem was never that the numbers are missing — it is that **numbers have to be read**. Three or four figures are fine once; across a long conversation your eyes glaze, and proportions have to be assembled in your head.

So this plugin draws them instead. Three figures become one three-slice strip: a near-total cache hit reads as an almost solid yellow bar; an invalidated prefix makes the grey slice bulge at a glance; an unusually long answer eats visibly into the green. A written legend sits beside it — dot, name, percentage, always on screen. No hovering, no memorising what colour means what; glance and move on.

Exact numbers also come from that same `tokenUsage`: clicking the strip opens a detail popover (cache rate, per-bucket token counts and shares) sourced exactly like DSH's own usage bubble. The strip owns the shape and the always-on legend; the popover owns the drill-down numbers; neither competes with the other.

## What it looks like, and why

**Three slices, one fixed order**: grey (uncached input) → yellow (cache read) → green (output). Strip and legend share the same order, left to right in the direction of input to output.

**132px of track** is a compromise: narrower and three minimum-width slices start crowding each other; wider and it demands attention that belongs to the reply itself.

**A 6px floor per slice**: any non-zero bucket draws at least six pixels. A 0.1% output still shows — the legend says 0.1%, and the corresponding sliver is right there on the track. The legend never promises a slice the bar fails to draw.

**The legend is always visible.** Hover is for extras, not for essentials; colour meanings are essentials. The button's accessible name includes this turn's bucket figures, cache rate and total.

**Type sits one notch below body copy** — `calc(var(--dsh-content-font-size-secondary, 13px) - 1px)` — and tracks the shell's font setting. Every colour comes from a `--dsw-*` theme token, so light and dark follow the shell with nothing hard-coded. The whole strip centres vertically on the icon row without stretching it.

The whole capsule is a button: hovering, keyboard focus or a click opens this turn's details, and a click does not toggle an already-open panel shut. While the panel is open, that Turn's whole icon row (the parent menu) is kept visible, even when the pointer moves into the level-2 panel; closing the panel returns the row to DSH's native hover/focus reveal. The panel is centred horizontally on the strip, prefers the space above it and flips below when there is not enough room; Escape (returning focus to the strip), an outside click, focus leaving or the pointer leaving after a short grace period closes it. Hover and the open state use DSH's native subtle background fill; only keyboard focus keeps the theme focus ring.

The detail panel follows LobeHub: the header names the model and provider beside a Token / cost switch; a shared detail strip and rows for uncached input / cache read / output / cache write (dot, name, value) sit above a fixed four-row summary: cache rate, total, tok/s and TTFT. The two speed figures come from this turn's `useTrajectory` figures and carry question-mark help bubbles; they show `—` when data is not ready.

The cost view replaces the total with money and shows per-million rates, an average unit price and a hand-maintained price-table note. Each rate has its own icon, and hovering or focusing it opens a meaning bubble such as “Cache input $0.006/M”. Models without configured rates show only “pricing not configured”, and mixed-model turns explain that one rate cannot bill them instead of inventing a price.

The cost footer has a custom-styled currency dropdown whose options are ordered by ISO code: AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD and USD. Choosing one converts the per-million rates, price bubbles, cost rows, average unit price, total and estimate footnote with fixed (non-live) rates, and synchronises other mounted strips. On first use, when no choice has been saved, the currency follows the page language/region (for example zh-CN → CNY, zh-HK → HKD, ja-JP → JPY, de-DE → EUR, en-US → USD) and falls back to CNY when it cannot be determined; only an explicit choice is written to storage, never a derived value. The menu shares the panel’s material, corner radius and shadow, with hover highlighting, a selected check mark, Arrow/Home/End/Enter selection, and an Escape key that closes only the menu and returns focus to its trigger. Moving the pointer out of the option list onto another part of the panel clears the row hover highlight and `aria-activedescendant` while the menu, selected check mark and parent row stay open; moving back over the list restores hover, and the next Arrow/Home/End key restarts from the currently selected currency.

The Token / cost view is likewise a preference shared by all mounted strips and persisted: it defaults to Token, switching any strip to cost makes the others open in cost too, and the choice survives a reload. Pricing and the average unit price stay on one row: the pricing group shows its currency symbol once, and hovering or keyboard-focusing the average unit price explains it as the per-million-token average price.

> Cache write is an optional fourth slice: this route reports a constant 0, so it stays out of the strip and legend; if a provider does bill cache writes, it appears as a blue fourth slice in the strip, legend and detail rows, and the total stays complete.

## Where the numbers come from

The strip reads `tokenUsage` from this turn's `turn-tail` location data — **this turn's** accounting, the same source the shipped per-turn popover prints, never the session-wide projection. The session total answers “how much have I spent?”; the per-turn figure answers “what just happened?” — and only the second one tells you which turn invalidated your prefix.

The lookup path is worth a paragraph. The `conversation.chat.assistant-actions` slot hands the component a **message id** and nothing else, so the component walks back through `useChat`: every completed Turn publishes a `turn-tail` entry carrying its own `tokenUsage`. Once found, the index registers **every** reply of that turn — the conversation nodes name all its assistant messages.

That “every” is deliberate, and new. Drop a steering message mid-run (“wait — try a different approach”) and the turn does not end; it takes your new instruction and keeps going, which leaves several replies inside one turn. The old index pinned the accounting to the closing reply only, so the pre-steering reply had nothing to show; now every reply of the turn carries the **same** per-turn strip, and the figure matches the shipped popover wherever you look.

`useChat` ships on the session standard kit (`SessionStandardProps` in `dsh-client-ui-chat`'s `slots.d.ts`), so nothing extra has to be injected.

Credit to [dsh-token-counter](https://github.com/OkliaoliO/dsh-token-counter) for the implementation reference.

## Install

Published to npm: [dsh-token-bar](https://www.npmjs.com/package/dsh-token-bar)

```sh
# from npm into the DSH web profile (recommended)
dsh plugin --profile web add dsh-token-bar
```

Only `dsh plugin ... add` registers the plugin in the profile; plain `npm i dsh-token-bar` just installs a dependency and does not enable it.

Point it at a local directory while developing:

```sh
dsh plugin --profile web add /path/to/dsh-token-bar
```

Restart `dsh web` afterwards for it to take effect. Uninstall with `dsh plugin --profile web remove dsh-token-bar`.

## Compatibility

| Component | Supported |
|---|---|
| DSH | `>=0.2.0-rc.1 <0.3.0-0 \|\| >=0.3.0-rc.2 <0.4.0-0 \|\| >=0.4.0-rc.2 <0.5.0-0`, verified on `0.2.0-rc.2` and `0.4.0-rc.2`; client APIs checked on `0.3.0-rc.2` |
| Node.js | `>=20` |
| UI | DSH Web (needs the `conversation.chat.assistant-actions` slot) |
| OS | macOS / Linux / Windows (pure JavaScript) |

## Development

```sh
npm run check   # syntax
npm test        # pure helpers + render
```

Without a `verify-module.js` in the workspace, `npm test` verifies the **source** `client.js`. To verify the build the browser actually receives, snapshot it from a running `dsh web` and run again:

```sh
node scripts/snapshot-bundle.mjs "http://127.0.0.1:3080/?token=<token printed at startup>"
npm test        # with verify-module.js present, tests the served bundle instead
```

When `verify-module.js` is present, `npm test` prefers the served bundle; delete it to go back to testing the source. Remove a stale snapshot after editing the source, or the tests will keep checking the old build.

### Pushing when github.com is unreachable

If `github.com:443` refuses connections from your network but `api.github.com` works, push through the REST API:

```sh
node scripts/push-via-api.mjs <owner>/<repo> --dry-run   # see what would go
node scripts/push-via-api.mjs <owner>/<repo>             # actually push
```

It replays local history as blobs → trees → commits, then points the branch at the **remotely created** commit — API-created SHAs differ from local ones, so a mismatched `git log` is expected.

## Restyling

No settings UI; the knobs live at the top of `client.js`:

| Constant | Role |
|---|---|
| `BUCKETS` | slice definitions (order, names, colours) |
| `MIN_SEGMENT_PX` | minimum slice width, default `6` |
| `TRACK_PX` | track width, default `132` |
| `FONT_SIZE` | type size, default one notch below body copy |

## Known limits

- Completed (`turn/end`) turns only; the turn currently streaming gets its strip when it finishes. Every reply of a completed turn — including the one before a mid-turn steering message — carries the same per-turn strip; a turn aborted without a durable closing message id (a fallback assembled from stream chunks) can still render none.
- **The parent row stays visible while its panel is open.** Upstream always shows only the newest reply's icon row and reveals earlier ones on hover or focus. The plugin overrides that fade only while the Token bar panel is expanded (`aria-expanded="true"`), on that Turn's `data-clock="end"` actions row — so moving the pointer into the level-2 panel or currency menu no longer hides the icon row it belongs to. After the panel closes, the row returns to the native hover/focus reveal; other historical Turns and the user bubble are untouched.
- **Speed is a turn-wide aggregate.** tok/s and TTFT cover the whole turn, including multi-step generation and waiting intervals, not an independent per-message timer.
- It relies on the official `turn-tail` location-data shape; a change there needs a matching update here.
- No settings UI — restyling means editing the source (all knobs live at the top of the file).

## License

MIT
