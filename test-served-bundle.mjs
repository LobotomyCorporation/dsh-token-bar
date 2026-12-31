// Offline verification of the SERVED client bundle: run the module through
// the same loader handshake the browser uses, with a small React stub (the
// browser module table provides the real one), then render both seats with a
// fake projection hook and assert the segmented markup.
import { readFileSync } from 'node:fs'

// -- React stub: createElement produces plain trees we can walk -------------
function element(type, props, ...children) {
  return { $$el: true, type, key: props?.key ?? null, props: { ...props, children } }
}
// A render-local hook pair: a test may pass the same state object to a second
// render to simulate a hover/focus and see the popover open. Effects run after
// each render and a state change re-renders, so the seat's open-state handoff to
// the Trajectory selector behaves like React (placement and dismissal stay
// covered by the browser test).
let renderHooks = { values: [], cursor: 0, id: 0 }
let nextHookId = 0
let pendingEffects = []
function scheduleEffect(key, fn, deps) {
  const state = renderHooks
  state.effectState ??= {}
  const previous = state.effectState[key]
  const changed = !previous || !deps || !previous.deps || deps.some((dep, index) => !Object.is(dep, previous.deps[index]))
  if (!changed) return
  pendingEffects.push({ key, fn, deps, cleanup: previous?.cleanup })
}
const React = {
  createElement: element,
  Fragment: Symbol.for('react.fragment'),
  useMemo(fn) {
    return fn()
  },
  useCallback(fn) {
    return fn
  },
  useState(init) {
    const slot = renderHooks.cursor++
    if (!(slot in renderHooks.values)) {
      renderHooks.values[slot] = typeof init === 'function' ? init() : init
    }
    const state = renderHooks
    return [
      state.values[slot],
      (next) => {
        const value = typeof next === 'function' ? next(state.values[slot]) : next
        if (!Object.is(value, state.values[slot])) {
          state.values[slot] = value
          state.changed = true
        }
      },
    ]
  },
  useRef(init) {
    const slot = renderHooks.cursor++
    if (!(slot in renderHooks.values)) renderHooks.values[slot] = { current: init }
    return renderHooks.values[slot]
  },
  useId() {
    const slot = renderHooks.cursor++
    if (!(slot in renderHooks.values)) {
      renderHooks.values[slot] = `dsh-tb-popover-${renderHooks.id}-${slot}`
    }
    return renderHooks.values[slot]
  },
  useEffect(fn, deps) {
    const key = renderHooks.cursor + ':' + (renderHooks.effectSameCursor++)
    scheduleEffect(key, fn, deps)
  },
  useLayoutEffect(fn, deps) {
    const key = renderHooks.cursor + ':' + (renderHooks.effectSameCursor++)
    scheduleEffect(key, fn, deps)
  },
}

const createPortal = (children, container) => ({
  $$portal: true,
  children: Array.isArray(children) ? children : [children],
  container,
})
const requireStub = (id) => {
  if (id === 'react') return React
  if (id === 'react-dom') return { createPortal }
  throw new Error(`unexpected module ${id}`)
}

// -- Module loader stub ------------------------------------------------------
let loaded = null
const windowListeners = new Map()
globalThis.window = {
  innerWidth: 1440,
  innerHeight: 1000,
  addEventListener(type, listener) { windowListeners.set(type, listener) },
  removeEventListener(type, listener) { if (windowListeners.get(type) === listener) windowListeners.delete(type) },
  __ModuleLoader__: {
    load({ id, factory }) {
      loaded = { id, exports: factory(requireStub) }
    },
  },
}

// Prefer the snapshot the running `dsh web` actually served (extract it with
// scripts/snapshot-bundle.mjs); fall back to the source bundle so a fresh
// clone can run `npm test` with nothing else set up.
const servedSnapshot = new URL('./verify-module.js', import.meta.url)
const sourceBundle = new URL('./client.js', import.meta.url)
const sourceBundlePath = sourceBundle
let bundlePath = sourceBundle
try {
  readFileSync(servedSnapshot)
  bundlePath = servedSnapshot
  console.log('note  testing the SERVED bundle snapshot (verify-module.js)')
} catch {
  console.log('note  no served snapshot; testing client.js directly')
}

const source = readFileSync(bundlePath, 'utf8')
new Function(source)()
if (loaded === null) throw new Error('bundle did not call __ModuleLoader__.load')

const assert = (cond, message) => {
  if (!cond) throw new Error(message)
  console.log('ok  ' + message)
}

assert(loaded.id === 'dsh-token-bar', 'bundle loads under the expected id')
assert(typeof loaded.exports.apply === 'function', 'exports an apply()')
assert(Array.isArray(loaded.exports.inject) && loaded.exports.inject.includes('slots'), 'declares the slots injection')

// -- Slot registry double ----------------------------------------------------
const registrations = []
const appended = []
const bodyStub = { tag: 'body' }
globalThis.document = {
  body: bodyStub,
  documentElement: { lang: 'en-US' },
  getElementById: () => null,
  createElement: (tag) => ({ tag, setAttribute() {}, remove() {} }),
  head: { appendChild: (el) => appended.push(el) },
  addEventListener() {},
  removeEventListener() {},
}
const ctx = {
  effect(fn) {
    return fn()
  },
  slots: {
    inject(key, run) {
      run()
      return () => {}
    },
    register(options, Component) {
      registrations.push({ options, Component })
      return () => {}
    },
  },
}

loaded.exports.apply(ctx)
assert(appended.length === 1 && appended[0].tag === 'style', 'injects exactly one stylesheet')
assert(registrations.length === 1, 'registers exactly one seat')

const [bar] = registrations
assert(bar.options.name === 'conversation.chat.assistant-actions', 'the bar rides the reply icon row')
assert(
  registrations.every((entry) => entry.options.name !== 'conversation.composer.dock'),
  'the input box keeps the shipped pill alone',
)
assert(
  registrations.every((entry) => entry.options.name !== 'conversation.chat.turnTail'),
  'the strip no longer takes a line of its own under the reply',
)

// -- Render the seat from the owner props (messageId) + the session kit ------
// The seat hands over only the durable message id, so the Turn is resolved
// backwards through `useChat`: a Turn publishes `turn-tail` location data
// carrying both the closing message id and its own tokenUsage.
const turnUsage = {
  uncachedInputTokens: 16710,
  cacheReadTokens: 6492288,
  cacheWriteTokens: 0,
  outputTokens: 7429,
  totalTokens: 6516427,
  routes: [{ provider: 'deepseek', model: 'deepseek-v4.1-flash' }],
}
const otherUsage = {
  uncachedInputTokens: 1,
  cacheReadTokens: 2,
  cacheWriteTokens: 0,
  outputTokens: 3,
  totalTokens: 6,
}
const PEAK_TIME = Date.parse('2026-12-30T02:00:00Z') // Wednesday 10:00 Beijing
const turnOf = (messageId, usage, turn, startTime) => ({
  turn,
  ...(startTime === undefined ? {} : { start: { time: startTime } }),
  data: {
    get: (key) =>
      key === 'turn-tail' ? { closing: { finalNode: { messageId } }, tokenUsage: usage } : undefined,
  },
})
// A Turn the strip must NOT read comes first, so a sloppy scan would show up.
const snapshot = {
  timeline: {
    turns: new Map([
      [1, turnOf('msg-other', otherUsage, 1)],
      [2, { turn: 2, data: { get: () => undefined } }],
      [3, turnOf('msg-1', turnUsage, 3, PEAK_TIME)],
    ]),
  },
}
const useChat = (selector) => selector(snapshot)
/**
 * Per-Turn timing from the Trajectory snapshot. DSH keeps ONE strip for the whole
 * Turn even when the user steers mid-way, so every assistant step of turn 3
 * contributes: TTFT is the first timed step's first token; tok/s adds each
 * step's output tokens and divides by the summed first-token-to-completion
 * windows (the tool call / wait between steps excluded). The first node is an
 * earlier turn; a duplicate messageId and an untimed step must not be counted.
 */
const trajectory = {
  eventNodes: [
    { kind: 'assistant', messageId: 'other-1', turn: 1, step: 1, timing: { stepStartTime: 0, firstTokenTime: 10, completedTime: 20 }, usage: { outputTokens: 9999 }, time: 20 },
    { kind: 'assistant', messageId: 'msg-1-step-1', turn: 3, step: 1, timing: { stepStartTime: PEAK_TIME + 1000, firstTokenTime: PEAK_TIME + 3000, completedTime: PEAK_TIME + 6000 }, usage: { outputTokens: 900 }, time: PEAK_TIME + 6000 },
    { kind: 'assistant', messageId: 'msg-1-step-1', turn: 3, step: 1, timing: { stepStartTime: PEAK_TIME + 1000, firstTokenTime: PEAK_TIME + 3000, completedTime: PEAK_TIME + 6000 }, usage: { outputTokens: 900 }, time: PEAK_TIME + 6000 },
    { kind: 'user', messageId: 'steer-mid-turn', turn: 3, time: PEAK_TIME + 7000 },
    { kind: 'assistant', messageId: 'msg-1-step-2', turn: 3, step: 2, timing: { stepStartTime: PEAK_TIME + 8000, firstTokenTime: PEAK_TIME + 9000, completedTime: PEAK_TIME + 13000 }, usage: { outputTokens: 1700 }, time: PEAK_TIME + 13000 },
    { kind: 'assistant', messageId: 'msg-1-untimed', turn: 3, step: 3, timing: { stepStartTime: null, firstTokenTime: null, completedTime: PEAK_TIME + 14000 }, usage: { outputTokens: 500 }, time: PEAK_TIME + 14000 },
  ],
}
const useTrajectory = (selector) => selector(trajectory)
const messageProps = { messageId: 'msg-1', useChat, useTrajectory }
// An older host: no Trajectory hook at all, so the two timing rows are em dashes.
const legacyMessageProps = { messageId: 'msg-1', useChat }

/**
 * Render the seat the way React would: the registered component may be a thin
 * gate that defers to an inner component, so resolve function layers until a
 * host element (or null) appears.
 */
function renderSeat(props, hookState) {
  const state = hookState ?? { values: [], cursor: 0, id: ++nextHookId }
  for (let pass = 0; pass < 10; pass++) {
    renderHooks = state
    renderHooks.cursor = 0
    renderHooks.effectSameCursor = 0
    renderHooks.changed = false
    pendingEffects = []
    let node = bar.Component(props)
    while (node !== null && typeof node === 'object' && node.$$el && typeof node.type === 'function') {
      node = node.type(node.props)
    }
    for (const effect of pendingEffects) {
      effect.cleanup?.()
      const cleanup = effect.fn()
      state.effectState ??= {}
      state.effectState[effect.key] = { deps: effect.deps, cleanup: typeof cleanup === 'function' ? cleanup : undefined }
    }
    if (!state.changed) return node
  }
  throw new Error('renderSeat did not settle after ten effect passes')
}

const tree = renderSeat(messageProps)

/** Collect every element with a className containing `fragment`. */
function findAll(node, fragment, out = []) {
  if (node === null || typeof node !== 'object') return out
  if (node.$$portal) {
    for (const child of node.children ?? []) {
      if (Array.isArray(child)) for (const item of child) findAll(item, fragment, out)
      else findAll(child, fragment, out)
    }
    return out
  }
  if (!node.$$el) return out
  if (typeof node.type === 'function') {
    const rendered = node.type(node.props)
    if (Array.isArray(rendered)) for (const item of rendered) findAll(item, fragment, out)
    else findAll(rendered, fragment, out)
    return out
  }
  const cls = node.props?.className
  if (typeof cls === 'string' && cls.includes(fragment)) out.push(node)
  for (const child of node.props?.children ?? []) {
    if (Array.isArray(child)) for (const item of child) findAll(item, fragment, out)
    else findAll(child, fragment, out)
  }
  return out
}

/** Collect only elements whose className is exactly `cls` (no prefix matches). */
function exact(node, cls) {
  return findAll(node, cls).filter((el) => el.props.className === cls)
}

const textOf = (node) => (Array.isArray(node?.props?.children) ? node.props.children.join('') : String(node?.props?.children ?? ''))
/** Flatten nested elements too, for lines that mix text with styled spans. */
const deepText = (node) => {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(deepText).join('')
  if (node.$$el) return deepText(node.props?.children)
  return ''
}
function findPortals(node, out = []) {
  if (node === null || typeof node !== 'object') return out
  if (node.$$portal) {
    out.push(node)
    return out
  }
  for (const child of node.props?.children ?? []) {
    if (Array.isArray(child)) for (const item of child) findPortals(item, out)
    else findPortals(child, out)
  }
  return out
}

const tracks = findAll(tree, 'dsh-tb-track')
assert(tracks.length === 1, 'renders one track')
assert(findAll(tree, 'dsh-tb-session').length === 0, 'the removed session strip never renders')
assert(findAll(tree, 'dsh-tb-label').length === 0, 'no text label sits beside the pill')

const segments = findAll(tree, 'dsh-tb-seg')
assert(segments.length === 3, 'three non-zero buckets render (cacheWrite 0 dropped)')
const widths = segments.map((seg) => Number(seg.props.style.width.replace('px', '')))
assert(
  widths.every((px) => px >= 6),
  `every slice keeps a visible minimum (${widths.map((w) => w.toFixed(1)).join(' / ')}px)`,
)
assert(Math.abs(widths.reduce((a, b) => a + b, 0) - 132) < 0.01, 'slices fill the 132px track')
assert(widths[1] > widths[0] && widths[1] > widths[2], 'cache read stays the dominant middle slice')

// Strip order and legend order both run grey -> yellow -> green.
const dotColours = findAll(tree, 'dsh-tb-dot')
  .filter((dot) => dot.props.className === 'dsh-tb-dot')
  .map((dot) => dot.props.style.background)
assert(dotColours.length === 3, 'three legend dots, one per slice')
assert(String(dotColours[0]).includes('neutral'), 'dot 1 is uncached input (grey, left)')
assert(String(dotColours[1]).includes('warn'), 'dot 2 is cache read (yellow, middle)')
assert(String(dotColours[2]).includes('success'), 'dot 3 is output (green, right)')
assert(
  segments.every((seg, i) => seg.props.style.background === dotColours[i]),
  'each slice is filled with its legend dot colour, in the same order',
)

// The legend is written out: dot + name + this Turn's share.
const names = findAll(tree, 'dsh-tb-name').map((node) => String(node.props.children))
// React props always carry `children` as an array, so normalise before comparing.
const pcts = findAll(tree, 'dsh-tb-pct').map((node) => String(node.props.children))
assert(names.join('|') === '未缓存输入|缓存读取|输出', `legend names follow strip order (${names.join(' / ')})`)
assert(pcts.length === 3, 'every legend entry carries its percentage')
// uncached 16,710 / 6,516,427 = 0.256% -> 0.3%; reads 99.615% -> 99.6%; output 0.114% -> 0.1%
assert(
  pcts[0] === '0.3%' && pcts[1] === '99.6%' && pcts[2] === '0.1%',
  `legend percentages read ${pcts.join(' / ')}`,
)

const root = findAll(tree, 'dsh-tb-root')[0]
assert(root.type === 'button' && root.props.type === 'button', 'the strip is a real button, reachable with Tab and Enter/Space')
assert(root.props.title === undefined, 'the native hover tooltip is gone; the rich detail panel replaces it')
assert(root.props['aria-haspopup'] === 'dialog' && root.props['aria-expanded'] === false, 'the closed button announces a collapsed dialog')
const rootLabel = String(root.props['aria-label'])
assert(rootLabel.startsWith('本轮用量：未缓存输入 16.7K，0.3%'), 'accessible name names THIS TURN and its first bucket')
assert(rootLabel.includes('缓存读取 6.5M，99.6%'), 'accessible name carries the cache read figure')
assert(rootLabel.includes('缓存率 99.7%') && rootLabel.endsWith('总消耗 6.5M'), 'accessible name ends with cache rate and total')
assert(exact(tree, 'dsh-tb-panel').length === 0, 'the detail layer stays closed until the strip is hovered or focused')

