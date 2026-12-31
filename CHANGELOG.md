# Changelog

## 1.0.1

Released 2026-12-31. Full audit of pricing, costing and panel interaction,
with a rewritten cost/pricing guide and a mainstream-only README price list.

- **Per-model peak/off-peak schedules.** DeepSeek V4 Pro and V4.1 Flash keep their Beijing workday schedule (09:00–12:00 and 14:00–18:00, Chinese public holidays excluded). ERNIE 5.5 Flash Preview now uses its official every-day schedule: 08:00–22:00 is peak, 22:00–08:00 is off-peak, and weekends/holidays follow the same daily windows. Other models stay on standard pricing. Tooltips name each model’s actual windows instead of assuming DeepSeek’s workday rule.
- **Correct cache pricing fallbacks.** Runtime rates now look up a sibling 5-minute cache tier for `standard-*` and `cn-std-b*` primary tiers, so Claude Haiku cache writes and Qwen cache reads/writes use the published cache prices instead of zero or the ordinary input rate. When a tier’s notes say cache writes are billed as ordinary/uncached input (DeepSeek, Doubao), writes follow the corresponding input rate; otherwise an unpublished write price is zero. DeepSeek peak/off-peak input rates flow into its cache-write estimate.
- **Only real standard tiers are shipped.** The “first tier” fallback was removed: retired or Batch-only records such as `hy4-preview` no longer leak into runtime pricing as standard rates. 127 of 128 catalog models are priced in the panel. Scheduling definitions are validated; an invalid one fails fast.
- **Price index hardening.** Canonical ids and aliases are normalized and checked for collisions at load time. Four aliases containing whitespace were removed because they could never match. Non-standard Batch, long-context, regional, Fast/Flex/Priority and longer-TTL tiers remain documented in `pricing.json` but are not auto-applied to ordinary usage.
- **Panel interaction and accessibility fixes.** Focus now enters the dialog and Tab cycles through its visible controls with Escape returning to the trigger; clicking non-focusable panel content no longer closes it; touch pricing tooltips toggle on tap; keyboard tooltips no longer disappear when the pointer enters; a cancelled or off-switch pointer drag can no longer get stuck or commit the opposite mode; preferences pushed by another tab update mounted strips via `storage` events (invalid values ignored, nothing written back). Small help, price, average-price and switch targets gained larger touch hit areas.
- **README pricing guide rewritten.** Both READMEs now explain the official-price-only data set (14 vendors, 128 models, 862 tiers; Meta has no verifiable first-party token price), where the full data lives, how featured models are selected, per-model peak/off-peak rules, the billing clock and holiday coverage, fixed display currencies and first-use derivation, preference memory, cache/alias accounting, and remaining estimates. The generated tables now list only 37 featured mainstream models (20 CNY + 17 USD) sorted by release date; all records remain in `pricing.json`, and every standard-priced model remains in `PRICE_TABLES`.
- **Tests.** Added regressions for pointer cancellation, cross-tab preference sync, cache-write/read fallback records, DeepSeek and ERNIE peak windows, retired-tier exclusion, featured table counts and price-index validation. The Playwright browser audit (F1–F8) passed against the built panel; `npm run check` and `npm test` pass.

## 1.0.0

Released 2026-12-31. First stable release, bundling the native capsule hover,
LobeHub-style detail panel and the features below. 0.2.8 was published as a
trial earlier on 2026-12-31; 1.0.0 is the first stable release.

