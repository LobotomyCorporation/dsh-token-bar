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
 .dsh-tb-avatar{display:inline-flex;align-items:center;justify-content:center;gap:2px;flex:none;width:32px;height:32px;border-radius:50%;background:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-avatar-bar{display:block;width:3px;border-radius:999px;background:rgba(255,255,255,.92)!important}
 .dsh-tb-avatar-bar:nth-child(1){height:8px}
 .dsh-tb-avatar-bar:nth-child(2){height:15px}
 .dsh-tb-avatar-bar:nth-child(3){height:11px}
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
 .dsh-tb-pricing-label{flex:none;color:var(--dsw-alias-label-tertiary)}
  .dsh-tb-pricing-symbol{flex:none;color:var(--dsw-alias-label-primary);font-weight:500}
 .dsh-tb-price{position:relative;display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;white-space:nowrap}
 .dsh-tb-price:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px;border-radius:4px}
 .dsh-tb-price-icon{display:block;flex:none;width:12px;height:12px;color:var(--dsw-alias-label-tertiary)}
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
 .dsh-tb-help::before{content:'';position:absolute;inset:-5px;border-radius:50%}
 .dsh-tb-help::after,.dsh-tb-price::after,.dsh-tb-avg::after{content:attr(data-tip);position:absolute;left:-4px;bottom:calc(100% + 9px);z-index:5;width:max-content;max-width:228px;padding:7px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;font-weight:400;line-height:18px;text-align:left;white-space:normal;pointer-events:none;opacity:0;visibility:hidden;transform:translateY(2px);transition:opacity .12s ease,transform .12s ease,visibility .12s}
 .dsh-tb-help:hover{color:var(--dsw-alias-label-secondary)}
 .dsh-tb-help:focus-visible{color:var(--dsw-alias-label-secondary);outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
 .dsh-tb-help:hover::after,.dsh-tb-help:focus-visible::after{opacity:1;visibility:visible;transform:translateY(0)}
 .dsh-tb-price::after{left:50%;transform:translateX(-50%) translateY(2px)}
 .dsh-tb-price:hover::after,.dsh-tb-price:focus-visible::after{opacity:1;visibility:visible;transform:translateX(-50%) translateY(0)}
  .dsh-tb-avg::after{left:auto;right:-4px;transform:translateY(2px)}
  .dsh-tb-avg:hover::after,.dsh-tb-avg:focus-visible::after{opacity:1;visibility:visible;transform:translateY(0)}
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
 .dsh-tb-currency-menu{box-sizing:border-box;position:fixed;z-index:1200;width:176px;max-height:min(304px,calc(100dvh - 24px));overflow-y:auto;padding:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1));backdrop-filter:var(--dsw-menu-backdrop-filter);-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent,0 8px 24px rgba(0,0,0,.14));color:var(--dsw-alias-label-primary);animation:dsh-tb-menu-in .14s ease}
 .dsh-tb-currency-option{display:flex;align-items:center;gap:8px;height:28px;padding:0 8px;border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:calc(var(--dsh-content-font-size-secondary,13px) - 3px);line-height:20px;cursor:pointer;user-select:none;-webkit-user-select:none}
 .dsh-tb-currency-option[data-active=true]{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100));color:var(--dsw-alias-label-primary)}
 .dsh-tb-currency-option[aria-selected=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500));font-weight:600}
 .dsh-tb-currency-option[aria-selected=true][data-active=true]{color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-currency-code{flex:none;width:30px;font-variant-numeric:tabular-nums;font-weight:600;letter-spacing:.01em}
 .dsh-tb-currency-label{flex:1;min-width:0;white-space:nowrap}
 .dsh-tb-currency-check{flex:none;color:var(--dsw-alias-state-business-primary,var(--dsw-static-blue-500))}
 .dsh-tb-currency-check-slot{flex:none;width:13px;height:13px}
@keyframes dsh-tb-menu-in{from{opacity:0;transform:translateY(3px) scale(.985)}to{opacity:1;transform:none}}
@keyframes dsh-tb-in{from{opacity:0;transform:translateY(4px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@media (hover:hover){
 .dsh-tb-root:hover{background:var(--dsw-alias-interactive-bg-hover)}
 .dsh-tb-currency-trigger:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsw-static-neutral-bluish-100))}
/* DSH's earlier Turn tails reveal their actions row on hover/focus only. While
   this strip's panel is open the row is its parent menu, so keep the whole
   row visible even after the pointer moves into the portalled panel. :has()
   scopes this to the row that owns the open strip; once the panel closes the
   row returns to DSH's native hover/focus reveal. */
[data-actions-reveal=hover] [data-clock=end]:has(.dsh-tb-root[aria-expanded=true]){opacity:1}
}
 @media (forced-colors:active){.dsh-tb-root:focus-visible{outline-color:Highlight}}
 @media (prefers-reduced-motion:reduce){.dsh-tb-seg,.dsh-tb-panel-seg,.dsh-tb-switch-thumb{transition:none}.dsh-tb-panel{animation:none}.dsh-tb-help::after,.dsh-tb-price::after,.dsh-tb-avg::after{transition:none}.dsh-tb-currency-chevron{transition:none}.dsh-tb-currency-menu{animation:none}}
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
     * Prices are maintained by hand in this table: USD per one million tokens
     * for each model id (the last path segment, lower-case). The initial rates
     * mirror the LobeHub DeepSeek V4 Flash reference screenshot; adjust them
     * here when a provider changes its list price.
     */
    const COST_CURRENCY = 'USD'
    const PRICE_TABLE = {
      'deepseek-v4.1-flash': { input: 0.3, cacheRead: 0.006, cacheWrite: 0.3, output: 1.2 },
      'deepseek-v4-flash': { input: 0.3, cacheRead: 0.006, cacheWrite: 0.3, output: 1.2 },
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

    /** Token bucket -> price-table field, in the strip's display order. */
    const PRICE_BUCKETS = [
      { key: 'input', tokens: 'uncachedInputTokens', label: '未缓存输入', color: BUCKETS[0].color },
      { key: 'cacheRead', tokens: 'cacheReadTokens', label: '缓存读取', color: BUCKETS[1].color },
      { key: 'output', tokens: 'outputTokens', label: '输出', color: BUCKETS[2].color },
      { key: 'cacheWrite', tokens: 'cacheWriteTokens', label: '缓存写入', color: BUCKETS[3].color },
    ]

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

    function priceKey(model) {
      return String(model).split('/').pop().trim().toLowerCase()
    }

    /** The single manual price row for this Turn, or null when unknown/mixed. */
    function pricingFor(usage) {
      const routes = Array.isArray(usage?.routes) ? usage.routes : []
      const keys = uniqueStrings(
        routes.map((route) => (typeof route?.model === 'string' ? priceKey(route.model) : null)),
      )
      if (keys.length !== 1) return null
      const entry = PRICE_TABLE[keys[0]]
      if (entry === null || typeof entry !== 'object') return null
      return {
        model: keys[0],
        input: num(entry.input),
        cacheRead: num(entry.cacheRead),
        output: num(entry.output),
        cacheWrite: num(entry.cacheWrite),
      }
    }

    /** Price-line items in the reference order: cached input, input, output. */
    function pricingItemsOf(pricing, currency = COST_CURRENCY) {
      if (pricing === null) return null
      const info = currencyOf(currency)
      return ['cacheRead', 'input', 'output'].map((key) => ({
        key,
        tip: `${PRICE_TIPS[key]} ${formatRateMoney(pricing[key] * info.rate, info.code)}/M`,
        rate: pricing[key] * info.rate,
      }))
    }

    /** Per-bucket cost for this Turn from its counts and the manual price row. */
    function costRowsOf(usage, pricing, currency = COST_CURRENCY) {
      if (pricing === null) return []
      const info = currencyOf(currency)
      return PRICE_BUCKETS.map((bucket) => {
        const tokens = num(usage?.[bucket.tokens])
        return {
          key: bucket.key,
          label: bucket.label,
          color: bucket.color,
          tokens,
          cost: (tokens / 1e6) * pricing[bucket.key] * info.rate,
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
        const current = index.get(turn) ?? { ttft: null, decodeMs: 0, outputTokens: 0, seen: new Set(), routes: [] }
        const key = typeof node.messageId === 'string' ? node.messageId : `${turn}:${node.step ?? node.seq}`
        if (current.seen.has(key)) continue
        current.seen.add(key)
        const source = node.providerMetadata ?? node.requestConfig
        if (typeof source?.provider === 'string' && source.provider.length > 0 &&
          typeof source?.model === 'string' && source.model.length > 0 &&
          !current.routes.some((route) => route.provider === source.provider && route.model === source.model)) {
          current.routes.push({ provider: source.provider, model: source.model })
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
      for (const [turn, item] of index) {
        result.set(turn, {
          tps: item.decodeMs > 0 && item.outputTokens > 0 ? item.outputTokens / (item.decodeMs / 1000) : null,
          ttft: item.ttft,
          ...(item.routes.length > 0 ? { routes: item.routes } : {}),
        })
      }
      TRAJECTORY_INDEX.set(snapshot, result)
      return result
    }

    function performanceOfTrajectory(snapshot, turn) {
      const index = trajectoryIndex(snapshot)
      return index === undefined ? null : index.get(Number(turn)) ?? null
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
    function TokenBar({ name, usage, segments, performance, onOpenChange }) {
      const [open, setOpen] = useState(false)
      // Let the seat know whether it is worth indexing Trajectory at all.
      useEffect(() => {
        onOpenChange?.(open)
      }, [open, onOpenChange])
      const [placement, setPlacement] = useState(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)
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
      const [currency, setCurrencyState] = useState(initialCurrency)
      useEffect(() => subscribeCurrency((next) => setCurrencyState(currencyOf(next).code)), [])
      const [currencyOpen, setCurrencyOpen] = useState(false)
      const [currencyPlacement, setCurrencyPlacement] = useState(null)
      const [currencyActive, setCurrencyActive] = useState(null)
      const currencyTriggerRef = useRef(null)
      const currencyMenuRef = useRef(null)
      const currencyOpenRef = useRef(false)
      const currencyMenuId = useId()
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
        if (!open && currencyOpenRef.current) closeCurrencyMenu()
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

      useEffect(() => () => cancelClose(), [])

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
        const onPointerDown = (event) => {
          if (
            currencyOpenRef.current &&
            !inCurrencyMenu(event.target) &&
            !currencyTriggerRef.current?.contains(event.target)
          ) {
            closeCurrencyMenu()
          }
          if (!inside(event.target) && !inCurrencyMenu(event.target)) setOpen(false)
        }
        const onFocusIn = (event) => {
          if (
            currencyOpenRef.current &&
            !currencyTriggerRef.current?.contains(event.target) &&
            !currencyMenuRef.current?.contains(event.target)
          ) {
            closeCurrencyMenu()
          }
          if (!inside(event.target) && !inCurrencyMenu(event.target)) setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          // Escape belongs to the open popover: do not let the shell also
          // handle it (back out of a dialog, close a drawer, ...).
          event.preventDefault()
          event.stopPropagation()
          if (currencyOpenRef.current) {
            // First Escape only dismisses the currency list, keeping the panel.
            closeCurrencyMenu()
            currencyTriggerRef.current?.focus?.({ preventScroll: true })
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
        setDrag({ active: true, dragging: false, offset: 0 })
      }
      const onSwitchPointerMove = (event) => {
        const state = dragRef.current
        if (state === null) return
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
        dragRef.current = null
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
            if (hoverable(event)) show()
          },
          onPointerLeave: (event) => {
            if (hoverable(event)) scheduleClose()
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
        const perf = performance ?? { tps: null, ttft: null }
        const pricing = pricingFor(usage)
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
              : '未配置当前模型定价，请在 PRICE_TABLE 中维护'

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
            onPointerCancel: endSwitchDrag,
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
                    'aria-label': '本轮生成的平均速度，从收到首个 token 后开始计算',
                    'data-tip': '本轮生成的平均速度，从收到首个 token 后开始计算',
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
                    'aria-label': '本轮从发起请求到收到首个 token 的时间',
                    'data-tip': '本轮从发起请求到收到首个 token 的时间',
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
                  h('span', { className: 'dsh-tb-pricing-label' }, '定价'),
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

        const tokenView = h(
          'div',
          { className: 'dsh-tb-view', 'aria-hidden': mode !== 'token' },
          detailRows(segments, false),
          h('div', { className: 'dsh-tb-divider', 'aria-hidden': 'true' }),
          summary(false),
          h(
            'div',
            { className: 'dsh-tb-footer' },
            h('div', { className: 'dsh-tb-note' }, '融合多种生成/等待间隔，按整轮统计'),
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
              currency === COST_CURRENCY
                ? '费用按人工维护价目表估算'
                : '费用按人工价目表与固定汇率估算',
            ),
            currencyControl,
          ),
        )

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
                  'aria-label': `${name}详情`,
                  className: 'dsh-tb-panel',
                  onPointerEnter: (event) => {
                    if (hoverable(event)) cancelClose()
                  },
                  onPointerLeave: (event) => {
                    if (hoverable(event)) scheduleClose()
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
          ), currencyMenu)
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
          if (typeof number === 'number') usageByTurn.set(number, usage)
          const messageId = data.closing?.finalNode?.messageId
          if (messageId !== undefined && messageId !== null && !index.has(messageId)) {
            // First writer wins: the strip must not flicker between Turns that
            // somehow share a closing message. The Turn number rides along so
            // timing can be resolved for the whole Turn in Trajectory.
            index.set(messageId, { usage, turn: number })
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
        index.set(messageId, { usage, turn: number })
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
          index.set(node.messageId, { usage, turn: node.turn })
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
      return left.turn === right.turn && sameUsage(left.usage, right.usage)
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
      return left.tps === right.tps && left.ttft === right.ttft && sameRoutes(left.routes, right.routes)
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
      return h(TokenBar, { name: '本轮用量', usage, segments, performance: null })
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
      const performance = useTrajectory((snapshot) => {
        if (!panelOpen || typeof turn !== 'number') return null
        return performanceOfTrajectory(snapshot, turn)
      }, samePerformance)
      const usage = entry?.usage
      if (usage === undefined || usage === null) return null
      const segments = segmentsOf(usage)
      if (segments === null) return null
      const hasRoutes = Array.isArray(usage.routes) && usage.routes.length > 0
      const shownUsage = hasRoutes || !Array.isArray(performance?.routes) || performance.routes.length === 0
        ? usage
        : { ...usage, routes: performance.routes }
      return h(TokenBar, { name: '本轮用量', usage: shownUsage, segments, performance, onOpenChange: setPanelOpen })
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