// The stylesheet must hand the tail row's font down and keep the strip inline.
const css = appended.map((el) => el.textContent).join('\n')
assert(
  /\.dsh-tb-root\{[^}]*font-size:calc\(var\(--dsh-content-font-size-secondary, 13px\) - 1px\)/.test(css),
  'root sits one notch below body copy and still tracks the shell font scale',
)
assert(/\.dsh-tb-root\{[^}]*font-weight:400/.test(css), 'root stays at regular weight, never inheriting a bold row')
assert(/\.dsh-tb-root\{[^}]*font-family:inherit/.test(css), 'root inherits the tail row font family')
assert(/\.dsh-tb-root\{[^}]*display:inline-flex/.test(css), 'root stays inline beside the caption')
assert(/\.dsh-tb-root\{[^}]*flex:none/.test(css), 'root never stretches the caption row')
assert(/\.dsh-tb-track\{[^}]*width:132px/.test(css), 'track is the widened 132px strip')
assert(/\.dsh-tb-seg\{[^}]*min-width:6px/.test(css), 'CSS guarantees the 6px floor as a backstop')
assert(/\.dsh-tb-track\{[^}]*gap:0/.test(css), 'the track has no inter-slice gap that steals width from the last slice')
assert(
  /\.dsh-tb-root\[aria-expanded=true\]\{[^}]*background:var\(--dsw-alias-interactive-bg-hover\)/.test(css),
  'the open state takes the shell native interactive fill',
)
assert(
  /@media \(hover:hover\)\{[^}]*\.dsh-tb-root:hover\{[^}]*background:var\(--dsw-alias-interactive-bg-hover\)/.test(css),
  'hover gives the same native fill, only on hover-capable devices',
)
assert(
  /\.dsh-tb-root:focus-visible\{[^}]*outline:var\(--dsw-focus-ring-width,2px\) solid var\(--dsw-focus-ring-color,var\(--dsw-alias-state-business-primary\)\)/.test(css),
  'keyboard focus keeps the shell focus ring',
)
assert(
  !/\.dsh-tb-root:hover\{[^}]*(outline|box-shadow)/.test(css) && !/\.dsh-tb-root\[aria-expanded=true\]\{[^}]*(outline|box-shadow)/.test(css),
  'hover and open state never add outlines or halos',
)
assert(!/box-shadow:0 0 0 5px/.test(css), 'the old hover halo is gone')
assert(/\.dsh-tb-panel\{[^}]*position:fixed/.test(css), 'the popover floats in viewport coordinates')
assert(/\.dsh-tb-panel\{[^}]*border-radius:18px/.test(css), 'the popover uses the softer 18px radius')
assert(/\.dsh-tb-panel\{[^}]*width:min\(320px,calc\(100vw - 24px\)\)/.test(css), 'the popover narrows to the LobeHub-like 320px card')
assert(/\.dsh-tb-panel\{[^}]*background:var\(--dsw-specific-menu\)/.test(css), 'popover surface follows the shell menu theme')
assert(/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*\.dsh-tb-panel\{animation:none\}/.test(css), 'reduced-motion users lose the entry animation')
assert(/\.dsh-tb-help\{[^}]*width:12px;height:12px;[^}]*font-size:9px/.test(css), 'the help mark is a smaller 12px button')
assert(/\.dsh-tb-help::before\{content:'';position:absolute;inset:-6px/.test(css), 'the tiny help mark keeps a 24px transparent hit area')
assert(/\.dsh-tb-price::before,\.dsh-tb-pricing-label::before,\.dsh-tb-avg::before,\.dsh-tb-switch-btn::before\{content:'';position:absolute;left:0;right:0;top:-4px;bottom:-4px\}/.test(css), 'short price rows and the switch slider get a 24px-tall transparent hit area')
assert(/\.dsh-tb-tip\{[^}]*position:fixed;z-index:1300;width:max-content;max-width:min\(260px,calc\(100vw - 16px\)\)[^}]*border-radius:12px;background:var\(--dsw-specific-menu\)/.test(css), 'tooltips are body-portalled fixed surfaces, rounded and themed like the panel')
assert(/\.dsh-tb-tip\{[^}]*box-shadow:var\(--dsw-elevation-prominent/.test(css), 'the tooltip carries the panel elevation')
assert(/\.dsh-tb-tip\{[^}]*font-size:12px;font-weight:400;line-height:18px/.test(css), 'tooltip text uses the compact 12px/18px rhythm')
assert(/\.dsh-tb-tip\{[^}]*pointer-events:none/.test(css) && /\.dsh-tb-tip\[data-open=true\]\{opacity:1;visibility:visible;transform:translateY\(0\)\}/.test(css), 'the portalled tip is visible when open and never steals pointer events')
assert(!/\.dsh-tb-(help|price|avg|pricing-label)::after/.test(css) && !css.includes('content:attr(data-tip)'), 'no tooltip is a panel-clipped pseudo-element any more')
assert(/\.dsh-tb-price\{position:relative[^}]*display:inline-flex/.test(css), 'each price item stays an inline-flex anchor')
assert(/\.dsh-tb-avg\{[^}]*justify-content:flex-end/.test(css), 'the average unit price keeps its right-aligned meta slot')
assert(/\.dsh-tb-pricing-label\{position:relative[^}]*flex:none/.test(css) && /\.dsh-tb-pricing-label:focus-visible\{outline:2px solid/.test(css), 'the peak/off-peak label keeps its keyboard focus ring')
assert(/\.dsh-tb-price-icon\{display:block;flex:none;width:12px;height:12px/.test(css), 'price icons are 12px inline SVGs matching the reference model card')
assert(/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*\.dsh-tb-tip\{transition:none\}/.test(css), 'reduced-motion users lose the tooltip transition')
assert(!/\.dsh-tb-meta\{[^}]*overflow:hidden/.test(css) && !/\.dsh-tb-pricing\{[^}]*overflow:hidden/.test(css), 'the meta line itself does not clip its price row')
assert(/\.dsh-tb-avatar\{[^}]*width:32px;height:32px;[^}]*border-radius:9px/.test(css), 'the model avatar is a rounded pixel tile')
assert(/\.dsh-tb-vendor-icon\{display:block;width:26px;height:26px;flex:none\}/.test(css), 'the inline SVG vendor mark scales inside the tile')
assert(/\.dsh-tb-row\{[^}]*grid-template-columns:6px minmax\(0,1fr\) auto;/.test(css), 'detail rows are dot, name, value, like the reference')
assert(!/\.dsh-tb-row-pct/.test(css), 'the detail rows no longer repeat inline percentages')
assert(/\.dsh-tb-note\{[^}]*text-align:left/.test(css), 'the note sits quietly left-aligned under the summary')
assert(/\.dsh-tb-root\{[^}]*align-self:center/.test(css), 'root centres on the icon row baseline')
assert(/\.dsh-tb-root\{[^}]*flex:none/.test(css), 'root never stretches the icon row')
assert(!/margin-top:auto/.test(css), 'the own-line auto margins are gone now that the row centres it')
assert(/\.dsh-tb-root\{[^}]*margin:0;padding:6px;border:0;/.test(css), 'root drops its negative margins and matches the native 28px icon button padding')
assert(/\.dsh-tb-rows\{[^}]*gap:2px;[^}]*min-height:0/.test(css) && /\.dsh-tb-row\{[^}]*min-height:24px/.test(css), 'detail rows breathe with a 2px gap and no leftover 99px reservation')
assert(/\.dsh-tb-summary\{display:grid;gap:4px/.test(css) && /\.dsh-tb-summary dt\{[^}]*line-height:18px/.test(css) && /\.dsh-tb-summary dd\{[^}]*line-height:18px/.test(css), 'summary rows use a steady 4px rhythm')
assert(/\.dsh-tb-meta\{[^}]*align-items:center;justify-content:space-between;gap:6px;height:16px;margin:0 0 8px;/.test(css) && /\.dsh-tb-avg\{[^}]*justify-content:flex-end/.test(css), 'both modes reserve one 16px meta row; pricing and average share it')
assert(/\.dsh-tb-panel-track\{[^}]*height:8px;margin:0 0 10px;/.test(css), 'the shared strip keeps one 8px height and 10px bottom gap')
assert(/\.dsh-tb-status\{[^}]*min-height:76px/.test(css), 'a missing price keeps the three-row 76px block')
assert(!/dsh-tb-(label|session|micro)/.test(css), 'dead CSS for the removed seats is gone')
assert(
  /\[data-actions-reveal=hover\] \[data-clock=end]:has\(\.dsh-tb-root\[aria-expanded=true\]\)\{opacity:1\}/.test(css),
  'an open panel keeps its own actions row visible while the pointer is inside the panel',
)
assert(
  !/\[data-actions-reveal=hover\] :has\(> \[data-clock=end\] \.dsh-tb-root\)\{opacity:1!important\}/.test(css),
  'the old always-visible strip-row override is gone',
)
assert(
  /@media \(hover:hover\)\{[\s\S]*\[data-actions-reveal=hover\] \[data-clock=end]:has\(.dsh-tb-root\[aria-expanded=true\]\)/.test(css),
  'the reveal rule sits inside the hover-capable block alongside the official rule it overrides',
)
assert(
  !/data-chat-flow-kind/.test(css),
  'the override never reaches into the user bubble row',
)

assert(
  renderSeat({ messageId: 'msg-nodata', useChat }) === null,
  'a Turn whose turn-tail data is absent renders nothing',
)

// -- Hover or keyboard focus opens the detail popover through a portal --------
const popState = { values: [], cursor: 0, id: ++nextHookId }
const closedTree = renderSeat(messageProps, popState)
assert(exact(closedTree, 'dsh-tb-panel').length === 0, 'a fresh render starts closed')
exact(closedTree, 'dsh-tb-root')[0].props.onPointerEnter({ pointerType: 'mouse' })
const openTree = renderSeat(messageProps, popState)
const openTrigger = exact(openTree, 'dsh-tb-root')[0]
const panel = exact(openTree, 'dsh-tb-panel')[0]
assert(panel && panel.type === 'div' && panel.props.role === 'dialog', 'hovering the strip opens a dialog')
assert(panel.props['aria-label'] === '本轮用量详情', 'the dialog is labelled for assistive tech')
const portal = findPortals(openTree)[0]
assert(portal && portal.container === bodyStub && portal.children.includes(panel), 'the dialog portals to document.body, clear of chat-row clipping')
assert(openTrigger.props['aria-expanded'] === true && openTrigger.props['aria-controls'] === panel.props.id, 'the open trigger points at the dialog')
assert(panel.props.id === popState.values[5] && panel.props.ref === popState.values[4], 'panel id and ref are stable across the open state')
assert(panel.props.style.visibility === 'hidden', 'the panel waits for measurement before its first paint')
assert(textOf(exact(openTree, 'dsh-tb-title')[0]) === 'DeepSeek V4.1 Flash', 'popover header names the model this Turn billed on')
assert(textOf(exact(openTree, 'dsh-tb-subtitle')[0]) === 'deepseek', 'popover subtitle names the provider')
const deepseekAvatar = exact(openTree, 'dsh-tb-avatar')[0]
const deepseekIcon = exact(openTree, 'dsh-tb-vendor-icon')[0]
assert(deepseekAvatar.props['data-vendor'] === 'deepseek' && deepseekAvatar.props.title === 'DeepSeek', 'the DeepSeek route shows the DeepSeek pixel mark')
assert(deepseekIcon && deepseekIcon.props.viewBox === '0 0 64 64' && deepseekIcon.props.shapeRendering === 'crispEdges', 'the vendor mark is a crisp inline pixel SVG')
const viewsOf = (tree) => exact(tree, 'dsh-tb-view')
assert(viewsOf(openTree).length === 2, 'the panel keeps BOTH views mounted in one stacked grid')
assert(viewsOf(openTree).map((view) => view.props['aria-hidden']).join('|') === 'false|true', 'the Token view is initially exposed and the cost view is hidden but present')
assert(/\.dsh-tb-stage\{display:grid\}/.test(css) && /\.dsh-tb-view\{grid-area:1\/1;/.test(css), 'both views occupy the same grid area so the taller one sets the dialog size')
assert(/\.dsh-tb-view\[aria-hidden=true\]\{visibility:hidden\}/.test(css), 'the hidden view keeps its layout height')
const panelSegs = exact(openTree, 'dsh-tb-panel-seg')
assert(exact(openTree, 'dsh-tb-panel-track').length === 1 && panelSegs.length === 3, 'one shared detail strip serves both views instead of one per view')
assert(
  panelSegs.every((seg) => Number(seg.props.style.flexGrow) > 0),
  'the shared strip keeps every non-empty bucket',
)
assert(
  Math.abs(panelSegs.reduce((sum, seg) => sum + Number(seg.props.style.flexGrow), 0) - 1) < 1e-9,
  'detail slice weights sum to one',
)
const tokenMeta = exact(openTree, 'dsh-tb-meta')
assert(tokenMeta.length === 1 && tokenMeta[0].props['aria-hidden'] === 'true', 'the meta line is reserved but hidden from AT in Token mode')
assert(exact(openTree, 'dsh-tb-pricing').length === 0 && exact(openTree, 'dsh-tb-avg').length === 0, 'Token mode leaves the shared meta line visually empty')
const tokenViewOf = (tree) => viewsOf(tree)[0]
const costViewOf = (tree) => viewsOf(tree)[1]
assert(
  exact(tokenViewOf(openTree), 'dsh-tb-row-name').map(textOf).join('|') === '未缓存输入|缓存读取|输出',
  'Token rows list every non-zero bucket in strip order',
)
assert(
  exact(tokenViewOf(openTree), 'dsh-tb-row-value').map(textOf).join('|') === '16.7K|6.5M|7.4K',
  'Token rows print compact token counts',
)
assert(exact(openTree, 'dsh-tb-row-pct').length === 0, 'detail rows follow LobeHub and omit inline percentages')
const summaryOf = (view) =>
  exact(view, 'dsh-tb-summary-row')
    .map((row) => {
      const dt = row.props.children[0]
      const label = typeof dt.props.children === 'string' ? dt.props.children : dt.props.children[0]
      return label + '=' + textOf(row.props.children[1])
    })
    .join('|')
const tokenSummary = summaryOf(tokenViewOf(openTree))
assert(
  tokenSummary === '缓存率=99.7%|总消耗=6.5M|tok/s=371.43|TTFT=2.00s',
  'Token summary prints THIS TURN cache rate, total, decode speed and TTFT from Trajectory (' + tokenSummary + ')',
)
const costSummary = summaryOf(costViewOf(openTree))
assert(
  costSummary === '缓存率=99.7%|总消耗=$0.049|tok/s=371.43|TTFT=2.00s',
  'Cost and Token summaries now share the same four rows (' + costSummary + ')',
)
const costNames = exact(costViewOf(openTree), 'dsh-tb-row-name').map(textOf)
const costValues = exact(costViewOf(openTree), 'dsh-tb-row-value').map(textOf)
assert(costNames.join('|') === '未缓存输入|缓存读取|输出', 'Cost rows follow the same three buckets')
assert(costValues.join('|') === '$0.0046|$0.0361|$0.0083', 'Cost rows are computed from each bucket and the manual rates (' + costValues.join(' / ') + ')')
assert(
  textOf(exact(tokenViewOf(openTree), 'dsh-tb-note')[0]) === '融合多种生成/等待间隔，按整轮统计',
  'Token view explains the Turn-level timing grain',
)
assert(
  textOf(exact(costViewOf(openTree), 'dsh-tb-note')[0]) === '人民币高峰价 · 固定汇率换算',
  'Cost view names the native table, peak tier and fixed-rate conversion',
)
const helpButtons = [...exact(tokenViewOf(openTree), 'dsh-tb-help'), ...exact(costViewOf(openTree), 'dsh-tb-help')]
assert(helpButtons.length === 4 && helpButtons.every((node) => node.type === 'button' && node.props.type === 'button'), 'tok/s and TTFT carry real help buttons in both mounted views')
assert(
  helpButtons.map((node) => node.props['data-tip']).join('|') ===
    '本轮生成的平均速度，从收到首个 token 后开始计算|本轮从发起请求到收到首个 token 的时间|本轮生成的平均速度，从收到首个 token 后开始计算|本轮从发起请求到收到首个 token 的时间',
  'help buttons carry the full wording for the styled tooltip',
)
assert(
  helpButtons.every((node) => typeof node.props['aria-label'] === 'string' && node.props['aria-label'] === node.props['data-tip']),
  'help buttons expose the same wording to assistive tech',
)
assert(helpButtons.every((node) => node.props['aria-hidden'] === undefined), 'help buttons stay focusable and readable instead of decorative')
assert(helpButtons.every((node) => typeof node.props.onPointerEnter === 'function' && typeof node.props.onPointerLeave === 'function' && typeof node.props.onFocus === 'function' && typeof node.props.onBlur === 'function'), 'help buttons drive the portalled tooltip from pointer hover and keyboard focus')
assert(
  exact(openTree, 'dsh-tb-summary-row').every((row) => row.props.children[0].props.title === undefined),
  'no native title tooltip remains on the summary labels',
)
openTrigger.props.onClick()
const clickOpen = renderSeat(messageProps, popState)
assert(exact(clickOpen, 'dsh-tb-panel').length === 1, 'a click keeps the hover-opened dialog open instead of toggling it shut')
// Slider: clicking a label selects it; the checked label turns blue and only
// one option stays in the Tab order.
const radiosOf = (tree) => exact(tree, 'dsh-tb-switch-btn')
assert(radiosOf(clickOpen).map((node) => node.props.role).join('|') === 'radio|radio', 'the Token/cost control exposes two radio options')
assert(radiosOf(clickOpen).map((node) => node.props['aria-checked']).join('|') === 'true|false', 'Token starts selected')
assert(/\.dsh-tb-switch-btn\[aria-checked=true\]\{color:var\(--dsw-alias-state-business-primary/.test(css), 'the selected label turns the business blue')
assert(/\.dsh-tb-switch-thumb\{[^}]*position:absolute/.test(css) && /\.dsh-tb-switch\{[^}]*touch-action:none/.test(css), 'the slider thumb sits inside a non-scrolling switch surface')
assert(/\.dsh-tb-switch-thumb\{[^}]*transition:transform \.16s ease/.test(css), 'the slider thumb animates between options')
assert(/\.dsh-tb-switch\[data-dragging=true\] \.dsh-tb-switch-thumb\{transition:none\}/.test(css), 'dragging disables the transition so the thumb tracks the pointer exactly')
assert(/@media \(prefers-reduced-motion:reduce\)\{[^}]*\.dsh-tb-switch-thumb\{transition:none\}/.test(css), 'reduced motion turns off the slider transition')
const switchEl = exact(clickOpen, 'dsh-tb-switch')[0]
// The React stub does not attach refs to elements, so supply the measured width.
popState.values[10].current = {
  getBoundingClientRect: () => ({ width: 100, left: 0, top: 0 }),
  setPointerCapture() {},
  releasePointerCapture() {},
}
// Clicking a label selects it on pointerup even when the browser withholds
// the click after a pixel or two of jitter; dragging stays a separate path.
switchEl.props.onPointerDown({ button: 0, pointerId: 5, clientX: 124 })
switchEl.props.onPointerUp({ pointerId: 5, clientX: 124, target: { closest: () => ({ getAttribute: () => 'token' }) } })
assert(popState.values[8] === 'token', 'clicking the already selected option leaves the mode unchanged')
const selectedAgain = renderSeat(messageProps, popState)
assert(radiosOf(selectedAgain).map((node) => node.props['aria-checked']).join('|') === 'true|false', 'clicking the selected option keeps the same radio checked')
assert(String(exact(selectedAgain, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(0% + 0px))', 'clicking the selected option leaves the thumb in place')
switchEl.props.onPointerDown({ button: 0, pointerId: 6, clientX: 100 })
switchEl.props.onPointerMove({ clientX: 105 })
const jittering = renderSeat(messageProps, popState)
assert(jittering && popState.values[8] === 'token', 'a tiny pointer movement before release is not a drag')
assert(String(exact(jittering, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(0% + 5px))', 'a sub-threshold movement gives light finger feedback without switching')
switchEl.props.onPointerUp({ pointerId: 6, clientX: 105, target: { closest: () => ({ getAttribute: () => 'cost' }) } })
assert(popState.values[8] === 'cost', 'a click with a few pixels of jitter still selects the clicked cost tab')
const clickedCost = renderSeat(messageProps, popState)
assert(radiosOf(clickedCost).map((node) => node.props['aria-checked']).join('|') === 'false|true', 'clicking the cost tab updates the checked radio')
assert(viewsOf(clickedCost)[0].props['aria-hidden'] === true && viewsOf(clickedCost)[1].props['aria-hidden'] === false, 'clicking the cost tab swaps the visible view')
assert(String(exact(clickedCost, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(100% + 0px))', 'clicking the cost tab moves the thumb to the cost end')
// The button click that follows pointerup repeats the same choice; it must not
// be swallowed by drag suppression or produce a different state.
radiosOf(clickedCost)[1].props.onClick()
assert(popState.values[8] === 'cost', 'the trailing click after a jittery label click is idempotent')
// Click straight back to Token before the drag cases below.
radiosOf(clickedCost)[0].props.onClick()
assert(popState.values[8] === 'token', 'clicking Token after a cost click returns the mode to token')
const backToToken = renderSeat(messageProps, popState)
assert(String(exact(backToToken, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(0% + 0px))', 'the thumb follows a click back to Token')
switchEl.props.onPointerDown({ button: 0, pointerId: 7, clientX: 100 })
switchEl.props.onPointerMove({ clientX: 115 })
const dragging = renderSeat(messageProps, popState)
assert(popState.values[9].active === true, 'holding the pointer down puts the switch into drag mode')
assert(exact(dragging, 'dsh-tb-switch')[0].props['data-dragging'] === 'false', 'a sub-threshold hold keeps the click transition enabled')
const draggingThumb = exact(dragging, 'dsh-tb-switch-thumb')[0]
assert(String(draggingThumb.props.style.transform) === 'translateX(calc(0% + 15px))', 'the thumb follows the pointer while dragging (' + draggingThumb.props.style.transform + ')')
switchEl.props.onPointerUp({ pointerId: 7, clientX: 115 })
assert(popState.values[8] === 'token', 'a drag shorter than the snap threshold returns to the original option')
const afterShortDrag = renderSeat(messageProps, popState)
assert(radiosOf(afterShortDrag)[0].props['aria-checked'] === true, 'the short drag leaves Token selected')
// Clicking another option while the thumb is still animating retargets the
// same mode state, so the view, checked radio and thumb cannot drift apart.
radiosOf(afterShortDrag)[1].props.onClick()
assert(popState.values[8] === 'cost', 'a click during the return animation selects cost')
const animating = renderSeat(messageProps, popState)
assert(String(exact(animating, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(100% + 0px))', 'the thumb target follows the latest click')
radiosOf(animating)[0].props.onClick()
assert(popState.values[8] === 'token', 'a second click during the animation wins')
const retargeted = renderSeat(messageProps, popState)
assert(exact(retargeted, 'dsh-tb-switch')[0].props['data-dragging'] === 'false', 'a click keeps transitions enabled to retarget smoothly')
assert(String(exact(retargeted, 'dsh-tb-switch-thumb')[0].props.style.transform) === 'translateX(calc(0% + 0px))', 'the thumb ends on the latest selected option')
switchEl.props.onPointerDown({ button: 0, pointerId: 9, clientX: 100 })
switchEl.props.onPointerMove({ pointerId: 9, clientX: 130 })
assert(popState.values[9].active === true, 'a long drag is active before pointercancel')
switchEl.props.onPointerCancel({ pointerId: 9, clientX: 0 })
assert(popState.values[8] === 'token', 'pointercancel keeps the option selected before the drag')
assert(popState.values[9].active === false, 'pointercancel ends drag mode')
switchEl.props.onPointerUp({ pointerId: 9, clientX: 130 })
assert(popState.values[8] === 'token', 'a late pointerup after cancel does not commit the abandoned drag')
switchEl.props.onPointerDown({ button: 0, pointerId: 8, clientX: 100 })
switchEl.props.onPointerMove({ clientX: 121 })
const movingLong = renderSeat(messageProps, popState)
assert(exact(movingLong, 'dsh-tb-switch')[0].props['data-dragging'] === 'true', 'crossing the threshold marks the gesture as a real drag and turns transitions off')
switchEl.props.onPointerUp({ pointerId: 8, clientX: 130 })
assert(popState.values[8] === 'cost', 'dragging past the snap threshold selects the cost option')
const costTree = renderSeat(messageProps, popState)
assert(radiosOf(costTree).map((node) => node.props['aria-checked']).join('|') === 'false|true', 'the cost radio is now checked')
assert(viewsOf(costTree)[0].props['aria-hidden'] === true && viewsOf(costTree)[1].props['aria-hidden'] === false, 'the two views swap which one is visible')
assert(exact(costTree, 'dsh-tb-panel-track').length === 1 && exact(costTree, 'dsh-tb-panel-seg').length === 3, 'the same single strip stays mounted after switching')
const costMeta = exact(costTree, 'dsh-tb-meta')
assert(costMeta.length === 1 && costMeta[0].props['aria-hidden'] === undefined, 'the reserved meta line becomes exposed in Cost mode')
const pricingLine = deepText(exact(costTree, 'dsh-tb-pricing')[0])
assert(pricingLine === '高峰$0.00560.27781.1111', 'Cost meta line prints the manual per-million rates (' + pricingLine + ')')
const priceItems = exact(costTree, 'dsh-tb-price')
assert(priceItems.length === 3 && priceItems.every((node) => node.type === 'span' && node.props.tabIndex === 0), 'the three price items are keyboard-reachable hover targets')
const priceTips = priceItems.map((node) => node.props['data-tip'])
assert(
  priceTips.join('|') === '缓存输入 高峰 $0.0056/M · 空闲 $0.0028/M|输入 高峰 $0.2778/M · 空闲 $0.1389/M|输出 高峰 $1.1111/M · 空闲 $0.5556/M',
  'each price item explains itself in LobeHub\'s wording (' + priceTips.join(' / ') + ')',
)
assert(
  priceItems.every((node) => typeof node.props['aria-label'] === 'string' && node.props['aria-label'] === node.props['data-tip']),
  'price tooltips expose the same wording to assistive tech',
)
assert(
  priceItems.every((node) => typeof node.props.onPointerEnter === 'function' && typeof node.props.onPointerLeave === 'function' && typeof node.props.onFocus === 'function' && typeof node.props.onBlur === 'function'),
  'each price item opens and closes the portalled tooltip through hover and focus handlers',
)
const tipRect = { left: 892, top: 403, right: 931, bottom: 419, width: 39, height: 16 }
const tipTarget = { getBoundingClientRect: () => tipRect }
priceItems[0].props.onPointerEnter({ currentTarget: tipTarget })
const tipOpenTree = renderSeat(messageProps, popState)
const tipNodes = exact(tipOpenTree, 'dsh-tb-tip')
assert(
  tipNodes.length === 1 && tipNodes[0].props.role === 'tooltip' && deepText(tipNodes[0]) === '缓存输入 高峰 $0.0056/M · 空闲 $0.0028/M',
  'hovering the first price item shows the full cached-input tip from a body portal',
)
assert(
  findPortals(tipOpenTree).some((portal) => portal.container === bodyStub && (Array.isArray(portal.children) ? portal.children : [portal.children]).some((child) => child?.props?.className === 'dsh-tb-tip')),
  'the tooltip is portalled to body, outside the panel clip, not rendered inside the panel',
)
assert(exact(costTree, 'dsh-tb-panel').length === 1 && exact(tipOpenTree, 'dsh-tb-panel').length === 1, 'the tooltip does not duplicate or disturb the dialog')
exact(tipOpenTree, 'dsh-tb-price')[0].props.onPointerLeave()
const tipGoneTree = renderSeat(messageProps, popState)
assert(exact(tipGoneTree, 'dsh-tb-tip').length === 0, 'leaving the price item dismisses its tooltip')
exact(tipGoneTree, 'dsh-tb-price')[0].props.onFocus({ currentTarget: { ...tipTarget, matches: () => false } })
assert(exact(renderSeat(messageProps, popState), 'dsh-tb-tip').length === 0, 'a pointer click focus does not leave a tip open')
exact(tipGoneTree, 'dsh-tb-price')[0].props.onFocus({ currentTarget: { ...tipTarget, matches: () => true } })
const tipFocusTree = renderSeat(messageProps, popState)
assert(exact(tipFocusTree, 'dsh-tb-tip').length === 1 && deepText(exact(tipFocusTree, 'dsh-tb-tip')[0]) === '缓存输入 高峰 $0.0056/M · 空闲 $0.0028/M', 'keyboard focus (:focus-visible) opens the same tooltip')
exact(tipFocusTree, 'dsh-tb-price')[0].props.onBlur()
assert(exact(renderSeat(messageProps, popState), 'dsh-tb-tip').length === 0, 'blur dismisses the keyboard tooltip')
const priceIcons = exact(costTree, 'dsh-tb-price-icon')
assert(priceIcons.length === 3, 'cached input, input and output each get their own icon')
assert(
  priceIcons.every((node) => node.type === 'svg' && node.props.viewBox === '0 0 24 24' && node.props.width === 12 && node.props.height === 12 && node.props.stroke === 'currentColor' && node.props['aria-hidden'] === 'true'),
  'icons are decorative 12px Lucide-style strokes in the current text colour',
)
const iconParts = priceIcons.map((node) => {
  const flat = (node.props.children ?? []).flat(Infinity).filter((child) => child?.$$el)
  return flat.map((child) => child.type).join('+')
})
assert(
  iconParts.join('|') === 'path+path+path+path+path+path+path|path+path+circle|path+path+circle',
  'cache read is CircleFadingArrowUp, input ArrowUpFromDot, output ArrowDownToDot (' + iconParts.join(' / ') + ')',
)
assert(
  priceItems.every((node) => !/⚡|↑|↓/.test(deepText(node))),
  'the old text glyphs are gone from the price line',
)
assert(deepText(exact(costTree, 'dsh-tb-avg')[0]) === '平均单价$0.0075', 'Cost meta line also carries the average unit price, keeping summary rows identical')
assert(summaryOf(costViewOf(costTree)) === '缓存率=99.7%|总消耗=$0.049|tok/s=371.43|TTFT=2.00s', 'Cost summary stays the same four rows as Token')
const costThumb = exact(costTree, 'dsh-tb-switch-thumb')[0]
assert(String(costThumb.props.style.transform) === 'translateX(calc(100% + 0px))', 'the thumb stays at the cost end after release')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
radiosOf(costTree)[1].props.onClick()
await sleep(10)
assert(popState.values[8] === 'cost', 'the synthetic click after a drag is swallowed')
radiosOf(costTree)[0].props.onClick()
assert(popState.values[8] === 'token', 'clicking the Token label selects it')
const tokenAgain = renderSeat(messageProps, popState)
assert(radiosOf(tokenAgain).map((node) => node.props['aria-checked']).join('|') === 'true|false', 'clicking updates the checked radio')
switchEl.props.onKeyDown({ key: 'ArrowRight', preventDefault() {}, currentTarget: { querySelector: () => ({ focus() {} }) } })
assert(popState.values[8] === 'cost', 'ArrowRight selects the cost option')
switchEl.props.onKeyDown({ key: 'Home', preventDefault() {}, currentTarget: { querySelector: () => ({ focus() {} }) } })
assert(popState.values[8] === 'token', 'Home returns to the Token option')
// The pointer can cross the 10px gap between trigger and panel; a short grace
// period keeps the panel alive and entering it cancels the pending close.
exact(clickOpen, 'dsh-tb-root')[0].props.onPointerLeave({ pointerType: 'mouse' })
assert(exact(renderSeat(messageProps, popState), 'dsh-tb-panel').length === 1, 'leaving the trigger keeps the dialog open during the grace period')
exact(renderSeat(messageProps, popState), 'dsh-tb-panel')[0].props.onPointerEnter({ pointerType: 'mouse' })
await sleep(240)
assert(exact(renderSeat(messageProps, popState), 'dsh-tb-panel').length === 1, 'entering the panel cancels the pending dismissal')
exact(renderSeat(messageProps, popState), 'dsh-tb-panel')[0].props.onPointerLeave({ pointerType: 'mouse' })
await sleep(240)
const closedAgain = renderSeat(messageProps, popState)
assert(exact(closedAgain, 'dsh-tb-panel').length === 0, 'leaving both trigger and panel closes the dialog after the grace period')
assert(exact(closedAgain, 'dsh-tb-root')[0].props['aria-expanded'] === false, 'the trigger returns to collapsed')

// Keyboard focus opens too, and moving focus away dismisses after the grace.
const focusState = { values: [], cursor: 0, id: ++nextHookId }
const focusClosed = renderSeat(messageProps, focusState)
exact(focusClosed, 'dsh-tb-root')[0].props.onFocus()
assert(exact(renderSeat(messageProps, focusState), 'dsh-tb-panel').length === 1, 'keyboard focus opens the dialog without a pointer')
exact(renderSeat(messageProps, focusState), 'dsh-tb-root')[0].props.onBlur({ relatedTarget: null })
await sleep(240)
assert(exact(renderSeat(messageProps, focusState), 'dsh-tb-panel').length === 0, 'leaving focus closes the dialog after the grace period')

// Touch has no hover: a tap opens and leaving with a finger does not close it.
const touchState = { values: [], cursor: 0, id: ++nextHookId }
const touchClosed = renderSeat(messageProps, touchState)
exact(touchClosed, 'dsh-tb-root')[0].props.onPointerEnter({ pointerType: 'touch' })
assert(exact(renderSeat(messageProps, touchState), 'dsh-tb-panel').length === 0, 'touching down does not open for hover')
exact(renderSeat(messageProps, touchState), 'dsh-tb-root')[0].props.onClick()
const touchOpen = renderSeat(messageProps, touchState)
assert(exact(touchOpen, 'dsh-tb-panel').length === 1, 'a touch tap opens the dialog')
exact(touchOpen, 'dsh-tb-root')[0].props.onPointerLeave({ pointerType: 'touch' })
await sleep(240)
assert(exact(renderSeat(messageProps, touchState), 'dsh-tb-panel').length === 1, 'lifting a finger does not dismiss a tapped-open dialog')

// A Turn that billed a cache write shows it everywhere instead of losing it.
const usageSeat = (usage) => ({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(usage)) })
const snapshotForUsage = (usage) => ({
  timeline: {
    turns: new Map([[3, { turn: 3, data: { get: (key) => (key === 'turn-tail' ? { closing: { finalNode: { messageId: 'msg-1', turn: 3 } }, tokenUsage: usage } : undefined) } }]]),
  },
})
const writeUsage = { uncachedInputTokens: 100, cacheReadTokens: 200, cacheWriteTokens: 100, outputTokens: 100, totalTokens: 500 }
const writeState = { values: [], cursor: 0, id: ++nextHookId }
const writeClosed = renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(writeUsage)) }, writeState)
assert(exact(writeClosed, 'dsh-tb-seg').length === 4, 'a non-zero cache write adds a fourth inline slice')
exact(writeClosed, 'dsh-tb-root')[0].props.onClick()
const writeOpen = renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(writeUsage)) }, writeState)
assert(exact(tokenViewOf(writeOpen), 'dsh-tb-row-name').map(textOf).join('|') === '未缓存输入|缓存读取|输出|缓存写入', 'cache write gets its own detail row')
assert(exact(writeOpen, 'dsh-tb-panel-seg').length === 4, 'the single shared strip also carries the fourth slice')
assert(textOf(exact(tokenViewOf(writeOpen), 'dsh-tb-summary-row')[1].props.children[1]) === '500', 'total includes the cache write')
assert(textOf(exact(writeOpen, 'dsh-tb-title')[0]) === '本轮用量', 'without routes the header falls back to the Turn name')
assert(textOf(exact(writeOpen, 'dsh-tb-subtitle')[0]) === '当前回复', 'without routes the subtitle falls back to the reply caption')
assert(
  summaryOf(tokenViewOf(writeOpen)) === '缓存率=50%|总消耗=500|tok/s=—|TTFT=—',
  'a host without the Trajectory hook shows em dashes instead of inventing speed or TTFT',
)
// Unknown pricing must never be made up: no rate line, no per-bucket money,
// and both money summary rows become em dashes while tokens still show.
exact(writeOpen, 'dsh-tb-switch-btn')[1].props.onClick()
const writeCostOpen = renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(writeUsage)) }, writeState)
assert(deepText(exact(writeCostOpen, 'dsh-tb-pricing')[0]) === '定价未配置', 'an unstyled/unknown model shows 定价 未配置')
assert(exact(writeCostOpen, 'dsh-tb-price-icon').length === 0 && exact(writeCostOpen, 'dsh-tb-price').every((node) => node.props['data-tip'] === undefined && node.props.tabIndex === undefined), 'an unknown price renders only 未配置, with no icon or tooltip invented')
assert(textOf(exact(writeCostOpen, 'dsh-tb-status')[0]) === '本轮未提供模型信息，无法匹配定价', 'cost rows are replaced by a plain explanation, not a fake $0')
assert(exact(writeCostOpen, 'dsh-tb-status')[0].props.role === 'status', 'the pricing explanation is announced as a status')
assert(summaryOf(costViewOf(writeCostOpen)) === '缓存率=50%|总消耗=—|tok/s=—|TTFT=—', 'unknown pricing leaves cost at em dashes without changing the four-row summary')
assert(textOf(exact(writeCostOpen, 'dsh-tb-pricing-label')[0]) === '定价', 'the cost meta line keeps its reserved height even without a price')
assert(exact(writeCostOpen, 'dsh-tb-avg').length === 0, 'no average unit price is invented when pricing is unavailable')

// A host that knows the model but has not settled any timing yet.
const timingState = { values: [], cursor: 0, id: ++nextHookId }
const timingProps = {
  messageId: 'msg-1',
  useChat,
  useTrajectory: (selector) => selector({ eventNodes: [] }),
}
renderSeat(timingProps, timingState)
exact(renderSeat(timingProps, timingState), 'dsh-tb-root')[0].props.onClick()
const timingTree = renderSeat(timingProps, timingState)
assert(textOf(exact(timingTree, 'dsh-tb-title')[0]) === 'DeepSeek V4.1 Flash', 'model still shows when timing is not ready')
assert(
  summaryOf(tokenViewOf(timingTree)) === '缓存率=99.7%|总消耗=6.5M|tok/s=—|TTFT=—',
  'not-yet-available timing renders em dashes, never a misleading zero',
)

// A Turn that failed over between two models: both appear, deduplicated, but
// no single manual price row can bill it, so the cost view says so.
const multiRouteUsage = {
  ...turnUsage,
  routes: [
    { provider: 'deepseek', model: 'deepseek/deepseek-v4.1-flash' },
    { provider: 'deepseek', model: 'deepseek-v4.1-flash' },
    { provider: 'openai', model: 'gpt-5.2' },
  ],
}
const multiState = { values: [], cursor: 0, id: ++nextHookId }
const multiProps = { messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(multiRouteUsage)), useTrajectory }
exact(renderSeat(multiProps, multiState), 'dsh-tb-root')[0].props.onClick()
const multiTree = renderSeat(multiProps, multiState)
assert(textOf(exact(multiTree, 'dsh-tb-title')[0]) === 'DeepSeek V4.1 Flash + GPT 5.2', 'every model used by the Turn is named once, with gateway/vendor prefixes stripped')
assert(textOf(exact(multiTree, 'dsh-tb-subtitle')[0]) === 'deepseek + openai', 'providers are deduplicated in order')
assert(exact(multiTree, 'dsh-tb-avatar')[0].props['data-vendor'] === 'openai', 'a Turn that switched models follows the most recent route icon')
exact(multiTree, 'dsh-tb-switch-btn')[1].props.onClick()
const multiCostTree = renderSeat(multiProps, multiState)
assert(deepText(exact(multiCostTree, 'dsh-tb-pricing')[0]) === '定价未配置', 'mixed models are not billed at one guessed rate')
assert(textOf(exact(costViewOf(multiCostTree), 'dsh-tb-status')[0]) === '本轮涉及多个模型，无法按单一价目计算', 'a mixed-model Turn explains why no single price is shown')
assert(summaryOf(costViewOf(multiCostTree)) === '缓存率=99.7%|总消耗=—|tok/s=371.43|TTFT=2.00s', 'timing still renders when pricing is unavailable')
const aliasUsage = {
  ...turnUsage,
  routes: [
    { provider: 'deepseek', model: 'deepseek-v4.1-flash' },
    { provider: 'deepseek', model: 'deepseek/deepseek-v4-flash' },
  ],
}
const aliasState = { values: [], cursor: 0, id: ++nextHookId }
const aliasProps = {
  messageId: 'msg-1',
  useChat: (selector) => selector({ timeline: { turns: new Map([[3, turnOf('msg-1', aliasUsage, 3, PEAK_TIME)]]) } }),
  useTrajectory,
}
exact(renderSeat(aliasProps, aliasState), 'dsh-tb-root')[0].props.onClick()
const aliasOpen = renderSeat(aliasProps, aliasState)
exact(aliasOpen, 'dsh-tb-switch-btn')[1].props.onClick()
const aliasCost = renderSeat(aliasProps, aliasState)
assert(deepText(exact(aliasCost, 'dsh-tb-pricing')[0]) !== '定价未配置', 'canonical id plus an alias of the same price row stays billable')
assert(!deepText(costViewOf(aliasCost)).includes('本轮涉及多个模型'), 'an alias-only route difference never produces a mixed-model cost refusal')
const unknownUsage = { ...turnUsage, routes: [{ provider: 'deepseek', model: 'gateway/deepseek-unknown-model' }] }
const unknownState = { values: [], cursor: 0, id: ++nextHookId }
exact(renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(unknownUsage)), useTrajectory }, unknownState), 'dsh-tb-root')[0].props.onClick()
const unknownTree = renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(unknownUsage)), useTrajectory }, unknownState)
assert(textOf(exact(unknownTree, 'dsh-tb-title')[0]) === 'DeepSeek Unknown Model', 'an unpriced model still gets a readable title')
assert(exact(unknownTree, 'dsh-tb-avatar')[0].props['data-vendor'] === 'deepseek', 'an unknown tier of a known vendor keeps that vendor mark')
exact(unknownTree, 'dsh-tb-switch-btn')[1].props.onClick()
const unknownCostTree = renderSeat({ messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(unknownUsage)), useTrajectory }, unknownState)
assert(deepText(exact(unknownCostTree, 'dsh-tb-pricing')[0]) === '定价未配置', 'an unpriced model shows no rates')
assert(textOf(exact(costViewOf(unknownCostTree), 'dsh-tb-status')[0]) === '未配置当前模型定价，请在 pricing.json 中补充', 'an unpriced model points at the manual price table')
assert(summaryOf(costViewOf(unknownCostTree)) === '缓存率=99.7%|总消耗=—|tok/s=371.43|TTFT=2.00s', 'unknown price does not hide timing or cache rate')
assert(
  renderSeat({ messageId: 'msg-missing', useChat }) === null,
  'a message id outside the loaded Turns renders nothing',
)