- **64×64 vendor pixel marks.** The panel avatar now follows the Turn's model route and shows one of 14 mainstream vendors (DeepSeek, OpenAI, Anthropic Claude, Google Gemini, xAI, Moonshot Kimi, Alibaba Qwen, Zhipu GLM, MiniMax, ByteDance Doubao, Baidu Ernie, Tencent Hunyuan, Mistral AI, Meta Llama). Contours and colours are resampled from official vector logos in LobeHub Icons (MIT; trademarks belong to their owners) into inline 64×64 pixel-grid SVGs; unknown vendors, empty routes and legacy hosts fall back to a neutral star. A third-party gateway still shows the model vendor, the most recent route wins, and no model memory is written to storage.
- **Statistics scope.** The Token view footer has a themed listbox with "本轮会话统计" (this Turn) and "会话平均统计" (session average), persisted under `dsh-token-bar.stats-scope` and synchronised across mounted strips. Turn tok/s is output tokens over post-first-token generation time across the Turn's steps; Turn TTFT is the first timed model step's time to first token. Session tok/s is time-weighted over timed Turns and session TTFT is the mean of timed Turns. The help bubbles, footer note and keyboard handling follow the selection; untimed Turns are excluded and missing values show "—".
- **Official pricing tables for 14 vendors.** `pricing.json` is now the single source: 128 models and 862 billing tiers across the 14-vendor list (CNY 64 models / 263 tiers; USD 64 / 599), covering text and reasoning models first released between 2025-12-31 and 2026-12-31. Every model records its official source; each vendor records its check date; every tier records its name, conditions and notes, with gaps left visible. Meta publishes no verifiable first-party per-token price, so it is documented in the vendor list and gaps instead of being filled. DeepSeek remains on its native CNY peak/off-peak schedule (half price off-peak); peak is Beijing-time weekdays 09:00–12:00 and 14:00–18:00 excluding statutory holidays, with checked 2026 and 2027 schedules and a labelled peak fallback for unknown years. The billing clock is the first model step's start time. Both READMEs now carry per-currency tables sorted by release date with rows for input, cache read, output and cache write (if any); third-party channel prices and value-for-money scores are excluded. `npm run pricing` regenerates `PRICE_TABLES` in `client.js` and both README tables from `pricing.json`, and `npm run check` verifies all three stay in sync.
- **Currency and pricing audit fixes.** Canonical ids and aliases across both tables resolve to a single price record and are not double-counted; genuinely mixed-model or unlisted models return no price. Cross-currency estimated footnotes name the native table and fixed-rate conversion. All ten display currencies keep their fixed rates and unambiguous symbols.
- **Four-protocol validation.** Mock end-to-end runs covered OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Gemini API — five turns per protocol plus a mid-session switch — with usage, cache read/write, tok/s and TTFT checks. Gemini's absent cache-write field is a protocol difference; upstream turns that report no usage cannot be reconstructed. No statistics compatibility defect was found.
- **Interaction and accessibility polish.** Invalid stored scope values fall back to `turn` without rewriting storage; Escape closes only the open scope list and returns focus to its trigger; outside pointer presses close the menu and panel; listeners unregister on close. The scope and currency menus size to their content with sensible minimum and viewport-clamped maximum widths.
- **Docs and tests.** Both READMEs were rewritten for 1.0.0 and include current strip, Token-panel and cost-view screenshots. Tests cover all vendor marks, scope selection, native peak/off-peak pricing, fallbacks, menu behaviour and the pricing data contract (`test-pricing-data.mjs` checks every model, tier, source, unique alias, release-order sorting and README row count); the full suite passes.

## 0.2.8

Trial release 2026-12-31; native capsule hover and LobeHub-style detail panel.
0.2.7 was tagged on GitHub but never reached npm, so npm skipped from 0.2.6
to 0.2.8.

