/**
 * Client half of dsh-token-bar.
 *
 * One seat: `conversation.chat.assistant-actions` (a `list` slot) renders into
 * the reply's own icon row — the line that carries copy / branch / usage /
 * timestamp. The strip therefore sits inline with that metadata instead of on
 * a separate line under the reply.
 *
 * GRAIN — the strip reads THIS TURN, not the session. This slot hands over only
 * the durable `messageId`, so the Turn is resolved backwards through `useChat`:
 * the session standard kit provides that selector on every session-scoped seat,
 * a Turn publishes its `turn-tail` location data carrying this Turn's
 * `tokenUsage` — the same figure the shipped "本轮用量" popover prints — and
 * the conversation nodes name every durable assistant reply of the Turn, so a
 * reply interrupted by a mid-turn steering message keeps the same strip as the
 * closing reply. Current DSH exposes those replies as `assistant-step` nodes
 * through `snapshot.nodes`; 0.2.6 reads that store and keeps the removed
 * `legacy.nodes` shape only as a fallback for old snapshots. The session-wide
 * `tokenUsage` projection is deliberately NOT used; mixing the two grains
 * beside each other misreads.
 *
 * SEGMENT ORDER follows the legend dots that trail the strip:
 * grey (uncached input) → yellow (cache read) → green (output). The strip is
 * wide enough that the smallest slice stays visible.
 *
 * Hand-written bundle: the module loader materializes `factory(require)` and
 * takes its return value as the exports; React comes from the browser module
 * table.
 */