// -- A steered Turn: every reply of the Turn carries the Turn's usage -------
// The index used to key only the closing message; a reply before a mid-turn
// steering message never matched and lost its strip.
const steeredSnapshot = {
  timeline: {
    turns: new Map([
      [
        7,
        {
          turn: 7,
          data: {
            get: (key) =>
              key === 'turn-tail'
                ? { closing: { finalNode: { messageId: 'msg-after', turn: 7 } }, tokenUsage: turnUsage }
                : undefined,
          },
        },
      ],
    ]),
  },
  legacy: {
    nodes: [
      { kind: 'user', messageId: 'msg-user', turn: 7 },
      { kind: 'assistant', messageId: 'msg-before', turn: 7, step: 1 },
      { kind: 'steering', messageId: 'msg-steer', turn: 7 },
      { kind: 'assistant', messageId: 'msg-after', turn: 7, step: 2 },
      { kind: 'assistant', messageId: 'msg-next-turn', turn: 8, step: 1 },
      { kind: 'assistant', turn: 7, step: 1 },
    ],
  },
}
const steeredUseChat = (selector) => selector(steeredSnapshot)
const steeredBefore = renderSeat({ messageId: 'msg-before', useChat: steeredUseChat })
assert(findAll(steeredBefore, 'dsh-tb-root').length === 1, 'the reply BEFORE a steering message shows the strip')
const steeredAfter = renderSeat({ messageId: 'msg-after', useChat: steeredUseChat })
assert(findAll(steeredAfter, 'dsh-tb-root').length === 1, 'the closing reply after the steering message shows the strip')
assert(
  findAll(steeredBefore, 'dsh-tb-pct').map((node) => String(node.props.children)).join() ===
    findAll(steeredAfter, 'dsh-tb-pct').map((node) => String(node.props.children)).join(),
  'both replies of the steered Turn print the same per-Turn figures',
)
assert(
  renderSeat({ messageId: 'msg-next-turn', useChat: steeredUseChat }) === null,
  'a reply of a Turn with no turn-tail keeps no strip',
)
assert(
  renderSeat({ messageId: 'msg-steer', useChat: steeredUseChat }) === null,
  'the steering message itself keeps no strip',
)

