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
 .dsh-tb-root{box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;align-self:center;flex:none;height:28px;margin:0;padding:6px;border:0;border-radius:var(--dsw-radius-sm);background:transparent;font-family:inherit;font-size:${FONT_SIZE};font-weight:400;line-height:16px;color:var(--dsw-alias-label-tertiary);cursor:pointer;-webkit-tap-highlight-color:transparent;appearance:none;-webkit-appearance:none;outline:none}
.dsh-tb-root::-moz-focus-inner{border:0;padding:0}
 .dsh-tb-root[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}
 .dsh-tb-root:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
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
 .dsh-tb-panel{box-sizing:border-box;position:fixed;z-index:1100;width:min(320px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow-x:hidden;overflow-y:auto;padding:14px 16px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:18px;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 12px 40px rgba(0,0,0,.18));font-family:inherit;font-size:${FONT_SIZE};font-weight:400;line-height:18px;color:var(--dsw-alias-label-secondary);text-align:left;white-space:normal;cursor:default;animation:dsh-tb-in .14s cubic-bezier(.2,.8,.2,1)}
 .dsh-tb-head{display:flex;align-items:center;gap:8px;margin-bottom:12px}
 .dsh-tb-avatar{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;overflow:hidden;border-radius:9px;background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));box-shadow:inset 0 0 0 1px rgba(128,128,128,.18)}
 .dsh-tb-vendor-icon{display:block;width:26px;height:26px;flex:none}
 .dsh-tb-head-text{min-width:0;flex:1}
 .dsh-tb-title{overflow:hidden;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size-secondary,13px);font-weight:500;line-height:20px;text-overflow:ellipsis;white-space:nowrap}
 .dsh-tb-subtitle{margin-top:1px;overflow:hidden;color:var(--dsw-alias-label-tertiary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 2px);line-height:16px;text-overflow:ellipsis;white-space:nowrap}
 .dsh-tb-switch{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));flex:none;width:96px;padding:2px;border-radius:8px;background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));touch-action:none;user-select:none;-webkit-user-select:none}
 .dsh-tb-switch-thumb{position:absolute;top:2px;bottom:2px;left:2px;width:calc(50% - 2px);border-radius:6px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1));box-shadow:0 1px 2px rgba(0,0,0,.08);pointer-events:none;transition:transform .16s ease}
 .dsh-tb-switch[data-dragging=true] .dsh-tb-switch-thumb{transition:none}
 .dsh-tb-switch-btn{position:relative;z-index:1;display:inline-flex;align-items:center;justify-content:center;height:22px;padding:0 4px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary);font-family:inherit;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);font-weight:500;line-height:18px;white-space:nowrap;cursor:pointer;appearance:none;-webkit-appearance:none}
 .dsh-tb-switch-btn[aria-checked=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-switch-btn:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
 .dsh-tb-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;height:16px;margin:0 0 8px;color:var(--dsw-alias-label-tertiary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);line-height:16px;font-variant-numeric:tabular-nums;white-space:nowrap}
 .dsh-tb-pricing{display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap;color:var(--dsw-alias-label-tertiary);font-size:inherit;line-height:inherit}
 .dsh-tb-avg{position:relative;display:inline-flex;align-items:center;justify-content:flex-end;gap:3px;flex:none;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
 .dsh-tb-avg-value{color:var(--dsw-alias-label-primary);font-weight:500}
 .dsh-tb-pricing-label{position:relative;flex:none;color:var(--dsw-alias-label-tertiary)}
  .dsh-tb-pricing-symbol{flex:none;color:var(--dsw-alias-label-primary);font-weight:500}
 .dsh-tb-price{position:relative;display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
 .dsh-tb-price:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}
 .dsh-tb-price-icon{display:block;flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary)}
 .dsh-tb-price::before,.dsh-tb-pricing-label::before,.dsh-tb-avg::before,.dsh-tb-switch-btn::before{content:'';position:absolute;left:0;right:0;top:-4px;bottom:-4px}
 .dsh-tb-stage{display:grid}
 .dsh-tb-view{grid-area:1/1;display:flex;flex-direction:column;min-width:0}
 .dsh-tb-view[aria-hidden=true]{visibility:hidden}
 .dsh-tb-status{display:flex;align-items:center;justify-content:center;min-height:76px;padding:0;color:var(--dsw-alias-label-tertiary);line-height:18px;text-align:center}
 .dsh-tb-panel-track{display:flex;align-items:stretch;gap:2px;width:100%;height:8px;margin:0 0 10px;overflow:hidden;border-radius:999px}
 .dsh-tb-panel-seg{display:block;flex-basis:0;min-width:3px;height:100%;transition:flex-grow .18s ease}
 .dsh-tb-panel-seg:first-child{border-top-left-radius:999px;border-bottom-left-radius:999px}
 .dsh-tb-panel-seg:last-child{border-top-right-radius:999px;border-bottom-right-radius:999px}
 .dsh-tb-rows{display:grid;gap:2px;min-height:0;align-content:start}
 .dsh-tb-row{display:grid;grid-template-columns:6px minmax(0,1fr) auto;align-items:center;column-gap:8px;min-height:24px}
 .dsh-tb-row-dot{display:block;width:6px;height:6px;border-radius:50%}
 .dsh-tb-row-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-tertiary)}
 .dsh-tb-row-value{color:var(--dsw-alias-label-primary);font-weight:500;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
 .dsh-tb-divider{height:0;margin:10px 0 8px;border-top:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.18))}
 .dsh-tb-summary{display:grid;gap:4px;margin:0}
 .dsh-tb-summary-row{display:flex;align-items:baseline;justify-content:space-between;gap:16px}
 .dsh-tb-summary dt{display:inline-flex;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:${FONT_SIZE};line-height:18px}
 .dsh-tb-summary dd{margin:0;color:var(--dsw-alias-label-primary);font-size:${FONT_SIZE};font-weight:500;line-height:18px;font-variant-numeric:tabular-nums}
 .dsh-tb-help{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:12px;height:12px;padding:0;border:1px solid currentColor;border-radius:50%;background:transparent;color:var(--dsw-alias-label-tertiary);font-family:inherit;font-size:9px;font-weight:600;line-height:1;cursor:help;appearance:none}
 .dsh-tb-help::before{content:'';position:absolute;inset:-6px;border-radius:50%}
 .dsh-tb-tip{box-sizing:border-box;position:fixed;z-index:1300;width:max-content;max-width:min(260px,calc(100vw - 16px));padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;font-weight:400;line-height:18px;text-align:left;white-space:normal;pointer-events:none;opacity:0;visibility:hidden;transform:translateY(2px);transition:opacity .12s ease,transform .12s ease,visibility .12s}
 .dsh-tb-tip[data-open=true]{opacity:1;visibility:visible;transform:translateY(0)}
 .dsh-tb-help:hover{color:var(--dsw-alias-label-secondary)}
 .dsh-tb-help:focus-visible{color:var(--dsw-alias-label-secondary);outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
  .dsh-tb-pricing-label:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}
  .dsh-tb-avg:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}
 .dsh-tb-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:24px;margin-top:4px}
 .dsh-tb-note{flex:0 1 auto;min-width:0;color:var(--dsw-alias-label-tertiary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);line-height:16px;text-align:left}
 .dsh-tb-currency{position:relative;display:inline-flex;align-items:center;flex:none;color:var(--dsw-alias-label-secondary)}
 .dsh-tb-currency-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:4px;min-width:76px;height:24px;padding:0 5px 0 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;font-family:inherit;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);font-weight:500;line-height:22px;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;appearance:none;-webkit-appearance:none}
 .dsh-tb-currency-trigger[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));color:var(--dsw-alias-label-primary)}
 .dsh-tb-currency-trigger:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
 .dsh-tb-currency-value{min-width:0}
 .dsh-tb-currency-chevron{display:block;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .14s ease}
 .dsh-tb-currency-trigger[aria-expanded=true] .dsh-tb-currency-chevron{transform:rotate(180deg)}
  .dsh-tb-currency-menu{box-sizing:border-box;position:fixed;z-index:1200;width:max-content;min-width:128px;max-width:min(220px,calc(100vw - 24px));max-height:min(304px,calc(100dvh - 24px));overflow-y:auto;padding:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1));backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary);animation:dsh-tb-menu-in .14s ease}
 .dsh-tb-currency-option{display:flex;align-items:center;gap:8px;height:28px;padding:0 8px;border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);line-height:20px;cursor:pointer;user-select:none;-webkit-user-select:none}
 .dsh-tb-currency-option[data-active=true]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));color:var(--dsw-alias-label-primary)}
 .dsh-tb-currency-option[aria-selected=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500));font-weight:600}
 .dsh-tb-currency-option[aria-selected=true][data-active=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-currency-code{flex:none;width:30px;font-variant-numeric:tabular-nums;font-weight:600;letter-spacing:.01em}
 .dsh-tb-currency-label{flex:1;min-width:0;white-space:nowrap}
 .dsh-tb-currency-check{flex:none;color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-currency-check-slot{flex:none;width:13px;height:13px}
.dsh-tb-scope{position:relative;display:inline-flex;align-items:center;flex:none;color:var(--dsw-alias-label-secondary)}
.dsh-tb-scope-trigger{display:inline-flex;align-items:center;justify-content:space-between;gap:4px;min-width:76px;height:24px;padding:0 5px 0 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;font-family:inherit;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);font-weight:500;line-height:22px;white-space:nowrap;cursor:pointer;appearance:none;-webkit-appearance:none}
.dsh-tb-scope-trigger[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));color:var(--dsw-alias-label-primary)}
.dsh-tb-scope-trigger:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-tb-scope-chevron{display:block;flex:none;color:var(--dsw-alias-label-tertiary);transition:transform .14s ease}
.dsh-tb-scope-trigger[aria-expanded=true] .dsh-tb-scope-chevron{transform:rotate(180deg)}
.dsh-tb-scope-menu{box-sizing:border-box;position:fixed;z-index:1200;width:max-content;min-width:116px;max-width:min(200px,calc(100vw - 24px));max-height:min(304px,calc(100dvh - 24px));overflow-y:auto;padding:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1));backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary);animation:dsh-tb-menu-in .14s ease}
.dsh-tb-scope-option{display:flex;align-items:center;gap:8px;height:28px;padding:0 8px;border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);line-height:20px;cursor:pointer;user-select:none;-webkit-user-select:none}
.dsh-tb-scope-option[data-active=true]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));color:var(--dsw-alias-label-primary)}
.dsh-tb-scope-option[aria-selected=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500));font-weight:600}
.dsh-tb-scope-option[aria-selected=true][data-active=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
.dsh-tb-scope-label{flex:1;min-width:0;white-space:nowrap}
.dsh-tb-scope-check{flex:none;color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
.dsh-tb-scope-check-slot{flex:none;width:13px;height:13px}
@keyframes dsh-tb-menu-in{from{opacity:0;transform:translateY(3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes dsh-tb-in{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@media (hover:hover){
 .dsh-tb-root:hover{background:var(--dsw-alias-interactive-bg-hover)}
 .dsh-tb-currency-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100))}
.dsh-tb-scope-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100))}
/* DSH's earlier Turn tails reveal their actions row on hover/focus only. While
   this strip's panel is open the row is its parent menu, so keep the whole
   row visible even after the pointer moves into the portalled panel. :has()
   scopes this to the row that owns the open strip; once the panel closes the
   row returns to DSH's native hover/focus reveal. */
[data-actions-reveal=hover] [data-clock=end]:has(.dsh-tb-root[aria-expanded=true]){opacity:1}
}
 @media (forced-colors:active){.dsh-tb-root:focus-visible{outline-color:Highlight}}
 @media (prefers-reduced-motion:reduce){.dsh-tb-seg,.dsh-tb-panel-seg,.dsh-tb-switch-thumb{transition:none}.dsh-tb-panel{animation:none}.dsh-tb-tip{transition:none}.dsh-tb-currency-chevron,.dsh-tb-scope-chevron{transition:none}.dsh-tb-currency-menu,.dsh-tb-scope-menu{animation:none}}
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

    /** Non-empty strings in first-seen order, so a Turn billed on one route prints it once. */
    function uniqueStrings(values) {
      const out = []
      for (const value of values) {
        if (typeof value !== 'string') continue
        const text = value.trim()
        if (text !== '' && !out.includes(text)) out.push(text)
      }
      return out
    }

    /** Human-friendly model caption from a provider model id (deepseek-v4.1-flash -> DeepSeek V4.1 Flash). */
    function formatModelName(model) {
      return String(model)
        .split('/')
        .pop()
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .map((token) => {
          const lower = token.toLowerCase()
          if (lower === 'deepseek') return 'DeepSeek'
          if (lower === 'gpt' || lower === 'glm') return lower.toUpperCase()
          if (/^v\d/i.test(token)) return 'V' + token.slice(1)
          return /^[a-z]+$/.test(token) ? token.charAt(0).toUpperCase() + token.slice(1) : token
        })
        .join(' ')
    }

    /** Model caption(s) this Turn billed on; null when the host supplies no routes. */
    function modelNameOf(usage) {
      const routes = Array.isArray(usage?.routes) ? usage.routes : []
      // Format first so a plain id and a gateway-prefixed id of the same model
      // collapse into one caption instead of repeating "DeepSeek V4.1 Flash".
      const models = uniqueStrings(
        routes.map((route) => (typeof route?.model === 'string' ? formatModelName(route.model) : null)),
      )
      return models.length === 0 ? null : models.join(' + ')
    }

    /** Provider caption(s) for those routes; null when unknown. */
    function providerNameOf(usage) {
      const routes = Array.isArray(usage?.routes) ? usage.routes : []
      const providers = uniqueStrings(routes.map((route) => route?.provider))
      return providers.length === 0 ? null : providers.join(' + ')
    }

    /**
     * Pixel-art model vendor marks, drawn from inline pixel matrices rather than
     * shipped image files. These are simplified brand cues for identification,
     * not official artwork; unknown or ambiguous models fall back to the neutral
     * sparkle. The vendor is chosen for the current Turn on every render from
     * that Turn's routes and is never written to storage.
     */
    /** Expand a compact 64×64 run-length grid ('a12.4b3' per row, rows joined by '/'). */
    function expandVendorRows(rle) {
      return rle.split('/').map((run) => {
        let row = ''
        for (const part of run.match(/[.a-h]\d*/g) ?? []) row += part[0].repeat(Number(part.slice(1)) || 1)
        return row
      })
    }

    /**
     * 64×64 pixel marks sampled from official vendor vectors (LobeHub Icons
     * @lobehub/icons 6.21.0; all trademarks remain with their owners).
     */
    const VENDOR_ICONS = {
      deepseek: {
        label: "DeepSeek", background: '#FFFFFF',
        palette: { 'a': '#4D6BFE', },
        rows: expandVendorRows('.64/.64/.64/.64/.64/.64/.64/.64/.44a2.18/.28a6.9a3.18/.25a9.9a3.18/.12a21.9a5.17/.10a22.10a7.13a2/.8a24.10a9.10a3/.7a26.9a10.4a8/.6a28.8a10.1a11/.5a30.8a21/.4a32.7a20.1/.3a35.5a20.1/.2a37.5a18.2/.2a38.5a17.2/.1a40.5a15.3/.1a41.5a13.4/.1a42.5a10.6/a44.3a7.10/a5.6a35.1a7.10/a5.9a40.10/a5.12a17.3a17.10/a5.14a16.3a16.10/a5.15a17.2a15.10/a5.17a12.1a2.3a13.11/a5.18a14.4a12.11/a6.18a13.5a11.11/a6.19a12.5a11.11/a6.20a12.4a10.12/a7.20a25.12/.1a6.20a24.13/.1a6.21a23.13/.1a7.21a21.14/.2a7.20a21.14/.2a7.21a19.15/.3a7.21a18.15/.3a8.10a2.8a17.16/.4a8.8a5.7a15.17/.4a9.8a6.6a13.18/.5a9.7a7.6a11.19/.6a10.6a7.6a12.17/.7a11.4a9.5a13.15/.8a24.5a14.13/.9a42.13/.10a40.14/.12a26.7a1.18/.14a23.27/.16a19.29/.18a14.32/.64/.64/.64/.64/.64/.64/.64/.64/.64'),
      },
      openai: {
        label: "OpenAI", background: '#FFFFFF',
        palette: { 'a': '#111826', 'b': '#111827', },
        rows: expandVendorRows('.22b10.32/.20b15.29/.18b18.28/.17b21.4b3.19/.16b8.6b19.15/.15b6.12b18.13/.14b6.13b20.11/.13b6.13b22.10/.13b5.12b9.8b8.9/.12b5.11b9.12b7.8/.12b4.11b8.16b6.7/.12b4.9b8.19b5.7/.11b5.7b9.21b5.6/.9b6.6b9.10b3.10b5.6/.7b8.6b7.11b5.10b5.5/.6b9.5a1b5.11b9.8b5.5/.4b11.5a1b4.10b13.7b4.5/.4b11.5a1b4.9b16.5b4.5/.3b6.2b4.5a1b4.7b9.2b8.4b4.5/.2b6.3b4.5a1b4.5b9.5b9.2b4.5/.2b5.4b4.5a1b4.3b9.9b13.5/.1b5.5b4.5a1b4.2b10.11b11.5/.1b4.6b4.5a1b18.11b9.5/b5.6b4.5a1b20.10b8.5/b5.6b4.5a1b9.4b8.11b7.4/b4.7b4.5a1b7.8b8.11b6.3/b4.7b4.5a1b6.10b9.10b6.2/b4.7b4.5a1b4.14b9.9b5.2/b4.7b4.5a1b4.14b10.9b5.1/b4.7b4.5a1b4.14b12.7b5.1/b4.7b5.4a1b4.14b4a1b8.7b5/b5.6b6.3a1b4.14b4a1.2b7.6b5/b5.6b8.1a1b4.14b4a1.4b5.6b5/.1b4.7b13.14b4a1.5b4.7b4/.1b5.8b11.14b4a1.5b4.7b4/.2b5.9b9.14b4a1.5b4.7b4/.2b6.9b9.12b5a1.5b4.7b4/.3b6.10b9.8b7a1.5b4.7b4/.4b6.11b8.6b8a1.5b4.6b5/.5b7.10b9.2b10a1.5b4.6b5/.5b9.10b19a1.5b4.6b4.1/.5b10.11b12.1b4a1.5b4.5b5.1/.5b12.10b9.3b4a1.5b4.5b5.1/.5b4.1b9.7b9.4b4a1.5b4.4b5.2/.5b4.3b9.3b9.6b4a1.5b4.3b5.3/.5b4.5b17.8b4a1.5b4.1b7.3/.5b4.6b14.10b4a1.5b11.4/.5b4.8b11.10b6.5b10.5/.5b5.9b7.11b6.6b9.6/.6b4.11b3.11b8.6b7.8/.6b5.22b9.6b6.10/.6b6.19b9.8b4.12/.7b6.17b8.10b4.12/.8b6.14b8.11b5.12/.9b7.10b9.12b4.13/.9b11.2b11.13b5.13/.11b20.14b5.14/.12b19.12b6.15/.14b19.8b8.15/.17b8.1b22.16/.27b19.18/.29b16.19/.31b12.21/.34b5.25'),
      },
      anthropic: {
        label: "Anthropic Claude", background: '#FFFFFF',
        palette: { 'a': '#D97757', },
        rows: expandVendorRows('.16a5.43/.16a6.14a3.25/.15a7.13a5.24/.14a9.12a5.24/.15a8.11a6.24/.15a9.10a6.24/.15a9.10a6.24/.16a9.9a6.10a4.10/.16a9.9a6.9a6.9/.17a9.8a6.8a7.9/.18a8.8a5.8a9.8/.18a9.6a6.7a9.9/.6a4.9a8.6a6.6a10.9/.5a7.7a9.5a6.5a11.9/.5a8.7a8.5a6.4a11.10/.5a9.6a9.4a6.4a10.11/.5a11.5a8.4a5.4a10.12/.6a11.5a8.3a5.3a11.12/.7a11.4a8.3a5.2a11.13/.8a11.4a8.2a5.2a10.14/.10a11.2a8.2a5.1a10.15/.11a11.2a8.1a4.1a11.15/.12a36.16/.14a33.17/.15a31.18/.17a29.11a6.1/.18a27.7a12/.20a25.2a17/.21a43/.1a3.19a40.1/a18.6a36.4/a55.9/a50.14/.1a45.18/.14a39.11/.25a36.3/.23a40.1/.21a43/.19a25.3a17/.17a28.6a13/.16a9.1a20.9a8.1/.14a10.2a21.12a2.3/.12a10.3a23.16/.11a10.3a6.1a18.15/.9a10.4a6.2a4.1a14.14/.8a10.4a6.3a4.2a7.1a6.13/.7a9.6a6.2a5.2a7.2a6.12/.6a9.6a6.3a5.3a7.2a6.11/.6a7.7a6.4a5.3a8.2a6.10/.7a5.7a6.5a5.4a7.3a6.9/.19a6.5a5.5a7.4a6.7/.18a6.5a5.6a8.4a5.7/.17a6.6a5.7a7.5a5.6/.16a6.7a5.8a7.5a3.7/.15a7.7a5.8a7.15/.15a6.8a5.9a7.14/.14a6.8a6.10a6.14/.14a5.9a6.11a5.14/.14a4.10a6.11a5.14/.28a6.30/.28a6.30/.28a6.30/.28a5.31/.29a3.32'),
      },
      google: {
        label: "Google Gemini", background: '#FFFFFF',
        palette: { 'a': '#D15865', 'b': '#8472A8', 'c': '#CCAD2F', 'd': '#249CBA', 'e': '#3486FA', 'f': '#2CB172', },
        rows: expandVendorRows('.64/.64/.31a2.31/.30a4.30/.30a4.30/.30a4.30/.30a4.30/.29a6.29/.29a6.29/.28a8.28/.28a8.28/.27a10.27/.27a10.27/.26a10b2.26/.26a8b4.26/.25a7b7.25/.24a7b9.24/.24a5b11.24/.23a5b12e1.23/.22a4b13e3.22/.21a4b12e6.21/.20a4b12e8.20/.19a4b11e11.19/.18a4b11e13.18/.16c2a4b9e17.16/.15c4a2b8e20.15/.13c6a2b7e23.13/.11c8a1b6e27.11/.9c11b6e29.9/.7c13b5e32.7/.3c17b4d1e36.3/.2c18b4d2e36.2/.2c18b3d3e36.2/.3c17f3d3e35.3/.7c12f4d4e30.7/.9c10f5d4e27.9/.11c8f5d5e24.11/.13c6f5d6e21.13/.15c4f6d6e18.15/.16c3f6d7e16.16/.18c1f7d6e14.18/.19f7d7e12.19/.20f7d7e10.20/.21f6d8e8.21/.22f6d8e6.22/.23f5d9e4.23/.24f5d9e2.24/.24f6d9e1.24/.25f6d8.25/.26f6d6.26/.26f7d5.26/.27f7d3.27/.27f7d3.27/.28f7d1.28/.28f8.28/.29f6.29/.29f6.29/.30f4.30/.30f4.30/.30f4.30/.30f4.30/.31f2.31/.64/.64'),
      },
      xai: {
        label: "xAI", background: '#FFFFFF',
        palette: { 'a': '#111827', },
        rows: expandVendorRows('.64/.64/.62a1.1/.61a2.1/.60a2.2/.59a2.3/.58a3.3/.57a3.4/.29a8.19a3.5/.25a16.14a4.5/.23a20.11a4.6/.21a24.8a5.6/.19a28.5a5.7/.18a28.5a6.7/.17a27.6a6.8/.16a15.4a7.7a7.8/.15a12.12a1.8a8.8/.14a10.23a9.8/.13a10.23a10.8/.12a10.23a11.8/.12a9.23a12.8/.11a9.23a13.8/.11a8.23a14.8/.10a8.23a15.8/.10a8.23a15.8/.10a7.23a6.3a7.8/.9a8.22a6.4a7.8/.9a7.22a5.6a8.7/.9a7.21a5.8a7.7/.9a7.20a4.10a7.7/.9a7.19a4.11a7.7/.9a7.18a4.12a7.7/.9a7.17a3.14a7.7/.9a7.16a3.15a7.7/.9a7.15a3.16a7.7/.9a7.14a2.18a7.7/.9a7.13a2.19a7.7/.9a7.12a2.19a8.7/.9a8.10a1.21a7.8/.10a7.9a1.22a7.8/.10a7.31a8.8/.10a8.30a7.9/.11a8.28a8.9/.11a9.26a8.10/.11a9.25a9.10/.11a9.24a9.11/.11a8.24a10.11/.11a6.24a11.12/.11a5.10a1.12a12.13/.10a5.9a7.4a15.14/.10a4.7a28.15/.9a4.6a29.16/.9a3.7a28.17/.8a3.10a24.19/.7a3.13a20.21/.6a3.16a16.23/.5a2.22a7.28/.4a2.58/.3a2.59/.2a2.60/.1a2.61/.1a1.62/.64/.64'),
      },
      moonshot: {
        label: "Moonshot Kimi", background: '#FFFFFF',
        palette: { 'a': '#111827', 'b': '#1783FF', },
        rows: expandVendorRows('.55b6.3/.54b8.2/.54b9.1/.53b10.1/.53b11/.53b11/.53b10.1/.53b10.1/.53b9.2/.8a8.22a11.4b8.3/.8a8.21a12.5b5.5/.8a8.20a12.16/.8a8.19a12.17/.8a8.18a12.18/.8a8.17a12.19/.8a8.16a12.20/.8a8.15a12.21/.8a8.14a12.22/.8a8.13a12.23/.8a8.12a12.24/.8a8.11a12.25/.8a8.10a12.26/.8a8.9a12.27/.8a8.8a12.28/.8a8.6a13.29/.8a8.5a13.30/.8a8.4a13.31/.8a8.3a13.32/.8a8.2a13.33/.8a8.1a13.34/.8a22.34/.8a23.33/.8a24.32/.8a26.30/.8a27.29/.8a28.28/.8a30.26/.8a31.25/.8a14.3a16.23/.8a13.5a16.22/.8a12.8a15.21/.8a11.10a16.19/.8a10.12a17.17/.8a9.15a18.14/.8a8.17a18.13/.8a8.18a17.13/.8a8.20a15.13/.8a8.21a14.13/.8a8.22a13.13/.8a8.24a11.13/.8a8.25a10.13/.8a8.27a8.13/.8a8.29a6.13/.8a8.33a1.14/.64/.64/.64/.64/.64/.64/.64/.64/.64/.64'),
      },
      qwen: {
        label: "Alibaba Qwen", background: '#FFFFFF',
        palette: { 'a': '#082DFF', },
        rows: expandVendorRows('.24a9.31/.23a11.30/.23a12.29/.22a13.29/.21a15.28/.21a16.27/.20a17.27/.20a34.10/.19a37.8/.19a37.8/.18a39.7/.17a40.7/.17a41.6/.16a43.5/.16a43.5/.16a43.5/.16a43.5/.4a9.4a41.6/.3a11.3a40.7/.2a12.4a39.7/.1a14.3a38.8/.1a14.4a37.8/a16.5a33.10/a17.47/a17.47/a18.46/a18.29a7.10/.1a18.26a11.8/.1a18.26a11.8/.2a18.24a13.7/.3a18.22a15.6/.3a18.22a15.6/.4a18.20a17.5/.4a18.20a17.5/.5a18.18a19.4/.5a18.18a19.4/.6a18.16a21.3/.7a18.14a23.2/.7a18.14a23.2/.8a18.12a25.1/.7a19.12a25.1/.7a20.10a26.1/.6a22.8a27.1/.5a23.8a27.1/.5a24.6a27.2/.4a25.6a26.3/.4a25.5a27.3/.4a26.4a26.4/.4a25.4a26.5/.5a24.3a18.14/.5a23.4a18.14/.6a22.3a18.15/.7a20.4a18.15/.7a19.4a18.16/.9a16.5a18.16/.29a18.17/.29a17.18/.29a17.18/.30a15.19/.30a15.19/.31a13.20/.31a13.20/.32a11.21/.33a9.22'),
      },
      zhipu: {
        label: "Zhipu GLM", background: '#FFFFFF',
        palette: { 'a': '#3859FF', },
        rows: expandVendorRows('.31a2.31/.64/.64/.64/.64/.64/.17a3.11a2.11a3.17/.16a4.10a4.10a4.16/.16a4.9a6.9a4.16/.18a1.10a6.10a2.17/.29a6.29/.30a4.30/.31a2.31/.64/.22a5.10a5.22/.5a1.15a7.8a7.15a1.5/.4a2.14a9.6a9.14a2.4/.20a9.6a9.20/.11a4.5a9.6a9.5a4.11/.10a6.4a9.6a9.4a6.10/.10a6.4a9.6a9.4a6.10/.10a6.5a8.7a7.5a6.10/.10a5.7a7.8a5.7a5.10/.12a2.10a5.21a3.11/.26a3.35/.27a7.30/.27a9.28/.15a4.8a10.8a4.15/.14a6.6a12.6a6.14/.13a8.5a12.5a8.13/.3a3.6a9.5a13.4a9.6a3.3/.2a4.6a10.3a14.3a10.6a4.2/.2a4.6a10.3a14.3a10.6a4.2/.3a3.6a9.5a13.4a9.6a3.3/.13a8.5a12.5a8.13/.14a6.6a12.6a6.14/.15a3.9a10.8a4.15/.27a9.28/.27a7.30/.26a3.35/.11a3.11a4.21a3.11/.10a5.7a6.9a5.7a5.10/.10a6.5a7.8a7.5a6.10/.10a6.4a9.6a9.4a6.10/.10a6.4a10.4a10.4a6.10/.11a4.5a24.5a4.11/.20a10.4a10.20/.4a2.14a9.6a9.14a2.4/.5a1.15a7.8a7.15a1.5/.22a5.10a5.22/.64/.31a2.31/.30a4.30/.29a6.29/.17a2.10a6.10a2.17/.16a4.9a6.9a4.16/.16a4.10a4.10a4.16/.17a3.11a2.11a3.17/.64/.64/.64/.64/.64/.31a2.31'),
      },
      minimax: {
        label: "MiniMax", background: '#FFFFFF',
        palette: { 'a': '#E72472', 'b': '#FD5D3E', 'c': '#EE3661', 'd': '#F34455', 'e': '#FA5546', 'f': '#F74C4E', },
        rows: expandVendorRows('.64/.64/.64/.64/.64/.26c5.10d2f3.18/.24c8.8d3f4.17/.23c10.6d4f5.16/.23c11.4d5f6.15/.23c4.2c5.4d4.2f5.15/.22c5.3c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.22c4.4c4.4d4.3f4.15/.10a6.6c4.4c4.4d4.3f4.6e3b4.2/.9a8.5c4.4c4.4d4.3f4.5e4b5.1/.8a10.4c4.4c4.4d4.3f4.4e5b6/.8a11.3c4.4c4.4d4.3f4.4e5b6/.7a5.3a4.3c4.4c4.4d4.3f4.4e4.3b4/.7a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/.7a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/.7a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/.7a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/.7a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a3.4a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a4.3a4.4a4.3c4.4c4.4d4.3f4.4e4.3b4/a11.4a4.3c4.4c4.4d4.3f4.4e4.3b4/.1a9.5a4.3c4.4c4.4d4.3f4.4e4.3b4/.1a9.5a4.3c4.4c4.4d4.3f4.4e4.3b4/.3a5.7a4.3c4.4c4.4d4.3f4.4e4.3b4/.15a4.3c4.4c4.4d4.3f4.4e4.3b4/.15a4.3c4.4c4.4d4.3f4.4e4.3b4/.15a4.3c4.4c4.4d4.3f4.4e4.3b4/.15a4.3c4.6c1.5d4.3f4.4e4.4b2.1/.15a4.3c4.12d4.3f4.4e4.7/.15a4.3c4.12d4.3f5.2e5.7/.15a4.3c4.5c2.5d4.4f5e5.8/.15a4.3c4.4c4.4d4.4f5e5.8/.15a4.3c4.4c4.4d4.5f4e4.9/.15a4.3c4.4c4.4d4.7f2e2.11/.15a5c6.4c4.4d4.22/.16a4c5.5c4.4d4.22/.17a3c5.5c4.4d4.22/.18a2c3.7c4.3d5.22/.30c4d1.2d4.23/.31c3d7.23/.31c3d7.23/.32c2d6.24/.34d4.26/.64/.64/.64/.64/.64'),
      },
      doubao: {
        label: "ByteDance Doubao", background: '#FFFFFF',
        palette: { 'a': '#A569FF', 'b': '#6451FE', 'c': '#2D9DD7', 'd': '#1E37FC', 'e': '#2E57F2', 'f': '#37E1BE', },
        rows: expandVendorRows('.19a12.33/.17a16.31/.15a20.29/.13a24.27/.12a26.26/.11a27b1.25/.10a28b1d1.24/.9a29b1d2.23/.8a31d3.22/.8a31d4.21/.7a32e1d4.20/.6a33b1d5.19/.6a33b1d6.18/.6a33b1d7.17/.5a35d8.16/.5a35d9.15/.4a36d10.14/.4a36e1d10.13/.4a36b1d11.12/.4a36b1d12.11/.4a27.9f2c2e1d9.10/.4a23.13f7c1e1d6.9/.4a20.16f10c1e1d4.8/.4a18.18f12c1e1d3.7/.4a16b1.19f15e1d2.6/.4a15d1.20f17e1d1.5/.4a13b1d1.21f18c2.4/.4a12b1d2.21f21.3/.4a11b1d2.22f21.3/.4a10b1d3.22f21.3/.4a9b1d3.23f21.3/.4a8b1d4.23f21.3/.4a7b1d4.24f21.3/.4a7d5.24f21.3/.4a6e1d5.24f21.3/.4a5b1d5.25f20.4/.4a5d6.25f20.4/.4a4e1d6.25f20.4/.4a3b1d7.25f19.5/.4a3d8.24f20.5/.4a2b1d8.24f19.6/.4a2d9.24f19.6/.4a1b1d8.25f18.7/.4a1d9.25f17.8/.4b1d9.24f17.9/.4e1d10.23f17.9/.4d11.23f16.10/.4d11.22f16.11/.4d11.22f15.12/.4d11.22f14.13/.4d12.20f13.15/.4d12.20f12.16/.4d13.18f12.17/.4d14.17f11.18/.5d14.14d1c1f9.20/.5d16.9d4f9.21/.6d27c1f7.23/.6d26e1f6.25/.7d24e1f5.27/.8d23f4.29/.9d21c1f2.31/.11d18c1f1.33/.12d16.36/.15d11.38'),
      },
      baidu: {
        label: "Baidu Ernie", background: '#FFFFFF',
        palette: { 'a': '#2932E1', },
        rows: expandVendorRows('.64/.64/.24a2.38/.22a6.36/.21a8.11a4.20/.20a10.8a8.18/.20a11.6a10.17/.19a12.6a10.17/.19a12.5a12.16/.19a13.3a13.16/.19a13.3a14.15/.19a13.3a14.15/.19a13.3a14.15/.19a13.2a15.15/.19a12.3a14.16/.19a12.4a13.16/.9a5.5a12.4a13.16/.8a8.4a10.5a12.17/.7a10.4a9.5a11.18/.7a11.3a8.7a10.18/.6a12.5a4.10a7.5a5.10/.6a13.20a4.5a8.8/.5a14.28a10.7/.5a14.27a12.6/.5a14.27a12.6/.5a14.26a13.6/.5a14.11a4.11a14.5/.5a14.8a9.9a14.5/.6a13.7a12.7a14.5/.6a12.7a14.6a14.5/.6a12.6a15.6a14.5/.7a10.6a17.5a14.5/.8a8.6a19.4a14.5/.9a6.7a20.3a13.6/.21a21.4a12.6/.20a23.3a11.7/.19a8.3a14.3a9.8/.18a9.3a15.4a6.9/.17a10.3a16.18/.16a11.3a17.17/.14a13.3a18.16/.13a13.4a19.15/.12a7.11a2.4a6.3a5.14/.11a7.12a2.4a6.3a7.12/.11a6.5a4.4a2.4a6.3a8.11/.10a7.4a6.3a2.4a6.3a8.11/.9a7.4a7.3a2.4a6.3a9.10/.9a7.4a7.3a2.4a6.3a9.10/.9a7.3a8.3a2.4a6.3a10.9/.9a7.3a8.3a2.4a6.3a10.9/.9a7.4a7.3a2.4a6.3a10.9/.9a8.3a7.3a2.4a6.3a10.9/.9a8.4a5.4a2.5a4.4a10.9/.9a9.12a3.12a10.9/.9a10.11a3.12a9.10/.10a11.9a5.10a9.10/.10a44.10/.11a42.11/.12a41.11/.13a39.12/.15a11.11a13.14/.42a5.17/.64/.64'),
      },
      tencent: {
        label: "Tencent Hunyuan", background: '#FFFFFF',
        palette: { 'a': '#E9EBEE', 'b': '#0055E9', 'c': '#01BAFF', 'd': '#A8DFF5', 'e': '#61B3F3', 'f': '#1474ED', },
        rows: expandVendorRows('.25d13c1.25/.21d18e1c1f1b1.21/.19d22e1c1f1b1.19/.17d24a1e1c1f1b2.17/.15d27a1d1c2f1b2.15/.14d29a1e1c2f1b2.14/.12d31a2e1c3b3.12/.11d33a2c4b3.11/.10d34a2d1c4b3.10/.9d35a3c5b3.9/.8d36a3e1c4f1b3.8/.7d37a3d1c5b4.7/.6d2e1f3e1d31a4c6b4.6/.6e1b7e1d29a4e1c5b4.6/.5e1b9e1d28a4e1c6b4.5/.4e1b11d28a4e1c6b5.4/.4f1b11e1d27a4e1c6f1b4.4/.3f1b12f1d26a5e1c7b5.3/.3b14d26a5e1c7b5.3/.2b15d25a6c8b6.2/.2b14f1d25a6c8f1b5.2/.1f1b14e1d24a6d1c8f1b6.1/.1b14f1d23a8e1c8f1b6.1/.1b14d22a9d1c9f1b6.1/.1b13e1d20a11e1c9f1b6.1/f1b13d19a12d1c10b8/b13e1d17a14c11b8/b12f1d17a14c12b8/b12e1d17a13c12f1b8/b11f1d17a12d1c13b9/b11e1d16a12e1c14b9/b11d17a9d1e1c15f1b9/b10f1d17a2d5e1c18b10/b10e1d15e2c25f1b10/b10d14e1f1b1c26b11/b9f1d13f1b3c25f1b11/b9f1d12f1b4c24f1b12/b9e1d11f1b5f1c23b13/b9e1d10f1b7c22b14/.1b8e1d9e1b8c21f1b13.1/.1b8e1d9b9f1c19f1b14.1/.1b8e1d8e1b10c18f1b15.1/.1b8e1d8b12c16f1b16.1/.2b7e1d7e1b13c14f1b16.2/.2b7f1d7e1b14f1c11b18.2/.3b6f1d7f1b16f1c6f1b19.3/.3b7d7f1b43.3/.4b6e1d6f1b42.4/.4b6f1d6b43.4/.5b6e1d5b42.5/.5f1b5f1d5f1b40.6/.6b6e1d4f1b40.6/.7b5f1d4e1b39.7/.8b5f1d3e1b38.8/.9b5e1d3b37.9/.10b5e1d2f1b35.10/.11b4f1d2e1b34.11/.12b4f1d2f1b32.12/.13f1b3f1d1e1b30.14/.15b3f1d1f1b28.15/.17b3e1f1b25.17/.19b2e1b23.19/.21b1f1b20.21/.25b14.25'),
      },
      mistral: {
        label: "Mistral AI", background: '#FFFFFF',
        palette: { 'a': '#FFD700', 'b': '#FFAF00', 'c': '#FF8205', 'd': '#FA500F', 'e': '#F13409', 'f': '#E10500', },
        rows: expandVendorRows('.64/.64/.64/.64/.64/.64/.64/.64/.64/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9a10.26a10.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9b19.8b19.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9c46.9/.9d1c44d1.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/.9d10.8d10.8d10.9/f9e9f9e1d8e1f9e9f9/f28.8f28/f28.8f28/f28.8f28/f28.8f28/f28.8f28/f28.8f28/f28.8f28/f28.8f28/f28.8f28/.64/.64/.64/.64/.64/.64/.64/.64/.64'),
      },
      meta: {
        label: "Meta Llama", background: '#FFFFFF',
        palette: { 'a': '#0278F0', 'b': '#0065E0', 'c': '#0768E0', 'd': '#0370E9', 'e': '#007FF8', 'f': '#0082FB', },
        rows: expandVendorRows('.64/.64/.64/.64/.64/.64/.64/.64/.64/.64/.16b4.24f4.16/.13b11.17f10.13/.11b15.13f14.11/.10b17.11f16.10/.9b19.9f18.9/.8b22.6f20.8/.7b24.4f10.1f11.7/.6b25.3f8.7f9.6/.5b11.5b10c1.1e2f6.10f8.5/.5b9.9b6c4e4f3.12f7.5/.4b9.11b4c5a1e4f1.13f8.4/.4b8.13b2c7a1e3.15f7.4/.3b9.14c9e2.17f7.3/.3b8.16c8d1e1.17f7.3/.2b9.16c10.18f7.2/.2b8.18c9.18f7.2/.2d1b7.18f1d1c8.18f7.1/.1d5b3.18f2e1c9.17f7.1/.1d7b1.18f3a1c8.17f7.1/.1d8.17f5d1c8.16f7.1/.1d7.17f6e1c8.17f7/d8.17f7c9.16f7/d8.16f7.2c9.15f7/a8.15f8.2c9.15f7/a8.15f7.4c9.14f7/a7.15f8.5c8.14f7/a7.15f7.6c9.14f6/e7.14f8.7c9.13f6/e7.13f8.8c9.13f6/e7.13f7.10c9.12f6/e7.12f8.10c7d3.11f6/e7.11f8.12c5d4.10e3f4/e8.9f9.13c3d6.9e5f2/e6f2.9f8.14c1d9.8e7/e4f5.7f8.16d10.6e8/.1e1f8.4f10.17d9a1.4e8.1/.1f22.18d8a7e7.1/.2f20.20d7a7e7.1/.2f19.22d5a9e5.2/.3f17.24d3a11e3.3/.4f15.26d2a11e3.3/.5f13.28a13.5/.6f11.31a10.6/.10f4.37a4.9/.64/.64/.64/.64/.64/.64/.64/.64/.64/.64'),
      },
    }

    /** Choose a vendor from the model id first, then the route/provider id. */
    function vendorOf(usage) {
      const routes = Array.isArray(usage?.routes) ? usage.routes : []
      const last = routes.length > 0 ? routes[routes.length - 1] : null
      const model = typeof last?.model === 'string' ? last.model.toLowerCase() : ''
      const provider = typeof last?.provider === 'string' ? last.provider.toLowerCase() : ''
      const rules = [
        ['deepseek', /deepseek|deep-?seek/],
        ['openai', /openai|chatgpt|(^|[^a-z])gpt([^a-z]|$)|(^|[^a-z])o[1345]([^a-z]|$)/],
        ['anthropic', /anthropic|claude/],
        ['google', /gemini|gemma|google/],
        ['xai', /(^|[^a-z])xai([^a-z]|$)|(^|[^a-z])grok([^a-z]|$)/],
        ['moonshot', /moonshot|kimi|(^|[^a-z])k[12]([^a-z]|$)/],
        ['qwen', /qwen|qwq|tongyi|alibaba|dashscope/],
        ['zhipu', /zhipu|glm|chatglm/],
        ['minimax', /minimax|abab/],
        ['doubao', /doubao|bytedance|volcengine|(^|[^a-z])seed([^a-z]|$)/],
        ['baidu', /baidu|ernie|wenxin/],
        ['tencent', /tencent|hunyuan/],
        ['mistral', /mistral|mixtral|codestral/],
        ['meta', /meta-?llama|(^|[^a-z])llama([^a-z]|$)/],
      ]
      for (const source of [model, provider]) {
        if (source.length === 0) continue
        for (const [vendor, pattern] of rules) if (pattern.test(source)) return vendor
      }
      return null
    }

    /** Build one SVG path per palette colour, merging horizontal pixel runs. */
    function vendorIcon(usage) {
      const vendor = vendorOf(usage)
      const icon = vendor === null ? null : VENDOR_ICONS[vendor]
      if (icon === null || icon === undefined) {
        return {
          vendor: null,
          label: '默认图标',
          size: 11,
          background: 'var(--dsw-alias-interactive-bg-hover, #EEF2F7)',
          paths: [{ color: 'var(--dsw-alias-state-business-primary, #4176E6)', d: 'M5 0h2v1h-2zM3 2h2v1h-2zM1 3h2v2h-2zM3 5h2v3h-2zM5 8h2v1h-2zM8 1h2v2h-2zM8 4h2v3h-2zM7 8h2v2h-2z' }],
        }
      }
      const paths = Object.entries(icon.palette).map(([key, color]) => {
        let d = ''
        icon.rows.forEach((row, y) => {
          let x = 0
          while (x < row.length) {
            if (row[x] !== key) { x += 1; continue }
            const start = x
            while (x < row.length && row[x] === key) x += 1
            d += 'M' + start + ' ' + y + 'h' + (x - start) + 'v1h-' + (x - start) + 'z'
          }
        })
        return { color, d }
      })
      return { vendor, label: icon.label, size: icon.rows.length, background: icon.background, paths }
    }

    /** Fallback only; an explicit saved or locale-derived currency wins. */
    const COST_CURRENCY = 'USD'

    /**
     * Runtime price index generated from pricing.json. pricing.json is the
     * editable source of truth (official first-party rates, all published
     * tiers, native currencies); run `npm run pricing` after changing it.
     * The panel prices one primary tier per model: peak/off-peak when both
     * are published, otherwise the standard tier (or the first tier).
     */
    // <dsh-pricing:start>
    // Generated from pricing.json by scripts/sync-pricing.mjs. Edit pricing.json, then run `npm run pricing`.
    const PRICE_TABLES = {
      "CNY": {
        "label": "人民币",
        "updatedAt": "2026-12-31",
        "source": "各厂商官方定价页（逐模型 source 字段）",
        "models": {
          "glm-4.7-flash": {
            "name": "智谱 GLM-4.7-Flash",
            "peak": {
              "input": 0,
              "cacheRead": 0,
              "cacheWrite": 0,
              "output": 0
            },
            "offpeak": {
              "input": 0,
              "cacheRead": 0,
              "cacheWrite": 0,
              "output": 0
            }
          },
          "glm-5": {
            "name": "智谱 GLM-5",
            "peak": {
              "input": 4,
              "cacheRead": 1,
              "cacheWrite": 0,
              "output": 18
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 1,
              "cacheWrite": 0,
              "output": 18
            }
          },
          "doubao-seed-2-0-code": {
            "name": "Doubao-Seed-2.0-Code (preview-260215)",
            "peak": {
              "input": 3.2,
              "cacheRead": 0.64,
              "cacheWrite": 3.2,
              "output": 16
            },
            "offpeak": {
              "input": 3.2,
              "cacheRead": 0.64,
              "cacheWrite": 3.2,
              "output": 16
            },
            "aliases": [
              "doubao-seed-2-0-code-preview-260215"
            ]
          },
          "doubao-seed-2-0-lite": {
            "name": "Doubao-Seed-2.0-lite",
            "peak": {
              "input": 0.6,
              "cacheRead": 0.12,
              "cacheWrite": 0.6,
              "output": 3.6
            },
            "offpeak": {
              "input": 0.6,
              "cacheRead": 0.12,
              "cacheWrite": 0.6,
              "output": 3.6
            },
            "aliases": [
              "doubao-seed-2-0-lite-260428",
              "doubao-seed-2-0-lite-260215"
            ]
          },
          "doubao-seed-2-0-mini": {
            "name": "Doubao-Seed-2.0-mini",
            "peak": {
              "input": 0.2,
              "cacheRead": 0.04,
              "cacheWrite": 0.2,
              "output": 2
            },
            "offpeak": {
              "input": 0.2,
              "cacheRead": 0.04,
              "cacheWrite": 0.2,
              "output": 2
            },
            "aliases": [
              "doubao-seed-2-0-mini-260428",
              "doubao-seed-2-0-mini-260215"
            ]
          },
          "doubao-seed-2-0-pro": {
            "name": "Doubao-Seed-2.0-pro",
            "peak": {
              "input": 3.2,
              "cacheRead": 0.64,
              "cacheWrite": 3.2,
              "output": 16
            },
            "offpeak": {
              "input": 3.2,
              "cacheRead": 0.64,
              "cacheWrite": 3.2,
              "output": 16
            },
            "aliases": [
              "doubao-seed-2-0-pro-260215"
            ]
          },
          "qwen3.5-plus": {
            "name": "通义千问 Qwen3.5-Plus",
            "peak": {
              "input": 0.8,
              "cacheRead": 0.08,
              "cacheWrite": 1,
              "output": 4.8
            },
            "offpeak": {
              "input": 0.8,
              "cacheRead": 0.08,
              "cacheWrite": 1,
              "output": 4.8
            },
            "aliases": [
              "qwen3.5-plus-2026-02-15",
              "qwen3.5-plus-2026-04-20"
            ]
          },
          "qwen3.5-122b-a10b": {
            "name": "通义千问 Qwen3.5-122B-A10B",
            "peak": {
              "input": 0.8,
              "cacheRead": 0.8,
              "cacheWrite": 0,
              "output": 6.4
            },
            "offpeak": {
              "input": 0.8,
              "cacheRead": 0.8,
              "cacheWrite": 0,
              "output": 6.4
            }
          },
          "qwen3.5-27b": {
            "name": "通义千问 Qwen3.5-27B",
            "peak": {
              "input": 0.6,
              "cacheRead": 0.6,
              "cacheWrite": 0,
              "output": 4.8
            },
            "offpeak": {
              "input": 0.6,
              "cacheRead": 0.6,
              "cacheWrite": 0,
              "output": 4.8
            }
          },
          "qwen3.5-35b-a3b": {
            "name": "通义千问 Qwen3.5-35B-A3B",
            "peak": {
              "input": 0.4,
              "cacheRead": 0.4,
              "cacheWrite": 0,
              "output": 3.2
            },
            "offpeak": {
              "input": 0.4,
              "cacheRead": 0.4,
              "cacheWrite": 0,
              "output": 3.2
            }
          },
          "qwen3.5-397b-a17b": {
            "name": "通义千问 Qwen3.5-397B-A17B",
            "peak": {
              "input": 1.2,
              "cacheRead": 1.2,
              "cacheWrite": 0,
              "output": 7.2
            },
            "offpeak": {
              "input": 1.2,
              "cacheRead": 1.2,
              "cacheWrite": 0,
              "output": 7.2
            }
          },
          "qwen3.5-flash": {
            "name": "通义千问 Qwen3.5-Flash",
            "peak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0.25,
              "output": 2
            },
            "offpeak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0.25,
              "output": 2
            },
            "aliases": [
              "qwen3.5-flash-2026-02-23"
            ]
          },
          "glm-5-turbo": {
            "name": "智谱 GLM-5-Turbo",
            "peak": {
              "input": 5,
              "cacheRead": 1.2,
              "cacheWrite": 0,
              "output": 22
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 1.2,
              "cacheWrite": 0,
              "output": 22
            }
          },
          "minimax-m2.7": {
            "name": "MiniMax-M2.7",
            "peak": {
              "input": 2.1,
              "cacheRead": 0.42,
              "cacheWrite": 2.625,
              "output": 8.4
            },
            "offpeak": {
              "input": 2.1,
              "cacheRead": 0.42,
              "cacheWrite": 2.625,
              "output": 8.4
            }
          },
          "minimax-m2.7-highspeed": {
            "name": "MiniMax-M2.7-highspeed",
            "peak": {
              "input": 4.2,
              "cacheRead": 0.42,
              "cacheWrite": 2.625,
              "output": 16.8
            },
            "offpeak": {
              "input": 4.2,
              "cacheRead": 0.42,
              "cacheWrite": 2.625,
              "output": 16.8
            }
          },
          "qwen3.6-plus": {
            "name": "通义千问 Qwen3.6-Plus",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 12
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 12
            },
            "aliases": [
              "qwen3.6-plus-2026-04-02"
            ]
          },
          "glm-5.1": {
            "name": "智谱 GLM-5.1",
            "peak": {
              "input": 6,
              "cacheRead": 1.3,
              "cacheWrite": 0,
              "output": 24
            },
            "offpeak": {
              "input": 6,
              "cacheRead": 1.3,
              "cacheWrite": 0,
              "output": 24
            }
          },
          "qwen3.6-35b-a3b": {
            "name": "通义千问 Qwen3.6-35B-A3B",
            "peak": {
              "input": 1.8,
              "cacheRead": 1.8,
              "cacheWrite": 0,
              "output": 10.8
            },
            "offpeak": {
              "input": 1.8,
              "cacheRead": 1.8,
              "cacheWrite": 0,
              "output": 10.8
            }
          },
          "qwen3.6-flash": {
            "name": "通义千问 Qwen3.6-Flash",
            "peak": {
              "input": 1.2,
              "cacheRead": 0.12,
              "cacheWrite": 1.5,
              "output": 7.2
            },
            "offpeak": {
              "input": 1.2,
              "cacheRead": 0.12,
              "cacheWrite": 1.5,
              "output": 7.2
            },
            "aliases": [
              "qwen3.6-flash-2026-04-16"
            ]
          },
          "kimi-k2.6": {
            "name": "Kimi K2.6",
            "peak": {
              "input": 6.5,
              "cacheRead": 1.1,
              "cacheWrite": 0,
              "output": 27
            },
            "offpeak": {
              "input": 6.5,
              "cacheRead": 1.1,
              "cacheWrite": 0,
              "output": 27
            }
          },
          "qwen3.6-27b": {
            "name": "通义千问 Qwen3.6-27B",
            "peak": {
              "input": 3,
              "cacheRead": 3,
              "cacheWrite": 0,
              "output": 18
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 3,
              "cacheWrite": 0,
              "output": 18
            }
          },
          "deepseek-v4-pro": {
            "name": "DeepSeek V4 Pro",
            "peak": {
              "input": 9,
              "cacheRead": 0.3,
              "cacheWrite": 9,
              "output": 27
            },
            "offpeak": {
              "input": 4.5,
              "cacheRead": 0.15,
              "cacheWrite": 4.5,
              "output": 13.5
            },
            "schedule": {
              "days": "workdays",
              "windows": [
                [
                  540,
                  720
                ],
                [
                  840,
                  1080
                ]
              ],
              "holidays": "china"
            }
          },
          "ernie-5.1": {
            "name": "ERNIE 5.1",
            "peak": {
              "input": 4,
              "cacheRead": 4,
              "cacheWrite": 0,
              "output": 18
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 4,
              "cacheWrite": 0,
              "output": 18
            }
          },
          "qwen3.7-max": {
            "name": "通义千问 Qwen3.7-Max",
            "peak": {
              "input": 12,
              "cacheRead": 2.4,
              "cacheWrite": 15,
              "output": 36
            },
            "offpeak": {
              "input": 12,
              "cacheRead": 2.4,
              "cacheWrite": 15,
              "output": 36
            },
            "aliases": [
              "qwen3.7-max-2026-05-20",
              "qwen3.7-max-2026-06-08",
              "qwen3.7-max-preview"
            ]
          },
          "qwen3.7-plus": {
            "name": "通义千问 Qwen3.7-Plus",
            "peak": {
              "input": 2,
              "cacheRead": 0.4,
              "cacheWrite": 2.5,
              "output": 8
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.4,
              "cacheWrite": 2.5,
              "output": 8
            },
            "aliases": [
              "qwen3.7-plus-2026-05-26"
            ]
          },
          "minimax-m3": {
            "name": "MiniMax-M3",
            "peak": {
              "input": 2.1,
              "cacheRead": 0.42,
              "cacheWrite": 0,
              "output": 8.4
            },
            "offpeak": {
              "input": 2.1,
              "cacheRead": 0.42,
              "cacheWrite": 0,
              "output": 8.4
            }
          },
          "glm-5.2": {
            "name": "智谱 GLM-5.2",
            "peak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            }
          },
          "doubao-seed-2-1-pro": {
            "name": "Doubao-Seed-2.1-pro",
            "peak": {
              "input": 6,
              "cacheRead": 1.2,
              "cacheWrite": 6,
              "output": 30
            },
            "offpeak": {
              "input": 6,
              "cacheRead": 1.2,
              "cacheWrite": 6,
              "output": 30
            },
            "aliases": [
              "doubao-seed-2-1-pro-260915",
              "doubao-seed-2-1-pro-260628"
            ]
          },
          "doubao-seed-2-1-turbo": {
            "name": "Doubao-Seed-2.1-turbo",
            "peak": {
              "input": 3,
              "cacheRead": 0.6,
              "cacheWrite": 3,
              "output": 15
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.6,
              "cacheWrite": 3,
              "output": 15
            },
            "aliases": [
              "doubao-seed-2-1-turbo-260628"
            ]
          },
          "doubao-seed-evolving": {
            "name": "Doubao-Seed-Evolving",
            "peak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 3,
              "output": 15
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 3,
              "output": 15
            }
          },
          "hy3": {
            "name": "Hy3",
            "peak": {
              "input": 1,
              "cacheRead": 0.25,
              "cacheWrite": 0,
              "output": 4
            },
            "offpeak": {
              "input": 1,
              "cacheRead": 0.25,
              "cacheWrite": 0,
              "output": 4
            }
          },
          "kimi-k3": {
            "name": "Kimi K3",
            "peak": {
              "input": 20,
              "cacheRead": 2,
              "cacheWrite": 20,
              "output": 100
            },
            "offpeak": {
              "input": 20,
              "cacheRead": 2,
              "cacheWrite": 20,
              "output": 100
            }
          },
          "qwen3.7-flash": {
            "name": "通义千问 Qwen3.7-Flash",
            "peak": {
              "input": 0.2,
              "cacheRead": 0.04,
              "cacheWrite": 0.25,
              "output": 0.8
            },
            "offpeak": {
              "input": 0.2,
              "cacheRead": 0.04,
              "cacheWrite": 0.25,
              "output": 0.8
            },
            "aliases": [
              "qwen3.7-flash-2026-07-15"
            ]
          },
          "qwen3.8-max": {
            "name": "通义千问 Qwen3.8-Max",
            "peak": {
              "input": 12,
              "cacheRead": 1.5,
              "cacheWrite": 15,
              "output": 36
            },
            "offpeak": {
              "input": 12,
              "cacheRead": 1.5,
              "cacheWrite": 15,
              "output": 36
            },
            "aliases": [
              "qwen3.8-max-0902",
              "qwen3.8-max-2026-09-02"
            ]
          },
          "qwen3.8-2.4t-a95b": {
            "name": "通义千问 Qwen3.8-2.4T-A95B",
            "peak": {
              "input": 12,
              "cacheRead": 1.5,
              "cacheWrite": 15,
              "output": 36
            },
            "offpeak": {
              "input": 12,
              "cacheRead": 1.5,
              "cacheWrite": 15,
              "output": 36
            }
          },
          "qwen3.8-27b": {
            "name": "通义千问 Qwen3.8-27B",
            "peak": {
              "input": 3,
              "cacheRead": 0.6,
              "cacheWrite": 3.75,
              "output": 12
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.6,
              "cacheWrite": 3.75,
              "output": 12
            }
          },
          "glm-5.3": {
            "name": "智谱 GLM-5.3",
            "peak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            }
          },
          "qwen3.8-flash": {
            "name": "通义千问 Qwen3.8-Flash",
            "peak": {
              "input": 0.8,
              "cacheRead": 0.1,
              "cacheWrite": 1.25,
              "output": 2.7
            },
            "offpeak": {
              "input": 0.8,
              "cacheRead": 0.1,
              "cacheWrite": 1.25,
              "output": 2.7
            }
          },
          "glm-5.3-flash": {
            "name": "智谱 GLM-5.3-Flash",
            "peak": {
              "input": 0.8,
              "cacheRead": 0.23,
              "cacheWrite": 0,
              "output": 2.8
            },
            "offpeak": {
              "input": 0.8,
              "cacheRead": 0.23,
              "cacheWrite": 0,
              "output": 2.8
            }
          },
          "deepseek-flash": {
            "name": "DeepSeek V4.1 Flash",
            "peak": {
              "input": 2,
              "cacheRead": 0.04,
              "cacheWrite": 2,
              "output": 8
            },
            "offpeak": {
              "input": 1,
              "cacheRead": 0.02,
              "cacheWrite": 1,
              "output": 4
            },
            "schedule": {
              "days": "workdays",
              "windows": [
                [
                  540,
                  720
                ],
                [
                  840,
                  1080
                ]
              ],
              "holidays": "china"
            },
            "aliases": [
              "deepseek-v4-flash",
              "deepseek-v4-flash-vision-exp",
              "deepseek-v4.1-flash"
            ]
          },
          "doubao-seed-2-1-lite": {
            "name": "Doubao-Seed-2.1-lite",
            "peak": {
              "input": 0.8,
              "cacheRead": 0.16,
              "cacheWrite": 0.8,
              "output": 2.7
            },
            "offpeak": {
              "input": 0.8,
              "cacheRead": 0.16,
              "cacheWrite": 0.8,
              "output": 2.7
            },
            "aliases": [
              "doubao-seed-2-1-lite-260915"
            ]
          },
          "minimax-m3.1-flash": {
            "name": "MiniMax-M3.1-Flash",
            "peak": {
              "input": 1,
              "cacheRead": 0.1,
              "cacheWrite": 0,
              "output": 4
            },
            "offpeak": {
              "input": 1,
              "cacheRead": 0.1,
              "cacheWrite": 0,
              "output": 4
            }
          },
          "kimi-k3.1-pro": {
            "name": "Kimi K3.1 Pro",
            "peak": {
              "input": 13,
              "cacheRead": 1.3,
              "cacheWrite": 13,
              "output": 68
            },
            "offpeak": {
              "input": 13,
              "cacheRead": 1.3,
              "cacheWrite": 13,
              "output": 68
            }
          },
          "kimi-k3.1-pro-highspeed": {
            "name": "Kimi K3.1 Pro Highspeed",
            "peak": {
              "input": 26,
              "cacheRead": 1.3,
              "cacheWrite": 26,
              "output": 136
            },
            "offpeak": {
              "input": 26,
              "cacheRead": 1.3,
              "cacheWrite": 26,
              "output": 136
            }
          },
          "hy4": {
            "name": "Hy4",
            "peak": {
              "input": 6,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 18
            },
            "offpeak": {
              "input": 6,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 18
            }
          },
          "ernie-5.5-flash-preview": {
            "name": "ERNIE 5.5 Flash Preview",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 8
            },
            "offpeak": {
              "input": 1,
              "cacheRead": 0.1,
              "cacheWrite": 0,
              "output": 4
            },
            "schedule": {
              "days": "daily",
              "windows": [
                [
                  480,
                  1320
                ]
              ],
              "holidays": "none"
            }
          },
          "ernie-light-dt-1.0": {
            "name": "ERNIE-Light-DT-1.0",
            "peak": {
              "input": 8,
              "cacheRead": 0.8,
              "cacheWrite": 0,
              "output": 28
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 0.8,
              "cacheWrite": 0,
              "output": 28
            },
            "aliases": [
              "ernie-light-dt"
            ]
          },
          "qwen4-max": {
            "name": "通义千问 Qwen4-Max",
            "peak": {
              "input": 10,
              "cacheRead": 2,
              "cacheWrite": 12.5,
              "output": 30
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 2,
              "cacheWrite": 12.5,
              "output": 30
            }
          },
          "glm-5.4": {
            "name": "智谱 GLM-5.4",
            "peak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 2,
              "cacheWrite": 0,
              "output": 28
            }
          },
          "hy-mt3-lite": {
            "name": "Hy-MT3-Lite",
            "peak": {
              "input": 0.3,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 1.2
            },
            "offpeak": {
              "input": 0.3,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 1.2
            },
            "aliases": [
              "hy-mt2-lite"
            ]
          },
          "hy-mt3-plus": {
            "name": "Hy-MT3-Plus",
            "peak": {
              "input": 0.5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 2
            },
            "offpeak": {
              "input": 0.5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 2
            },
            "aliases": [
              "hy-mt2-plus"
            ]
          },
          "hy-mt3-pro": {
            "name": "Hy-MT3-Pro",
            "peak": {
              "input": 0.5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 2
            },
            "offpeak": {
              "input": 0.5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 2
            },
            "aliases": [
              "hy-mt2-pro"
            ]
          },
          "minimax-m4": {
            "name": "MiniMax-M4",
            "peak": {
              "input": 5,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 20
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 20
            }
          },
          "qwen4-35b-a3b": {
            "name": "通义千问 Qwen4-35B-A3B",
            "peak": {
              "input": 0.4,
              "cacheRead": 0.02,
              "cacheWrite": 0.5,
              "output": 2.4
            },
            "offpeak": {
              "input": 0.4,
              "cacheRead": 0.02,
              "cacheWrite": 0.5,
              "output": 2.4
            }
          },
          "minimax-internal-model": {
            "name": "MiniMax-Internal-Model（MIM）",
            "peak": {
              "input": 5,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 20
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 20
            },
            "aliases": [
              "minimax-mim"
            ]
          },
          "doubao-seed-2-2-turbo": {
            "name": "Doubao-Seed-2.2-turbo",
            "peak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 3,
              "output": 15
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 3,
              "output": 15
            },
            "aliases": [
              "doubao-seed-2-2-turbo-261215"
            ]
          },
          "hy4-flash": {
            "name": "Hy4.1 flash",
            "peak": {
              "input": 0.5,
              "cacheRead": 0.02,
              "cacheWrite": 0,
              "output": 2
            },
            "offpeak": {
              "input": 0.5,
              "cacheRead": 0.02,
              "cacheWrite": 0,
              "output": 2
            }
          },
          "kimi-k3.2-flash": {
            "name": "Kimi K3.2 Flash",
            "peak": {
              "input": 2,
              "cacheRead": 0.04,
              "cacheWrite": 2,
              "output": 8
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.04,
              "cacheWrite": 2,
              "output": 8
            }
          },
          "kimi-k2.7-code": {
            "name": "Kimi K2.7 Code",
            "peak": {
              "input": 6.5,
              "cacheRead": 1.3,
              "cacheWrite": 0,
              "output": 27
            },
            "offpeak": {
              "input": 6.5,
              "cacheRead": 1.3,
              "cacheWrite": 0,
              "output": 27
            }
          },
          "kimi-k2.7-code-highspeed": {
            "name": "Kimi K2.7 Code Highspeed",
            "peak": {
              "input": 13,
              "cacheRead": 2.6,
              "cacheWrite": 0,
              "output": 54
            },
            "offpeak": {
              "input": 13,
              "cacheRead": 2.6,
              "cacheWrite": 0,
              "output": 54
            }
          },
          "minimax-m2.5": {
            "name": "MiniMax-M2.5",
            "peak": {
              "input": 2.1,
              "cacheRead": 0.21,
              "cacheWrite": 2.625,
              "output": 8.4
            },
            "offpeak": {
              "input": 2.1,
              "cacheRead": 0.21,
              "cacheWrite": 2.625,
              "output": 8.4
            }
          },
          "minimax-m2.5-highspeed": {
            "name": "MiniMax-M2.5-highspeed",
            "peak": {
              "input": 4.2,
              "cacheRead": 0.21,
              "cacheWrite": 2.625,
              "output": 16.8
            },
            "offpeak": {
              "input": 4.2,
              "cacheRead": 0.21,
              "cacheWrite": 2.625,
              "output": 16.8
            }
          },
          "minimax-m4-highspeed": {
            "name": "MiniMax-M4-Highspeed",
            "peak": {
              "input": 10,
              "cacheRead": 0.6,
              "cacheWrite": 0,
              "output": 40
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 0.6,
              "cacheWrite": 0,
              "output": 40
            }
          }
        }
      },
      "USD": {
        "label": "美元",
        "updatedAt": "2026-12-31",
        "source": "各厂商官方定价页（逐模型 source 字段）",
        "models": {
          "gpt-5.2-codex": {
            "name": "GPT-5.2-Codex",
            "peak": {
              "input": 1.75,
              "cacheRead": 0.175,
              "cacheWrite": 0,
              "output": 14
            },
            "offpeak": {
              "input": 1.75,
              "cacheRead": 0.175,
              "cacheWrite": 0,
              "output": 14
            }
          },
          "claude-opus-4-6": {
            "name": "Claude Opus 4.6",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            }
          },
          "claude-sonnet-4-6": {
            "name": "Claude Sonnet 4.6",
            "peak": {
              "input": 3,
              "cacheRead": 0.3,
              "cacheWrite": 3.75,
              "output": 15
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.3,
              "cacheWrite": 3.75,
              "output": 15
            }
          },
          "gemini-3.1-pro-preview": {
            "name": "Gemini 3.1 Pro Preview",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 12
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 12
            },
            "aliases": [
              "gemini-3.1-pro-preview-customtools"
            ]
          },
          "gpt-5.3-codex": {
            "name": "GPT-5.3-Codex",
            "peak": {
              "input": 1.75,
              "cacheRead": 0.175,
              "cacheWrite": 0,
              "output": 14
            },
            "offpeak": {
              "input": 1.75,
              "cacheRead": 0.175,
              "cacheWrite": 0,
              "output": 14
            }
          },
          "gpt-5.4": {
            "name": "GPT-5.4",
            "peak": {
              "input": 2.5,
              "cacheRead": 0.25,
              "cacheWrite": 0,
              "output": 15
            },
            "offpeak": {
              "input": 2.5,
              "cacheRead": 0.25,
              "cacheWrite": 0,
              "output": 15
            },
            "aliases": [
              "gpt-5.4-2026-03-05"
            ]
          },
          "gpt-5.4-pro": {
            "name": "GPT-5.4 Pro",
            "peak": {
              "input": 30,
              "cacheRead": 30,
              "cacheWrite": 0,
              "output": 180
            },
            "offpeak": {
              "input": 30,
              "cacheRead": 30,
              "cacheWrite": 0,
              "output": 180
            },
            "aliases": [
              "gpt-5.4-pro-2026-03-05"
            ]
          },
          "grok-4.20-multi-agent-0309": {
            "name": "Grok 4.20 Multi-Agent",
            "peak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "offpeak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "aliases": [
              "grok-4.20-multi-agent",
              "grok-4.20-multi-agent-latest",
              "grok-4.20-multi-agent-beta-latest",
              "grok-4.20-multi-agent-experimental-beta-0304",
              "grok-4.20-multi-agent-experimental-beta-latest",
              "grok-4.20-multi-agent-beta-0309"
            ]
          },
          "grok-4.20-0309-non-reasoning": {
            "name": "Grok 4.20 Non-Reasoning",
            "peak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "offpeak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "aliases": [
              "grok-4.20-non-reasoning",
              "grok-4.20-non-reasoning-latest",
              "grok-4.20-beta-non-reasoning",
              "grok-4.20-beta-latest-non-reasoning",
              "grok-4.20-experimental-beta-0304-non-reasoning",
              "grok-4.20-experimental-beta-non-reasoning-latest",
              "grok-4.20-beta-0309-non-reasoning",
              "grok-4.20-non-reasoning-gv2"
            ]
          },
          "grok-4.20-0309-reasoning": {
            "name": "Grok 4.20 Reasoning",
            "peak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "offpeak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "aliases": [
              "grok-4.20",
              "grok-4.20-reasoning",
              "grok-4.20-reasoning-latest",
              "grok-4.20-0309",
              "grok-4.20-beta",
              "grok-4.20-beta-0309",
              "grok-4.20-beta-latest",
              "grok-4.20-beta-latest-reasoning",
              "grok-4.20-beta-reasoning",
              "grok-4.20-experimental-beta-0304",
              "grok-4.20-experimental-beta-0304-reasoning",
              "grok-4.20-experimental-beta-latest",
              "grok-4.20-experimental-beta-reasoning-latest",
              "grok-4.20-reasoning-gv2"
            ]
          },
          "mistral-small-2603": {
            "name": "Mistral Small 4",
            "peak": {
              "input": 0.15,
              "cacheRead": 0.015,
              "cacheWrite": 0,
              "output": 0.6
            },
            "offpeak": {
              "input": 0.15,
              "cacheRead": 0.015,
              "cacheWrite": 0,
              "output": 0.6
            },
            "aliases": [
              "mistral-small-latest",
              "mistral-small-4-0-26-03"
            ]
          },
          "gpt-5.4-mini": {
            "name": "GPT-5.4 mini",
            "peak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 4.5
            },
            "offpeak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 4.5
            },
            "aliases": [
              "gpt-5.4-mini-2026-03-17"
            ]
          },
          "gpt-5.4-nano": {
            "name": "GPT-5.4 nano",
            "peak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0,
              "output": 1.25
            },
            "offpeak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0,
              "output": 1.25
            },
            "aliases": [
              "gpt-5.4-nano-2026-03-17"
            ]
          },
          "claude-opus-4-7": {
            "name": "Claude Opus 4.7",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            }
          },
          "gpt-5.5": {
            "name": "GPT-5.5",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 30
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 30
            },
            "aliases": [
              "gpt-5.5-2026-04-23"
            ]
          },
          "gpt-5.5-pro": {
            "name": "GPT-5.5 Pro",
            "peak": {
              "input": 30,
              "cacheRead": 30,
              "cacheWrite": 0,
              "output": 180
            },
            "offpeak": {
              "input": 30,
              "cacheRead": 30,
              "cacheWrite": 0,
              "output": 180
            },
            "aliases": [
              "gpt-5.5-pro-2026-04-23"
            ]
          },
          "mistral-medium-3-5": {
            "name": "Mistral Medium 3.5",
            "peak": {
              "input": 1.5,
              "cacheRead": 0.15,
              "cacheWrite": 0,
              "output": 7.5
            },
            "offpeak": {
              "input": 1.5,
              "cacheRead": 0.15,
              "cacheWrite": 0,
              "output": 7.5
            },
            "aliases": [
              "mistral-medium-latest",
              "mistral-medium-3-5-26-04"
            ]
          },
          "grok-4.3": {
            "name": "Grok 4.3",
            "peak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "offpeak": {
              "input": 1.25,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 2.5
            },
            "aliases": [
              "grok-4.3-latest"
            ]
          },
          "gemini-3.1-flash-lite": {
            "name": "Gemini 3.1 Flash-Lite",
            "peak": {
              "input": 0.25,
              "cacheRead": 0.025,
              "cacheWrite": 0,
              "output": 1.5
            },
            "offpeak": {
              "input": 0.25,
              "cacheRead": 0.025,
              "cacheWrite": 0,
              "output": 1.5
            }
          },
          "claude-opus-4-8": {
            "name": "Claude Opus 4.8",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            }
          },
          "claude-fable-5": {
            "name": "Claude Fable 5",
            "peak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "claude-mythos-5": {
            "name": "Claude Mythos 5",
            "peak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "claude-sonnet-5": {
            "name": "Claude Sonnet 5",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "gpt-5.6-luna": {
            "name": "GPT-5.6 Luna",
            "peak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0.25,
              "output": 1.2
            },
            "offpeak": {
              "input": 0.2,
              "cacheRead": 0.02,
              "cacheWrite": 0.25,
              "output": 1.2
            }
          },
          "gpt-5.6-sol": {
            "name": "GPT-5.6 Sol",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 30
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 30
            }
          },
          "gpt-5.6-terra": {
            "name": "GPT-5.6 Terra",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 12
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 12
            }
          },
          "grok-4.5": {
            "name": "Grok 4.5",
            "peak": {
              "input": 2,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 6
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.3,
              "cacheWrite": 0,
              "output": 6
            },
            "aliases": [
              "grok-4.5-latest",
              "grok-build-latest"
            ]
          },
          "gemini-3.5-flash-lite": {
            "name": "Gemini 3.5 Flash-Lite",
            "peak": {
              "input": 0.3,
              "cacheRead": 0.03,
              "cacheWrite": 0,
              "output": 2.5
            },
            "offpeak": {
              "input": 0.3,
              "cacheRead": 0.03,
              "cacheWrite": 0,
              "output": 2.5
            }
          },
          "gemini-3.6-flash": {
            "name": "Gemini 3.6 Flash",
            "peak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            },
            "offpeak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            }
          },
          "claude-opus-5": {
            "name": "Claude Opus 5",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 6.25,
              "output": 25
            }
          },
          "gpt-5.6-cyber": {
            "name": "GPT-5.6 Cyber",
            "peak": {
              "input": 12.5,
              "cacheRead": 1.25,
              "cacheWrite": 15.625,
              "output": 75
            },
            "offpeak": {
              "input": 12.5,
              "cacheRead": 1.25,
              "cacheWrite": 15.625,
              "output": 75
            }
          },
          "grok-4.6": {
            "name": "Grok 4.6",
            "peak": {
              "input": 2,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 6
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 6
            },
            "aliases": [
              "grok-4.6-latest"
            ]
          },
          "gemini-3.7-flash": {
            "name": "Gemini 3.7 Flash",
            "peak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            },
            "offpeak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            }
          },
          "claude-fable-5-1": {
            "name": "Claude Fable 5.1",
            "peak": {
              "input": 10,
              "cacheRead": 0.25,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 0.25,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "claude-mythos-5-1": {
            "name": "Claude Mythos 5.1",
            "peak": {
              "input": 10,
              "cacheRead": 0.25,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 0.25,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "gemini-3.8-flash": {
            "name": "Gemini 3.8 Flash",
            "peak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            },
            "offpeak": {
              "input": 0.75,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 3.75
            }
          },
          "gpt-6-astra": {
            "name": "GPT-6 Astra",
            "peak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "gpt-rosalind-research": {
            "name": "GPT-5.5 Rosalind Research",
            "peak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 25
            },
            "offpeak": {
              "input": 5,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 25
            }
          },
          "grok-4.7": {
            "name": "Grok 4.7",
            "peak": {
              "input": 2,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 6
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.5,
              "cacheWrite": 0,
              "output": 6
            },
            "aliases": [
              "grok-4.7-latest"
            ]
          },
          "claude-opus-5-5": {
            "name": "Claude Opus 5.5",
            "peak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 5,
              "output": 20
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 5,
              "output": 20
            }
          },
          "gpt-6-luna": {
            "name": "GPT-6 Luna",
            "peak": {
              "input": 0.1,
              "cacheRead": 0.01,
              "cacheWrite": 0.125,
              "output": 0.5
            },
            "offpeak": {
              "input": 0.1,
              "cacheRead": 0.01,
              "cacheWrite": 0.125,
              "output": 0.5
            }
          },
          "gpt-6-sol": {
            "name": "GPT-6 Sol",
            "peak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.2,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "claude-sonnet-5-5": {
            "name": "Claude Sonnet 5.5",
            "peak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "gpt-6.1-sol": {
            "name": "GPT-6.1 Sol",
            "peak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "mistral-large-4": {
            "name": "Mistral Large 4",
            "peak": {
              "input": 0.7,
              "cacheRead": 0.07,
              "cacheWrite": 0,
              "output": 2.1
            },
            "offpeak": {
              "input": 0.7,
              "cacheRead": 0.07,
              "cacheWrite": 0,
              "output": 2.1
            },
            "aliases": [
              "mistral-large-4-0",
              "mistral-large-latest",
              "mistral-large"
            ]
          },
          "claude-haiku-5-5": {
            "name": "Claude Haiku 5.5",
            "peak": {
              "input": 0.1,
              "cacheRead": 0.01,
              "cacheWrite": 0.125,
              "output": 0.5
            },
            "offpeak": {
              "input": 0.1,
              "cacheRead": 0.01,
              "cacheWrite": 0.125,
              "output": 0.5
            }
          },
          "gemini-4-argon": {
            "name": "Gemini 4 Argon",
            "peak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 20
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 20
            }
          },
          "gpt-6.1-terra": {
            "name": "GPT-6.1 Terra",
            "peak": {
              "input": 1,
              "cacheRead": 0.05,
              "cacheWrite": 1.25,
              "output": 5
            },
            "offpeak": {
              "input": 1,
              "cacheRead": 0.05,
              "cacheWrite": 1.25,
              "output": 5
            }
          },
          "gpt-6-rosalind": {
            "name": "GPT-6 Rosalind Research",
            "peak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            },
            "offpeak": {
              "input": 10,
              "cacheRead": 1,
              "cacheWrite": 12.5,
              "output": 50
            }
          },
          "gpt-6-cyber": {
            "name": "GPT-6 Cyber",
            "peak": {
              "input": 20,
              "cacheRead": 2,
              "cacheWrite": 25,
              "output": 100
            },
            "offpeak": {
              "input": 20,
              "cacheRead": 2,
              "cacheWrite": 25,
              "output": 100
            }
          },
          "claude-fable-5-2": {
            "name": "Claude Fable 5.2",
            "peak": {
              "input": 8,
              "cacheRead": 0.2,
              "cacheWrite": 10,
              "output": 40
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 0.2,
              "cacheWrite": 10,
              "output": 40
            }
          },
          "claude-mythos-5-2": {
            "name": "Claude Mythos 5.2",
            "peak": {
              "input": 8,
              "cacheRead": 0.2,
              "cacheWrite": 10,
              "output": 40
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 0.2,
              "cacheWrite": 10,
              "output": 40
            }
          },
          "gemini-4-carbon": {
            "name": "Gemini Carbon",
            "peak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 20
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 0,
              "output": 20
            }
          },
          "gemini-4-hydrogen": {
            "name": "Gemini Hydrogen",
            "peak": {
              "input": 1.5,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 7.5
            },
            "offpeak": {
              "input": 1.5,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 7.5
            }
          },
          "gpt-6.2-astra": {
            "name": "GPT-6.2 Astra",
            "peak": {
              "input": 8,
              "cacheRead": 0.4,
              "cacheWrite": 10,
              "output": 40
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 0.4,
              "cacheWrite": 10,
              "output": 40
            }
          },
          "gpt-6.2-sol": {
            "name": "GPT-6.2 Sol",
            "peak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "gemini-4-neon": {
            "name": "Gemini Neon",
            "peak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 0,
              "output": 15
            },
            "offpeak": {
              "input": 3,
              "cacheRead": 0.15,
              "cacheWrite": 0,
              "output": 15
            }
          },
          "gpt-6.3-astra": {
            "name": "GPT-6.3 Astra",
            "peak": {
              "input": 8,
              "cacheRead": 0.4,
              "cacheWrite": 10,
              "output": 40
            },
            "offpeak": {
              "input": 8,
              "cacheRead": 0.4,
              "cacheWrite": 10,
              "output": 40
            }
          },
          "mistral-5-flash": {
            "name": "Mistral 5 Flash",
            "peak": {
              "input": 0.21,
              "cacheRead": 0.025,
              "cacheWrite": 0,
              "output": 0.6
            },
            "offpeak": {
              "input": 0.21,
              "cacheRead": 0.025,
              "cacheWrite": 0,
              "output": 0.6
            },
            "aliases": [
              "mistral-5-0-flash"
            ]
          },
          "mistral-5-nano": {
            "name": "Mistral 5 Nano",
            "peak": {
              "input": 0.105,
              "cacheRead": 0.0125,
              "cacheWrite": 0,
              "output": 0.3
            },
            "offpeak": {
              "input": 0.105,
              "cacheRead": 0.0125,
              "cacheWrite": 0,
              "output": 0.3
            },
            "aliases": [
              "mistral-5-0-nano"
            ]
          },
          "gemini-helium": {
            "name": "Gemini Helium",
            "peak": {
              "input": 1.5,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 7.5
            },
            "offpeak": {
              "input": 1.5,
              "cacheRead": 0.075,
              "cacheWrite": 0,
              "output": 7.5
            }
          },
          "claude-opus-5-6": {
            "name": "Claude Opus 5.6",
            "peak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 5,
              "output": 20
            },
            "offpeak": {
              "input": 4,
              "cacheRead": 0.2,
              "cacheWrite": 5,
              "output": 20
            }
          },
          "claude-sonnet-5-6": {
            "name": "Claude Sonnet 5.6",
            "peak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            },
            "offpeak": {
              "input": 2,
              "cacheRead": 0.1,
              "cacheWrite": 2.5,
              "output": 10
            }
          },
          "gpt-6.2-cyber": {
            "name": "GPT-6.2 Cyber",
            "peak": {
              "input": 40,
              "cacheRead": 2,
              "cacheWrite": 50,
              "output": 200
            },
            "offpeak": {
              "input": 40,
              "cacheRead": 2,
              "cacheWrite": 50,
              "output": 200
            }
          }
        }
      }
    }
    // <dsh-pricing:end>

    /**
     * Chinese public holidays (full days, Beijing time) for the years whose
     * State Council notices have been checked. A missing year makes the peak
     * classifier return "unknown" rather than silently billing a holiday as a
     * workday. Make-up working weekends stay cheap because weekends are always
     * off-peak. Update this once a year when the next notice is published.
     * Sources (2026 notice): gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html
     *         (2027 notice): gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html
     */
    const CHINA_HOLIDAY_RANGES = {
      2026: [
        ['2026-01-01', '2026-01-03'],
        ['2026-02-15', '2026-02-23'],
        ['2026-04-04', '2026-04-06'],
        ['2026-05-01', '2026-05-05'],
        ['2026-06-19', '2026-06-21'],
        ['2026-09-25', '2026-09-27'],
        ['2026-10-01', '2026-10-07'],
      ],
      2027: [
        ['2027-01-01', '2027-01-03'],
        ['2027-02-05', '2027-02-13'],
        ['2027-04-03', '2027-04-05'],
        ['2027-05-01', '2027-05-05'],
        ['2027-06-09', '2027-06-09'],
        ['2027-09-15', '2027-09-15'],
        ['2027-10-01', '2027-10-07'],
      ],
    }

    /** Expand the readable ranges above into a lookup set of Beijing dates. */
    const CHINA_HOLIDAYS = (() => {
      const years = new Map()
      const DAY = 86400000
      for (const [year, ranges] of Object.entries(CHINA_HOLIDAY_RANGES)) {
        const days = new Set()
        for (const [from, to] of ranges) {
          const start = Date.parse(from + 'T00:00:00Z')
          const end = Date.parse(to + 'T00:00:00Z')
          for (let t = start; t <= end; t += DAY) {
            days.add(new Date(t).toISOString().slice(0, 10))
          }
        }
        years.set(Number(year), days)
      }
      return years
    })()

    function priceKey(model) {
      return String(model).split('/').pop().trim().toLowerCase()
    }

    /** Normalize one rate set; cacheWrite is optional for providers that do not bill it separately. */
    function normalizePriceRates(raw) {
      if (raw === null || typeof raw !== 'object') return null
      const input = raw.input
      const cacheRead = raw.cacheRead
      const output = raw.output
      const cacheWrite = raw.cacheWrite === undefined ? 0 : raw.cacheWrite
      if (![input, cacheRead, cacheWrite, output].every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)) {
        return null
      }
      return { input, cacheRead, cacheWrite, output }
    }

    function samePriceRates(left, right) {
      return left !== null && right !== null &&
        PRICE_FIELDS.every((key) => left[key] === right[key])
    }

    /** Token bucket -> price-table field, in the strip's display order. */
    const PRICE_BUCKETS = [
      { key: 'input', tokens: 'uncachedInputTokens', label: '未缓存输入', color: BUCKETS[0].color },
      { key: 'cacheRead', tokens: 'cacheReadTokens', label: '缓存读取', color: BUCKETS[1].color },
      { key: 'output', tokens: 'outputTokens', label: '输出', color: BUCKETS[2].color },
      { key: 'cacheWrite', tokens: 'cacheWriteTokens', label: '缓存写入', color: BUCKETS[3].color },
    ]
    const PRICE_FIELDS = ['input', 'cacheRead', 'cacheWrite', 'output']

    /** Used only for legacy/synthetic entries without a generated schedule. */
    const DEFAULT_PEAK_SCHEDULE = { days: 'workdays', windows: [[540, 720], [840, 1080]], holidays: 'china' }

    function normalizePeakSchedule(schedule) {
      if (schedule === null || typeof schedule !== 'object') return null
      if (schedule.days !== 'workdays' && schedule.days !== 'daily') return null
      if (schedule.holidays !== 'china' && schedule.holidays !== 'none') return null
      if (!Array.isArray(schedule.windows) || schedule.windows.length === 0) return null
      const windows = []
      for (const window of schedule.windows) {
        if (!Array.isArray(window) || window.length !== 2) return null
        const [from, to] = window
        if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > 1440 || from >= to) return null
        windows.push([from, to])
      }
      return { days: schedule.days, windows, holidays: schedule.holidays }
    }

    /** Built from both tables: every canonical model id and alias maps to one record. */
    const PRICE_INDEX = (() => {
      const index = new Map()
      for (const [currency, table] of Object.entries(PRICE_TABLES)) {
        for (const [model, entry] of Object.entries(table.models)) {
          const peak = normalizePriceRates(entry.peak)
          const offpeak = normalizePriceRates(entry.offpeak)
          if (peak === null || offpeak === null) continue
          const uniform = samePriceRates(peak, offpeak)
          const schedule = uniform ? DEFAULT_PEAK_SCHEDULE : normalizePeakSchedule(entry.schedule)
          if (schedule === null) {
            throw new Error('Invalid peak schedule for ' + currency + '/' + model)
          }
          const record = {
            model,
            name: entry.name ?? model,
            currency,
            tableCurrency: currency,
            peak,
            offpeak,
            uniform,
            schedule,
            updatedAt: table.updatedAt ?? '',
            source: table.source ?? '',
          }
          for (const key of [model, ...(Array.isArray(entry.aliases) ? entry.aliases : [])]) {
            const normalized = priceKey(key)
            if (normalized.length === 0 || /\s/.test(normalized)) continue
            if (index.has(normalized)) {
              throw new Error('Duplicate pricing key ' + normalized + ' (' + index.get(normalized).model + ' and ' + model + ')')
            }
            index.set(normalized, record)
          }
        }
      }
      return index
    })()

    /**
     * Beijing wall-clock shift: UTC+8 has no DST, so reading UTC fields of
     * (epoch + 8h) gives the local date/weekday/hour without relying on the
     * browser time zone or Intl support.
     */
    function beijingClock(ms) {
      const shifted = new Date(ms + 8 * 3600000)
      return {
        year: shifted.getUTCFullYear(),
        weekday: shifted.getUTCDay(),
        date: shifted.toISOString().slice(0, 10),
        minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
      }
    }

    /**
     * Apply a model's own published peak schedule in Beijing time. DeepSeek
     * uses workday windows with Chinese public holidays excluded; Baidu ERNIE
     * uses a daily 08:00-22:00 window with no weekday/holiday exclusion.
     * Returns null when the timestamp or a required holiday year is unknown,
     * so callers can use a clearly labelled conservative peak fallback.
     */
    function peakAt(ms, schedule = DEFAULT_PEAK_SCHEDULE) {
      if (typeof ms !== 'number' || !Number.isFinite(ms)) return null
      const clock = beijingClock(ms)
      if (schedule.days === 'workdays') {
        if (clock.weekday === 0 || clock.weekday === 6) return false
        if (schedule.holidays === 'china') {
          const holidays = CHINA_HOLIDAYS.get(clock.year)
          if (holidays === undefined) return null
          if (holidays.has(clock.date)) return false
        }
      } else if (schedule.holidays === 'china') {
        const holidays = CHINA_HOLIDAYS.get(clock.year)
        if (holidays === undefined) return null
        if (holidays.has(clock.date)) return false
      }
      return schedule.windows.some(([from, to]) => clock.minutes >= from && clock.minutes < to)
    }

    /** Human-readable explanation for the active pricing slot. */
    function pricingPeriod(pricing) {
      if (pricing === null) return null
      if (pricing.uniform) return { key: 'standard', label: '标准价', peak: true }
      if (pricing.estimated) {
        return { key: 'peak', label: '高峰', peak: true, estimated: true }
      }
      return pricing.isPeak
        ? { key: 'peak', label: '高峰', peak: true }
        : { key: 'offpeak', label: '空闲', peak: false }
    }

    /** The single price record for this Turn, or null when unknown/mixed. */
    function pricingFor(usage, startedAt) {
      const routes = Array.isArray(usage?.routes) ? usage.routes : []
      const keys = uniqueStrings(
        routes.map((route) => (typeof route?.model === 'string' ? priceKey(route.model) : null)),
      )
      if (keys.length === 0) return null
      const records = new Set()
      for (const key of keys) {
        const candidate = PRICE_INDEX.get(key)
        if (candidate === undefined) return null
        records.add(candidate)
      }
      // Aliases of the same price table row (e.g. canonical + flash alias) are
      // one billable model, not a mixed-model Turn; genuinely different rows
      // still refuse to pick a single rate.
      if (records.size !== 1) return null
      const record = records.values().next().value
      let peak = true
      let estimated = false
      if (!record.uniform) {
        const detected = peakAt(startedAt, record.schedule)
        peak = detected !== false // unknown time uses peak, the conservative estimate
        estimated = detected === null
      }
      const rates = peak ? record.peak : record.offpeak
      return {
        model: record.model,
        modelName: record.name,
        nativeCurrency: record.currency,
        updatedAt: record.updatedAt,
        source: record.source,
        ...rates,
        peak: record.peak,
        offpeak: record.offpeak,
        isPeak: peak,
        estimated,
        uniform: record.uniform,
        schedule: record.schedule,
        table: record,
      }
    }

    /**
     * Display currencies with hand-maintained fixed rates: one US dollar buys
     * this many units. Edit a number here when the reference rate moves; the
     * panel labels converted figures as an estimate, never as live FX. The
     * USD row stays at 1 so the default view is the price-table amount itself.
     */
    // Listed in ISO-code order, as the currency menu shows them.
    const CURRENCIES = [
      { code: 'AUD', label: '澳大利亚元', rate: 1.54, symbol: 'A$' },
      { code: 'CAD', label: '加拿大元', rate: 1.39, symbol: 'CA$' },
      { code: 'CNY', label: '人民币', rate: 7.2, symbol: '¥' },
      { code: 'EUR', label: '欧元', rate: 0.92, symbol: '€' },
      { code: 'GBP', label: '英镑', rate: 0.79, symbol: '£' },
      { code: 'HKD', label: '港币', rate: 7.8, symbol: 'HK$' },
      { code: 'JPY', label: '日元', rate: 156, symbol: 'JP¥' },
      { code: 'KRW', label: '韩元', rate: 1450, symbol: '₩' },
      { code: 'SGD', label: '新加坡元', rate: 1.35, symbol: 'S$' },
      { code: 'USD', label: '美元', rate: 1, symbol: '$' },
    ]
    const CURRENCY_BY_CODE = new Map(CURRENCIES.map((item) => [item.code, item]))
    const CURRENCY_STORAGE_KEY = 'dsh-token-bar.cost-currency'
    const CURRENCY_LISTENERS = new Set()
    let rememberedCurrency = null

    function currencyOf(code) {
      return CURRENCY_BY_CODE.get(code) ?? CURRENCY_BY_CODE.get(COST_CURRENCY)
    }

    const REGION_CURRENCY = {
      AU: 'AUD', CA: 'CAD', CN: 'CNY', HK: 'HKD', MO: 'HKD', TW: 'CNY', SG: 'SGD',
      JP: 'JPY', KR: 'KRW', GB: 'GBP', US: 'USD',
      AD: 'EUR', AT: 'EUR', BE: 'EUR', BG: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR',
      ES: 'EUR', FI: 'EUR', FR: 'EUR', GR: 'EUR', HR: 'EUR', IE: 'EUR', IT: 'EUR',
      LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR', SI: 'EUR', SK: 'EUR',
    }
    const LANGUAGE_CURRENCY = {
      zh: 'CNY', ja: 'JPY', ko: 'KRW', en: 'USD',
      de: 'EUR', fr: 'EUR', it: 'EUR', es: 'EUR', pt: 'EUR', nl: 'EUR',
    }
    /** Locale-derived first-run currency; an explicit saved choice always wins. */
    function localeCurrency() {
      let tag = ''
      try {
        tag = (typeof document !== 'undefined' ? document.documentElement?.lang : '') ||
          (typeof navigator !== 'undefined' ? navigator.language : '') || ''
      } catch (error) {
        tag = ''
      }
      try {
        const locale = new Intl.Locale(String(tag).trim().replace(/_/g, '-') || 'zh-CN')
        const mapped = (locale.region && REGION_CURRENCY[locale.region]) ||
          (locale.language && LANGUAGE_CURRENCY[locale.language])
        if (mapped && CURRENCY_BY_CODE.has(mapped)) return mapped
      } catch (error) {
        // Fall through to the Chinese-first fallback below.
      }
      return 'CNY'
    }

    function initialCurrency() {
      if (rememberedCurrency !== null) return rememberedCurrency
      let stored = null
      try {
        stored = typeof window !== 'undefined' ? window.localStorage?.getItem(CURRENCY_STORAGE_KEY) : null
      } catch {}
      rememberedCurrency = CURRENCY_BY_CODE.has(stored) ? stored : localeCurrency()
      return rememberedCurrency
    }

    function rememberCurrency(code) {
      rememberedCurrency = code
      try {
        if (typeof window !== 'undefined') window.localStorage?.setItem(CURRENCY_STORAGE_KEY, code)
      } catch {}
      // The preference is global: every already-mounted strip switches too, so
      // hovering an older reply never falls back to the previous currency.
      for (const listener of [...CURRENCY_LISTENERS]) {
        try {
          listener(code)
        } catch {}
      }
    }

    function subscribeCurrency(listener) {
      CURRENCY_LISTENERS.add(listener)
      return () => CURRENCY_LISTENERS.delete(listener)
    }

    const VIEW_MODES = ['token', 'cost']
    const MODE_STORAGE_KEY = 'dsh-token-bar.view-mode'
    const MODE_LISTENERS = new Set()
    let rememberedMode = null

    function initialMode() {
      if (VIEW_MODES.includes(rememberedMode)) return rememberedMode
      let stored = null
      try {
        stored = typeof window !== 'undefined' ? window.localStorage?.getItem(MODE_STORAGE_KEY) : null
      } catch {}
      rememberedMode = VIEW_MODES.includes(stored) ? stored : 'token'
      return rememberedMode
    }

    function rememberMode(mode) {
      if (!VIEW_MODES.includes(mode)) return
      rememberedMode = mode
      try {
        if (typeof window !== 'undefined') window.localStorage?.setItem(MODE_STORAGE_KEY, mode)
      } catch {}
      // Every mounted strip follows the latest choice, so opening another Turn
      // starts on the same Token/cost view as the one just used.
      for (const listener of [...MODE_LISTENERS]) {
        try {
          listener(mode)
        } catch {}
      }
    }

    function subscribeMode(listener) {
      MODE_LISTENERS.add(listener)
      return () => MODE_LISTENERS.delete(listener)
    }

    /**
     * tok/s and TTFT can describe either the whole Turn or the average of the
     * session's timed Turns. Every mounted strip follows the latest choice, so
     * opening another Turn keeps the same grain; the preference persists across
     * reloads, while an invalid stored value is simply ignored.
     */
    const STATS_SCOPES = [
      { value: 'turn', label: '本轮会话统计', note: '融合多种生成/等待间隔，按整轮统计' },
      { value: 'session', label: '会话平均统计', note: '汇总本会话已计时的轮次' },
    ]
    const STATS_SCOPE_STORAGE_KEY = 'dsh-token-bar.stats-scope'
    const STATS_SCOPE_LISTENERS = new Set()
    let rememberedScope = null

    function initialScope() {
      if (STATS_SCOPES.some((item) => item.value === rememberedScope)) return rememberedScope
      let stored = null
      try {
        stored = typeof window !== 'undefined' ? window.localStorage?.getItem(STATS_SCOPE_STORAGE_KEY) : null
      } catch {}
      rememberedScope = STATS_SCOPES.some((item) => item.value === stored) ? stored : 'turn'
      return rememberedScope
    }

    function rememberScope(value) {
      if (!STATS_SCOPES.some((item) => item.value === value)) return
      rememberedScope = value
      try {
        if (typeof window !== 'undefined') window.localStorage?.setItem(STATS_SCOPE_STORAGE_KEY, value)
      } catch {}
      for (const listener of [...STATS_SCOPE_LISTENERS]) {
        try {
          listener(value)
        } catch {}
      }
    }

    function subscribeScope(listener) {
      STATS_SCOPE_LISTENERS.add(listener)
      return () => STATS_SCOPE_LISTENERS.delete(listener)
    }

    /**
     * Keep preferences in step across tabs. Only validated stored values are
     * accepted; a removed key falls back to the same first-run default the
     * initial readers use. A single window listener serves every mounted strip.
     */
    let preferenceStorageSyncInstalled = false
    function installPreferenceStorageSync() {
      if (preferenceStorageSyncInstalled) return
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
      preferenceStorageSyncInstalled = true
      window.addEventListener('storage', (event) => {
        if (!event) return
        if (event.key === CURRENCY_STORAGE_KEY) {
          const code = event.newValue
          if (code === null) {
            rememberedCurrency = null
            const fallback = initialCurrency()
            for (const listener of [...CURRENCY_LISTENERS]) {
              try { listener(fallback) } catch {}
            }
          } else if (CURRENCY_BY_CODE.has(code) && code !== rememberedCurrency) {
            rememberedCurrency = code
            for (const listener of [...CURRENCY_LISTENERS]) {
              try { listener(code) } catch {}
            }
          }
          return
        }
        if (event.key === MODE_STORAGE_KEY) {
          const mode = event.newValue
          if (mode === null) {
            rememberedMode = null
            const fallback = initialMode()
            for (const listener of [...MODE_LISTENERS]) {
              try { listener(fallback) } catch {}
            }
          } else if (VIEW_MODES.includes(mode) && mode !== rememberedMode) {
            rememberedMode = mode
            for (const listener of [...MODE_LISTENERS]) {
              try { listener(mode) } catch {}
            }
          }
          return
        }
        if (event.key === STATS_SCOPE_STORAGE_KEY) {
          const scope = event.newValue
          if (scope === null) {
            rememberedScope = null
            const fallback = initialScope()
            for (const listener of [...STATS_SCOPE_LISTENERS]) {
              try { listener(fallback) } catch {}
            }
          } else if (STATS_SCOPES.some((item) => item.value === scope) && scope !== rememberedScope) {
            rememberedScope = scope
            for (const listener of [...STATS_SCOPE_LISTENERS]) {
              try { listener(scope) } catch {}
            }
          }
        }
      })
    }
    installPreferenceStorageSync()

    /**
     * LobeHub's three rate marks, drawn as inline Lucide SVGs (ISC): cached
     * input is CircleFadingArrowUp, input ArrowUpFromDot, output
     * ArrowDownToDot. Each entry lists the icon's paths and dot centres.
     */
    const PRICE_ICONS = {
      cacheRead: {
        paths: [
          'M12 2a10 10 0 0 1 7.38 16.75',
          'm16 12-4-4-4 4',
          'M12 16V8',
          'M2.5 8.875a10 10 0 0 0-.5 3',
          'M2.83 16a10 10 0 0 0 2.43 3.4',
          'M4.636 5.235a10 10 0 0 1 .891-.857',
          'M8.644 21.42a10 10 0 0 0 7.631-.38',
        ],
        dots: [],
      },
      input: { paths: ['m5 9 7-7 7 7', 'M12 16V2'], dots: [[12, 21, 1]] },
      output: { paths: ['M12 2v14', 'm19 9-7 7-7-7'], dots: [[12, 21, 1]] },
    }

    /** LobeHub's zh-CN tooltip wording: <bucket> $<rate>/M. */
    const PRICE_TIPS = { cacheRead: '缓存输入', input: '输入', output: '输出' }

    /** A 12px stroke icon in the current text colour, matching LobeHub's 12px model-card icons. */
    function priceIcon(key) {
      const icon = PRICE_ICONS[key]
      if (icon === undefined) return null
      return h(
        'svg',
        {
          className: 'dsh-tb-price-icon',
          viewBox: '0 0 24 24',
          width: 12,
          height: 12,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        icon.paths.map((d, index) => h('path', { key: 'p' + index, d })),
        icon.dots.map((dot, index) =>
          h('circle', { key: 'c' + index, cx: dot[0], cy: dot[1], r: dot[2] }),
        ),
      )
    }

    // Intl.NumberFormat construction is surprisingly expensive and these
    // formatters are called several times for every rendered strip (and again
    // for every detail row). Cache them by locale/options; the table is tiny.
    const NUMBER_FORMATS = new Map()

    function numberFormat(locale, options, key) {
      const cacheKey = `${locale}|${key}|${options.currency ?? ''}`
      let formatter = NUMBER_FORMATS.get(cacheKey)
      if (formatter !== undefined) return formatter
      try {
        formatter = new Intl.NumberFormat(locale, options)
      } catch {
        formatter = null
      }
      NUMBER_FORMATS.set(cacheKey, formatter)
      return formatter
    }

    /**
     * Money with an unambiguous symbol prefix. Intl's narrowSymbol maps several
     * currencies to the bare dollar/yen sign (JPY and CNY both became ¥), so
     * the symbol is kept per currency and only the number is localized.
     * Very small non-zero amounts keep a floor.
     */
    function formatMoney(value, currency = COST_CURRENCY) {
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      const info = currencyOf(currency)
      if (n > 0 && n < 0.0001) return `<${info.symbol}0.0001`
      // High-denomination currencies (JPY, KRW) read better with two
      // decimals than with four: the one-row price line must hold both the
      // rates and the average, even with multi-character symbols.
      const high = info.rate >= 100
      const formatter = numberFormat('zh-CN', high ? {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      } : {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      }, high ? 'money-high' : 'money')
      return formatter === null ? `${info.symbol}${n.toFixed(high ? 2 : 4)}` : info.symbol + formatter.format(n)
    }

    /** Per-million rates keep three decimals, like the reference price line. */
    function formatRateMoney(value, currency = COST_CURRENCY, withSymbol = true) {
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      const info = currencyOf(currency)
      // High-denomination currencies drop trailing zeros and keep fewer
      // decimals as the magnitude grows, so three rates plus the average fit
      // on one row (e.g. JP¥0.936 / JP¥46.8 / JP¥187.2).
      const high = info.rate >= 100
      const digits = high ? (n >= 100 ? 1 : n >= 10 ? 2 : 3) : 3
      const formatter = numberFormat('zh-CN', high ? {
        minimumFractionDigits: 0,
        maximumFractionDigits: digits,
      } : {
        minimumFractionDigits: 3,
        maximumFractionDigits: 4,
      }, high ? 'rate-money-high-' + digits : 'rate-money')
      const amount = formatter === null ? n.toFixed(high ? digits : 3) : formatter.format(n)
      return withSymbol ? info.symbol + amount : amount
    }

    /** Multiply a native-currency rate by USD-based fixed FX to reach the chosen currency. */
    function displayRateOf(pricing, currency = COST_CURRENCY) {
      const native = currencyOf(pricing.nativeCurrency)
      const target = currencyOf(currency)
      return target.rate / native.rate
    }

    /** Format a schedule's Beijing-time windows as HH:MM-HH:MM. */
    function pricingWindowsText(schedule) {
      const format = (minutes) => String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
      return schedule.windows.map(([from, to]) => format(from) + '–' + format(to)).join('、')
    }

    /** Tooltip for the active pricing period; names the native table, model schedule and estimate boundary. */
    function pricingPeriodTip(pricing) {
      if (pricing === null) return ''
      const nativeLabel = currencyOf(pricing.nativeCurrency).label
      if (pricing.uniform) return `该模型按${nativeLabel}标准价估算，没有峰谷差价`
      if (pricing.estimated) return `未取得本轮请求时间或该年份节假日未收录，暂按${nativeLabel}高峰价保守估算`
      const schedule = pricing.schedule ?? DEFAULT_PEAK_SCHEDULE
      const windows = pricingWindowsText(schedule)
      const daily = schedule.days === 'daily'
      const peakRule = daily
        ? `每天 ${windows}（周末与法定节假日不例外）`
        : `周一至周五 ${windows}（不含法定节假日）`
      const offPeakRule = daily
        ? `每天 ${windows} 以外`
        : '高峰以外（含周末、法定节假日）'
      if (pricing.isPeak) return `按本轮开始时间（北京时间）估算：当前为${nativeLabel}价目的高峰时段，${peakRule}`
      return `按本轮开始时间（北京时间）估算：当前为${nativeLabel}价目的空闲时段，${offPeakRule}按高峰价一半计`
    }

    /** Footer note: which native table priced the Turn and whether FX was applied. */
    function pricingNoteOf(pricing, currency, period) {
      if (pricing === null) return '费用按官方价目表估算'
      if (period === null) return '费用按官方价目表估算'
      if (pricing.estimated) {
        return pricing.nativeCurrency === currency
          ? '时段未知，按高峰价估算'
          : `${currencyOf(pricing.nativeCurrency).label}高峰价 · 固定汇率换算（时段未知）`
      }
      const nativeLabel = currencyOf(pricing.nativeCurrency).label
      const tier = pricing.uniform ? '标准价' : period.label + '价'
      if (pricing.nativeCurrency === currency) return `${nativeLabel}${tier}估算`
      return `${nativeLabel}${tier} · 固定汇率换算`
    }

    /** Price-line items in the reference order: cached input, input, output. */
    function pricingItemsOf(pricing, currency = COST_CURRENCY) {
      if (pricing === null) return null
      const info = currencyOf(currency)
      const factor = displayRateOf(pricing, currency)
      return ['cacheRead', 'input', 'output'].map((key) => {
        const active = pricing[key] * factor
        if (pricing.uniform) {
          return {
            key,
            tip: `${PRICE_TIPS[key]} ${formatRateMoney(active, info.code)}/M`,
            rate: active,
            peakRate: active,
            offpeakRate: active,
          }
        }
        const peakRate = pricing.peak[key] * factor
        const offpeakRate = pricing.offpeak[key] * factor
        return {
          key,
          tip: `${PRICE_TIPS[key]} 高峰 ${formatRateMoney(peakRate, info.code)}/M · 空闲 ${formatRateMoney(offpeakRate, info.code)}/M`,
          rate: active,
          peakRate,
          offpeakRate,
        }
      })
    }

    /** Per-bucket cost for this Turn from its counts and the active native rate. */
    function costRowsOf(usage, pricing, currency = COST_CURRENCY) {
      if (pricing === null) return []
      const factor = displayRateOf(pricing, currency)
      return PRICE_BUCKETS.map((bucket) => {
        const tokens = num(usage?.[bucket.tokens])
        return {
          key: bucket.key,
          label: bucket.label,
          color: bucket.color,
          tokens,
          cost: (tokens / 1e6) * pricing[bucket.key] * factor,
        }
      }).filter((row) => row.tokens > 0)
    }

    /** LobeHub-style decimal reading: at most two fraction digits, grouped thousands. */
    function formatRate(value) {
      if (value === null || !Number.isFinite(value)) return '—'
      const formatter = numberFormat('en-US', { maximumFractionDigits: 2 }, 'rate')
      return formatter === null ? String(value) : formatter.format(value)
    }

    /** Seconds to two decimals, matching LobeHub's TTFT reading. */
    function formatTtft(ms) {
      if (ms === null || !Number.isFinite(ms)) return '—'
      return (ms / 1000).toFixed(2) + 's'
    }

    /**
     * Per-Turn speed and time-to-first-token from the Trajectory snapshot.
     * A DSH Turn keeps one bar at its closing reply even when the user steers
     * mid-way and earlier tool/assistant steps have no bar of their own, so the
     * figures cover the whole Turn: TTFT is the first timed assistant step's
     * firstToken - stepStart; tok/s is the sum of output tokens over the sum of
     * each step's first-token-to-completion windows (tool time and waiting
     * between steps are not counted as generation time). Indexed once per
     * trajectory snapshot and cached, so streaming updates do not rescan.
     */
    const TRAJECTORY_INDEX = new WeakMap()
    const TRAJECTORY_SESSION_INDEX = new WeakMap()

    function trajectoryIndex(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object') return undefined
      const cached = TRAJECTORY_INDEX.get(snapshot)
      if (cached !== undefined) return cached
      const index = new Map()
      const nodes = Array.isArray(snapshot.eventNodes) ? snapshot.eventNodes : []
      for (const node of nodes) {
        if (node === null || typeof node !== 'object' || node.kind !== 'assistant') continue
        const turn = Number(node.turn)
        if (!Number.isFinite(turn)) continue
        const timing = node.timing
        const stepStart = Number(timing?.stepStartTime)
        const first = Number(timing?.firstTokenTime)
        const hasFirst = timing !== null && typeof timing === 'object' &&
          timing.firstTokenTime !== null && Number.isFinite(first)
        const completed = Number.isFinite(Number(timing?.completedTime)) ? Number(timing.completedTime) : Number(node.time)
        const current = index.get(turn) ?? { ttft: null, decodeMs: 0, outputTokens: 0, seen: new Set(), routes: [], startedAt: null }
        const key = typeof node.messageId === 'string' ? node.messageId : `${turn}:${node.step ?? node.seq}`
        if (current.seen.has(key)) continue
        current.seen.add(key)
        const source = node.providerMetadata ?? node.requestConfig
        if (typeof source?.provider === 'string' && source.provider.length > 0 &&
          typeof source?.model === 'string' && source.model.length > 0 &&
          !current.routes.some((route) => route.provider === source.provider && route.model === source.model)) {
          current.routes.push({ provider: source.provider, model: source.model })
        }
        if (Number.isFinite(stepStart) && stepStart > 0 && (current.startedAt === null || stepStart < current.startedAt)) {
          current.startedAt = stepStart
        }
        if (current.ttft === null && hasFirst && timing.stepStartTime !== null && Number.isFinite(stepStart)) {
          current.ttft = Math.max(0, first - stepStart)
        }
        if (hasFirst && Number.isFinite(completed)) {
          const generationMs = completed - first
          if (generationMs > 0) {
            current.decodeMs += generationMs
            current.outputTokens += num(node.usage?.outputTokens)
          }
        }
        index.set(turn, current)
      }
      const result = new Map()
      let decodeMs = 0
      let outputTokens = 0
      let ttftSum = 0
      let timedTurns = 0
      for (const [turn, item] of index) {
        const tps = item.decodeMs > 0 && item.outputTokens > 0 ? item.outputTokens / (item.decodeMs / 1000) : null
        result.set(turn, {
          tps,
          ttft: item.ttft,
          startedAt: item.startedAt,
          ...(item.routes.length > 0 ? { routes: item.routes } : {}),
        })
        // Session figures use the same decoded tokens and generation time as
        // the per-Turn figures (not an average of Turn speeds). The two rows
        // have deliberately different denominators: TTFT averages timed Turns,
        // while tok/s is time-weighted over all generation that reported usage.
        if (tps !== null) {
          decodeMs += item.decodeMs
          outputTokens += item.outputTokens
        }
        if (item.ttft !== null) {
          ttftSum += item.ttft
          timedTurns += 1
        }
      }
      TRAJECTORY_INDEX.set(snapshot, result)
      TRAJECTORY_SESSION_INDEX.set(snapshot, {
        tps: decodeMs > 0 && outputTokens > 0 ? outputTokens / (decodeMs / 1000) : null,
        ttft: timedTurns > 0 ? ttftSum / timedTurns : null,
        timedTurns,
      })
      return result
    }

    function performanceOfTrajectory(snapshot, turn) {
      const index = trajectoryIndex(snapshot)
      return index === undefined ? null : index.get(Number(turn)) ?? null
    }

    function sessionPerformanceOfTrajectory(snapshot) {
      if (snapshot === null || typeof snapshot !== 'object') return null
      trajectoryIndex(snapshot)
      return TRAJECTORY_SESSION_INDEX.get(snapshot) ?? null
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
     * The strip and legend are one button, portaled to body so its clipping
     * ancestors in the transcript cannot cut it off. Hover, keyboard focus or a
     * touch tap opens the detail popover; leaving the control or panel dismisses
     * it after a short grace period. Only one popover is open at a time; outside
     * pointer, focus leaving, and Escape all dismiss it.
     * @param {object} props
     * @param {string} props.name - heading (the Turn grain).
     * @param {object} props.usage - the Turn's token accounting.
     * @param {Array} props.segments - non-empty bucket list, in strip order.
     */
    function TokenBar({ name, usage, segments, performance, sessionPerformance, startedAt, onOpenChange }) {
      const [open, setOpen] = useState(false)
      // Let the seat know whether it is worth indexing Trajectory at all.
      useEffect(() => {
        onOpenChange?.(open)
      }, [open, onOpenChange])
      const [placement, setPlacement] = useState(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
      // Tooltips live in a body portal (fixed coordinates, clamped to the viewport)
      // instead of ::after inside the panel: the panel scrolls and clips on both
      // axes, which cut the leading "缓存输入" off the widest price tip.
      const hideTip = () => {
        setTip(null)
        setTipPos(null)
      }
      const showTip = (event, text) => {
        if (!open || !text) return
        const node = event?.currentTarget
        if (!node || typeof node.getBoundingClientRect !== 'function') return
        const rect = node.getBoundingClientRect()
        // Keep the measured position when the same anchor is already showing:
        // keyboard focus followed by pointerenter must not blank an open tip.
        setTip((previous) =>
          previous !== null && previous.text === text && previous.rect.left === rect.left &&
          previous.rect.top === rect.top && previous.rect.width === rect.width && previous.rect.height === rect.height
            ? previous
            : { text, rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height } },
        )
      }
      const tipFocus = (event, text) => {
        const node = event?.currentTarget
        // Mirror the old :focus-visible rule: a pointer click on a price row
        // should not leave a tip open; keyboard focus should.
        if (typeof node?.matches === 'function' && !node.matches(':focus-visible')) return
        showTip(event, text)
      }
      const tipLeave = (event) => {
        const node = event?.currentTarget
        // A keyboard-focused anchor keeps its tip when the pointer merely
        // passes over and leaves, matching the old :focus-visible rule.
        if (typeof node?.matches === 'function' && node.matches(':focus-visible')) return
        hideTip()
      }
      const tipHandlers = (text) => ({
        // Touch has no hover: ignore synthetic hover events, and toggle the
        // tip on tap so price/unit explanations stay readable on phones.
        onPointerEnter: (event) => {
          if (event?.pointerType === 'touch') return
          showTip(event, text)
        },
        onPointerLeave: (event) => {
          if (event?.pointerType === 'touch') return
          tipLeave(event)
        },
        onPointerDown: (event) => {
          if (event?.pointerType !== 'touch') return
          event.stopPropagation?.()
          const current = event.currentTarget
          const rect = current?.getBoundingClientRect?.()
          const showing = tip !== null && tip.text === text && rect !== undefined &&
            tip.rect.left === rect.left && tip.rect.top === rect.top
          if (showing) hideTip()
          else showTip(event, text)
        },
        onFocus: (event) => tipFocus(event, text),
        onBlur: hideTip,
      })
      const panelId = useId()
      const closeTimer = useRef(null)
      // Escape moves focus back to the trigger; that focus event must close,
      // not re-open, the panel it just dismissed.
      const skipFocusOpen = useRef(false)
      const [mode, setModeState] = useState(initialMode)
      useEffect(() => subscribeMode((next) => setModeState(next)), [])
      const [drag, setDrag] = useState({ active: false, dragging: false, offset: 0 })
      const switchRef = useRef(null)
      const dragRef = useRef(null)
      const suppressClick = useRef(false)
      const releaseDragWindowListeners = () => {
        dragRef.windowCleanup?.()
        dragRef.windowCleanup = null
      }
      const [currency, setCurrencyState] = useState(initialCurrency)
      useEffect(() => subscribeCurrency((next) => setCurrencyState(currencyOf(next).code)), [])
      const [currencyOpen, setCurrencyOpen] = useState(false)
      const [currencyPlacement, setCurrencyPlacement] = useState(null)
      const [currencyActive, setCurrencyActive] = useState(null)
      const currencyTriggerRef = useRef(null)
      const currencyMenuRef = useRef(null)
      const currencyOpenRef = useRef(false)
      const currencyMenuId = useId()
      const [statsScope, setStatsScope] = useState(initialScope)
      useEffect(() => subscribeScope((next) => setStatsScope(next)), [])
      const [scopeOpen, setScopeOpen] = useState(false)
      const [scopePlacement, setScopePlacement] = useState(null)
      const [scopeActive, setScopeActive] = useState(null)
      const scopeTriggerRef = useRef(null)
      const scopeMenuRef = useRef(null)
      const scopeOpenRef = useRef(false)
      const scopeMenuId = useId()
      const selectedScope = STATS_SCOPES.find((item) => item.value === statsScope) ?? STATS_SCOPES[0]
      const closeScopeMenu = () => {
        scopeOpenRef.current = false
        setScopeOpen(false)
        setScopePlacement(null)
        setScopeActive(null)
      }
      const openScopeMenu = () => {
        cancelClose()
        if (currencyOpenRef.current) closeCurrencyMenu()
        const index = STATS_SCOPES.findIndex((item) => item.value === statsScope)
        setScopeActive(index < 0 ? 0 : index)
        scopeOpenRef.current = true
        setScopeOpen(true)
      }
      const toggleScopeMenu = () => {
        if (scopeOpenRef.current) closeScopeMenu()
        else openScopeMenu()
      }
      const chooseScope = (value) => {
        rememberScope(value)
        setStatsScope(value)
        closeScopeMenu()
      }
      const onScopeKeyDown = (event) => {
        const key = event.key
        if (key === 'ArrowDown' || key === 'ArrowUp') {
          event.preventDefault?.()
          if (!scopeOpenRef.current) {
            openScopeMenu()
            return
          }
          const delta = key === 'ArrowDown' ? 1 : -1
          setScopeActive((index) => {
            const base = index ?? STATS_SCOPES.findIndex((item) => item.value === statsScope)
            const from = base < 0 ? 0 : base
            return (from + delta + STATS_SCOPES.length) % STATS_SCOPES.length
          })
          return
        }
        if (key === 'Home' || key === 'End') {
          if (!scopeOpenRef.current) return
          event.preventDefault?.()
          setScopeActive(key === 'Home' ? 0 : STATS_SCOPES.length - 1)
          return
        }
        if (key === 'Enter' || key === ' ') {
          event.preventDefault?.()
          if (scopeOpenRef.current) {
            chooseScope((STATS_SCOPES[scopeActive] ?? selectedScope).value)
          } else {
            openScopeMenu()
          }
        }
      }
      const selectCurrency = (next) => {
        const info = currencyOf(next)
        rememberCurrency(info.code)
        setCurrencyState(info.code)
      }
      const label = describeUsage(name, usage, segments)
      const cancelClose = () => {
        if (closeTimer.current !== null) {
          clearTimeout(closeTimer.current)
          closeTimer.current = null
        }
      }
      const show = () => {
        cancelClose()
        setOpen(true)
      }
      const onTriggerFocus = () => {
        if (skipFocusOpen.current) {
          skipFocusOpen.current = false
          return
        }
        show()
      }
      // A short grace period lets the pointer cross the gap between the
      // button and the portaled panel without dismissing it.
      const scheduleClose = () => {
        cancelClose()
        closeTimer.current = setTimeout(() => {
          closeTimer.current = null
          if (panelRef.pointerInside) return
          setOpen(false)
        }, 180)
      }
      const hoverable = (event) => event.pointerType !== 'touch'

      const closeCurrencyMenu = () => {
        currencyOpenRef.current = false
        setCurrencyOpen(false)
        setCurrencyPlacement(null)
        setCurrencyActive(null)
      }
      const openCurrencyMenu = () => {
        cancelClose()
        if (scopeOpenRef.current) closeScopeMenu()
        const index = CURRENCIES.findIndex((item) => item.code === currency)
        setCurrencyActive(index < 0 ? 0 : index)
        currencyOpenRef.current = true
        setCurrencyOpen(true)
      }
      const toggleCurrencyMenu = () => {
        if (currencyOpenRef.current) closeCurrencyMenu()
        else openCurrencyMenu()
      }
      const chooseCurrency = (code) => {
        selectCurrency(code)
        closeCurrencyMenu()
      }
      // A closed popover never leaves its currency list behind. This also
      // covers opening a sibling strip, which closes this panel via OPEN_PANELS.
      useEffect(() => {
        if (!open) {
          if (currencyOpenRef.current) closeCurrencyMenu()
          if (scopeOpenRef.current) closeScopeMenu()
        }
      }, [open])
      const onCurrencyKeyDown = (event) => {
        const key = event.key
        if (key === 'ArrowDown' || key === 'ArrowUp') {
          event.preventDefault?.()
          if (!currencyOpenRef.current) {
            const index = CURRENCIES.findIndex((item) => item.code === currency)
            setCurrencyActive(index < 0 ? 0 : index)
            cancelClose()
            currencyOpenRef.current = true
            setCurrencyOpen(true)
            return
          }
          const delta = key === 'ArrowDown' ? 1 : -1
          setCurrencyActive((index) => {
            // Pointer hover is cleared when the pointer leaves the list; the next
            // keyboard step then restarts from the currently selected currency.
            const base = index ?? CURRENCIES.findIndex((item) => item.code === currency)
            const from = base < 0 ? 0 : base
            return (from + delta + CURRENCIES.length) % CURRENCIES.length
          })
          return
        }
        if (key === 'Home' || key === 'End') {
          if (!currencyOpenRef.current) return
          event.preventDefault?.()
          setCurrencyActive(key === 'Home' ? 0 : CURRENCIES.length - 1)
          return
        }
        if (key === 'Enter' || key === ' ') {
          event.preventDefault?.()
          if (currencyOpenRef.current) {
            chooseCurrency((CURRENCIES[currencyActive] ?? currencyOf(currency)).code)
          } else {
            openCurrencyMenu()
          }
        }
      }

      useEffect(() => () => {
        cancelClose()
        releaseDragWindowListeners()
      }, [])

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
        const inCurrencyMenu = (target) =>
          Boolean(currencyOpenRef.current && currencyMenuRef.current?.contains(target))
        const inScopeMenu = (target) =>
          Boolean(scopeOpenRef.current && scopeMenuRef.current?.contains(target))
        const inOpenMenu = (target) => inCurrencyMenu(target) || inScopeMenu(target)
        const onPointerDown = (event) => {
          if (
            currencyOpenRef.current &&
            !inCurrencyMenu(event.target) &&
            !currencyTriggerRef.current?.contains(event.target)
          ) {
            closeCurrencyMenu()
          }
          if (
            scopeOpenRef.current &&
            !inScopeMenu(event.target) &&
            !scopeTriggerRef.current?.contains(event.target)
          ) {
            closeScopeMenu()
          }
          if (!inside(event.target) && !inOpenMenu(event.target)) setOpen(false)
        }
        const onFocusIn = (event) => {
          if (
            currencyOpenRef.current &&
            !currencyTriggerRef.current?.contains(event.target) &&
            !currencyMenuRef.current?.contains(event.target)
          ) {
            closeCurrencyMenu()
          }
          if (
            scopeOpenRef.current &&
            !scopeTriggerRef.current?.contains(event.target) &&
            !scopeMenuRef.current?.contains(event.target)
          ) {
            closeScopeMenu()
          }
          if (!inside(event.target) && !inOpenMenu(event.target)) setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          // Escape belongs to the open popover: do not let the shell also
          // handle it (back out of a dialog, close a drawer, ...).
          event.preventDefault()
          event.stopPropagation()
          if (currencyOpenRef.current) {
            // First Escape only dismisses the open list, keeping the panel.
            closeCurrencyMenu()
            currencyTriggerRef.current?.focus?.({ preventScroll: true })
            return
          }
          if (scopeOpenRef.current) {
            closeScopeMenu()
            scopeTriggerRef.current?.focus?.({ preventScroll: true })
            return
          }
          setOpen(false)
          if (triggerRef.current && document.activeElement !== triggerRef.current) {
            skipFocusOpen.current = true
            triggerRef.current.focus?.({ preventScroll: true })
          }
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('focusin', onFocusIn)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('focusin', onFocusIn)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      // Keyboard/click focus enters the dialog once its placement is known;
      // hover-only opening deliberately leaves focus where the user had it.
      useEffect(() => {
        if (!open || placement === null) return
        if (panelRef.focusEntered) return
        panelRef.focusEntered = true
        const panel = panelRef.current
        if (panel === null || document.activeElement !== triggerRef.current) return
        const focusable = typeof panel.querySelectorAll === 'function'
          ? [...panel.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
            .filter((node) => typeof node.closest !== 'function' || !node.closest('[aria-hidden="true"]'))
          : []
        ;(focusable[0] ?? panel).focus?.({ preventScroll: true })
      }, [open, placement])

      // Focus trap: Tab cycles inside the dialog instead of walking out and
      // closing it. Portalled currency/scope menus keep focus on their trigger.
      useEffect(() => {
        if (!open) {
          panelRef.focusEntered = false
          return undefined
        }
        const onTab = (event) => {
          if (event.key !== 'Tab') return
          const panel = panelRef.current
          if (panel === null) return
          const focusable = typeof panel.querySelectorAll === 'function'
            ? [...panel.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
              .filter((node) => typeof node.closest !== 'function' || !node.closest('[aria-hidden="true"]'))
            : []
          if (focusable.length === 0) {
            event.preventDefault?.()
            panel.focus?.({ preventScroll: true })
            return
          }
          const active = document.activeElement
          const index = focusable.indexOf(active)
          if (index < 0) {
            event.preventDefault?.()
            focusable[event.shiftKey ? focusable.length - 1 : 0].focus?.({ preventScroll: true })
            return
          }
          if (event.shiftKey && index === 0) {
            event.preventDefault?.()
            focusable[focusable.length - 1].focus?.({ preventScroll: true })
          } else if (!event.shiftKey && index === focusable.length - 1) {
            event.preventDefault?.()
            focusable[0].focus?.({ preventScroll: true })
          }
        }
        document.addEventListener('keydown', onTab, true)
        return () => document.removeEventListener('keydown', onTab, true)
      }, [open])

      // Fixed-position placement in viewport pixels. Prefer above the trigger
      // and centred on it horizontally; flip below when there is no room above,
      // and keep a 12px window inset on every side. The panel's height is the
      // taller of the two stacked views, so switching views does not move it.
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
          let left = Math.max(
            margin,
            Math.min(rect.left + (rect.width - width) / 2, vw - width - margin),
          )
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

      // The currency list lives in its own portal outside the scrolling panel.
      // It opens upward from the footer trigger, flipping below when needed.
      useLayoutEffect(() => {
        if (!currencyOpen) {
          setCurrencyPlacement(null)
          return undefined
        }
        const place = () => {
          const trigger = currencyTriggerRef.current
          const menu = currencyMenuRef.current
          if (trigger === null || menu === null) return
          const rect = trigger.getBoundingClientRect()
          const vw = window.innerWidth
          const vh = window.innerHeight
          const margin = 12
          const width = menu.offsetWidth
          const height = menu.offsetHeight
          const left = Math.max(margin, Math.min(rect.right - width, vw - width - margin))
          let top = rect.top - height - 6
          if (top < margin) {
            const below = rect.bottom + 6
            top = below + height <= vh - margin ? below : Math.max(margin, vh - height - margin)
          }
          setCurrencyPlacement((previous) =>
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
        panelRef.current?.addEventListener('scroll', place)
        let observer
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(place)
          if (currencyMenuRef.current !== null) observer.observe(currencyMenuRef.current)
        }
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
          panelRef.current?.removeEventListener('scroll', place)
          observer?.disconnect()
        }
      }, [currencyOpen])

      // Keep the keyboard-highlighted row visible when the list must scroll.
      useEffect(() => {
        if (!currencyOpen || typeof document === 'undefined' || !document.getElementById) return
        const option = CURRENCIES[currencyActive]
        if (!option) return
        document.getElementById(`${currencyMenuId}-opt-${option.code}`)?.scrollIntoView?.({ block: 'nearest' })
      }, [currencyOpen, currencyActive, currencyMenuId])

      // The scope list uses the same portaled, trigger-aligned geometry as the
      // currency list, so both footer pickers feel like one control family.
      useLayoutEffect(() => {
        if (!scopeOpen) {
          setScopePlacement(null)
          return undefined
        }
        const place = () => {
          const trigger = scopeTriggerRef.current
          const menu = scopeMenuRef.current
          if (trigger === null || menu === null) return
          const rect = trigger.getBoundingClientRect()
          const vw = window.innerWidth
          const vh = window.innerHeight
          const margin = 12
          const width = menu.offsetWidth
          const height = menu.offsetHeight
          const left = Math.max(margin, Math.min(rect.right - width, vw - width - margin))
          let top = rect.top - height - 6
          if (top < margin) {
            const below = rect.bottom + 6
            top = below + height <= vh - margin ? below : Math.max(margin, vh - height - margin)
          }
          setScopePlacement((previous) =>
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
        panelRef.current?.addEventListener('scroll', place)
        let observer
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(place)
          if (scopeMenuRef.current !== null) observer.observe(scopeMenuRef.current)
        }
        return () => {
          window.removeEventListener('resize', place)
          window.removeEventListener('scroll', place, true)
          panelRef.current?.removeEventListener('scroll', place)
          observer?.disconnect()
        }
      }, [scopeOpen])

      useEffect(() => {
        if (!scopeOpen || typeof document === 'undefined' || !document.getElementById) return
        const option = STATS_SCOPES[scopeActive]
        if (!option) return
        document.getElementById(`${scopeMenuId}-opt-${option.value}`)?.scrollIntoView?.({ block: 'nearest' })
      }, [scopeOpen, scopeActive, scopeMenuId])

      // Declared after the pre-existing hooks so positional hook-slot tests and
      // hot-reload state keep their original layout; tooltip state is independent.
      const [tip, setTip] = useState(null)
      const [tipPos, setTipPos] = useState(null)
      const tipRef = useRef(null)

      // A tooltip belongs to the view it was opened from: switching view, scope,
      // currency or closing the panel must not leave an orphaned floating tip.
      useEffect(() => {
        setTip(null)
        setTipPos(null)
      }, [open, mode, currency, statsScope])

      // Measure the portalled tip once it mounts, then clamp it inside the
      // viewport and flip it below the anchor when there is no room above.
      useLayoutEffect(() => {
        if (tip === null) return
        const node = tipRef.current
        if (!node || typeof node.getBoundingClientRect !== 'function') return
        const box = node.getBoundingClientRect()
        const vw = window.innerWidth
        const vh = window.innerHeight
        const center = tip.rect.left + tip.rect.width / 2
        const left = Math.max(8, Math.min(center - box.width / 2, vw - box.width - 8))
        let top = tip.rect.top - box.height - 8
        if (top < 8) top = Math.min(vh - box.height - 8, tip.rect.bottom + 8)
        top = Math.max(8, top)
        setTipPos((prev) => (prev !== null && prev.left === left && prev.top === top ? prev : { left, top }))
      }, [tip])

      const selectMode = (next) => {
        if (!VIEW_MODES.includes(next)) return
        rememberMode(next)
        setModeState(next)
      }

      // Slider drag: the whole switch is the drag surface. While dragging, the
      // thumb follows the pointer within one segment of travel; on release it
      // snaps to the nearest option. A plain click on a label still selects it.
      const onSwitchPointerDown = (event) => {
        if (event.button !== undefined && event.button !== 0) return
        const element = switchRef.current
        if (element === null) return
        releaseDragWindowListeners()
        const width = element.getBoundingClientRect?.().width ?? 0
        const travel = width > 0 ? (width - 4) / 2 : 50
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          travel,
          threshold: Math.max(8, travel * 0.35),
          startMode: mode,
          moved: 0,
          captured: false,
          dragging: false,
        }
        suppressClick.current = false
        // Do NOT capture the pointer yet: capturing on pointerdown retargets
        // the pointerup to the switch, so the label button under the pointer
        // never receives its click and tapping Token/cost would do nothing.
        // Capture only once a real drag crosses the snap threshold.
        // Window listeners catch a release/cancel that happens outside the
        // switch before capture begins, so the thumb cannot stay stuck.
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          const onWindowUp = (next) => {
            const current = dragRef.current
            if (current === null || (next.pointerId !== undefined && current.pointerId !== undefined && next.pointerId !== current.pointerId)) return
            endSwitchDrag(next)
          }
          const onWindowCancel = (next) => {
            const current = dragRef.current
            if (current === null || (next.pointerId !== undefined && current.pointerId !== undefined && next.pointerId !== current.pointerId)) return
            cancelSwitchDrag(next)
          }
          window.addEventListener('pointerup', onWindowUp, true)
          window.addEventListener('pointercancel', onWindowCancel, true)
          dragRef.windowCleanup = () => {
            window.removeEventListener('pointerup', onWindowUp, true)
            window.removeEventListener('pointercancel', onWindowCancel, true)
          }
        }
        setDrag({ active: true, dragging: false, offset: 0 })
      }
      const onSwitchPointerMove = (event) => {
        const state = dragRef.current
        if (state === null) return
        if (event.pointerId !== undefined && state.pointerId !== undefined && event.pointerId !== state.pointerId) return
        const delta = event.clientX - state.startX
        state.moved = Math.max(state.moved, Math.abs(delta))
        if (!state.captured && state.moved >= state.threshold) {
          state.captured = true
          state.dragging = true
          try {
            switchRef.current?.setPointerCapture?.(state.pointerId)
          } catch {}
        }
        if (!state.dragging && state.moved <= 3) return
        const max = state.travel + 2
        const offset = Math.max(-max, Math.min(max, delta))
        setDrag({ active: true, dragging: state.dragging, offset })
      }
      const endSwitchDrag = (event) => {
        const state = dragRef.current
        if (state === null) return
        if (event?.pointerId !== undefined && state.pointerId !== undefined && event.pointerId !== state.pointerId) return
        dragRef.current = null
        releaseDragWindowListeners()
        if (state.captured) {
          try {
            switchRef.current?.releasePointerCapture?.(state.pointerId)
          } catch {}
        }
        const delta = (event.clientX ?? state.startX) - state.startX
        if (state.dragging) {
          let next = state.startMode
          if (delta <= -state.threshold) next = 'token'
          else if (delta >= state.threshold) next = 'cost'
          // A drag still ends with a browser click on the label under the
          // pointer. Swallow only that immediately following click; a later
          // deliberate click must work even if the browser skipped it.
          suppressClick.current = true
          setTimeout(() => {
            suppressClick.current = false
          }, 0)
          selectMode(next)
        } else {
          // A plain click can jitter a few pixels without becoming a drag.
          // Select the label under the pointer on pointerup so such a click
          // still switches even when the browser's own click is suppressed
          // by that tiny movement. The following button click is idempotent.
          const target = event.target?.closest?.('[data-mode]')
          const clicked = target?.getAttribute?.('data-mode')
          if (clicked === 'token' || clicked === 'cost') selectMode(clicked)
        }
        setDrag({ active: false, dragging: false, offset: 0 })
      }
      const cancelSwitchDrag = (event) => {
        const state = dragRef.current
        if (state === null) return
        if (event?.pointerId !== undefined && state.pointerId !== undefined && event.pointerId !== state.pointerId) return
        dragRef.current = null
        releaseDragWindowListeners()
        if (state.captured) {
          try {
            switchRef.current?.releasePointerCapture?.(state.pointerId)
          } catch {}
        }
        // A cancelled pointer is not a selection: snap back to the mode the
        // drag started from without swallowing the next deliberate click.
        setDrag({ active: false, dragging: false, offset: 0 })
      }
      const onSwitchKeyDown = (event) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault?.()
          const next =
            event.key === 'ArrowLeft' || event.key === 'Home'
              ? 'token'
              : 'cost'
          selectMode(next)
          if (event.currentTarget?.querySelector) {
            event.currentTarget.querySelector(`[data-mode="${next}"]`)?.focus?.()
          }
        }
      }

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
          onPointerEnter: (event) => {
            panelRef.pointerInside = true
            if (hoverable(event)) show()
          },
          onPointerLeave: (event) => {
            if (!hoverable(event)) return
            panelRef.pointerInside = false
            scheduleClose()
          },
          onFocus: onTriggerFocus,
          onBlur: (event) => {
            if (!panelRef.current?.contains(event.relatedTarget)) scheduleClose()
          },
          // Touch has no hover: a tap opens and an outside tap dismisses it.
          onClick: show,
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

      // The closed strip repeats its render on every chat update. Derive the
      // model/price rows and build the panel VDOM only while it is visible.
      const renderPanel = () => {
        const hit = cacheHit(usage)
        const total = segments.reduce((sum, segment) => sum + segment.tokens, 0)
        const model = modelNameOf(usage)
        const provider = providerNameOf(usage)
        const perf = (statsScope === 'session' ? sessionPerformance : performance) ?? { tps: null, ttft: null }
        const perfHelp = statsScope === 'session'
          ? {
              tps: '本会话已计时轮次的生成平均速度，按生成时长加权汇总',
              ttft: '本会话已计时轮次的首 token 延迟平均值',
            }
          : {
              tps: '本轮生成的平均速度，从收到首个 token 后开始计算',
              ttft: '本轮从发起请求到收到首个 token 的时间',
            }
      // Prefer the first model step's clock over the Turn's submission clock:
      // a long tool run before the first request must not move billing into a
      // peak window. Turns without trajectory timing fall back to turn.start.
      const billingAt = performance?.startedAt ?? startedAt ?? null
        const pricing = pricingFor(usage, billingAt)
        const period = pricingPeriod(pricing)
        const pricingItems = pricingItemsOf(pricing, currency)
        const costRows = costRowsOf(usage, pricing, currency)
        const costTotal = pricing === null ? null : costRows.reduce((sum, row) => sum + row.cost, 0)
        const averagePrice =
          costTotal !== null && total > 0 ? (costTotal / total) * 1e6 : null
        const routeModels = uniqueStrings(
          (Array.isArray(usage?.routes) ? usage.routes : []).map((route) =>
            typeof route?.model === 'string' ? priceKey(route.model) : null,
          ),
        )
        const costMessage = pricing !== null
          ? null
          : routeModels.length > 1
            ? '本轮涉及多个模型，无法按单一价目计算'
            : model === null
              ? '本轮未提供模型信息，无法匹配定价'
              : '未配置当前模型定价，请在 pricing.json 中补充'

        const switchIndex = mode === 'cost' ? 1 : 0
        const thumbOffset = drag.active ? drag.offset : 0
        const switchControl = h(
          'div',
          {
            ref: switchRef,
            className: 'dsh-tb-switch',
            'data-dragging': drag.dragging ? 'true' : 'false',
            role: 'radiogroup',
            'aria-label': '统计口径',
            onPointerDown: onSwitchPointerDown,
            onPointerMove: onSwitchPointerMove,
            onPointerUp: endSwitchDrag,
            onPointerCancel: cancelSwitchDrag,
            onKeyDown: onSwitchKeyDown,
          },
          h('span', {
            className: 'dsh-tb-switch-thumb',
            'aria-hidden': 'true',
            style: {
              transform: `translateX(calc(${switchIndex * 100}% + ${thumbOffset}px))`,
            },
          }),
          ['token', 'cost'].map((value, index) =>
            h(
              'button',
              {
                key: value,
                type: 'button',
                role: 'radio',
                'aria-checked': mode === value,
                'data-mode': value,
                tabIndex: mode === value ? 0 : -1,
                className: 'dsh-tb-switch-btn',
                onClick: () => {
                  if (suppressClick.current) {
                    suppressClick.current = false
                    return
                  }
                  selectMode(value)
                },
              },
              index === 0 ? 'Token' : '费用',
            ),
          ),
        )

        const summary = (costView) =>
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
              h('dd', null, costView ? (costTotal === null ? '—' : formatMoney(costTotal, currency)) : formatTokens(total)),
            ),
            h(
              'div',
              { className: 'dsh-tb-summary-row' },
              h(
                'dt',
                null,
                'tok/s',
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tb-help',
                    'aria-label': perfHelp.tps,
                    'data-tip': perfHelp.tps,
                    ...tipHandlers(perfHelp.tps),
                  },
                  '?',
                ),
              ),
              h('dd', null, formatRate(perf.tps)),
            ),
            h(
              'div',
              { className: 'dsh-tb-summary-row' },
              h(
                'dt',
                null,
                'TTFT',
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-tb-help',
                    'aria-label': perfHelp.ttft,
                    'data-tip': perfHelp.ttft,
                    ...tipHandlers(perfHelp.ttft),
                  },
                  '?',
                ),
              ),
              h('dd', null, formatTtft(perf.ttft)),
            ),
          )

        const detailRows = (rows, costView) =>
          h(
            'div',
            { className: 'dsh-tb-rows' },
            rows.map((row) =>
              h(
                'div',
                { key: row.key, className: 'dsh-tb-row' },
                h('span', {
                  className: 'dsh-tb-row-dot',
                  'aria-hidden': 'true',
                  style: { background: row.color },
                }),
                h('span', { className: 'dsh-tb-row-name' }, row.label),
                h(
                  'span',
                  { className: 'dsh-tb-row-value' },
                  costView ? formatMoney(row.cost, currency) : formatTokens(row.tokens),
                ),
              ),
            ),
          )

        // One shared meta line and one shared strip sit above the stacked views.
        // The meta line is always present (empty in Token mode), so the strip and
        // the rows below it keep the same Y on every switch.
        const metaLine = h(
          'div',
          {
            className: 'dsh-tb-meta',
            'aria-hidden': mode !== 'cost' ? 'true' : undefined,
          },
          mode === 'cost'
            ? h(
                Fragment,
                null,
                h(
                  'div',
                  { className: 'dsh-tb-pricing' },
                  h(
                    'span',
                    {
                      className: 'dsh-tb-pricing-label',
                      'data-period': period?.key,
                      ...(pricing === null ? {} : {
                        tabIndex: 0,
                        'data-tip': pricingPeriodTip(pricing),
                        'aria-label': pricingPeriodTip(pricing),
                        ...tipHandlers(pricingPeriodTip(pricing)),
                      }),
                    },
                    period === null ? '定价' : period.label,
                  ),
                  pricingItems === null
                    ? h('span', { className: 'dsh-tb-price' }, '未配置')
                    : [
                        h(
                          'span',
                          { key: 'currency', className: 'dsh-tb-pricing-symbol' },
                          currencyOf(currency).symbol,
                        ),
                        ...pricingItems.map((item) =>
                        h(
                          'span',
                          {
                            key: item.key,
                            className: 'dsh-tb-price',
                            tabIndex: 0,
                            'data-tip': item.tip,
                            'aria-label': item.tip,
                            ...tipHandlers(item.tip),
                          },
                          h(
                            'span',
                            { className: 'dsh-tb-price-mark', 'aria-hidden': 'true' },
                            priceIcon(item.key),
                          ),
                          formatRateMoney(item.rate, currency, false),
                        ),
                      ),
                      ],
                ),
                averagePrice === null
                  ? null
                  : h(
                      'span',
                      {
                        className: 'dsh-tb-avg',
                        tabIndex: 0,
                        'data-tip': '每百万 token 的平均价格',
                        'aria-label': '每百万 token 的平均价格',
                        ...tipHandlers('每百万 token 的平均价格'),
                      },
                      h('span', { className: 'dsh-tb-avg-label' }, '平均单价'),
                      h('span', { className: 'dsh-tb-avg-value' }, formatMoney(averagePrice, currency)),
                    ),
              )
            : null,
        )

        const detailTrack = h(
          'div',
          { className: 'dsh-tb-panel-track', 'aria-hidden': 'true' },
          segments.map((segment) =>
            h('span', {
              key: segment.key,
              className: 'dsh-tb-panel-seg',
              style: { flexGrow: segment.weight, background: segment.color },
            }),
          ),
        )

        const activeScope = scopeActive === null ? null : STATS_SCOPES[scopeActive] ?? null
        const scopeControl = h(
          'span',
          { className: 'dsh-tb-scope' },
          h(
            'button',
            {
              ref: scopeTriggerRef,
              type: 'button',
              className: 'dsh-tb-scope-trigger',
              'data-scope': statsScope,
              'aria-label': `统计范围，当前 ${selectedScope.label}`,
              'aria-haspopup': 'listbox',
              'aria-expanded': scopeOpen,
              'aria-controls': scopeOpen ? scopeMenuId : undefined,
              'aria-activedescendant': scopeOpen && activeScope !== null ? `${scopeMenuId}-opt-${activeScope.value}` : undefined,
              title: '统计 tok/s 与 TTFT 的范围',
              onClick: toggleScopeMenu,
              onKeyDown: onScopeKeyDown,
            },
            h('span', { className: 'dsh-tb-scope-value' }, selectedScope.label),
            h(
              'svg',
              {
                className: 'dsh-tb-scope-chevron',
                viewBox: '0 0 24 24',
                width: 12,
                height: 12,
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 2,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': 'true',
                focusable: 'false',
              },
              h('path', { d: 'm6 9 6 6 6-6' }),
            ),
          ),
        )

        const tokenView = h(
          'div',
          { className: 'dsh-tb-view', 'aria-hidden': mode !== 'token' },
          detailRows(segments, false),
          h('div', { className: 'dsh-tb-divider', 'aria-hidden': 'true' }),
          summary(false),
          h(
            'div',
            { className: 'dsh-tb-footer' },
            h('div', { className: 'dsh-tb-note' }, selectedScope.note),
            scopeControl,
          ),
        )

        const currentCurrency = currencyOf(currency)
        const activeCurrency = currencyActive === null ? null : CURRENCIES[currencyActive] ?? null
        const currencyControl = h(
          'span',
          { className: 'dsh-tb-currency' },
          h(
            'button',
            {
              ref: currencyTriggerRef,
              type: 'button',
              className: 'dsh-tb-currency-trigger',
              'data-currency': currency,
              'aria-label': `计价货币，当前 ${currentCurrency.code} ${currentCurrency.label}`,
              'aria-haspopup': 'listbox',
              'aria-expanded': currencyOpen,
              'aria-controls': currencyOpen ? currencyMenuId : undefined,
              'aria-activedescendant': currencyOpen && activeCurrency !== null ? `${currencyMenuId}-opt-${activeCurrency.code}` : undefined,
              title: '按固定汇率换算，非实时汇率',
              onClick: toggleCurrencyMenu,
              onKeyDown: onCurrencyKeyDown,
            },
            h('span', { className: 'dsh-tb-currency-value' }, `${currentCurrency.code} ${currentCurrency.label}`),
            h(
              'svg',
              {
                className: 'dsh-tb-currency-chevron',
                viewBox: '0 0 24 24',
                width: 12,
                height: 12,
                fill: 'none',
                stroke: 'currentColor',
                strokeWidth: 2,
                strokeLinecap: 'round',
                strokeLinejoin: 'round',
                'aria-hidden': 'true',
                focusable: 'false',
              },
              h('path', { d: 'm6 9 6 6 6-6' }),
            ),
          ),
        )

        const costView = h(
          'div',
          { className: 'dsh-tb-view', 'aria-hidden': mode !== 'cost' },
          costMessage !== null
            ? h('div', { className: 'dsh-tb-status', role: 'status' }, costMessage)
            : detailRows(costRows, true),
          h('div', { className: 'dsh-tb-divider', 'aria-hidden': 'true' }),
          summary(true),
          h(
            'div',
            { className: 'dsh-tb-footer' },
            h(
              'div',
              { className: 'dsh-tb-note' },
              pricingNoteOf(pricing, currency, period),
            ),
            currencyControl,
          ),
        )

          const scopeMenu = scopeOpen
            ? createPortal(
                h(
                  'div',
                  {
                    ref: scopeMenuRef,
                    id: scopeMenuId,
                    role: 'listbox',
                    'aria-label': '统计范围',
                    'aria-activedescendant': activeScope !== null ? `${scopeMenuId}-opt-${activeScope.value}` : undefined,
                    className: 'dsh-tb-scope-menu',
                    onPointerEnter: (event) => {
                      if (hoverable(event)) cancelClose()
                    },
                    onPointerLeave: (event) => {
                      if (hoverable(event)) {
                        setScopeActive(null)
                        scheduleClose()
                      }
                    },
                    style: {
                      left: scopePlacement === null ? 0 : scopePlacement.left,
                      top: scopePlacement === null ? 0 : scopePlacement.top,
                      visibility: scopePlacement === null ? 'hidden' : 'visible',
                    },
                  },
                  STATS_SCOPES.map((item, index) =>
                    h(
                      'div',
                      {
                        key: item.value,
                        id: `${scopeMenuId}-opt-${item.value}`,
                        role: 'option',
                        'aria-selected': item.value === statsScope,
                        'data-scope': item.value,
                        'data-active': index === scopeActive ? 'true' : undefined,
                        className: 'dsh-tb-scope-option',
                        onPointerEnter: () => setScopeActive(index),
                        onClick: () => chooseScope(item.value),
                      },
                      h('span', { className: 'dsh-tb-scope-label' }, item.label),
                      item.value === statsScope
                        ? h(
                            'svg',
                            {
                              className: 'dsh-tb-scope-check',
                              viewBox: '0 0 24 24',
                              width: 13,
                              height: 13,
                              fill: 'none',
                              stroke: 'currentColor',
                              strokeWidth: 2.2,
                              strokeLinecap: 'round',
                              strokeLinejoin: 'round',
                              'aria-hidden': 'true',
                              focusable: 'false',
                            },
                            h('path', { d: 'm5 12 4 4 10-10' }),
                          )
                        : h('span', { className: 'dsh-tb-scope-check-slot', 'aria-hidden': 'true' }),
                    ),
                  ),
                ),
                document.body,
              )
            : null
          const currencyMenu = currencyOpen
            ? createPortal(
                h(
                  'div',
                  {
                    ref: currencyMenuRef,
                    id: currencyMenuId,
                    role: 'listbox',
                    'aria-label': '计价货币',
                    'aria-activedescendant': activeCurrency !== null ? `${currencyMenuId}-opt-${activeCurrency.code}` : undefined,
                    className: 'dsh-tb-currency-menu',
                    onPointerEnter: (event) => {
                      if (hoverable(event)) cancelClose()
                    },
                    onPointerLeave: (event) => {
                      if (hoverable(event)) {
                        setCurrencyActive(null)
                        scheduleClose()
                      }
                    },
                    style: {
                      left: currencyPlacement === null ? 0 : currencyPlacement.left,
                      top: currencyPlacement === null ? 0 : currencyPlacement.top,
                      visibility: currencyPlacement === null ? 'hidden' : 'visible',
                    },
                  },
                  CURRENCIES.map((item, index) =>
                    h(
                      'div',
                      {
                        key: item.code,
                        id: `${currencyMenuId}-opt-${item.code}`,
                        role: 'option',
                        'aria-selected': item.code === currency,
                        'data-currency': item.code,
                        'data-active': index === currencyActive ? 'true' : undefined,
                        className: 'dsh-tb-currency-option',
                        onPointerEnter: () => setCurrencyActive(index),
                        onClick: () => chooseCurrency(item.code),
                      },
                      h('span', { className: 'dsh-tb-currency-code' }, item.code),
                      h('span', { className: 'dsh-tb-currency-label' }, item.label),
                      item.code === currency
                        ? h(
                            'svg',
                            {
                              className: 'dsh-tb-currency-check',
                              viewBox: '0 0 24 24',
                              width: 13,
                              height: 13,
                              fill: 'none',
                              stroke: 'currentColor',
                              strokeWidth: 2.2,
                              strokeLinecap: 'round',
                              strokeLinejoin: 'round',
                              'aria-hidden': 'true',
                              focusable: 'false',
                            },
                            h('path', { d: 'm5 12 4 4 10-10' }),
                          )
                        : h('span', { className: 'dsh-tb-currency-check-slot', 'aria-hidden': 'true' }),
                    ),
                  ),
                ),
                document.body,
              )
            : null
          return h(Fragment, null, createPortal(
              h(
                'div',
                {
                  ref: panelRef,
                  id: panelId,
                  role: 'dialog',
                  'aria-modal': 'true',
                  tabIndex: -1,
                  'aria-label': `${name}详情`,
                  className: 'dsh-tb-panel',
                  onPointerEnter: (event) => {
                    panelRef.pointerInside = true
                    if (hoverable(event)) cancelClose()
                  },
                  onPointerLeave: (event) => {
                    if (!hoverable(event)) return
                    panelRef.pointerInside = false
                    scheduleClose()
                  },
                  onPointerDown: (event) => {
                    cancelClose()
                    const target = event?.target
                    const anchor = typeof target?.closest === 'function'
                      ? target.closest('.dsh-tb-price,.dsh-tb-pricing-label,.dsh-tb-avg')
                      : null
                    if (tip !== null && anchor === null) hideTip()
                  },
                  onScroll: () => {
                    if (tip !== null) hideTip()
                  },
                  style: {
                    left: placement === null ? 0 : placement.left,
                    top: placement === null ? 0 : placement.top,
                    visibility: placement === null ? 'hidden' : 'visible',
                  },
                },
                h(
                  'div',
                  { className: 'dsh-tb-head' },
                  (() => {
                    const mark = vendorIcon(usage)
                    return h(
                      'span',
                      { className: 'dsh-tb-avatar', 'aria-hidden': 'true', 'data-vendor': mark.vendor ?? 'default', title: mark.label, style: { background: mark.background } },
                      h(
                        'svg',
                        { className: 'dsh-tb-vendor-icon', viewBox: '0 0 ' + mark.size + ' ' + mark.size, shapeRendering: 'crispEdges', focusable: 'false' },
                        mark.paths.map((path) => h('path', { key: path.color, d: path.d, fill: path.color })),
                      ),
                    )
                  })(),
                  h(
                    'div',
                    { className: 'dsh-tb-head-text' },
                    h('div', { className: 'dsh-tb-title' }, model === null ? name : model),
                    h('div', { className: 'dsh-tb-subtitle' }, model === null ? '当前回复' : provider ?? '当前回复'),
                  ),
                  switchControl,
                ),
                metaLine,
                detailTrack,
                h('div', { className: 'dsh-tb-stage' }, tokenView, costView),
              ),
              document.body,
          ), currencyMenu, scopeMenu, tip === null
            ? null
            : createPortal(
                h(
                  'div',
                  {
                    ref: tipRef,
                    role: 'tooltip',
                    className: 'dsh-tb-tip',
                    'data-open': tipPos === null ? 'false' : 'true',
                    style: tipPos === null ? { left: 0, top: 0 } : { left: tipPos.left, top: tipPos.top },
                  },
                  tip.text,
                ),
                document.body,
              ))
      }
      const panel = open ? renderPanel() : null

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

    function isUsageCount(value) {
      return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    }

    /**
     * Fallback for a closed Turn whose official tokenUsage was dropped.
     *
     * DSH's deriveTurnTokenUsage invalidates the whole Turn when one attempt
     * (for example an image-offload failure) finishes without usage. The
     * per-step assistant data still carries the provider usage of every
     * finalized attempt, so summing those rows restores the same totals for
     * the requests that actually reported usage.
     */
    function fallbackTurnUsage(steps) {
      if (!Array.isArray(steps) || steps.length === 0) return undefined
      const attempts = []
      for (const step of steps) {
        if (step === undefined || step === null) continue
        if (!isUsageCount(step.inputTokens) || !isUsageCount(step.outputTokens)) return undefined
        for (const key of ['cacheReadTokens', 'cacheWriteTokens']) {
          if (step[key] !== undefined && !isUsageCount(step[key])) return undefined
        }
        let total
        if (step.totalTokens !== undefined) {
          if (!isUsageCount(step.totalTokens)) return undefined
          total = step.totalTokens
        } else if (step.cacheReadTokens !== undefined && step.cacheWriteTokens !== undefined) {
          total = step.inputTokens + step.cacheReadTokens + step.cacheWriteTokens + step.outputTokens
          if (!Number.isSafeInteger(total)) return undefined
        } else {
          return undefined
        }
        attempts.push({ ...step, totalTokens: total })
      }
      if (attempts.length === 0) return undefined
      const sumKey = (key) => {
        let sum = 0
        for (const attempt of attempts) {
          sum += attempt[key] ?? 0
          if (!Number.isSafeInteger(sum)) return undefined
        }
        return sum
      }
      const uncachedInputTokens = sumKey('inputTokens')
      const outputTokens = sumKey('outputTokens')
      const totalTokens = sumKey('totalTokens')
      if (uncachedInputTokens === undefined || outputTokens === undefined || totalTokens === undefined) {
        return undefined
      }
      const read = attempts.map((attempt) => attempt.cacheReadTokens)
      const write = attempts.map((attempt) => attempt.cacheWriteTokens)
      const cacheReadTokens = read.every(isUsageCount) ? sumKey('cacheReadTokens') : undefined
      const cacheWriteTokens = write.every(isUsageCount) ? sumKey('cacheWriteTokens') : undefined
      return {
        uncachedInputTokens,
        outputTokens,
        totalTokens,
        ...(cacheReadTokens === undefined ? {} : { cacheReadTokens }),
        ...(cacheWriteTokens === undefined ? {} : { cacheWriteTokens }),
      }
    }

    function usageIndex(snapshot) {
      // Also keeps a non-object snapshot out of the WeakMap below.
      if (snapshot === null || typeof snapshot !== 'object') return undefined
      const cached = USAGE_INDEX.get(snapshot)
      if (cached !== undefined) return cached
      const index = new Map()
      const usageByTurn = new Map()
      const startedAtByTurn = new Map()
      const stepsByTurn = new Map()
      const assistantSteps = []
      const store = snapshot.nodes
      if (store !== null && typeof store === 'object' && typeof store.values === 'function') {
        for (const node of store.values()) {
          if (node === null || typeof node !== 'object' || node.kind !== 'assistant-step') continue
          assistantSteps.push(node)
          const number =
            typeof node.data?.turn === 'number' ? node.data.turn : node.data?.finalNode?.turn
          if (typeof number !== 'number') continue
          const usage = node.data?.usage ?? node.data?.finalNode?.usage
          if (usage !== undefined && usage !== null) {
            const list = stepsByTurn.get(number) ?? []
            if (!list.includes(usage)) list.push(usage)
            stepsByTurn.set(number, list)
          }
        }
      }
      const turns = snapshot.timeline?.turns
      if (turns !== undefined && turns !== null && typeof turns.values === 'function') {
        for (const turn of turns.values()) {
          const data = typeof turn?.data?.get === 'function' ? turn.data.get('turn-tail') : undefined
          if (data === undefined || data === null) continue
          // The Turn's own number keys its replies; a closing node that still
          // carries one names the same number.
          const number =
            typeof turn?.turn === 'number' ? turn.turn : data.closing?.finalNode?.turn
          // DSH drops tokenUsage when a failed attempt reports none. Fall back
          // to the Turn's finalized step usage so the strip and its detail
          // panel survive that upstream omission.
          const usage = data.tokenUsage ??
            (typeof number === 'number' ? fallbackTurnUsage(stepsByTurn.get(number)) : undefined)
          if (usage === undefined || usage === null) continue
          if (typeof number === 'number') {
            usageByTurn.set(number, usage)
            const startTime = turn?.start?.time
            if (typeof startTime === 'number' && Number.isFinite(startTime)) startedAtByTurn.set(number, startTime)
          }
          const messageId = data.closing?.finalNode?.messageId
          if (messageId !== undefined && messageId !== null && !index.has(messageId)) {
            // First writer wins: the strip must not flicker between Turns that
            // somehow share a closing message. The Turn number rides along so
            // timing can be resolved for the whole Turn in Trajectory.
            index.set(messageId, { usage, turn: number, startedAt: startedAtByTurn.get(number) })
          }
        }
      }
      // Current DSH (0.3.0-rc.2+) removed `snapshot.legacy`. A durable reply is
      // an `assistant-step` whose `data.finalNode` carries the message id the
      // assistant-actions seat receives; `data.turn` owns the Turn's usage.
      for (const node of assistantSteps) {
        const messageId = node.data?.finalNode?.messageId
        if (messageId === undefined || messageId === null || index.has(messageId)) continue
        const number =
          typeof node.data?.turn === 'number' ? node.data.turn : node.data?.finalNode?.turn
        const usage = usageByTurn.get(number)
        if (usage === undefined || usage === null) continue
        index.set(messageId, { usage, turn: number, startedAt: startedAtByTurn.get(number) })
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
          index.set(node.messageId, { usage, turn: node.turn, startedAt: startedAtByTurn.get(node.turn) })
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

    /** Equality for one indexed message entry (its Turn usage and Turn number). */
    function sameEntry(left, right) {
      if (left === right) return true
      if (left === undefined || left === null || right === undefined || right === null) return false
      return left.turn === right.turn && left.startedAt === right.startedAt && sameUsage(left.usage, right.usage)
    }

    function sameRoutes(left, right) {
      if (left === right) return true
      if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false
      return left.every((route, slot) =>
        route?.provider === right[slot]?.provider && route?.model === right[slot]?.model)
    }

    /** Equality for one Turn's derived performance, keeping closed strips out of the loop. */
    function samePerformance(left, right) {
      if (left === right) return true
      if (left === undefined || left === null || right === undefined || right === null) return false
      return left.tps === right.tps && left.ttft === right.ttft && left.startedAt === right.startedAt &&
        sameRoutes(left.routes, right.routes) && sameSessionPerformance(left.session, right.session)
    }

    function sameSessionPerformance(left, right) {
      if (left === right) return true
      if (left === undefined || left === null || right === undefined || right === null) return false
      return left.tps === right.tps && left.ttft === right.ttft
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
      const useTrajectory = props?.useTrajectory
      const messageId = props?.messageId
      if (typeof useChat !== 'function' || messageId === undefined || messageId === null) {
        return null
      }
      // The Trajectory hook is present on current DSH session seats; choosing
      // the seat here keeps each instance's hook list fixed for its lifetime.
      if (typeof useTrajectory === 'function') {
        return h(TurnBarSeatWithTrajectory, { useChat, useTrajectory, messageId })
      }
      return h(TurnBarSeat, { useChat, messageId })
    }

    /** The seat proper: one unconditional selector over this reply's Turn. */
    function TurnBarSeat({ useChat, messageId }) {
      const entry = useChat((snapshot) => usageIndex(snapshot)?.get(messageId), sameEntry)
      const usage = entry?.usage
      if (usage === undefined || usage === null) return null
      const segments = segmentsOf(usage)
      if (segments === null) return null
      return h(TokenBar, { name: '本轮用量', usage, segments, performance: null, startedAt: entry?.startedAt })
    }

    /**
     * Current-DSH seat: the Turn's usage from Chat and the whole Turn's
     * first-token latency and decode speed from Trajectory. Both hooks run
     * unconditionally; a host without Trajectory keeps the token panel with
     * em dashes for the two timing rows.
     */
    function TurnBarSeatWithTrajectory({ useChat, useTrajectory, messageId }) {
      const entry = useChat((snapshot) => usageIndex(snapshot)?.get(messageId), sameEntry)
      const turn = entry?.turn
      // Only the open panel prints speed/TTFT. The selector returns null while
      // closed, so streaming updates neither scan the Trajectory event list nor
      // re-render this seat; opening the panel flips the flag and fills it in.
      const [panelOpen, setPanelOpen] = useState(false)
      const timing = useTrajectory((snapshot) => {
        if (!panelOpen || typeof turn !== 'number') return null
        const turnPerformance = performanceOfTrajectory(snapshot, turn)
        const session = sessionPerformanceOfTrajectory(snapshot)
        if (turnPerformance === null && session === null) return null
        return { ...(turnPerformance ?? { tps: null, ttft: null, startedAt: null }), session }
      }, samePerformance)
      const performance = timing === null
        ? null
        : { tps: timing.tps, ttft: timing.ttft, routes: timing.routes, startedAt: timing.startedAt }
      const sessionPerformance = timing?.session ?? null
      const usage = entry?.usage
      if (usage === undefined || usage === null) return null
      const segments = segmentsOf(usage)
      if (segments === null) return null
      const hasRoutes = Array.isArray(usage.routes) && usage.routes.length > 0
      const shownUsage = hasRoutes || !Array.isArray(performance?.routes) || performance.routes.length === 0
        ? usage
        : { ...usage, routes: performance.routes }
      return h(TokenBar, {
        name: '本轮用量',
        usage: shownUsage,
        segments,
        performance,
        sessionPerformance,
        startedAt: entry?.startedAt,
        onOpenChange: setPanelOpen,
      })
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
;
;
