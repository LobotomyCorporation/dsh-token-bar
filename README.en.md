# dsh-token-bar

[![npm](https://img.shields.io/npm/v/dsh-token-bar.svg)](https://www.npmjs.com/package/dsh-token-bar)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Adds a permanent token usage strip to the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web UI, with a detail panel one click away.

The strip sits in the icon row of every finished reply (the copy / branch / usage / timestamp line). Grey is uncached input, yellow is cache read, green is output, and blue is an optional fourth slice for cache write; a legend with percentages sits to its right. Hover, keyboard-focus or click the whole capsule to open the detail panel, with its vendor pixel marks, Token / cost switch and all the numbers.

![The usage strip in a reply's icon row: copy, thumbs up, thumbs down, list and brain icons, then grey = uncached input, yellow = cache read, green = output, followed by a legend with each share, a share icon and the usage/timestamp](docs/screenshot-turn-bar.png)

![Token detail panel: vendor pixel mark, model and provider, segmented bar, per-row token counts, cache rate, total, tok/s, TTFT and statistics scope selector, with the expanded usage strip of the same turn below](docs/screenshot-panel.png)

![Cost view: peak/off-peak rates, per-row cost, average unit price, total and currency selector](docs/screenshot-cost.png)

**Dark theme**

![The usage strip in dark theme](docs/screenshot-turn-bar-dark.png)

![The Token detail panel in dark theme](docs/screenshot-panel-dark.png)

![The cost view in dark theme](docs/screenshot-cost-dark.png)

The plugin is a display layer only: no network requests, no host routes, no session-log writes, and no changes to any official package files. The only things it keeps in browser local storage are three display preferences (Token / cost view, display currency and statistics scope). It never stores session usage or model information. Zero dependencies: one hand-written bundle that only uses the React the platform already provides.

[中文](README.md) | English

---

## Install

Published to npm: [dsh-token-bar](https://www.npmjs.com/package/dsh-token-bar)

```sh
# install from npm into DSH's web profile (recommended)
dsh plugin --profile web add dsh-token-bar
```

You need `dsh plugin ... add` for the plugin to be registered in your profile. Running `npm i dsh-token-bar` by itself only installs a dependency; the plugin stays disabled.

During development you can also point it straight at a local directory:

```sh
dsh plugin --profile web add /path/to/dsh-token-bar
```

Restart `dsh web` for the plugin to load. To remove it:

```sh
dsh plugin --profile web remove dsh-token-bar
```

## Why it exists

When you're running a long task, the bill that matters most is the one for each turn: did this turn hit the cache almost all the way through? Did a big block of uncached input suddenly show up, which usually means the prefix went stale and this turn will cost noticeably more? Is the output share in a normal range?

DSH already has these numbers. Open the usage bubble at the end of a reply and you'll see the exact values for that turn. The problem isn't that the numbers are missing; it's that reading them is slow. Stare at dozens of turns and your eyes get tired, and you still have to put the proportions together in your head.

So the plugin draws them instead: three numbers become a segmented bar with a legend beside it. The dot, the name and the percentage are all out in the open — no hovering, no memorizing what a color means, just one glance. When you want the per-bucket numbers, speed or cost, open the panel.

## The design trade-offs

**A fixed slice order**: grey (uncached input) → yellow (cache read) → green (output) → blue (cache write, optional). The bar and the legend use exactly the same order, so reading from left to right is reading from input to output.

**The bar is 132px wide.** A little narrower and several slices hitting their minimum width start to crowd each other; a little wider and it starts to dominate the icon row.

**At least 6px per slice.** If a slice has any tokens at all, it gets at least 6px, so even 0.1% output stays visible. Slices sit flush with no gaps, and the last slice never gets clipped.

**The legend is always there.** Hover is good for supplementary information, not for things you need in order to understand the bar — the dot, the name and the percentage have to stay visible. The button's accessible name also spells out this turn's per-bucket usage, cache rate and total.

**One size smaller than body text**: `calc(var(--dsh-content-font-size-secondary, 13px) - 1px)`, so it scales with DSH's font-size setting. Every color comes from a `--dsw-*` theme token, so light and dark follow automatically. The bar is vertically centered in the icon row and doesn't make that row taller.

The bar itself is a button — the whole capsule. Hovering, keyboard-focusing or clicking it opens this turn's details, and clicking doesn't close a panel that's already open.

While the panel is open, the icon row for that turn stays visible, so moving the pointer into the panel won't make it fade out. After the panel closes, the row goes back to DSH's native hover/focus show-and-hide rules.

The panel is horizontally centered on the bar. It prefers to appear above the bar and flips below when there isn't room. Press Escape (focus returns to the bar), click outside the panel, move focus out, or move the pointer away and wait a moment — any of these closes it. Hover and the open state use DSH's native light background fill; only keyboard focus keeps the theme-colored focus ring.

The detail panel takes its layout from LobeHub. At the top are the model vendor's pixel mark, the model name and provider, with the Token / cost switch beside them. Below that is a thin segmented bar, then rows for "uncached input / cache read / output / cache write" (dot, name, value). The summary always has four rows: cache rate, total, tok/s and TTFT. The two speed figures come from `useTrajectory`, carry question-mark help bubbles, and show `—` while data isn't ready.

The cost view swaps "total" for a money amount and lists the peak/off-peak or standard rate per million tokens plus the average unit price (hover or keyboard focus shows "average price per million tokens"). A footnote at the bottom says the price table is maintained by hand. Each rate has its own icon, and hover or keyboard focus pops up a bubble such as "Cache input $0.006/M". Models with no configured price show only "定价未配置" (pricing not configured); when several differently priced models are mixed in one turn, the panel says it can't price them from a single table instead of making a number up.

> Cache write is the optional fourth slice. On current routes this value is always 0, so it doesn't appear in the bar or legend. If a provider does report cache writes, it shows up as a blue fourth slice in the bar, legend and breakdown, and the total doesn't undercount. Gemini doesn't report cache writes — that's a difference in the protocol itself, not a bucket the plugin forgot.

### Vendor pixel marks

The avatar in the panel header follows the model actually used in this turn. Fourteen mainstream vendors are covered so far: DeepSeek, OpenAI, Anthropic Claude, Google Gemini, xAI (Grok), Moonshot Kimi, Alibaba Qwen, Zhipu GLM, MiniMax, ByteDance Doubao, Baidu Ernie, Tencent Hunyuan, Mistral AI and Meta Llama.

When a model is called through a third-party gateway, it's still attributed by the model vendor; if a turn switches models, the most recent route wins. Unknown vendors, empty routes, or an older host without route data fall back to a neutral star.

The icons aren't assets provided by the vendors. The plugin takes outlines and colors from the official vector marks in [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT), resamples them into 64×64 pixel grids, and draws them as inline SVG pixel art. Trademarks belong to their respective owners. The pixel look is the plugin's own visual language, not a vendor's official icon. The plugin doesn't download remote images, and it doesn't record "which model this session used".

### Statistics scope: this turn / session average

In the bottom-right corner of the Token view there's a scope selector with two options: **"本轮会话统计"** (this turn) and **"会话平均统计"** (session average). It only affects tok/s and TTFT.

- **This-turn statistics**: only this turn. tok/s is the output tokens of settled steps in the turn divided by the sum of generation time *after the first token* — weighted by generation time, excluding tool-call gaps. TTFT is the time from request to first token for the first timed model step. The help bubbles read "本轮生成的平均速度" and "本轮从发起请求到收到首个 token 的时间".
- **Session-average statistics**: all timed turns in the session. tok/s is total generated tokens over all timed turns divided by the total generation time — time-weighted, not an arithmetic mean of per-turn speeds. TTFT is the arithmetic mean of the timed turns' TTFTs. Turns without timing stay out of the denominator.

The two definitions differ, so "会话平均统计" may not match DSH's own sidebar `sessionStats`: token-bar only includes turns for which it can get complete timing, and its TTFT is a mean over timed turns. The choice is remembered (`dsh-token-bar.stats-scope`) and every usage bar on the page changes together. The cost view only shows tok/s and TTFT for the active scope and doesn't repeat the selector. It shows `—` when there's no data.

### Cost and peak/off-peak pricing

The price tables live in `PRICE_TABLES` in `client.js`, quoted per million tokens in each table's native currency, and only verified official prices are included. Right now that's DeepSeek's China models in CNY (source: DeepSeek pricing docs, checked 2026-12-31):

| Model | Peak input / cache read / output | Off-peak input / cache read / output |
|---|---|---|
| DeepSeek V4 Pro | ¥9.00 / ¥0.30 / ¥27.00 | ¥4.50 / ¥0.15 / ¥13.50 |
| DeepSeek V4.1 Flash (aliases deepseek-flash, deepseek-v4-flash) | ¥2.00 / ¥0.04 / ¥8.00 | ¥1.00 / ¥0.02 / ¥4.00 |

Peak hours are counted in Beijing time: Monday to Friday, 09:00–12:00 and 14:00–18:00, excluding public holidays. All other times (including weekends and public holidays) are off-peak and cost half the peak price.

The slot is decided by the start time of the turn's first model step, not by when the turn was submitted — running tools for a long time before the model starts won't move the billing into peak hours. The 2026 and 2027 Chinese public-holiday schedules have been checked; for a year that isn't covered, or when timing for the turn is unavailable, the plugin falls back to a conservative peak-price estimate and marks the footnote "时段未知" (time slot unknown). Unverified prices are never written in: the USD price table is empty for now, and unlisted models show "定价未配置" (pricing not configured).

There are ten display currencies, ordered by ISO code: AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD and USD. Switching currency converts the rates, hover bubbles, per-row amounts, average unit price, total and footnote using the fixed (non-live) rates in `CURRENCIES`, and other usage bars on the page follow along. The footnote says where the money came from, for example "人民币高峰价估算" or "人民币高峰价 · 固定汇率换算".

On first use with no saved choice, the currency is derived from the page language/region (zh-CN → CNY, zh-HK → HKD, ja-JP → JPY, de-DE → EUR, en-US → USD), falling back to CNY when it can't tell. A derived result isn't written to storage; only a manual pick is saved under `dsh-token-bar.cost-currency`. The Token / cost view choice is remembered too (`dsh-token-bar.view-mode`), and defaults to Token.

If the same model appears in the price table under both a canonical key and an alias, it's priced once, never added twice. When one turn mixes several different models, a single price table can't price them, and the panel says so.

## Where the numbers come from

The bar reads `tokenUsage` from this turn's `turn-tail` location data — this turn's bill, from the same source and with the same definition as the official "本轮用量" (this turn's usage) popover, not a session total. The session total answers "how much have I spent in all"; the per-turn bill answers "what happened in that turn" — and only the latter can tell you which turn broke the prefix.

The `conversation.chat.assistant-actions` slot only gives the component a message id, so the component takes that id and looks the turn up through `useChat`. Every completed Turn publishes a `turn-tail` carrying its own `tokenUsage`. Once that data is found, the component registers the id of every reply in the turn into the index, because the session nodes record all the assistant messages belonging to that turn.

Drop a message in halfway through a task and the turn doesn't end — it carries on with the new instruction. Every reply in the turn shares the same bill, matching the official popover's definition. `useChat` is standard on session-level slots, so nothing extra has to be injected.

tok/s and TTFT come from step timings and per-step usage in the session trajectory, aggregated per turn. All four protocols (OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Gemini API) get their numbers from the same DSH turn data. Mock end-to-end tests cover five turns for each of the four protocols, plus switching models mid-session, and all of them count correctly. Gemini doesn't report cache-write; that's a protocol difference.

**Missing-usage fallback**: when a turn contains a failed retry that reported no usage (for example a failed image-offload retry), DSH's `deriveTurnTokenUsage` throws away the official `tokenUsage` for the whole Turn. In that case the plugin sums the assistant usage of each finalized step in the turn and keeps any usable model routing information; if a single row of data is invalid, the whole turn is hidden rather than guessed. This fallback only affects the plugin's own display — it doesn't modify official packages, and it can't bring back the official usage bubble.

Thanks to [dsh-token-counter](https://github.com/OkliaoliO/dsh-token-counter) for the implementation reference.

## Compatibility

| Component | Supported |
|---|---|
| DSH | `>=0.2.0-rc.1 <0.3.0-0 \|\| >=0.3.0-rc.2 <0.4.0-0 \|\| >=0.4.0-rc.2 <0.5.0-0`, tested on `0.2.0-rc.2` and `0.4.0-rc.2`, client APIs checked against `0.3.0-rc.2` |
| Node.js | `>=20` |
| UI | DSH Web (requires the `conversation.chat.assistant-actions` slot) |
| OS | macOS / Linux / Windows (pure JavaScript) |

## Development

```sh
npm run check   # syntax check
npm test        # pure helpers + render tests
```

`npm test` verifies the source `client.js` by default. To verify the build the browser actually receives, pull a snapshot from a running `dsh web` and run the tests again:

```sh
node scripts/snapshot-bundle.mjs "http://127.0.0.1:3080/?token=<token printed at startup>"
npm test        # with verify-module.js present, the served bundle is tested first
```

Delete `verify-module.js` to go back to testing the source. After editing the source, remember to clear out an old snapshot — otherwise the tests keep checking the old build.

### Pushing when the network is restricted

If your network can't reach `github.com:443` (`git push` hangs until it times out) but `api.github.com` works, you can push through the REST API:

```sh
node scripts/push-via-api.mjs <owner>/<repo> --dry-run   # see what would be pushed
node scripts/push-via-api.mjs <owner>/<repo>             # actually push
```

It replays local history as blobs → trees → commits, then points the branch at the new commit created on the remote. Commits created by the API have a different SHA from the local ones, so local `git log` won't match, and that's expected.

## Restyling and price tables

The plugin has no settings UI; the usual knobs are all at the top of `client.js`:

| Constant | Purpose |
|---|---|
| `BUCKETS` | slice definitions (order, names, colors) |
| `MIN_SEGMENT_PX` | minimum slice width, default `6` |
| `TRACK_PX` | usage bar width, default `132` |
| `FONT_SIZE` | font size, default one size smaller than body text |
| `VENDOR_ICONS` | 64×64 pixel matrices and palettes for 14 vendors |
| `PRICE_TABLES` | verified peak/off-peak or standard prices (per million tokens, native currency) |
| `CURRENCIES` | ten display currencies and their fixed rates |

## Known limits

- The bar only appears on completed (`turn/end`) turns; the turn currently streaming gets one when it finishes. Every reply in a turn shares the same bill, including the reply before an interjected message. If a turn is aborted, or its closing message has no durable id (the closing message is a synthetic one assembled from streaming chunks), that turn may still show no bar.
- **While the panel is open, the row it belongs to stays visible.** By default the official UI keeps only the newest reply's icon row visible; older replies fade in when hovered or focused. The plugin's style overrides the action-row opacity for that turn's `data-clock="end"` row only while the panel is expanded (`aria-expanded="true"`), so moving the pointer into the panel, the currency menu or the scope menu won't make the row's icons disappear. After the panel closes, the official hover/focus rules are back, and other historical turns and user bubbles are unaffected.
- **Speed is an aggregate, and its definition depends on the scope.** This-turn statistics combine the turn's multiple generation steps, merging generation time "after the first token" weighted by output; session average aggregates time and TTFT over timed turns. Neither counts time outside streaming output as generation time, and turns without timing data don't take part.
- **Cost is an estimate.** It relies on the hand-maintained `PRICE_TABLES` and the fixed rates in `CURRENCIES`, not a live bill. Holidays in uncovered years fall back to a conservative peak-price estimate, marked in the footnote. Gemini doesn't report cache writes; turns where the upstream reports no usage at all can't be reconstructed either.
- The fallback for missing official `tokenUsage` only sums finalized steps with valid usage. If the turn's step data is incomplete, it may still show no bar.
- The data depends on the official `turn-tail` and trajectory structures; if DSH changes them, the plugin will need to follow.
- There is no settings UI; changing styles or prices means editing the source.

## License

MIT