// -- Current DSH: snapshot.nodes / assistant-step (no legacy) -----------------
// DSH 0.3.0-rc.2 removed ChatSnapshot.legacy. The current store exposes every
// materialized node as a keyed assistant-step whose data.finalNode carries the
// durable message id, so replies before the closing one must still resolve.
let nodeScans = 0
const keyedSnapshot = {
  order: ['msg-user-current', 'msg-before-current', 'msg-after-current'],
  nodes: {
    values: () => {
      nodeScans += 1
      return [
        { kind: 'user', data: { turn: 9 }, messageId: 'msg-user-current' },
        {
          kind: 'assistant-step',
          data: { status: 'settled', turn: 9, step: 1, finalNode: { messageId: 'msg-before-current', turn: 9 } },
        },
        // A synthetic interruption fallback owns no durable message id.
        { kind: 'assistant-step', data: { status: 'interrupted', turn: 9, step: 2 } },
        {
          kind: 'assistant-step',
          data: { status: 'settled', turn: 9, step: 2, finalNode: { messageId: 'msg-after-current', turn: 9 } },
        },
        // Duplicate ids must not replace the first writer's usage.
        {
          kind: 'assistant-step',
          data: { status: 'settled', turn: 9, step: 2, finalNode: { messageId: 'msg-after-current', turn: 9 } },
        },
        {
          kind: 'assistant-step',
          data: { status: 'settled', turn: 10, step: 1, finalNode: { messageId: 'msg-next-current', turn: 10 } },
        },
      ]
    },
  },
  timeline: {
    turns: new Map([
      [
        9,
        {
          turn: 9,
          data: {
            get: (key) =>
              key === 'turn-tail'
                ? { closing: { finalNode: { messageId: 'msg-after-current', turn: 9 } }, tokenUsage: turnUsage }
                : undefined,
          },
        },
      ],
    ]),
  },
}
const keyedUseChat = (selector) => selector(keyedSnapshot)
const keyedBefore = renderSeat({ messageId: 'msg-before-current', useChat: keyedUseChat })
assert(findAll(keyedBefore, 'dsh-tb-root').length === 1, 'current snapshot.nodes: the reply before steering shows the strip')
const keyedAfter = renderSeat({ messageId: 'msg-after-current', useChat: keyedUseChat })
assert(findAll(keyedAfter, 'dsh-tb-root').length === 1, 'current snapshot.nodes: the closing reply shows the strip')
assert(
  findAll(keyedBefore, 'dsh-tb-pct').map((node) => String(node.props.children)).join() ===
    findAll(keyedAfter, 'dsh-tb-pct').map((node) => String(node.props.children)).join(),
  'current snapshot.nodes: both replies of the Turn print the same per-Turn figures',
)
assert(
  renderSeat({ messageId: 'msg-next-current', useChat: keyedUseChat }) === null,
  'current snapshot.nodes: a reply of a Turn with no turn-tail keeps no strip',
)
assert(
  renderSeat({ messageId: 'msg-user-current', useChat: keyedUseChat }) === null,
  'current snapshot.nodes: a user node never gets a strip',
)
assert(nodeScans === 1, `current snapshot.nodes: the node store is read once per snapshot, not per reply (${nodeScans} scans)`)

// -- A closed Turn whose official tokenUsage was dropped (failed attempt with no usage) ----
// Sum the finalized per-step provider usage so the strip survives DSH invalidating the Turn.
const fallbackNode = (turn, step, usage, messageId) => ({
  kind: 'assistant-step',
  data: {
    status: 'settled',
    turn,
    step,
    ...(usage === undefined ? {} : { usage }),
    ...(messageId === undefined ? {} : { finalNode: { messageId, turn, step } }),
  },
})
const fallbackSnapshot = {
  nodes: {
    values: () => [
      fallbackNode(11, 1, { inputTokens: 10, outputTokens: 2, cacheReadTokens: 30, cacheWriteTokens: 0, totalTokens: 42 }, 'msg-fallback-1'),
      fallbackNode(11, 2, undefined, undefined),
      fallbackNode(11, 2, { inputTokens: 5, outputTokens: 3, cacheReadTokens: 7, cacheWriteTokens: 0, totalTokens: 15 }, 'msg-fallback'),
    ],
  },
  timeline: {
    turns: new Map([[11, {
      turn: 11,
      data: { get: (key) => key === 'turn-tail' ? { closing: { finalNode: { messageId: 'msg-fallback', turn: 11 } } } : undefined },
    }]]),
  },
}
const fallbackTrajectory = {
  eventNodes: [
    { kind: 'assistant', messageId: 'msg-fallback-1', turn: 11, step: 1, providerMetadata: { provider: 'deepseek', model: 'deepseek-v4.1-flash' } },
  ],
}
const fallbackProps = {
  messageId: 'msg-fallback',
  useChat: (selector) => selector(fallbackSnapshot),
  useTrajectory: (selector) => selector(fallbackTrajectory),
}
const fallbackState = { values: [], cursor: 0, id: ++nextHookId }
const fallbackClosed = renderSeat(fallbackProps, fallbackState)
assert(findAll(fallbackClosed, 'dsh-tb-root').length === 1, 'a closed Turn without official tokenUsage falls back to summed step usage')
exact(fallbackClosed, 'dsh-tb-root')[0].props.onPointerEnter({ pointerType: 'mouse' })
const fallbackOpen = renderSeat(fallbackProps, fallbackState)
assert(
  textOf(exact(fallbackOpen, 'dsh-tb-title')[0]) === 'DeepSeek V4.1 Flash' &&
  textOf(exact(fallbackOpen, 'dsh-tb-subtitle')[0]) === 'deepseek',
  'fallback usage takes its model caption from Trajectory metadata',
)
const fallbackSummary = summaryOf(tokenViewOf(fallbackOpen))
assert(
  fallbackSummary.startsWith('缓存率=71.2%|总消耗=57|'),
  'fallback usage sums finalized steps and keeps the Turn detail panel (' + fallbackSummary + ')',
)
assert(
  exact(tokenViewOf(fallbackOpen), 'dsh-tb-row-value').map(textOf).join('|') === '15|37|5',
  'fallback usage keeps every step bucket',
)
const malformedFallback = {
  nodes: { values: () => [fallbackNode(12, 1, { inputTokens: 1, outputTokens: 1, cacheReadTokens: -1, totalTokens: 2 }, 'msg-bad')] },
  timeline: { turns: new Map([[12, { turn: 12, data: { get: (key) => key === 'turn-tail' ? { closing: { finalNode: { messageId: 'msg-bad', turn: 12 } } } : undefined } }]]) },
}
assert(
  renderSeat({ messageId: 'msg-bad', useChat: (selector) => selector(malformedFallback) }) === null,
  'malformed fallback usage is withheld instead of guessed',
)
assert(
  renderSeat(usageSeat({ uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 })) === null,
  'an all-zero usage renders nothing',
)
assert(renderSeat({ messageId: 'msg-1' }) === null, 'no useChat on the kit renders nothing')
assert(renderSeat({}) === null, 'no owner props at all renders nothing')