- **Native capsule hover, non-toggling click.** Hover, focus or click opens the detail panel; clicking the already-open trigger no longer closes it. Hover/open use the shell's subtle interactive fill, with a theme focus ring only for keyboard focus. The panel is centred on the strip instead of right-aligned.
- **LobeHub-style detail panel.** Model name and provider header, Token / cost radio switch, shared detail strip, optional cache-write bucket, and a fixed four-row summary: cache rate, total, tok/s, TTFT. Speed and TTFT come from this turn's `useTrajectory` aggregation and show `—` until ready.
- **Cost view and price help.** Manual per-million rates with per-bucket icons and hover/focus meaning bubbles (e.g. “输入 $0.300/M”), average unit price with its own “每百万 token 的平均价格” bubble, explicit unpriced/mixed-model states; no invented price.
- **Cost currency selector.** The cost footer carries ten mainstream currencies sorted by ISO code (AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD, USD), each with an unambiguous symbol (e.g. `¥` vs `JP¥`). Choosing one converts the per-million rates, price tooltips, cost rows, average unit price, total and estimate footnote with fixed (non-live) rates; the explicit choice is remembered and synchronises other mounted strips. On first use the currency follows the document language/region (for example zh-CN → CNY, zh-HK → HKD, ja-JP → JPY, de-DE → EUR, en-US → USD) and falls back to CNY when unknown; a derived value is not written to storage. The native select is replaced by a themed listbox portalled to `document.body`, opened above the trigger, with the panel's material, selected check mark, hover highlight, Arrow/Home/End/Enter/Escape keyboard handling and focus returning to the trigger. When the pointer leaves the list for the rest of the panel, the row hover highlight and `aria-activedescendant` clear while the menu, selected check mark and parent row remain; moving back over the list restores hover, and the next Arrow/Home/End key starts from the currently selected currency. Pricing and average unit price stay on one row: the pricing group prints the currency symbol once, and hovering or focusing the average unit price explains it as “每百万 token 的平均价格”.
- **View memory and cross-strip sync.** The Token / cost switch is shared by every mounted strip and persisted (`dsh-token-bar.view-mode`), defaulting to Token. Currency choices synchronise the same way.
- **Parent row stays visible while the panel is open.** DSH fades earlier Turns' action rows in on hover/focus. The strip now explicitly keeps its own actions row visible while its panel is expanded, so moving into the portalled level-2 panel or currency menu no longer drops the parent row; after closing, the row returns to DSH's native reveal. The old always-visible strip-row override (which did not match the official row element) is removed.
- **Audit fixes.** Escape is captured and prevented from reaching shell shortcuts; Intl formatters are cached; Trajectory timing is only indexed while a panel is open and compared by value to avoid needless re-renders; panel derivations and VDOM are skipped while closed.
- **Missing-usage fallback.** When DSH drops a Turn's official `tokenUsage` because a failed attempt (for example an image-offload retry) reported none, the strip now sums the finalized per-step usage of that closed Turn and takes the model caption from Trajectory; malformed rows are withheld rather than guessed.
- **Tests.** The React stub now runs effects and rerenders like React; regression tests cover the Escape capture path, Trajectory gating/comparator, closed-panel skipping, formatter reuse, the custom currency listbox (including clearing hover on leave and restarting keyboard navigation from the selected currency), locale-derived defaults, and view-mode persistence and sync. `verify-module.js` refreshed from DSH 0.4.0-rc.2; `npm test` and `npm run check` pass.

## 0.2.7

Released 2026-12-30; click-to-open usage details, accessibility polish, and
release-visible docs fixes.

- **Click for the full breakdown.** The strip is now a real `<button>`
  instead of a `role="img"` element with a native `title` tooltip. Clicking
  (or Enter/Space) opens a detail popover: cache rate, per-bucket token counts,
  shares and total. It portals to `document.body`, aligns to the trigger's
  right edge, prefers the space above, and flips below when needed. Escape, an
  outside click, or focus leaving closes it; only one bar's panel stays open at
  a time, and Escape returns focus to the trigger. Hover, keyboard focus and
  the open state get a theme-coloured outline plus a soft halo.
- **Optional cache-write bucket.** Current routes report 0, so it stays
  hidden. When a provider bills cache writes, it joins the strip, legend and
  detail rows as a blue fourth bucket instead of vanishing from the total.
- **Exact 132px track math.** The 1px gap between slices is gone, so the 6px
  floor and the 132px total width both hold and the last slice is no longer
  clipped by a couple of pixels.
- **Tests and docs.** The served-bundle suite covers the popover, keyboard and
  ARIA states, portal/CSS placement, the four-bucket path and current
  `snapshot.nodes` snapshots; `verify-module.js` was regenerated from DSH
  0.4.0-rc.2 and the full suite passes. Both README compatibility tables now
  escape `||` so GitHub renders the complete DSH range, and the README hover
  wording was replaced with the click-to-open behavior.

## 0.2.6

Released 2026-12-30; restores the strip on every assistant step under current
DSH and declares support for DSH 0.4.0-rc.2.

- **Fixes missing strips in multi-step Turns.** DSH 0.3.0-rc.2 removed
  `ChatSnapshot.legacy`; 0.2.5 only widened the version range. The per-Turn
  index now reads `snapshot.nodes` for `assistant-step` entries and maps
  `data.finalNode.messageId` to the Turn's `tokenUsage`, so replies before a
  steering message or before tool calls show the same strip as the closing
  reply. The old `legacy.nodes` walk remains as a fallback for older hosts.
- **Declares support for DSH 0.4.0-rc.2.** `engines.dsh` and
  `dsh.compatibility.dsh` append `|| >=0.4.0-rc.2 <0.5.0-0`; the slot,
  `useChat`, turn-tail data and theme tokens used here are unchanged.
- **Tests.** The offline render test now covers a current keyed-node snapshot
  without `legacy` (including a synthetic node without a message id and a
  duplicate id) and asserts the store is scanned once per snapshot.

## 0.2.5