window.__ModuleLoader__.load({
  id: 'dsh-token-bar',
  factory(require) {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement
    const { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } = React

    /** Style element id; a hot reload must not stack duplicate sheets. */
    const STYLE_ID = 'dsh-token-bar-style'
    /** Diagnostics label. */
    const NS = 'dsh-token-bar'

    /**
     * Buckets in STRIP AND LEGEND order — grey (uncached input) on the left,
     * yellow (cache read) in the middle, green (output) on the right, matching
     * the LobeHub convention. Cache write is the fourth bucket: current routes
     * report 0, so it stays out of the strip, but a provider that does bill
     * cache writes keeps the bar and its legend equal to the Turn total.
     */
    const BUCKETS = [
      {
        key: 'uncachedInputTokens',
        label: '未缓存输入',
        // Deliberately a direct ramp step, not an alias: the label family is
        // text tiers (bluish-200/300/400/1000 in light mode), none as deep as
        // this, and 0.2.3 proved swapping to label-dimmed washes the grey
        // nearly invisible. The bluish ramp is complete in current themes —
        // DSH itself paints ghost-button active borders with bluish-500.
        color: 'var(--dsw-static-neutral-bluish-500)',
      },
      {
        key: 'cacheReadTokens',
        label: '缓存读取',
        color: 'var(--dsw-alias-state-warn-primary, var(--dsw-static-amber-500))',
      },
      {
        key: 'outputTokens',
        label: '输出',
        color: 'var(--dsw-alias-state-success-primary, var(--dsw-static-green-500))',
      },
      {
        key: 'cacheWriteTokens',
        label: '缓存写入',
        color: 'var(--dsw-static-blue-500)',
      },
    ]

    /**
     * Smallest rendered slice, in px. A highly cached Turn is 99.6% yellow, so
     * a literal share would shrink the other two to sub-pixel slivers and the
     * strip would stop matching its own legend. Every non-zero bucket keeps at
     * least this much width; the remainder is shared by the real proportions.
     */
    const MIN_SEGMENT_PX = 6
    /** Strip width in px; wider now that two legend rows sit beside it. */
    const TRACK_PX = 132

    /**
     * The legend is deliberately one notch BELOW body copy: it is metadata,
     * and `font-size: inherit` picked up the tail row's larger type and
     * outranked the reply text. Derived from the shell's content scale so it
     * still tracks the user's font setting; the secondary scale (the shipped
     * pill's own basis) minus another point is the floor.
     */
    const FONT_SIZE =
      'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)'

    const CSS = `
.dsh-tb-root{--dsh-tb-halo:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;align-self:center;flex:none;height:28px;margin:0 -8px;padding:0 8px;border:0;border-radius:999px;background:transparent;font-family:inherit;font-size:${FONT_SIZE};font-weight:400;line-height:16px;color:var(--dsw-alias-label-tertiary);cursor:pointer;-webkit-tap-highlight-color:transparent;appearance:none;-webkit-appearance:none;outline:2px solid transparent;outline-offset:1px;transition:outline-color .14s ease,box-shadow .14s ease}
.dsh-tb-root::-moz-focus-inner{border:0;padding:0}
.dsh-tb-root:focus-visible,.dsh-tb-root[aria-expanded=true]{outline-color:var(--dsw-alias-label-primary);box-shadow:0 0 0 5px var(--dsh-tb-halo)}
.dsh-tb-track{box-sizing:border-box;display:inline-flex;gap:0;overflow:hidden;border-radius:999px;background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));flex:none;align-items:stretch;height:5px;width:${TRACK_PX}px}
.dsh-tb-seg{display:block;height:100%;flex:none;min-width:${MIN_SEGMENT_PX}px;transition:width .18s ease}
.dsh-tb-seg:first-child{border-top-left-radius:999px;border-bottom-left-radius:999px}
.dsh-tb-seg:last-child{border-top-right-radius:999px;border-bottom-right-radius:999px}
.dsh-tb-legend{display:inline-flex;align-items:center;gap:9px;flex:none;white-space:nowrap}
.dsh-tb-item{display:inline-flex;align-items:center;gap:4px;flex:none}
.dsh-tb-dot{display:inline-block;flex:none;width:5px;height:5px;border-radius:50%}
.dsh-tb-name{color:var(--dsw-alias-label-tertiary)}
.dsh-tb-pct{color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
/* Detail popover, portaled to body and positioned in viewport coordinates. */
.dsh-tb-panel{box-sizing:border-box;position:fixed;z-index:1100;width:min(360px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-x:hidden;overflow-y:auto;padding:18px 18px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 12px 40px rgba(0,0,0,.18));font-family:inherit;font-size:${FONT_SIZE};font-weight:400;line-height:18px;color:var(--dsw-alias-label-secondary);text-align:left;white-space:normal;cursor:default;animation:dsh-tb-in .14s cubic-bezier(.2,.8,.2,1)}
.dsh-tb-head{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.dsh-tb-avatar{display:inline-flex;align-items:center;justify-content:center;gap:2px;flex:none;width:30px;height:30px;border-radius:11px;background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100))}
.dsh-tb-avatar-bar{display:block;width:3px;border-radius:999px}
.dsh-tb-avatar-bar:nth-child(1){height:8px}
.dsh-tb-avatar-bar:nth-child(2){height:15px}
.dsh-tb-avatar-bar:nth-child(3){height:11px}
.dsh-tb-title{color:var(--dsw-alias-label-primary);font-size:calc(var(--dsh-content-font-size-secondary,13px) + 1px);font-weight:500;line-height:20px}
.dsh-tb-subtitle{margin-top:1px;color:var(--dsw-alias-label-tertiary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 2px);line-height:16px}
.dsh-tb-panel-track{display:flex;align-items:stretch;gap:2px;width:100%;height:10px;margin:0 0 14px;overflow:hidden;border-radius:999px}
.dsh-tb-panel-seg{display:block;flex-basis:0;min-width:3px;height:100%;transition:flex-grow .18s ease}
.dsh-tb-panel-seg:first-child{border-top-left-radius:999px;border-bottom-left-radius:999px}
.dsh-tb-panel-seg:last-child{border-top-right-radius:999px;border-bottom-right-radius:999px}
.dsh-tb-rows{display:grid;gap:2px}
.dsh-tb-row{display:grid;grid-template-columns:6px minmax(0,1fr) auto 48px;align-items:center;column-gap:8px;min-height:28px}
.dsh-tb-row-dot{display:block;width:6px;height:6px;border-radius:50%}
.dsh-tb-row-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.dsh-tb-row-value{color:var(--dsw-alias-label-primary);font-weight:500;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-tb-row-pct{color:var(--dsw-alias-label-tertiary);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.dsh-tb-divider{height:0;margin:10px 0 8px;border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.18))}
.dsh-tb-summary{display:grid;gap:5px;margin:0}
.dsh-tb-summary-row{display:flex;align-items:baseline;justify-content:space-between;gap:16px}
.dsh-tb-summary dt{color:var(--dsw-alias-label-tertiary);font-size:${FONT_SIZE};line-height:20px}
.dsh-tb-summary dd{margin:0;color:var(--dsw-alias-label-primary);font-size:${FONT_SIZE};font-weight:500;line-height:20px;font-variant-numeric:tabular-nums}
.dsh-tb-summary-row:last-child dd{font-size:calc(var(--dsh-content-font-size-secondary,13px) + 1px);font-weight:600}
@keyframes dsh-tb-in{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@media (hover:hover){
.dsh-tb-root:hover{outline-color:var(--dsw-alias-label-primary);box-shadow:0 0 0 5px var(--dsh-tb-halo)}
/* The official row fades in on hover for every reply except the last
   (TurnTailNodeView sets data-actions-reveal="hover" unless the Turn ends with
   the final response). With the strip living in that row, a hover-only row
   would hide the very numbers the plugin exists to show, so keep the row
   visible. Scoped by the row's own data-clock="end", which only the assistant
   tail carries; the user bubble's row is untouched. */
[data-actions-reveal=hover] [data-clock=end]{opacity:1!important}
}
@media (forced-colors:active){.dsh-tb-root:hover,.dsh-tb-root:focus-visible,.dsh-tb-root[aria-expanded=true]{outline-color:Highlight;box-shadow:none}}
@media (prefers-reduced-motion:reduce){.dsh-tb-seg,.dsh-tb-panel-seg,.dsh-tb-root{transition:none}.dsh-tb-panel{animation:none}}
`

    /**
     * A usable count from one usage field: missing, non-numeric, NaN, Infinity
     * and negative values all count as zero, so arithmetic below never turns a
     * malformed payload into a broken strip or a "NaN%" label.
     */
    function num(value) {
      const parsed = Number(value)
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
    }

    /** Format a token count the way the shipped pill does: 812 / 12.3K / 716.5K / 1.2M. */
    function formatTokens(value) {
      const n = num(value)
      if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
      if (n >= 1e3) {
        const kilo = (n / 1e3).toFixed(1)
        // 999_950 would otherwise print "1000.0K"; roll it into the next unit.
        return kilo === '1000.0' ? '1.0M' : `${kilo}K`
      }
      return n >= 999.5 ? '1.0K' : String(Math.round(n))
    }

    /** Cache hit share of prompt-side input, one decimal, trailing `.0` dropped. */
    function cacheHit(usage) {
      const prompt = num(usage?.uncachedInputTokens) + num(usage?.cacheReadTokens) + num(usage?.cacheWriteTokens)
      if (prompt <= 0) return null
      const pct = (num(usage?.cacheReadTokens) / prompt) * 100
      const text = pct >= 99.95 ? '100' : pct.toFixed(1)
      return text.endsWith('.0') ? text.slice(0, -2) : text
    }

    /**
     * Non-empty buckets with the px width they occupy in the strip.
     *
     * A bucket with any tokens always draws at least MIN_SEGMENT_PX, so a
     * 99.6%-cached Turn still shows a visible grey sliver and a visible green
     * sliver — the strip keeps matching the legend. The rest of the track is
     * split by the real proportions, so the dominant slice stays dominant.
     */
    function segmentsOf(usage) {
      const counts = BUCKETS.map((bucket) => num(usage?.[bucket.key]))
      const total = counts.reduce((sum, count) => sum + count, 0)
      if (total <= 0) return null
      const present = BUCKETS.map((bucket, slot) => ({
        ...bucket,
        tokens: counts[slot],
        weight: counts[slot] / total,
      })).filter((segment) => segment.tokens > 0)

      const reserved = present.length * MIN_SEGMENT_PX
      const remainder = Math.max(0, TRACK_PX - reserved)
      return present.map((segment) => ({
        ...segment,
        px: MIN_SEGMENT_PX + segment.weight * remainder,
      }))
    }

    /** One-decimal percentage label, e.g. "99.6%". */
    function percentLabel(segment) {
      return `${(segment.weight * 100).toFixed(1)}%`
    }

    /** One-line accessible description of the trigger and this Turn's share. */
    function describeUsage(name, usage, segments) {
      const hit = cacheHit(usage)
      const total = segments.reduce((sum, segment) => sum + segment.tokens, 0)
      const parts = segments.map(
        (segment) => `${segment.label} ${formatTokens(segment.tokens)}，${percentLabel(segment)}`,
      )
      if (hit !== null) parts.push(`缓存率 ${hit}%`)
      parts.push(`总消耗 ${formatTokens(total)}`)
      return `${name}：${parts.join('，')}`
    }

    /** Open popovers, so a click on another bar closes the one already showing. */
    const OPEN_PANELS = new Set()

    /**
     * The strip and legend are one button. Hover/focus rings the control; a
     * click opens the detail popover, portaled to body so its clipping ancestors
     * in the transcript cannot cut it off. Only one popover is open at a time;
     * outside pointer, focus leaving, and Escape all dismiss it.
     * @param {object} props
     * @param {string} props.name - heading (the Turn grain).
     * @param {object} props.usage - the Turn's token accounting.
     * @param {Array} props.segments - non-empty bucket list, in strip order.
     */
    function TokenBar({ name, usage, segments }) {
      const [open, setOpen] = useState(false)
      const [placement, setPlacement] = useState(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      const panelId = useId()
      const label = describeUsage(name, usage, segments)
      const hit = cacheHit(usage)
      const total = segments.reduce((sum, segment) => sum + segment.tokens, 0)

      // Exactly one popover may own the screen; opening this one closes any
      // sibling before it appears.
      useEffect(() => {
        if (!open) return undefined
        const closeSelf = () => setOpen(false)
        for (const closeOther of OPEN_PANELS) closeOther()
        OPEN_PANELS.add(closeSelf)
        return () => {
          OPEN_PANELS.delete(closeSelf)
        }
      }, [open])

      // Dismissal. The trigger is inside the containment check, so its own
      // click still toggles normally instead of closing and reopening.
      useEffect(() => {
        if (!open) return undefined
        const inside = (target) =>
          Boolean(triggerRef.current?.contains(target) || panelRef.current?.contains(target))
        const onPointerDown = (event) => {
          if (!inside(event.target)) setOpen(false)
        }
        const onFocusIn = (event) => {
          if (!inside(event.target)) setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          setOpen(false)
          triggerRef.current?.focus?.()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('focusin', onFocusIn)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('focusin', onFocusIn)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      // Fixed-position placement in viewport pixels. Prefer above the trigger,
      // aligned to its right edge; flip below when there is no room above, and
      // keep a 12px window inset on every side. Scroll (capture, so the
      // transcript's own scroller counts) and resize both reposition.
      useLayoutEffect(() => {
        if (!open) {
          setPlacement(null)
          return undefined
        }
        const place = () => {
          const trigger = triggerRef.current
          const panel = panelRef.current
          if (trigger === null || panel === null) return
          const rect = trigger.getBoundingClientRect()
          const vw = window.innerWidth
          const vh = window.innerHeight
          if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) {
            setOpen(false)
            return
          }
          const gap = 10
          const margin = 12
          const width = panel.offsetWidth
          const height = panel.offsetHeight
          let left = Math.max(margin, Math.min(rect.right - width, vw - width - margin))
          let top = rect.top - height - gap
          if (top < margin) {
            const below = rect.bottom + gap
            top = below + height <= vh - margin ? below : Math.max(margin, vh - height - margin)
          }
          setPlacement((previous) =>
            previous !== null &&
            Math.abs(previous.left - left) < 0.5 &&
            Math.abs(previous.top - top) < 0.5
              ? previous
              : { left, top },
          )
        }
        place()
        window.addEventListener('resize', place)
        window.addEventListener('scroll', place, true)
        let observer
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(place)
          if (panelRef.current !== null) observer.observe(panelRef.current)
          if (triggerRef.current !== null) observer.observe(triggerRef.current)
        }
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
          observer?.disconnect()
        }
      }, [open])

      const trigger = h(
        'button',
        {
          ref: triggerRef,
          type: 'button',
          className: 'dsh-tb-root',
          'aria-label': label,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': open ? panelId : undefined,
          onClick: () => setOpen((value) => !value),
        },
        h(
          'span',
          { className: 'dsh-tb-track', 'aria-hidden': 'true' },
          segments.map((segment) =>
            h('span', {
              key: segment.key,
              className: 'dsh-tb-seg',
              style: { width: `${segment.px}px`, background: segment.color },
            }),
          ),
        ),
        h(
          'span',
          { className: 'dsh-tb-legend', 'aria-hidden': 'true' },
          segments.map((segment) =>
            h(
              'span',
              { key: segment.key, className: 'dsh-tb-item' },
              h('span', { className: 'dsh-tb-dot', style: { background: segment.color } }),
              h('span', { className: 'dsh-tb-name' }, segment.label),
              h('span', { className: 'dsh-tb-pct' }, percentLabel(segment)),
            ),
          ),
        ),
      )

      const panel = open
        ? createPortal(
            h(
              'div',
              {
                ref: panelRef,
                id: panelId,
                role: 'dialog',
                'aria-label': `${name}详情`,
                className: 'dsh-tb-panel',
                style: {
                  left: placement === null ? 0 : placement.left,
                  top: placement === null ? 0 : placement.top,
                  visibility: placement === null ? 'hidden' : 'visible',
                },
              },
              h(
                'div',
                { className: 'dsh-tb-head' },
                h(
                  'span',
                  { className: 'dsh-tb-avatar', 'aria-hidden': 'true' },
                  BUCKETS.slice(0, 3).map((bucket) =>
                    h('span', {
                      key: bucket.key,
                      className: 'dsh-tb-avatar-bar',
                      style: { background: bucket.color },
                    }),
                  ),
                ),
                h(
                  'div',
                  null,
                  h('div', { className: 'dsh-tb-title' }, name),
                  h('div', { className: 'dsh-tb-subtitle' }, '当前回复'),
                ),
              ),
              h(
                'div',
                { className: 'dsh-tb-panel-track', 'aria-hidden': 'true' },
                segments.map((segment) =>
                  h('span', {
                    key: segment.key,
                    className: 'dsh-tb-panel-seg',
                    style: { flexGrow: segment.weight, background: segment.color },
                  }),
                ),
              ),
              h(
                'div',
                { className: 'dsh-tb-rows' },
                segments.map((segment) =>
                  h(
                    'div',
                    { key: segment.key, className: 'dsh-tb-row' },
                    h('span', {
                      className: 'dsh-tb-row-dot',
                      'aria-hidden': 'true',
                      style: { background: segment.color },
                    }),
                    h('span', { className: 'dsh-tb-row-name' }, segment.label),
                    h('span', { className: 'dsh-tb-row-value' }, formatTokens(segment.tokens)),
                    h('span', { className: 'dsh-tb-row-pct' }, percentLabel(segment)),
                  ),
                ),
              ),
              h('div', { className: 'dsh-tb-divider', 'aria-hidden': 'true' }),
              h(
                'dl',
                { className: 'dsh-tb-summary' },
                h(
                  'div',
                  { className: 'dsh-tb-summary-row' },
                  h('dt', null, '缓存率'),
                  h('dd', null, hit === null ? '—' : `${hit}%`),
                ),
                h(
                  'div',
                  { className: 'dsh-tb-summary-row' },
                  h('dt', null, '总消耗'),
                  h('dd', null, formatTokens(total)),
                ),
              ),
            ),
            document.body,
          )
        : null

      return h(Fragment, null, trigger, panel)
    }

    /**
     * Per-snapshot index: every reply message id of a Turn → that Turn's
     * accounting.
     *
     * A completed Turn publishes a `turn-tail` location-data entry holding its
     * own `tokenUsage`, and the conversation nodes name every durable assistant
     * reply that belongs to the Turn. Keying only the closing message used to
     * drop the replies before a mid-turn steering message — a steered Turn never
     * matched them, and the strip vanished there. Every reply of the Turn now
     * carries the same per-Turn figure, which is also what the shipped popover
     * prints for the whole Turn.
     *
     * Built ONCE per snapshot rather than scanned per reply: every mounted seat
     * re-runs its selector on every store update (one per streamed chunk), so N
     * visible replies scanning a list of T Turns would cost O(N·T) each time.
     * The WeakMap is keyed on the snapshot itself, so the index dies with it.
     */
    const USAGE_INDEX = new WeakMap()

    function usageIndex(snapshot) {
      // Also keeps a non-object snapshot out of the WeakMap below.
      if (snapshot === null || typeof snapshot !== 'object') return undefined
      const cached = USAGE_INDEX.get(snapshot)
      if (cached !== undefined) return cached
      const index = new Map()
      const usageByTurn = new Map()
      const turns = snapshot.timeline?.turns
      if (turns !== undefined && turns !== null && typeof turns.values === 'function') {
        for (const turn of turns.values()) {
          const data = typeof turn?.data?.get === 'function' ? turn.data.get('turn-tail') : undefined
          if (data === undefined || data === null) continue
          const messageId = data.closing?.finalNode?.messageId
          if (messageId !== undefined && messageId !== null && !index.has(messageId)) {
            // First writer wins: the strip must not flicker between Turns that
            // somehow share a closing message.
            index.set(messageId, data.tokenUsage)
          }
          const usage = data.tokenUsage
          if (usage === undefined || usage === null) continue
          // The Turn's own number keys its replies; a closing node that still
          // carries one names the same number.
          const number =
            typeof turn?.turn === 'number' ? turn.turn : data.closing?.finalNode?.turn
          if (typeof number === 'number') usageByTurn.set(number, usage)
        }
      }
      // Current DSH (0.3.0-rc.2+) removed `snapshot.legacy`. A durable reply is
      // an `assistant-step` whose `data.finalNode` carries the message id the
      // assistant-actions seat receives; `data.turn` owns the Turn's usage.
      const store = snapshot.nodes
      if (store !== null && typeof store === 'object' && typeof store.values === 'function') {
        for (const node of store.values()) {
          if (node === null || typeof node !== 'object' || node.kind !== 'assistant-step') continue
          const messageId = node.data?.finalNode?.messageId
          if (messageId === undefined || messageId === null || index.has(messageId)) continue
          const number =
            typeof node.data?.turn === 'number' ? node.data.turn : node.data?.finalNode?.turn
          const usage = usageByTurn.get(number)
          if (usage === undefined || usage === null) continue
          index.set(messageId, usage)
        }
      }
      // Fallback for snapshots produced before 0.3.0-rc.2. Kept so an older
      // host still renders; current hosts never reach this branch.
      const legacyNodes = snapshot.legacy?.nodes
      if (Array.isArray(legacyNodes)) {
        for (const node of legacyNodes) {
          // Only a durable assistant reply owns an icon row; a synthetic
          // interruption fallback carries no id and stays unindexed.
          if (node === null || typeof node !== 'object' || node.kind !== 'assistant') continue
          if (node.messageId === undefined || node.messageId === null) continue
          const usage = usageByTurn.get(node.turn)
          if (usage === undefined || usage === null || index.has(node.messageId)) continue
          index.set(node.messageId, usage)
        }
      }
      USAGE_INDEX.set(snapshot, index)
      return index
    }

    /**
     * Whether two usages draw the same strip. The selector compares by these
     * four counts instead of by object identity, because the stored
     * `tokenUsage` object is rebuilt on every snapshot and identity would
     * re-render every reply on every streamed chunk.
     */
    function sameUsage(left, right) {
      if (left === right) return true
      if (left === undefined || left === null || right === undefined || right === null) return false
      return (
        num(left.uncachedInputTokens) === num(right.uncachedInputTokens) &&
        num(left.cacheReadTokens) === num(right.cacheReadTokens) &&
        num(left.cacheWriteTokens) === num(right.cacheWriteTokens) &&
        num(left.outputTokens) === num(right.outputTokens)
      )
    }

    /**
     * The strip for one reply.
     *
     * The capability gate lives OUTSIDE the component that calls the hook: a
     * seat that gets no `useChat` renders nothing at all, so the hook call can
     * never appear or disappear between renders of a mounted instance — which
     * would violate the hook order React enforces.
     */
    function TurnBar(props) {
      const useChat = props?.useChat
      const messageId = props?.messageId
      if (typeof useChat !== 'function' || messageId === undefined || messageId === null) {
        return null
      }
      return h(TurnBarSeat, { useChat, messageId })
    }

    /** The seat proper: one unconditional selector over this reply's Turn. */
    function TurnBarSeat({ useChat, messageId }) {
      const usage = useChat((snapshot) => usageIndex(snapshot)?.get(messageId), sameUsage)
      if (usage === undefined || usage === null) return null
      const segments = segmentsOf(usage)
      if (segments === null) return null
      return h(TokenBar, { name: '本轮用量', usage, segments })
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.effect(() => {
          if (typeof document === 'undefined' || document.getElementById(STYLE_ID) !== null) return
          const element = document.createElement('style')
          element.id = STYLE_ID
          element.setAttribute('data-plugin', NS)
          element.textContent = CSS
          document.head.appendChild(element)
          return () => element.remove()
        }, 'token-bar: styles')

        // The strip rides the reply's own icon row. This seat hands over only
        // the durable `messageId`; TurnBar resolves that back to the Turn's
        // accounting through the session kit's `useChat` (see usageIndex).
        // order 95 keeps it to the right of dsh-mnemon's save action (90),
        // i.e. as close to the shipped usage pill as a supported slot allows.
        ctx.slots.inject('conversation.chat.assistant-actions', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.assistant-actions',
              id: 'token-bar-turn',
              order: 95,
            },
            TurnBar,
          ),
        )
      },
    }
  },
})