// A seat that gets no message id must not reach the hook at all: the gate sits
// above the component that calls it, so the hook can never appear or vanish on
// a mounted instance (which would break React's hook order).
let hookCalls = 0
assert(
  renderSeat({
    useChat: () => {
      hookCalls += 1
      return undefined
    },
  }) === null && hookCalls === 0,
  'a seat with no message id never calls the hook',
)

// -- The selector contract ---------------------------------------------------
let sawEquality
const spyUseChat = (selector, equality) => {
  sawEquality = equality
  return selector(snapshot)
}
renderSeat({ messageId: 'msg-1', useChat: spyUseChat })
assert(
  typeof sawEquality === 'function',
  'the selector passes a custom equality so unchanged figures never re-render',
)
assert(
  sawEquality({ turn: 3, usage: { ...turnUsage } }, { turn: 3, usage: { ...turnUsage } }) === true,
  'two usages with identical figures compare equal even as fresh objects',
)
assert(sawEquality({ turn: 3, usage: turnUsage }, { turn: 3, usage: otherUsage }) === false, 'different figures compare different')
assert(sawEquality({ turn: 3, usage: turnUsage }, { turn: 4, usage: turnUsage }) === false, 'a different Turn compares different even with the same figures')
assert(sawEquality(undefined, undefined) === true, 'two absent usages compare equal')

// -- The per-snapshot index: one scan, not one per reply ---------------------
let scans = 0
const counted = {
  timeline: {
    turns: new Map([
      [
        1,
        {
          data: {
            get: () => {
              scans += 1
              return { closing: { finalNode: { messageId: 'msg-1' } }, tokenUsage: turnUsage }
            },
          },
        },
      ],
    ]),
  },
}
const countedUseChat = (selector) => selector(counted)
renderSeat({ messageId: 'msg-1', useChat: countedUseChat })
const scansAfterFirst = scans
renderSeat({ messageId: 'msg-1', useChat: countedUseChat })
renderSeat({ messageId: 'msg-2', useChat: countedUseChat })
assert(
  scans === scansAfterFirst,
  `the Turn list is indexed once per snapshot, not once per reply (${scans} reads)`,
)

// -- Escape owns the key and never leaks it to shell shortcuts ---------------
{
  const listeners = []
  const removed = []
  const addEventListener = document.addEventListener
  const removeEventListener = document.removeEventListener
  document.addEventListener = (type, listener, capture) => listeners.push({ type, listener, capture })
  document.removeEventListener = (type, listener, capture) => removed.push({ type, listener, capture })
  try {
    const escState = { values: [], cursor: 0, id: ++nextHookId }
    exact(renderSeat(messageProps, escState), 'dsh-tb-root')[0].props.onClick()
    assert(exact(renderSeat(messageProps, escState), 'dsh-tb-panel').length === 1, 'the Escape fixture starts open')
    const keydown = listeners.find((entry) => entry.type === 'keydown')
    assert(keydown && keydown.capture === true, 'the Escape listener sits in the capture phase')
    let prevented = 0
    let stopped = 0
    keydown.listener({ key: 'Escape', preventDefault: () => prevented++, stopPropagation: () => stopped++ })
    assert(prevented === 1 && stopped === 1, 'Escape calls preventDefault and stopPropagation so the shell never sees it')
    const afterEscape = renderSeat(messageProps, escState)
    assert(exact(afterEscape, 'dsh-tb-panel').length === 0, 'Escape still closes the panel after owning the event')
    assert(removed.some((entry) => entry.type === 'keydown' && entry.listener === keydown.listener), 'closing unregisters the capture listener')
  } finally {
    document.addEventListener = addEventListener
    document.removeEventListener = removeEventListener
  }
}

// -- Trajectory timing is gated on the panel state and compared by value ----
{
  let selector = null
  let comparator = null
  const seen = []
  const gatedState = { values: [], cursor: 0, id: ++nextHookId }
  const gatedProps = {
    messageId: 'msg-1',
    useChat,
    useTrajectory: (nextSelector, nextComparator) => {
      selector = nextSelector
      comparator = nextComparator
      seen.push(nextSelector)
      return nextSelector(trajectory)
    },
  }
  const gatedClosed = renderSeat(gatedProps, gatedState)
  assert(exact(gatedClosed, 'dsh-tb-panel').length === 0, 'the timing fixture starts closed')
  assert(selector(trajectory) === null, 'a closed seat returns null from the Trajectory selector, skipping the event-node scan')
  assert(typeof comparator === 'function', 'the seat passes a custom equality comparator to useTrajectory')
  assert(comparator({ tps: 1, ttft: 2 }, { tps: 1, ttft: 2 }) === true, 'equal timing figures stop Trajectory re-renders')
  assert(comparator({ tps: 1, ttft: 2 }, { tps: 2, ttft: 2 }) === false && comparator({ tps: 1, ttft: 2 }, null) === false, 'changed or absent timing still updates')
  exact(renderSeat(gatedProps, gatedState), 'dsh-tb-root')[0].props.onClick()
  const gatedOpen = renderSeat(gatedProps, gatedState)
  const timing = selector(trajectory)
  assert(timing && Math.abs(timing.tps - 2600 / 7) < 1e-9 && timing.ttft === 2000, 'opening the panel enables the timed Trajectory scan')
  assert(summaryOf(tokenViewOf(gatedOpen)) === '缓存率=99.7%|总消耗=6.5M|tok/s=371.43|TTFT=2.00s', 'gated timing still feeds the open panel')
  assert(seen.length >= 2, 'the selector runs again when the panel opens')
}

// -- Closed strips skip panel VDOM and cache Intl formatters ----------------
assert(
  /const renderPanel = \(\) => \{[\s\S]*?const panel = open \? renderPanel\(\) : null/.test(source),
  'panel data and VDOM are built by renderPanel only when open',
)
assert(
  /NUMBER_FORMATS\.get\(cacheKey\)/.test(source) && /NUMBER_FORMATS\.set\(cacheKey, formatter\)/.test(source),
  'Intl formatters are cached instead of reconstructed on every render',
)
let formatterBuilds = 0
const RealNumberFormat = Intl.NumberFormat
Intl.NumberFormat = function (...args) {
  formatterBuilds++
  return new RealNumberFormat(...args)
}
try {
  const warmState = { values: [], cursor: 0, id: ++nextHookId }
  const warmClosed = renderSeat(messageProps, warmState)
  exact(warmClosed, 'dsh-tb-root')[0].props.onClick()
  const warmOpen = renderSeat(messageProps, warmState)
  exact(warmOpen, 'dsh-tb-switch-btn')[1].props.onClick()
  renderSeat(messageProps, warmState)
  const before = formatterBuilds
  for (let i = 0; i < 20; i++) {
    renderSeat(messageProps, warmState)
    renderSeat(messageProps, { values: [], cursor: 0, id: ++nextHookId })
  }
  assert(formatterBuilds === before, 'repeated renders reuse the cached formatters (' + before + ' builds)')
} finally {
  Intl.NumberFormat = RealNumberFormat
}

// -- Malformed counts must never produce a broken strip ----------------------
assert(
  renderSeat(usageSeat({
    uncachedInputTokens: 'junk',
    cacheReadTokens: null,
    cacheWriteTokens: undefined,
    outputTokens: Number.NaN,
  })) === null,
  'a payload with no usable counts renders nothing instead of NaN%',
)

const salvage = { uncachedInputTokens: '5', cacheReadTokens: Number.NaN, cacheWriteTokens: undefined, outputTokens: -3 }
const salvageTree = renderSeat(usageSeat(salvage))
const salvageSegments = findAll(salvageTree, 'dsh-tb-seg')
assert(salvageSegments.length === 1, 'junk and negative fields collapse to zero, keeping the one real slice')
assert(
  String(findAll(salvageTree, 'dsh-tb-pct')[0].props.children) === '100.0%',
  'the surviving slice reads as the whole strip',
)

// -- Cost view currency selector --------------------------------------------
// A hand-maintained fixed-rate table converts every price figure in the cost
// view; the custom themed list replaces the OS-rendered <select>, and the
// chosen currency is remembered and shared by mounted strips.
assert(
  /\.dsh-tb-footer\{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:24px;margin-top:4px\}/.test(css),
  'each view ends in one flexible footer row so its note and currency control stay on the same baseline',
)
assert(
  /\.dsh-tb-currency-trigger\{[^}]*height:24px[^}]*border-radius:8px/.test(css) && /\.dsh-tb-currency-menu\{[^}]*position:fixed[^}]*background:var\(--dsw-specific-menu/.test(css),
  'the currency trigger opens a fixed, themed menu instead of a native select',
)
assert(
  /\.dsh-tb-currency-trigger:focus-visible\{outline:2px solid var\(--dsw-focus-ring-color/.test(css) && /\.dsh-tb-currency-chevron\{[^}]*transition:transform/.test(css) && /\.dsh-tb-currency-option\[data-active=true\]\{background:var\(--dsw-alias-interactive-bg-hover/.test(css),
  'the trigger keeps a visible keyboard focus ring, the chevron rotates, and the active row follows the theme hover surface',
)
assert(
  /@media \(hover:hover\)\{[\s\S]*\.dsh-tb-currency-trigger:hover\{background:var\(--dsw-alias-interactive-bg-hover/.test(css),
  'hover feedback on the currency trigger follows the theme interactive surface',
)

const storageWrites = []
const hadLocalStorage = Object.prototype.hasOwnProperty.call(window, 'localStorage')
const previousLocalStorage = window.localStorage
const storageValues = new Map()
window.localStorage = {
  getItem: (key) => (storageValues.has(key) ? storageValues.get(key) : null),
  setItem: (key, value) => {
    storageWrites.push([key, value])
    storageValues.set(key, value)
  },
}
const currencyStorageKey = 'dsh-token-bar.cost-currency'
const modeStorageKey = 'dsh-token-bar.view-mode'
const currencyTrigger = (tree) => exact(costViewOf(tree), 'dsh-tb-currency-trigger')
const tokenCurrencyTrigger = (tree) => exact(tokenViewOf(tree), 'dsh-tb-currency-trigger')
const currencyMenu = (tree) => exact(tree, 'dsh-tb-currency-menu')
const currencyOptionNodes = (tree) => findAll(tree, 'dsh-tb-currency-option').filter((node) => node.props.className === 'dsh-tb-currency-option')
const openCurrencyMenu = (state, tree) => {
  const trigger = currencyTrigger(tree)[0]
  if (trigger.props['aria-expanded'] !== true) trigger.props.onClick()
  return renderSeat(messageProps, state)
}
const chooseCurrency = (state, tree, code) => {
  const openTree = openCurrencyMenu(state, tree)
  const option = currencyOptionNodes(openTree).find((node) => node.props['data-currency'] === code)
  assert(option !== undefined, 'the currency menu offers ' + code)
  option.props.onClick()
  return renderSeat(messageProps, state)
}
const currencyState = { values: [], cursor: 0, id: ++nextHookId }
const otherCurrencyState = { values: [], cursor: 0, id: ++nextHookId }
try {
  const currencyClosed = renderSeat(messageProps, currencyState)
  exact(currencyClosed, 'dsh-tb-root')[0].props.onClick()
  let currencyTree = renderSeat(messageProps, currencyState)
  exact(currencyTree, 'dsh-tb-switch-btn')[1].props.onClick()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(storageValues.get(modeStorageKey) === 'cost', 'choosing the cost view persists it for this and other strips')
  // Another reply's strip mounts while the preference is still USD.
  const otherClosed = renderSeat(messageProps, otherCurrencyState)
  assert(exact(otherClosed, 'dsh-tb-panel').length === 0, 'the second currency fixture starts closed')

  const initialTriggers = currencyTrigger(currencyTree)
  assert(initialTriggers.length === 1 && initialTriggers[0].type === 'button' && initialTriggers[0].props.type === 'button', 'the cost footer carries one real button that opens the currency list')
  const initialTrigger = initialTriggers[0]
  assert(tokenCurrencyTrigger(currencyTree).length === 0, 'the Token view has no currency control')
  assert(exact(tokenViewOf(currencyTree), 'dsh-tb-footer').length === 1 && exact(costViewOf(currencyTree), 'dsh-tb-footer').length === 1, 'both mounted views keep exactly one footer row')
  assert(initialTrigger.props['data-currency'] === 'USD', 'USD is the default currency for an en-US locale without a saved choice')
  assert(initialTrigger.props['aria-label'] === '计价货币，当前 USD 美元' && initialTrigger.props.title === '按固定汇率换算，非实时汇率', 'the trigger names the current currency and states that rates are fixed, not live')
  assert(initialTrigger.props['aria-haspopup'] === 'listbox' && initialTrigger.props['aria-expanded'] === false && initialTrigger.props['aria-controls'] === undefined, 'the closed trigger announces a collapsed listbox')
  assert(deepText(initialTrigger) === 'USD 美元', 'the trigger shows the ISO code and Chinese name')
  assert(currencyMenu(currencyTree).length === 0, 'the currency list stays closed until the trigger is used')
  assert(exact(costViewOf(currencyTree), 'dsh-tb-currency-chevron').length === 1, 'a decorative chevron sits inside the currency trigger')
  assert(textOf(exact(costViewOf(currencyTree), 'dsh-tb-note')[0]) === '人民币高峰价 · 固定汇率换算', 'the USD footer names the native table and fixed-rate conversion')
  const initialPricing = exact(currencyTree, 'dsh-tb-pricing')
  assert(initialPricing.length === 1 && deepText(initialPricing[0]) === '高峰$0.00560.27781.1111', 'USD keeps the original rate line (' + (initialPricing.length ? deepText(initialPricing[0]) : 'missing') + ')')

  // Mouse: the custom list lists currencies by ISO code and commits a row.
  currencyTree = openCurrencyMenu(currencyState, currencyTree)
  const openedTrigger = currencyTrigger(currencyTree)[0]
  const openedMenus = currencyMenu(currencyTree)
  assert(openedTrigger.props['aria-expanded'] === true && openedTrigger.props['aria-controls'] === openedMenus[0].props.id, 'opening the list wires the trigger and menu through aria-controls')
  assert(openedMenus.length === 1 && openedMenus[0].props.role === 'listbox' && openedMenus[0].props['aria-label'] === '计价货币', 'the custom list is an accessible listbox portaled outside the panel')
  const currencyOptions = currencyOptionNodes(currencyTree)
  assert(currencyOptions.length === 10 && currencyOptions.every((option) => option.props.role === 'option' && option.props['data-currency'] === option.props.key), 'the menu offers ten currencies as listbox options')
  assert(currencyOptions.map((option) => option.props['data-currency']).join('|') === 'AUD|CAD|CNY|EUR|GBP|HKD|JPY|KRW|SGD|USD', 'currency options are sorted alphabetically by ISO code')
  assert(currencyOptions.map(deepText).join('|') === 'AUD澳大利亚元|CAD加拿大元|CNY人民币|EUR欧元|GBP英镑|HKD港币|JPY日元|KRW韩元|SGD新加坡元|USD美元', 'the menu pairs each code with its Chinese name')
  assert(currencyOptions.filter((option) => option.props['aria-selected']).map((option) => option.props['data-currency']).join('|') === 'USD', 'the list marks exactly the current currency as selected')
  assert(currencyOptions.filter((option) => option.props['data-active'] === 'true').map((option) => option.props['data-currency']).join('|') === 'USD' && openedTrigger.props['aria-activedescendant'] === `${openedMenus[0].props.id}-opt-USD`, 'the open trigger points at the current row for keyboard and screen readers')

  // Mouse: hovering highlights a row, and leaving the list clears that transient
  // highlight without closing the list or changing the selected currency.
  currencyOptions.find((option) => option.props['data-currency'] === 'KRW').props.onPointerEnter()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyOptionNodes(currencyTree).filter((option) => option.props['data-active'] === 'true').map((option) => option.props['data-currency']).join('|') === 'KRW', 'hovering a currency row moves the active highlight to that row')
  currencyMenu(currencyTree)[0].props.onPointerLeave({ pointerType: 'mouse' })
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyMenu(currencyTree).length === 1 && currencyOptionNodes(currencyTree).every((option) => option.props['data-active'] !== 'true') && currencyTrigger(currencyTree)[0].props['aria-expanded'] === true, 'leaving the currency list clears the hover highlight but keeps the list and trigger open')
  assert(currencyTrigger(currencyTree)[0].props['aria-activedescendant'] === undefined && currencyMenu(currencyTree)[0].props['aria-activedescendant'] === undefined, 'the cleared list drops aria-activedescendant from both the trigger and the listbox')
  assert(currencyOptionNodes(currencyTree).filter((option) => option.props['aria-selected']).map((option) => option.props['data-currency']).join('|') === 'USD', 'clearing hover never changes the selected currency check mark')
  currencyOptions.find((option) => option.props['data-currency'] === 'CNY').props.onPointerEnter()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyOptionNodes(currencyTree).filter((option) => option.props['data-active'] === 'true').map((option) => option.props['data-currency']).join('|') === 'CNY', 're-entering the list restores hover highlight under the pointer')
  currencyMenu(currencyTree)[0].props.onPointerLeave({ pointerType: 'mouse' })
  currencyTree = renderSeat(messageProps, currencyState)

  // Keyboard: arrows move the active row, wrap at the ends, and Enter commits.
  const keyEvent = (key) => ({ key, preventDefault() {} })
  currencyTrigger(currencyTree)[0].props.onKeyDown(keyEvent('ArrowDown'))
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyOptionNodes(currencyTree).filter((option) => option.props['data-active'] === 'true').map((option) => option.props['data-currency']).join('|') === 'AUD', 'ArrowDown restarts from the selected USD after hover is cleared and wraps to AUD')
  currencyTrigger(currencyTree)[0].props.onKeyDown(keyEvent('End'))
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyOptionNodes(currencyTree).filter((option) => option.props['data-active'] === 'true').map((option) => option.props['data-currency']).join('|') === 'USD', 'End moves the active row to the last currency')
  currencyTrigger(currencyTree)[0].props.onKeyDown(keyEvent('ArrowUp'))
  currencyTree = renderSeat(messageProps, currencyState)
  currencyTrigger(currencyTree)[0].props.onKeyDown(keyEvent('Enter'))
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyTrigger(currencyTree)[0].props['data-currency'] === 'SGD' && currencyMenu(currencyTree).length === 0, 'ArrowUp then Enter chooses SGD and closes the list')
  currencyTree = chooseCurrency(currencyState, currencyTree, 'USD')

  // USD -> CNY: everything priced in the cost view converts at 1 USD = 7.2 CNY.
  currencyTree = chooseCurrency(currencyState, currencyTree, 'CNY')
  const cnyTrigger = currencyTrigger(currencyTree)[0]
  assert(cnyTrigger.props['data-currency'] === 'CNY' && currencyMenu(currencyTree).length === 0, 'choosing CNY updates the trigger and closes the list')
  assert(deepText(exact(currencyTree, 'dsh-tb-pricing')[0]) === '高峰¥0.0402.0008.000', 'CNY converts all three per-million rates')
  assert(exact(currencyTree, 'dsh-tb-price').map((node) => node.props['data-tip']).join('|') === '缓存输入 高峰 ¥0.040/M · 空闲 ¥0.020/M|输入 高峰 ¥2.000/M · 空闲 ¥1.000/M|输出 高峰 ¥8.000/M · 空闲 ¥4.000/M', 'the CNY price tooltips carry converted rates')
  assert(exact(costViewOf(currencyTree), 'dsh-tb-row-value').map(textOf).join('|') === '¥0.0334|¥0.2597|¥0.0594', 'CNY converts each cost row from its own token count')
  assert(summaryOf(costViewOf(currencyTree)) === '缓存率=99.7%|总消耗=¥0.3525|tok/s=371.43|TTFT=2.00s', 'the CNY total stays in the shared four-row summary while the Token summary is untouched')
  assert(summaryOf(tokenViewOf(currencyTree)) === '缓存率=99.7%|总消耗=6.5M|tok/s=371.43|TTFT=2.00s', 'currency never changes the Token view figures')
  assert(deepText(exact(currencyTree, 'dsh-tb-avg')[0]) === '平均单价¥0.0541', 'CNY converts the average unit price')
  const avgTipNode = exact(currencyTree, 'dsh-tb-avg')[0]
  assert(avgTipNode.props.tabIndex === 0 && avgTipNode.props['data-tip'] === '每百万 token 的平均价格' && avgTipNode.props['aria-label'] === '每百万 token 的平均价格', 'the average unit price is keyboard-focusable and explains itself as the per-million-token price')
  assert(textOf(exact(costViewOf(currencyTree), 'dsh-tb-note')[0]) === '人民币高峰价估算', 'the native-currency CNY view shows no FX estimate')
  assert(storageWrites.at(-1)?.join('|') === currencyStorageKey + '|CNY', 'choosing a currency persists it in localStorage')

  // Current-view memory: another reply starts on the cost view chosen above,
  // without needing to switch again, and follows the shared currency.
  const otherOpened = renderSeat(messageProps, otherCurrencyState)
  exact(otherOpened, 'dsh-tb-root')[0].props.onClick()
  let otherTree = renderSeat(messageProps, otherCurrencyState)
  assert(exact(otherTree, 'dsh-tb-switch-btn')[0].props['aria-checked'] === false && exact(otherTree, 'dsh-tb-switch-btn')[1].props['aria-checked'] === true, 'the other strip already shows the shared cost view')
  assert(currencyTrigger(otherTree)[0].props['data-currency'] === 'CNY', 'an already-mounted strip switches currency with the one being changed')
  assert(summaryOf(costViewOf(otherTree)) === '缓存率=99.7%|总消耗=¥0.3525|tok/s=371.43|TTFT=2.00s', 'the other strip recalculates in the shared currency')

  // Opening the other strip closed the first one (one popover owns the screen),
  // so bring it back before changing currency again.
  exact(renderSeat(messageProps, currencyState), 'dsh-tb-root')[0].props.onClick()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyTrigger(currencyTree).length === 1, 'reopening the first strip keeps its cost view')

  // JPY is shown as JP¥ so it cannot be mistaken for the CNY ¥ sign.
  currencyTree = chooseCurrency(currencyState, currencyTree, 'JPY')
  assert(currencyTrigger(currencyTree)[0].props['data-currency'] === 'JPY', 'choosing JPY updates the trigger')
  assert(deepText(exact(currencyTree, 'dsh-tb-pricing')[0]) === '高峰JP¥0.86743.33173.3', 'JPY converts the rate line and uses the unambiguous JP¥ symbol')
  assert(exact(currencyTree, 'dsh-tb-price').map((node) => node.props['data-tip']).join('|') === '缓存输入 高峰 JP¥0.867/M · 空闲 JP¥0.433/M|输入 高峰 JP¥43.33/M · 空闲 JP¥21.67/M|输出 高峰 JP¥173.3/M · 空闲 JP¥86.67/M', 'the JPY price tooltips carry converted rates')
  assert(exact(costViewOf(currencyTree), 'dsh-tb-row-value').map(textOf).join('|') === 'JP¥0.72|JP¥5.63|JP¥1.29', 'JPY cost rows convert and keep readable precision')
  assert(summaryOf(costViewOf(currencyTree)) === '缓存率=99.7%|总消耗=JP¥7.64|tok/s=371.43|TTFT=2.00s', 'the JPY total is shown in the summary')
  assert(deepText(exact(currencyTree, 'dsh-tb-avg')[0]) === '平均单价JP¥1.17', 'the JPY average unit price converts too')

  // KRW has a much larger numeric amount; thousands separators stay readable.
  currencyTree = chooseCurrency(currencyState, currencyTree, 'KRW')
  assert(deepText(exact(currencyTree, 'dsh-tb-pricing')[0]) === '高峰₩8.056402.81,611.1', 'KRW large rates use the won sign and grouping')
  assert(summaryOf(costViewOf(currencyTree)) === '缓存率=99.7%|总消耗=₩71.00|tok/s=371.43|TTFT=2.00s', 'KRW totals still fit the summary row')
  assert(deepText(exact(currencyTree, 'dsh-tb-avg')[0]) === '平均单价₩10.90', 'the KRW average unit price converts too')

  // The Token/cost choice is shared too: an already-mounted strip follows the
  // newly chosen view the next time it is opened, without resetting currency.
  exact(currencyTree, 'dsh-tb-switch-btn')[0].props.onClick()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(exact(currencyTree, 'dsh-tb-switch-btn')[0].props['aria-checked'] === true, 'switching this strip to Token updates its selected label')
  assert(storageValues.get(modeStorageKey) === 'token', 'the Token choice is persisted')
  exact(renderSeat(messageProps, otherCurrencyState), 'dsh-tb-root')[0].props.onClick()
  otherTree = renderSeat(messageProps, otherCurrencyState)
  assert(exact(otherTree, 'dsh-tb-switch-btn')[0].props['aria-checked'] === true, 'the already-mounted other strip follows the shared Token choice')
  assert(currencyTrigger(otherTree)[0].props['data-currency'] === 'KRW', 'switching views does not reset the shared currency')

  // Reopen and return the first strip to the cost view before restoring USD.
  exact(renderSeat(messageProps, currencyState), 'dsh-tb-root')[0].props.onClick()
  currencyTree = renderSeat(messageProps, currencyState)
  assert(exact(currencyTree, 'dsh-tb-switch-btn')[0].props['aria-checked'] === true, 'reopening the first strip keeps its Token view')
  exact(currencyTree, 'dsh-tb-switch-btn')[1].props.onClick()
  currencyTree = renderSeat(messageProps, currencyState)

  // Fall back to USD so every later render starts from the original table.
  currencyTree = chooseCurrency(currencyState, currencyTree, 'USD')
  assert(currencyTrigger(currencyTree)[0].props['data-currency'] === 'USD' && summaryOf(costViewOf(currencyTree)) === '缓存率=99.7%|总消耗=$0.049|tok/s=371.43|TTFT=2.00s', 'switching back to USD restores the original amounts')
  assert(textOf(exact(costViewOf(currencyTree), 'dsh-tb-note')[0]) === '人民币高峰价 · 固定汇率换算', 'switching back to USD restores the converted estimate note')
  // Another tab writes preferences: the storage event updates this mounted strip
  // without a reload, while invalid values are ignored and nothing is written back.
  const storageListener = windowListeners.get('storage')
  assert(typeof storageListener === 'function', 'one window storage listener synchronises preferences across tabs')
  const writesBeforeStorageEvent = storageWrites.length
  storageListener({ key: currencyStorageKey, newValue: 'AUD' })
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyTrigger(currencyTree)[0].props['data-currency'] === 'AUD', 'a storage event for another currency updates the mounted strip')
  storageListener({ key: currencyStorageKey, newValue: 'NOT-A-CURRENCY' })
  currencyTree = renderSeat(messageProps, currencyState)
  assert(currencyTrigger(currencyTree)[0].props['data-currency'] === 'AUD', 'an invalid cross-tab currency is ignored')
  storageListener({ key: currencyStorageKey, newValue: 'USD' })
  storageListener({ key: modeStorageKey, newValue: 'token' })
  currencyTree = renderSeat(messageProps, currencyState)
  assert(exact(currencyTree, 'dsh-tb-switch-btn')[0].props['aria-checked'] === true, 'a cross-tab view-mode change updates the mounted strip')
  assert(storageWrites.length === writesBeforeStorageEvent, 'synchronising from another tab never writes preferences back')
  storageListener({ key: modeStorageKey, newValue: 'cost' })
  currencyTree = renderSeat(messageProps, currencyState)
} finally {
  if (hadLocalStorage) window.localStorage = previousLocalStorage
  else delete window.localStorage
}