Released 2026-12-15; compatibility declaration for DSH 0.3.0-rc.2, no runtime
changes.

- **Declares support for DSH 0.3.0-rc.2.** `engines.dsh` and
  `dsh.compatibility.dsh` now read
  `>=0.2.0-rc.1 <0.3.0-0 || >=0.3.0-rc.2 <0.4.0-0`, keeping the existing 0.2.x
  range while admitting the 0.3.0-rc.2 runtime and later 0.3.x releases.
- **No client changes were needed.** The `conversation.chat.assistant-actions`
  slot, `useChat`, `turn-tail` location data, token-usage field names, the
  `__ModuleLoader__` handshake and the `data-actions-reveal` / `data-clock`
  selectors are unchanged in DSH 0.3.0-rc.2; the newly optional cache buckets
  already collapse to zero through `num()`.
- **Docs.** Both README compatibility tables now record the new range; the
  0.3.0-rc.2 support is noted as checked against its client APIs.

## 0.2.4

Released 2026-11-19; one fix, honestly told.

0.2.3 restyled the grey bucket on the claim that the 0.2.2-rc.1 theme cut the
static bluish ramp at 300 and retired bluish-500. That claim was wrong: the
rc.1 palette ships the full 00–1000 ramp and DSH itself still paints
ghost-button active borders with bluish-500. The old grey never died — the
alias swap washed it from rgb(151,157,166) down to rgb(225,229,238) in light
mode, and the eye caught it in a day.

- **The grey is back to its 0.2.2 colour.** The uncached-input bucket is
  `var(--dsw-static-neutral-bluish-500)` again, no alias layer. None of the
  label aliases carry that depth (they are text tiers: 200/300/400/1000 in
  light mode), so the direct ramp reference is deliberate — a comment in
  client.js records the reasoning.
- **Track fallback restored to bluish-100.** The 0.2.3 "dead reference"
  cleanup rested on the same false premise; bluish-100 is alive
  (bg-document-preview uses it). The primary alias was never dead either, so
  this line was unrendered either way.
- **The two-layer regression guard is gone.** Requiring every bucket colour
  to be `alias, static` enforced the wrong lesson; test-helpers now asserts
  every colour resolves from a `--dsw-*` token, and pins the grey's
  deliberate static step.

Everything else from 0.2.3 — turn-wide strip indexing, the manifest cleanup,
the README rewrite — stands unchanged.

## 0.2.3

Released 2026-11-19; compatibility with the restructured static palette shipped by
DSH 0.2.2-rc.1, plus turn-wide strip indexing.

- **The grey segment is visible again.** The uncached-input bucket painted
  itself with `--dsw-static-neutral-bluish-500`, which the 0.2.2-rc.1 theme
  no longer defines (the static bluish ramp now stops at 300). With no
  fallback the background resolved to transparent, and on a low-cache turn
  the largest slice of the strip silently disappeared. The grey bucket now
  uses the same two-layer shape as yellow and green: alias first, static
  fallback — `var(--dsw-alias-label-dimmed, var(--dsw-static-neutral-bluish-300))`.
- **No dead fallback references left.** The track background's fallback
  pointed at `--dsw-static-neutral-bluish-100`, which is also gone from the
  current theme; it now falls back to `--dsw-static-neutral-bluish-300`, so
  a future alias rename can never hand the track a transparent colour.
- **Steered turns keep their strip on every reply.** The strip used to be
  indexed only under the message that closed the turn, so a reply interrupted
  by a mid-turn steering message silently lost it. The index now also walks
  the conversation's assistant nodes, so every reply of a completed turn —
  before or after a steering message — carries that turn's usage. Aborted
  turns whose closing message was assembled from stream chunks (no durable
  message id) still render without a strip.
- **Regression guard.** `test-helpers.mjs` now asserts every bucket colour
  is a two-layer `var()`, so a bare token reference cannot slip in again.
- **Removed the dead `dshReleases` manifest field.** No DSH version ever
  read `dsh.compatibility.dshReleases`; the tested-release table in the
  README remains the source of truth.

## 0.2.2

**Published to npm** on 2026-10-20: `npm i dsh-token-bar`, or
`dsh plugin --profile web add dsh-token-bar`.

Review pass: no visible change, but the strip now costs nothing per streamed token
and cannot be bent by a malformed payload.