// -- Native currency tables and peak/off-peak classification -----------------
// Price tables store native currencies (CNY for China models, USD for US
// models). The selected display currency is applied afterwards. DeepSeek's
// official schedule is Beijing Mon-Fri 09:00-12:00 and 14:00-18:00, excluding
// Chinese public holidays; all other hours, weekends and holidays are off-peak.
const pricedUsage = { ...turnUsage, routes: [{ provider: 'deepseek', model: 'deepseek/deepseek-v4.1-flash' }] }
const pricedPropsAt = (startTime, extra = {}) => ({
  messageId: 'msg-1',
  useChat: (selector) => selector({
    timeline: { turns: new Map([[3, turnOf('msg-1', pricedUsage, 3, startTime)]]) },
  }),
  ...extra,
})
const costTreeAt = (startTime, extra = {}) => {
  const state = { values: [], cursor: 0, id: ++nextHookId }
  const props = pricedPropsAt(startTime, extra)
  exact(renderSeat(props, state), 'dsh-tb-root')[0].props.onClick()
  const open = renderSeat(props, state)
  exact(open, 'dsh-tb-switch-btn')[1].props.onClick()
  return { tree: renderSeat(props, state), state, props }
}
const costTreeWithUsageAt = (usage, startTime, extra = {}) => {
  const state = { values: [], cursor: 0, id: ++nextHookId }
  const props = {
    messageId: 'msg-1',
    useChat: (selector) => selector({ timeline: { turns: new Map([[3, turnOf('msg-1', usage, 3, startTime)]]) } }),
    ...extra,
  }
  exact(renderSeat(props, state), 'dsh-tb-root')[0].props.onClick()
  const open = renderSeat(props, state)
  exact(open, 'dsh-tb-switch-btn')[1].props.onClick()
  return { tree: renderSeat(props, state), state, props }
}
const choosePricedCurrency = (state, tree, code, props) => {
  const trigger = exact(costViewOf(tree), 'dsh-tb-currency-trigger')[0]
  if (trigger.props['aria-expanded'] !== true) trigger.props.onClick()
  const opened = renderSeat(props, state)
  const option = findAll(opened, 'dsh-tb-currency-option').find((node) => node.props.className === 'dsh-tb-currency-option' && node.props['data-currency'] === code)
  assert(option !== undefined, 'priced currency menu offers ' + code)
  option.props.onClick()
  return renderSeat(props, state)
}
const pricingLabelOf = (tree) => textOf(exact(tree, 'dsh-tb-pricing-label')[0])
const costNoteOf = (tree) => textOf(exact(costViewOf(tree), 'dsh-tb-note')[0])
const costTotalOf = (tree) => summaryOf(costViewOf(tree)).split('|')[1]
const peakCost = costTreeAt(PEAK_TIME)
assert(pricingLabelOf(peakCost.tree) === '高峰', 'Wednesday 10:00 Beijing is labelled 高峰')
assert(costNoteOf(peakCost.tree) === '人民币高峰价 · 固定汇率换算', 'the USD view labels the peak price as a fixed-rate estimate')
assert(costTotalOf(peakCost.tree) === '总消耗=$0.049', 'peak prices are converted from the native CNY table, not from a USD base table')
const periodLabel = exact(peakCost.tree, 'dsh-tb-pricing-label')[0]
assert(periodLabel.props.tabIndex === 0 && typeof periodLabel.props['data-tip'] === 'string' && periodLabel.props['aria-label'] === periodLabel.props['data-tip'], 'the 高峰 label is a keyboard-reachable explanation of the time rule')
const peakPriceTips = exact(peakCost.tree, 'dsh-tb-price').map((node) => node.props['data-tip'])
assert(
  peakPriceTips.every((tip) => tip.includes('高峰') && tip.includes('空闲') && tip.includes('$')),
  'each price tooltip lists both peak and off-peak converted rates (' + peakPriceTips.join(' / ') + ')',
)

// Native CNY conversion: both tables' own currency is used before FX.
const peakInCny = choosePricedCurrency(peakCost.state, peakCost.tree, 'CNY', peakCost.props)
assert(pricingLabelOf(peakInCny) === '高峰' && deepText(exact(peakInCny, 'dsh-tb-pricing')[0]) === '高峰¥0.0402.0008.000', 'a Chinese model uses its CNY table directly when CNY is selected')
assert(costTotalOf(peakInCny) === '总消耗=¥0.3525', 'the native CNY total needs no exchange-rate conversion')
assert(costNoteOf(peakInCny) === '人民币高峰价估算', 'CNY-native view does not claim an FX estimate')
const offpeakInUsd = costTreeAt(Date.parse('2026-12-30T04:00:00Z')) // 12:00 Beijing, first off-peak minute
const delayedStep = costTreeAt(PEAK_TIME, {
  useTrajectory: (selector) => selector({
    eventNodes: [{
      kind: 'assistant', messageId: 'msg-1', turn: 3, step: 1,
      timing: {
        stepStartTime: Date.parse('2026-12-30T04:00:00Z'),
        firstTokenTime: Date.parse('2026-12-30T04:00:02Z'),
        completedTime: Date.parse('2026-12-30T04:00:05Z'),
      },
      usage: { outputTokens: 100 },
      time: Date.parse('2026-12-30T04:00:05Z'),
    }],
  }),
})
assert(pricingLabelOf(delayedStep.tree) === '空闲', 'billing follows the first model step, not a peak-time Turn submission that waited on tools')
assert(pricingLabelOf(offpeakInUsd.tree) === '空闲', '12:00 Beijing is the first off-peak minute')
assert(costTotalOf(offpeakInUsd.tree) === '总消耗=¥0.1763', 'off-peak uses half the CNY rates for the same tokens')
assert(costNoteOf(offpeakInUsd.tree) === '人民币空闲价估算', 'the footer names the off-peak tier')
assert(deepText(exact(offpeakInUsd.tree, 'dsh-tb-pricing')[0]) === '空闲¥0.0201.0004.000', 'the rate line shows off-peak rates, not peak rates')
assert(
  exact(offpeakInUsd.tree, 'dsh-tb-price').every((node) => node.props['data-tip'].includes('高峰') && node.props['data-tip'].includes('空闲')),
  'off-peak tooltips still expose the peak comparison',
)

// Time boundaries, all converted to Beijing time: 09:00 starts peak, 12:00
// starts the midday break, 14:00 starts peak again and 18:00 ends it.
const boundaryCases = [
  ['2026-12-30T00:59:59Z', '空闲', 'before 09:00'],
  ['2026-12-30T01:00:00Z', '高峰', 'at 09:00'],
  ['2026-12-30T03:59:59Z', '高峰', 'just before 12:00'],
  ['2026-12-30T04:00:00Z', '空闲', 'at 12:00'],
  ['2026-12-30T05:59:59Z', '空闲', 'just before 14:00'],
  ['2026-12-30T06:00:00Z', '高峰', 'at 14:00'],
  ['2026-12-30T09:59:59Z', '高峰', 'just before 18:00'],
  ['2026-12-30T10:00:00Z', '空闲', 'at 18:00'],
]
for (const [iso, expected, when] of boundaryCases) {
  const result = costTreeAt(Date.parse(iso))
  assert(pricingLabelOf(result.tree) === expected, when + ' Beijing is ' + expected)
}

// Weekends, statutory holidays and make-up working weekends.
const saturday = costTreeAt(Date.parse('2026-12-26T02:00:00Z')) // Saturday 10:00 Beijing
assert(pricingLabelOf(saturday.tree) === '空闲', 'Saturday 10:00 Beijing is off-peak')
const nationalDay = costTreeAt(Date.parse('2026-10-01T02:00:00Z')) // Thursday, National Day
assert(pricingLabelOf(nationalDay.tree) === '空闲', 'a weekday Chinese public holiday is off-peak all day')
const makeUpSaturday = costTreeAt(Date.parse('2026-10-10T02:00:00Z')) // make-up working Saturday
assert(pricingLabelOf(makeUpSaturday.tree) === '空闲', 'a make-up working Saturday stays off-peak')
const beforeSpringFestival = costTreeAt(Date.parse('2027-02-04T02:00:00Z')) // Thursday before the 2027 holiday
assert(pricingLabelOf(beforeSpringFestival.tree) === '高峰', 'a normal Thursday before the 2027 Spring Festival is peak')
const springFestival = costTreeAt(Date.parse('2027-02-08T02:00:00Z')) // Monday inside the 2027 holiday
assert(pricingLabelOf(springFestival.tree) === '空闲', 'the 2027 Spring Festival holiday is off-peak')

// Baidu ERNIE uses a daily 08:00-22:00 Beijing peak window, not DeepSeek's
// workday-only schedule. Weekends and public holidays stay peak during the day.
const ernieUsage = { ...turnUsage, routes: [{ provider: 'baidu', model: 'ernie-5.5-flash-preview' }] }
const saturdayDaytime = costTreeWithUsageAt(ernieUsage, Date.parse('2026-12-26T02:00:00Z')) // Saturday 10:00 Beijing
assert(pricingLabelOf(saturdayDaytime.tree) === '高峰', 'ERNIE is peak on a Saturday at 10:00 Beijing')
assert(pricingLabelOf(costTreeWithUsageAt(ernieUsage, Date.parse('2026-12-25T23:59:00Z')).tree) === '空闲', 'ERNIE is off-peak at 07:59 Beijing before its window opens')
assert(pricingLabelOf(costTreeWithUsageAt(ernieUsage, Date.parse('2026-12-26T00:00:00Z')).tree) === '高峰', 'ERNIE is peak at 08:00 Beijing when its window opens')
assert(pricingLabelOf(costTreeWithUsageAt(ernieUsage, Date.parse('2026-12-26T14:00:00Z')).tree) === '空闲', 'ERNIE is off-peak from 22:00 Beijing')
const nationalHolidayDaytime = costTreeWithUsageAt(ernieUsage, Date.parse('2026-10-01T02:00:00Z')) // Thursday holiday 10:00 Beijing
assert(pricingLabelOf(nationalHolidayDaytime.tree) === '高峰', 'ERNIE stays peak on a Chinese public holiday during the day')
assert(exact(saturdayDaytime.tree, 'dsh-tb-pricing-label')[0].props['data-tip'].includes('每天 08:00–22:00（周末与法定节假日不例外）'), 'ERNIE peak tooltip describes its own daily schedule, not DeepSeek workdays')
assert(exact(costTreeWithUsageAt(ernieUsage, Date.parse('2026-12-26T14:00:00Z')).tree, 'dsh-tb-pricing-label')[0].props['data-tip'].includes('每天 08:00–22:00 以外'), 'ERNIE off-peak tooltip describes its own daily schedule')

// A timestamp outside the checked holiday years is never silently called a
// normal workday: use peak and label the estimate, with the same rate line.
const unknownYear = costTreeAt(Date.parse('2025-12-31T02:00:00Z'))
assert(pricingLabelOf(unknownYear.tree) === '高峰' && costNoteOf(unknownYear.tree) === '时段未知，按高峰价估算', 'an uncovered holiday year is labelled as a conservative peak estimate')
const unknownYearUsd = choosePricedCurrency(unknownYear.state, unknownYear.tree, 'USD', unknownYear.props)
assert(costNoteOf(unknownYearUsd) === '人民币高峰价 · 固定汇率换算（时段未知）', 'an estimated foreign-currency price still states that fixed FX was applied')
choosePricedCurrency(unknownYear.state, unknownYearUsd, 'CNY', unknownYear.props)
assert(exact(unknownYear.tree, 'dsh-tb-pricing-label')[0].props['data-tip'].includes('节假日未收录'), 'the tooltip explains why the period is estimated')

// No Turn start time: use Trajectory's earliest stepStartTime as the fallback.
const fallbackAt = Date.parse('2026-12-30T06:00:00Z') // 14:00 Beijing
const pricedFallbackTrajectory = (selector) => selector({
  eventNodes: [
    { kind: 'assistant', messageId: 'fallback-step-1', turn: 3, step: 1, timing: { stepStartTime: fallbackAt, firstTokenTime: fallbackAt + 1000, completedTime: fallbackAt + 2000 }, usage: { outputTokens: 10 }, time: fallbackAt + 2000 },
    { kind: 'assistant', messageId: 'fallback-step-2', turn: 3, step: 2, timing: { stepStartTime: fallbackAt + 5000, firstTokenTime: fallbackAt + 6000, completedTime: fallbackAt + 7000 }, usage: { outputTokens: 10 }, time: fallbackAt + 7000 },
  ],
})
const fallbackResult = costTreeAt(undefined, { useTrajectory: pricedFallbackTrajectory })
assert(pricingLabelOf(fallbackResult.tree) === '高峰' && costNoteOf(fallbackResult.tree) === '人民币高峰价估算', 'when Turn.start is absent, Trajectory stepStartTime fills in the billing period')