- **One scan per snapshot, not one per reply.** Each seat re-runs its selector on
  every store update, and the Turn list was being scanned per reply — O(replies ×
  turns) per streamed chunk. The Turn list is now indexed once per snapshot in a
  `WeakMap` keyed on the snapshot itself, so the index dies with the snapshot.
- **No re-render when the figures did not change.** The selector passes an
  equality function comparing the four counts, because the stored `tokenUsage`
  object is rebuilt on every snapshot and identity comparison alone would
  re-render every visible reply on every chunk.
- **Hook order is now unconditional.** The capability gate moved into an outer
  component that renders no hooks, so the selector can never appear or vanish on
  a mounted instance.
- **Malformed payloads cannot draw a broken strip.** Missing, non-numeric, `NaN`,
  infinite and negative counts all read as zero; a payload with nothing usable
  renders nothing rather than `NaN%`.
- **Token units roll over.** 999,950 tokens read as `1.0M`, not `1000.0K`.
- **One accessible name.** The strip carries `role="img"` plus the hover text as
  its label, and both visual halves are `aria-hidden`, so a screen reader reads
  the accounting once instead of two fragments.
- Removed the no-op `inject: () => ({})` from the registration (its result is
  already merged with nothing).

## 0.2.1

The icon row now stays visible on assistant replies.

- The official row fades in on hover for every reply except the last
  (`TurnTailNodeView` sets `data-actions-reveal="hover"` unless the Turn ends
  with the final response, and `MessageIconActions`' stylesheet zeroes the row's
  opacity under `@media (hover:hover)`).
- With the strip living in that row, the numbers would otherwise be unreachable
  without hovering — so `[data-actions-reveal=hover] [data-clock=end]` is pinned
  to `opacity: 1`. The selector rides the row's own `data-clock="end"`, which only
  the assistant tail carries, so the user bubble's row keeps the official
  behaviour.
- Side effect, by design: copy / branch / usage / timestamp are permanently
  visible under every reply, not only the newest one.

## 0.2.0

The strip moves off its own line and into the reply's icon row.

- **Seat**: `conversation.chat.assistant-actions` (order 95) replaces
  `conversation.chat.turnTail` (order -10). The strip now renders inline in the
  copy / branch / usage / timestamp row instead of on a separate line below the
  reply.
- **Data path**: that slot hands over only `messageId`, so the Turn is resolved
  backwards through `useChat` — every completed Turn publishes a `turn-tail`
  entry carrying both its closing `messageId` and its own `tokenUsage`.
- **Styling**: `align-self: center` on the icon row; the own-line auto margins
  are gone.
- `scripts/snapshot-bundle.mjs` no longer assumes this plugin is the first
  module in the combined bundle (it is not, once a profile holds several
  plugins), and it accepts `--html <saved-page.html>` because the startup token
  is single-use.

### Why not between the usage pill and the timestamp

`MessageIconActions` hard-codes its children as clock(start) / copy /
`extraActions` / branch / `span.endInfo{[usageAction, clockEl]}`. The usage pill
and the timestamp are two siblings INSIDE `endInfo`, and no slot reaches inside
it — `assistant-actions` is the only seat in that row. Putting the strip between
them would need DOM surgery against a build-hashed class name, so it was
declined. The strip therefore sits to the left of the usage pill.

Consequence worth knowing: the icon row fades in on hover for every reply except
the latest, and the strip now follows that rule too (it used to be always
visible on its own line).

## 0.1.0

First public release.

- Per-turn token strip on `conversation.chat.turnTail`, reading
  `turn.data.get('turn-tail').tokenUsage` (the same figure the shipped turn
  usage popover prints).
- Slice and legend order: grey (uncached input) → yellow (cache read) → green
  (output).
- Written legend: dot + name + this turn's percentage.
- 6px minimum slice so a small share still renders and keeps matching the
  legend; 132px track.
- Theme-token colours, shell font scale minus one point, left-anchored.
- Hover breakdown with cache hit rate and each bucket's exact tokens.

### Notes on the path here

- An earlier iteration placed a session-cumulative strip in the composer dock.
  That grain was wrong — the shipped pill already shows the session figure — so
  it was removed.
- A session-cumulative bar and a boxed percentage chip were also tried in the
  composer dock and dropped as visual noise next to the shipped pill.
- Cache write was a fourth slice at first; it is always 0 on this route, so it
  was folded away.
- The "turn usage" popover is portaled straight to `document.body` without a
  slot, so this plugin deliberately does not touch it; a DOM-observing hack
  would break on any upstream refactor.