// A peer model in the USD table (added only in this isolated test via the
// same table shape) is priced in USD first and converted to CNY at 7.2.
// Production tables now contain verified vendor data, so this fixture swaps
// the whole generated PRICE_TABLES block in memory and never edits the file.
const sourceText = readFileSync(sourceBundlePath, 'utf8')
const priceStart = sourceText.indexOf('// <dsh-pricing:start>')
const priceEnd = sourceText.indexOf('// <dsh-pricing:end>')
assert(priceStart >= 0 && priceEnd > priceStart, 'the generated PRICE_TABLES block is marked for fixture replacement')
const usdFixtureTable = {
  USD: {
    label: '美元',
    updatedAt: 'test',
    source: 'test',
    models: {
      'test-us-model': {
        name: 'Test US Model',
        peak: { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
        offpeak: { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
      },
    },
  },
}
const usdFixtureTableText = '// <dsh-pricing:start>\n    const PRICE_TABLES = ' + JSON.stringify(usdFixtureTable, null, 2).split('\n').join('\n    ') + '\n    // <dsh-pricing:end>'
const usdFixtureSource = sourceText.slice(0, priceStart) + usdFixtureTableText + sourceText.slice(priceEnd + '// <dsh-pricing:end>'.length)
assert(usdFixtureSource !== sourceText, 'the isolated USD-table fixture replaced the generated PRICE_TABLES block')

const usdLoaded = []
const originalLoader = globalThis.window.__ModuleLoader__
const originalComponent = bar.Component
globalThis.window.__ModuleLoader__ = { load: ({ id, factory }) => usdLoaded.push({ id, exports: factory(requireStub) }) }
new Function(usdFixtureSource)()
const usdBar = usdLoaded[0].exports
const usdRegistrations = []
usdBar.apply({ effect() {}, slots: { inject(_key, run) { run(); return () => {} }, register(options, Component) { usdRegistrations.push({ options, Component }); return () => {} } } })
const usdUsage = { ...turnUsage, routes: [{ provider: 'openai', model: 'openai/test-us-model' }] }
const usdProps = {
  messageId: 'msg-1',
  useChat: (selector) => selector({ timeline: { turns: new Map([[3, turnOf('msg-1', usdUsage, 3, PEAK_TIME)]]) } }),
}
const usdSavedStorage = Object.prototype.hasOwnProperty.call(window, 'localStorage') ? window.localStorage : undefined
window.localStorage = { getItem: (key) => key === currencyStorageKey ? 'CNY' : null, setItem() {} }
const usdState = { values: [], cursor: 0, id: ++nextHookId }
const usdClosed = (() => { const saved = bar.Component; bar.Component = usdRegistrations[0].Component; try { return renderSeat(usdProps, usdState) } finally { bar.Component = saved } })()
exact(usdClosed, 'dsh-tb-root')[0].props.onClick()
const usdOpen = (() => { const saved = bar.Component; bar.Component = usdRegistrations[0].Component; try { return renderSeat(usdProps, usdState) } finally { bar.Component = saved } })()
exact(usdOpen, 'dsh-tb-switch-btn')[1].props.onClick()
const usdCost = (() => { const saved = bar.Component; bar.Component = usdRegistrations[0].Component; try { return renderSeat(usdProps, usdState) } finally { bar.Component = saved } })()
assert(pricingLabelOf(usdCost) === '标准价', 'a USD model with equal peak/off-peak rates is labelled 标准价')
assert(costTotalOf(usdCost) === '总消耗=¥10.1244', 'a USD-native model is converted to CNY at 7.2 (' + costTotalOf(usdCost) + ')')
assert(deepText(exact(usdCost, 'dsh-tb-pricing')[0]) === '标准价¥1.44014.40072.000', 'a USD-native rate line is converted to CNY directly')
if (usdSavedStorage === undefined) delete window.localStorage
else window.localStorage = usdSavedStorage
// Restore the module registry and original registration after the isolated fixture.
globalThis.window.__ModuleLoader__ = originalLoader
bar.Component = originalComponent

// -- Locale-derived first-run currency ---------------------------------------
// Exercise the currency preference helpers from the file under test with
// different document/navigator locales. A saved choice always wins.
const currencyHelpers = (() => {
  const text = readFileSync(sourceBundlePath, 'utf8')
  const start = text.indexOf('    const CURRENCIES = [')
  const end = text.indexOf("    const VIEW_MODES = ['token', 'cost']", start)
  if (start < 0 || end < 0) throw new Error('currency helpers not found in bundle')
  const body = text.slice(start, end)
  return (lang, navigatorLanguage, stored) => {
    let value = stored ?? null
    let writes = 0
    const document = { documentElement: { lang } }
    const navigator = { language: navigatorLanguage }
    const window = {
      localStorage: {
        getItem: () => value,
        setItem: (_key, next) => { writes += 1; value = next },
      },
    }
    const factory = new Function('window', 'document', 'navigator', body + '\nreturn { localeCurrency, initialCurrency, rememberCurrency }')
    return { ...factory(window, document, navigator), stored: () => value, writes: () => writes }
  }
})()
const defaultFor = (lang, navigatorLanguage = '') => currencyHelpers(lang, navigatorLanguage, null).initialCurrency()
assert(defaultFor('zh-CN') === 'CNY', 'a Chinese (zh-CN) document defaults to CNY')
assert(defaultFor('zh-HK') === 'HKD' && defaultFor('zh-TW') === 'CNY', 'Chinese regional variants follow their region currency')
assert(defaultFor('en-US') === 'USD' && defaultFor('en-GB') === 'GBP', 'English regional variants follow their region currency')
assert(defaultFor('ja-JP') === 'JPY' && defaultFor('ko-KR') === 'KRW', 'Japanese and Korean locales default to JPY and KRW')
assert(defaultFor('de-DE') === 'EUR' && defaultFor('fr-CA') === 'CAD', 'the region wins over the language when both map to currencies')
assert(defaultFor('fr-FR') === 'EUR' && defaultFor('pt-BR') === 'EUR', 'euro-zone locales default to EUR')
assert(defaultFor('', 'zh-CN') === 'CNY', 'navigator.language supplies the currency when the document has no lang')
assert(defaultFor('', '') === 'CNY' && defaultFor('not a locale') === 'CNY', 'unknown or malformed locales fall back to CNY')
const savedUsd = currencyHelpers('zh-CN', '', 'USD').initialCurrency()
assert(savedUsd === 'USD', 'an explicitly saved currency overrides the locale default')
const badSaved = currencyHelpers('zh-CN', '', 'XXX')
assert(badSaved.initialCurrency() === 'CNY' && badSaved.writes() === 0, 'an invalid saved value is ignored in favor of the locale default without being rewritten')
const picked = currencyHelpers('zh-CN', '', null)
picked.initialCurrency()
picked.rememberCurrency('JPY')
assert(picked.stored() === 'JPY' && picked.writes() === 1 && picked.initialCurrency() === 'JPY', 'only a user choice is persisted and it wins on the next run')

// -- Stats scope: Turn vs whole-session timing ------------------------------
// Session TTFT is the arithmetic mean of every timed Turn. Session tok/s is
// total output tokens over total first-token-to-completion time, so a long
// fast Turn outweighs a short slow one; averaging per-Turn speeds would give
// the wrong answer. Untimed Turns are skipped, never counted as zero.
{
  const sessionTrajectory = {
    eventNodes: [
      { kind: 'assistant', messageId: 'scope-t10', turn: 10, step: 1, timing: { stepStartTime: 1000, firstTokenTime: 2000, completedTime: 3000 }, usage: { outputTokens: 100 }, time: 3000 },
      { kind: 'assistant', messageId: 'scope-t11', turn: 11, step: 1, timing: { stepStartTime: 10000, firstTokenTime: 13000, completedTime: 16000 }, usage: { outputTokens: 900 }, time: 16000 },
      { kind: 'assistant', messageId: 'scope-untimed', turn: 12, step: 1, timing: { stepStartTime: null, firstTokenTime: null, completedTime: 20000 }, usage: { outputTokens: 500 }, time: 20000 },
    ],
  }
  const sessionSnapshot = {
    timeline: {
      turns: new Map([
        [10, turnOf('scope-10', turnUsage, 10, PEAK_TIME)],
        [11, turnOf('scope-11', turnUsage, 11, PEAK_TIME)],
      ]),
    },
  }
  const scopeProps = (messageId) => ({
    messageId,
    useChat: (selector) => selector(sessionSnapshot),
    useTrajectory: (selector) => selector(sessionTrajectory),
  })
  const propsA = scopeProps('scope-11')
  const propsB = scopeProps('scope-10')
  const scopeStateA = { values: [], cursor: 0, id: ++nextHookId }
  const scopeStateB = { values: [], cursor: 0, id: ++nextHookId }
  const hadScopeStorage = Object.prototype.hasOwnProperty.call(window, 'localStorage')
  const previousScopeStorage = window.localStorage
  const scopeStorage = new Map()
  const scopeWrites = []
  window.localStorage = {
    getItem: (key) => (scopeStorage.has(key) ? scopeStorage.get(key) : null),
    setItem: (key, value) => {
      scopeWrites.push([key, value])
      scopeStorage.set(key, value)
    },
  }
  try {
    assert(/\.dsh-tb-scope-trigger\{[^}]*height:24px[^}]*border-radius:8px/.test(css) && /\.dsh-tb-scope-menu\{[^}]*position:fixed[^}]*background:var\(--dsw-specific-menu/.test(css), 'the scope trigger opens a fixed, themed menu instead of a native select')
    assert(/\.dsh-tb-scope-trigger:focus-visible\{outline:2px solid var\(--dsw-focus-ring-color/.test(css) && /\.dsh-tb-scope-option\[data-active=true\]\{background:var\(--dsw-alias-interactive-bg-hover/.test(css) && /@media \(hover:hover\)\{[\s\S]*\.dsh-tb-scope-trigger:hover\{background:var\(--dsw-alias-interactive-bg-hover/.test(css), 'the scope picker follows the currency picker focus, hover and active-row styling')
    assert(/@media \(prefers-reduced-motion:reduce\)\{[^\n]*\.dsh-tb-scope-chevron\{transition:none\}[^\n]*\.dsh-tb-scope-menu\{animation:none\}/.test(css), 'scope motion respects prefers-reduced-motion')

    const closedA = renderSeat(propsA, scopeStateA)
    assert(exact(closedA, 'dsh-tb-scope-trigger').length === 0, 'the scope picker only exists inside an open panel')
    exact(closedA, 'dsh-tb-root')[0].props.onClick()
    const openDefault = renderSeat(propsA, scopeStateA)
    assert(exact(tokenViewOf(openDefault), 'dsh-tb-scope-trigger').length === 1 && exact(costViewOf(openDefault), 'dsh-tb-scope-trigger').length === 0, 'the Token footer owns the scope picker and the cost view has none')
    assert(textOf(exact(openDefault, 'dsh-tb-scope-value')[0]) === '本轮会话统计' && summaryOf(tokenViewOf(openDefault)).endsWith('tok/s=300|TTFT=3.00s'), 'the picker starts on 本轮会话统计 with the Turn timing (' + summaryOf(tokenViewOf(openDefault)) + ')')
    assert(textOf(exact(tokenViewOf(openDefault), 'dsh-tb-note')[0]) === '融合多种生成/等待间隔，按整轮统计', 'the Token footer keeps the Turn timing explanation')
    assert(scopeWrites.length === 0, 'opening the panel does not persist a scope by itself')

    const triggerA = exact(tokenViewOf(openDefault), 'dsh-tb-scope-trigger')[0]
    assert(triggerA.props['aria-haspopup'] === 'listbox' && triggerA.props['aria-expanded'] === false && findAll(openDefault, 'dsh-tb-scope-menu').length === 0, 'the scope listbox starts closed')
    triggerA.props.onClick()
    const scopeMenuOpen = renderSeat(propsA, scopeStateA)
    const scopeTrig = exact(tokenViewOf(scopeMenuOpen), 'dsh-tb-scope-trigger')[0]
    const scopeMenuEls = exact(scopeMenuOpen, 'dsh-tb-scope-menu')
    assert(scopeMenuEls.length === 1 && scopeMenuEls[0].props.role === 'listbox' && scopeMenuEls[0].props['aria-label'] === '统计范围', 'clicking the trigger opens the themed scope listbox')
    assert(scopeTrig.props['aria-expanded'] === true && scopeTrig.props['aria-controls'] === scopeMenuEls[0].props.id, 'the trigger exposes its expanded state and controls the menu')
    const scopeOptions = exact(scopeMenuOpen, 'dsh-tb-scope-option')
    assert(scopeOptions.map((node) => deepText(node)).join('|') === '本轮会话统计|会话平均统计', 'the picker lists both timing scopes in order')
    assert(scopeOptions[0].props['aria-selected'] === true && scopeOptions[1].props['aria-selected'] === false, 'the current scope is checked in the menu')
    assert(findPortals(scopeMenuOpen).some((portal) => exact(portal, 'dsh-tb-scope-menu').length === 1), 'the scope listbox is portaled out of the scrolling panel')
    assert(scopeTrig.props['aria-activedescendant'] === scopeOptions[0].props.id, 'the active option follows the selected scope when the menu opens')

    scopeOptions[1].props.onPointerEnter()
    const scopeHover = renderSeat(propsA, scopeStateA)
    assert(exact(scopeHover, 'dsh-tb-scope-option')[1].props['data-active'] === 'true', 'pointer hover highlights the session option')
    exact(scopeHover, 'dsh-tb-scope-option')[1].props.onClick()
    const sessionA = renderSeat(propsA, scopeStateA)
    assert(textOf(exact(sessionA, 'dsh-tb-scope-value')[0]) === '会话平均统计', 'choosing 会话平均统计 updates the trigger label')
    assert(exact(sessionA, 'dsh-tb-scope-menu').length === 0, 'choosing an option closes the scope listbox')
    const sessionSummary = summaryOf(tokenViewOf(sessionA))
    assert(sessionSummary === '缓存率=99.7%|总消耗=6.5M|tok/s=250|TTFT=2.00s', 'session timing averages TTFT over timed Turns and weights tok/s by generation time (' + sessionSummary + ')')
    const sessionCostSummary = summaryOf(costViewOf(sessionA))
    assert(sessionCostSummary === '缓存率=99.7%|总消耗=¥0.3525|tok/s=250|TTFT=2.00s', 'the cost view follows the same session timing while keeping the Turn cost (' + sessionCostSummary + ')')
    assert(textOf(exact(tokenViewOf(sessionA), 'dsh-tb-note')[0]) === '汇总本会话已计时的轮次', 'the Token footer explains the session timing grain')
    assert(exact(tokenViewOf(sessionA), 'dsh-tb-help').map((node) => node.props['data-tip']).join('|').includes('本会话已计时轮次'), 'the timing help text follows the session scope in the Token view')
    assert(exact(costViewOf(sessionA), 'dsh-tb-help').map((node) => node.props['data-tip']).join('|').includes('本会话已计时轮次'), 'the timing help text follows the session scope in the cost view')
    assert(scopeWrites.length === 1 && scopeWrites[0][0] === 'dsh-token-bar.stats-scope' && scopeWrites[0][1] === 'session', 'choosing a scope persists it under its own storage key')

    const otherDefault = renderSeat(propsB, scopeStateB)
    exact(otherDefault, 'dsh-tb-root')[0].props.onClick()
    const otherOpen = renderSeat(propsB, scopeStateB)
    assert(summaryOf(tokenViewOf(otherOpen)) === '缓存率=99.7%|总消耗=6.5M|tok/s=250|TTFT=2.00s', 'a second strip in the same session opens on the shared session timing (' + summaryOf(tokenViewOf(otherOpen)) + ')')

    // Opening the second strip closed the first one (one popover at a time).
    const reopenedClosed = renderSeat(propsA, scopeStateA)
    exact(reopenedClosed, 'dsh-tb-root')[0].props.onClick()
    const reopenedA = renderSeat(propsA, scopeStateA)
    const switchSession = exact(reopenedA, 'dsh-tb-switch-btn')[1]
    switchSession.props.onClick()
    const sessionOnCost = renderSeat(propsA, scopeStateA)
    assert(costViewOf(sessionOnCost).props['aria-hidden'] === false && summaryOf(costViewOf(sessionOnCost)) === '缓存率=99.7%|总消耗=¥0.3525|tok/s=250|TTFT=2.00s', 'switching to the cost tab keeps the session timing')
    exact(sessionOnCost, 'dsh-tb-switch-btn')[0].props.onClick()
    const backOnToken = renderSeat(propsA, scopeStateA)
    assert(textOf(exact(backOnToken, 'dsh-tb-scope-value')[0]) === '会话平均统计', 'switching back to Token keeps the chosen scope')

    exact(backOnToken, 'dsh-tb-scope-trigger')[0].props.onKeyDown({ key: 'ArrowDown', preventDefault() {} })
    const scopeKeyboardOpen = renderSeat(propsA, scopeStateA)
    assert(exact(scopeKeyboardOpen, 'dsh-tb-scope-menu').length === 1 && exact(scopeKeyboardOpen, 'dsh-tb-scope-option')[1].props['data-active'] === 'true', 'ArrowDown opens the scope listbox on the selected session option')
    // The trigger owns keyboard handling; ArrowUp moves the active row to Turn.
    exact(scopeKeyboardOpen, 'dsh-tb-scope-trigger')[0].props.onKeyDown({ key: 'ArrowUp', preventDefault() {} })
    const scopeArrow = renderSeat(propsA, scopeStateA)
    assert(exact(scopeArrow, 'dsh-tb-scope-option')[0].props['data-active'] === 'true', 'Arrow keys move the highlighted scope option')
    exact(scopeArrow, 'dsh-tb-scope-trigger')[0].props.onKeyDown({ key: 'Enter', preventDefault() {} })
    const backToTurn = renderSeat(propsA, scopeStateA)
    assert(textOf(exact(backToTurn, 'dsh-tb-scope-value')[0]) === '本轮会话统计' && summaryOf(tokenViewOf(backToTurn)).endsWith('tok/s=300|TTFT=3.00s'), 'Enter selects the highlighted scope and restores the Turn timing')
    const otherClosed = renderSeat(propsB, scopeStateB)
    exact(otherClosed, 'dsh-tb-root')[0].props.onClick()
    const otherFollows = renderSeat(propsB, scopeStateB)
    assert(summaryOf(tokenViewOf(otherFollows)) === '缓存率=99.7%|总消耗=6.5M|tok/s=100|TTFT=1.00s', 'an already-mounted strip switches back to its own Turn timing with the shared scope (' + summaryOf(tokenViewOf(otherFollows)) + ')')

    const aClosedByB = renderSeat(propsA, scopeStateA)
    exact(aClosedByB, 'dsh-tb-root')[0].props.onClick()
    const backToTurnAgain = renderSeat(propsA, scopeStateA)
    const reTurnTrigger = exact(tokenViewOf(backToTurnAgain), 'dsh-tb-scope-trigger')[0]
    reTurnTrigger.props.onKeyDown({ key: 'ArrowDown', preventDefault() {} })
    const reopenArrow = renderSeat(propsA, scopeStateA)
    assert(exact(reopenArrow, 'dsh-tb-scope-option')[0].props['data-active'] === 'true', 'ArrowDown on a closed picker opens it at the currently selected Turn scope')

    // Invalid persisted data never leaks into the picker and is not rewritten.
    const scopeText = readFileSync(sourceBundlePath, 'utf8')
    const scopeStart = scopeText.indexOf('    const STATS_SCOPES = [')
    const scopeEnd = scopeText.indexOf('    function rememberScope', scopeStart)
    if (scopeStart < 0 || scopeEnd < 0) throw new Error('scope helpers not found in bundle')
    const scopeBody = scopeText.slice(scopeStart, scopeEnd)
    const freshScope = (stored) => {
      let writes = 0
      const windowStub = {
        localStorage: {
          getItem: () => stored,
          setItem: () => { writes += 1 },
        },
      }
      const helpers = new Function('window', scopeBody + '\nreturn { initialScope, STATS_SCOPES }')(windowStub)
      return { initialScope: helpers.initialScope, scopes: helpers.STATS_SCOPES, writes: () => writes }
    }
    const invalidScope = freshScope('not-a-scope')
    assert(invalidScope.initialScope() === 'turn' && invalidScope.writes() === 0, 'an invalid stored stats scope falls back to Turn without being rewritten')
    const persistedScope = freshScope('session')
    assert(persistedScope.initialScope() === 'session' && persistedScope.scopes.some((item) => item.value === 'session'), 'a stored session scope survives a fresh mount')

    // Escape dismisses only the listbox; an outside pointer press dismisses
    // the whole panel, and closing unregisters the document listeners.
    const dismissListeners = []
    const dismissRemoved = []
    const savedAddEventListener = document.addEventListener
    const savedRemoveEventListener = document.removeEventListener
    document.addEventListener = (type, listener, capture) => dismissListeners.push({ type, listener, capture })
    document.removeEventListener = (type, listener, capture) => dismissRemoved.push({ type, listener, capture })
    try {
      const propsC = scopeProps('scope-11')
      const stateC = { values: [], cursor: 0, id: ++nextHookId }
      exact(renderSeat(propsC, stateC), 'dsh-tb-root')[0].props.onClick()
      const panelC = renderSeat(propsC, stateC)
      assert(exact(panelC, 'dsh-tb-panel').length === 1, 'the dismissal fixture starts with an open panel')
      const keydownEntry = dismissListeners.find((entry) => entry.type === 'keydown' && entry.capture === true)
      const pointerEntry = dismissListeners.find((entry) => entry.type === 'pointerdown' && entry.capture === true)
      assert(keydownEntry !== undefined && pointerEntry !== undefined, 'an open panel listens for Escape and outside pointer presses')
      exact(tokenViewOf(panelC), 'dsh-tb-scope-trigger')[0].props.onClick()
      assert(exact(renderSeat(propsC, stateC), 'dsh-tb-scope-menu').length === 1, 'the scope listbox opens before Escape')
      let prevented = 0
      let stopped = 0
      keydownEntry.listener({ key: 'Escape', preventDefault: () => prevented++, stopPropagation: () => stopped++ })
      const afterMenuEscape = renderSeat(propsC, stateC)
      assert(prevented === 1 && stopped === 1, 'Escape on the scope listbox still owns and consumes the key')
      assert(exact(afterMenuEscape, 'dsh-tb-scope-menu').length === 0 && exact(afterMenuEscape, 'dsh-tb-panel').length === 1, 'Escape closes the scope listbox first while keeping the panel open')
      exact(tokenViewOf(afterMenuEscape), 'dsh-tb-scope-trigger')[0].props.onClick()
      assert(exact(renderSeat(propsC, stateC), 'dsh-tb-scope-menu').length === 1, 'the scope listbox reopens before the outside press')
      pointerEntry.listener({ target: {} })
      const afterOutside = renderSeat(propsC, stateC)
      assert(exact(afterOutside, 'dsh-tb-scope-menu').length === 0 && exact(afterOutside, 'dsh-tb-panel').length === 0, 'a pointer press outside closes the listbox and the panel')
      assert(dismissRemoved.some((entry) => entry.type === 'keydown' && entry.listener === keydownEntry.listener), 'closing the panel unregisters its dismissal listeners')
    } finally {
      document.addEventListener = savedAddEventListener
      document.removeEventListener = savedRemoveEventListener
    }
  } finally {
    if (hadScopeStorage) window.localStorage = previousScopeStorage
    else delete window.localStorage
  }
}

// -- Token formatting rolls into the next unit ------------------------------
const boundary = renderSeat(usageSeat({
  uncachedInputTokens: 999950,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  outputTokens: 0,
}))
assert(
  String(findAll(boundary, 'dsh-tb-root')[0].props['aria-label']).includes('未缓存输入 1.0M'),
  '999,950 tokens read as 1.0M, never 1000.0K',
)

// -- Vendor pixel marks: mapping, fallback, per-Turn routes -------------------
{
  const text = readFileSync(sourceBundlePath, 'utf8')
  const start = text.indexOf('    function expandVendorRows(rle) {')
  const end = text.indexOf('    /** Fallback only', start)
  if (start < 0 || end < 0) throw new Error('vendor icon helpers not found in bundle')
  const vendorHelpers = new Function(text.slice(start, end) + '\nreturn { VENDOR_ICONS, vendorOf, vendorIcon }')()
  const vendors = Object.keys(vendorHelpers.VENDOR_ICONS)
  assert(vendors.length === 14, '14 mainstream model vendors have pixel marks')
  assert(vendors.every((key) => {
    const icon = vendorHelpers.VENDOR_ICONS[key]
    const keys = Object.keys(icon.palette)
    return icon.rows.length === 64 && icon.rows.every((row) => row.length === 64 && [...row].every((ch) => ch === '.' || keys.includes(ch)))
  }), 'every vendor matrix is 64x64 and only uses its declared palette')
  const routes = {
    deepseek: ['deepseek', 'deepseek-v4.1-flash'],
    openai: ['openai', 'gpt-5.2'],
    anthropic: ['anthropic', 'claude-opus-4-1'],
    google: ['google', 'gemini-2.5-pro'],
    xai: ['xai', 'grok-4'],
    moonshot: ['moonshot', 'kimi-k2-0905'],
    qwen: ['alibaba', 'qwen3-max'],
    zhipu: ['zhipu', 'glm-4.6'],
    minimax: ['minimax', 'MiniMax-M2'],
    doubao: ['volcengine', 'doubao-seed-1.6'],
    baidu: ['baidu', 'ernie-4.5'],
    tencent: ['tencent', 'hunyuan-t1'],
    mistral: ['mistral', 'mistral-large-latest'],
    meta: ['meta-llama', 'llama-4-maverick'],
  }
  for (const [vendor, [provider, model]] of Object.entries(routes)) {
    const mark = vendorHelpers.vendorIcon({ routes: [{ provider, model }] })
    assert(mark.vendor === vendor && mark.label === vendorHelpers.VENDOR_ICONS[vendor].label && mark.paths.some((path) => path.d.length > 0), model + ' maps to its vendor pixel mark')
  }
  assert(vendorHelpers.vendorOf({ routes: [{ provider: 'openai', model: 'deepseek-v4.1-flash' }] }) === 'deepseek', 'a third-party gateway still shows the model vendor mark')
  assert(vendorHelpers.vendorOf({ routes: [{ provider: 'deepseek', model: 'deepseek-v4.1-flash' }, { provider: 'moonshot', model: 'kimi-k2' }] }) === 'moonshot', 'the most recent route in a Turn chooses the icon')
  const fallback = vendorHelpers.vendorIcon({ routes: [{ provider: 'tiny-cloud', model: 'mystery-1' }] })
  const noRoutes = vendorHelpers.vendorIcon({})
  assert(fallback.vendor === null && fallback.label === '默认图标' && fallback.paths.length === 1, 'an unknown small vendor gets the generic star fallback')
  assert(JSON.stringify(noRoutes) === JSON.stringify(fallback), 'a legacy host without route data gets the same fallback')
  let iconStorageWrites = 0
  const savedWindow = window.localStorage
  window.localStorage = { getItem: () => null, setItem: () => { iconStorageWrites += 1 } }
  try {
    const tinyUsage = { ...turnUsage, routes: [{ provider: 'tiny-cloud', model: 'mystery-1' }] }
    const tinyState = { values: [], cursor: 0, id: ++nextHookId }
    const tinyProps = { messageId: 'msg-1', useChat: (selector) => selector(snapshotForUsage(tinyUsage)), useTrajectory }
    exact(renderSeat(tinyProps, tinyState), 'dsh-tb-root')[0].props.onClick()
    const tinyTree = renderSeat(tinyProps, tinyState)
    assert(exact(tinyTree, 'dsh-tb-avatar')[0].props['data-vendor'] === 'default', 'an unknown vendor renders the neutral default tile')
    assert(exact(tinyTree, 'dsh-tb-avatar')[0].props.title === '默认图标' && exact(tinyTree, 'dsh-tb-vendor-icon').length === 1, 'the fallback mark keeps an accessible label and inline SVG')
    assert(iconStorageWrites === 0, 'rendering a vendor icon never writes a model memory to storage')
  } finally {
    if (savedWindow === undefined) delete window.localStorage
    else window.localStorage = savedWindow
  }
}

console.log('\nserved bundle verification passed')
