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
// render to simulate a click and see the popover open. Effects are no-ops; the
// markup contract is what this offline test covers (the browser test covers
// placement, dismissal and real React behaviour).
let renderHooks = { values: [], cursor: 0, id: 0 }
let nextHookId = 0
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
        state.values[slot] = typeof next === 'function' ? next(state.values[slot]) : next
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
  useEffect() {},
  useLayoutEffect() {},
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
globalThis.window = {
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
}
const otherUsage = {
  uncachedInputTokens: 1,
  cacheReadTokens: 2,
  cacheWriteTokens: 0,
  outputTokens: 3,
  totalTokens: 6,
}
const turnOf = (messageId, usage) => ({
  data: {
    get: (key) =>
      key === 'turn-tail' ? { closing: { finalNode: { messageId } }, tokenUsage: usage } : undefined,
  },
})
// A Turn the strip must NOT read comes first, so a sloppy scan would show up.
const snapshot = {
  timeline: {
    turns: new Map([
      [1, turnOf('msg-other', otherUsage)],
      [2, { data: { get: () => undefined } }],
      [3, turnOf('msg-1', turnUsage)],
    ]),
  },
}
const useChat = (selector) => selector(snapshot)
const messageProps = { messageId: 'msg-1', useChat }

/**
 * Render the seat the way React would: the registered component may be a thin
 * gate that defers to an inner component, so resolve function layers until a
 * host element (or null) appears.
 */
function renderSeat(props, hookState) {
  const state = hookState ?? { values: [], cursor: 0, id: ++nextHookId }
  renderHooks = state
  renderHooks.cursor = 0
  let node = bar.Component(props)
  while (node !== null && typeof node === 'object' && node.$$el && typeof node.type === 'function') {
    node = node.type(node.props)
  }
  return node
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
assert(root.props.title === undefined, 'the native hover tooltip is gone; details open on click')
assert(root.props['aria-haspopup'] === 'dialog' && root.props['aria-expanded'] === false, 'the closed button announces a collapsed dialog')
const rootLabel = String(root.props['aria-label'])
assert(rootLabel.startsWith('本轮用量：未缓存输入 16.7K，0.3%'), 'accessible name names THIS TURN and its first bucket')
assert(rootLabel.includes('缓存读取 6.5M，99.6%'), 'accessible name carries the cache read figure')
assert(rootLabel.includes('缓存率 99.7%') && rootLabel.endsWith('总消耗 6.5M'), 'accessible name ends with cache rate and total')
assert(exact(tree, 'dsh-tb-panel').length === 0, 'the detail layer stays closed until the strip is clicked')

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
  /\.dsh-tb-root:focus-visible,\.dsh-tb-root\[aria-expanded=true\]\{[^}]*outline-color:var\(--dsw-alias-label-primary\)[^}]*box-shadow:0 0 0 5px/.test(css),
  'focus and the open state get a theme-coloured outline plus a soft halo',
)
assert(
  /@media \(hover:hover\)\{[^}]*\.dsh-tb-root:hover\{[^}]*outline-color:var\(--dsw-alias-label-primary\)[^}]*box-shadow:0 0 0 5px/.test(css),
  'hover gives the same selected ring, only on hover-capable devices',
)
assert(/\.dsh-tb-panel\{[^}]*position:fixed/.test(css), 'the popover floats in viewport coordinates')
assert(/\.dsh-tb-panel\{[^}]*border-radius:18px/.test(css), 'the popover uses the softer 18px radius')
assert(/\.dsh-tb-panel\{[^}]*background:var\(--dsw-specific-menu\)/.test(css), 'popover surface follows the shell menu theme')
assert(/@media \(prefers-reduced-motion:reduce\)\{[\s\S]*\.dsh-tb-panel\{animation:none\}/.test(css), 'reduced-motion users lose the entry animation')
assert(/\.dsh-tb-root\{[^}]*align-self:center/.test(css), 'root centres on the icon row baseline')
assert(/\.dsh-tb-root\{[^}]*flex:none/.test(css), 'root never stretches the icon row')
assert(!/margin-top:auto/.test(css), 'the own-line auto margins are gone now that the row centres it')
assert(!/dsh-tb-(label|session|micro)/.test(css), 'dead CSS for the removed seats is gone')
assert(
  /\[data-actions-reveal=hover\] \[data-clock=end\]\{opacity:1!important\}/.test(css),
  'the assistant icon row stays visible instead of fading in on hover',
)
assert(
  /@media \(hover:hover\)\{[\s\S]*data-actions-reveal/.test(css),
  'that reveal override sits behind the same hover-capable guard as the official rule',
)
assert(
  !/data-chat-flow-kind/.test(css),
  'the override never reaches into the user bubble row',
)

assert(
  renderSeat({ messageId: 'msg-nodata', useChat }) === null,
  'a Turn whose turn-tail data is absent renders nothing',
)

// -- Click opens the detail popover through a portal -------------------------
const popState = { values: [], cursor: 0, id: ++nextHookId }
const closedTree = renderSeat(messageProps, popState)
assert(exact(closedTree, 'dsh-tb-panel').length === 0, 'a fresh render starts closed')
exact(closedTree, 'dsh-tb-root')[0].props.onClick()
const openTree = renderSeat(messageProps, popState)
const openTrigger = exact(openTree, 'dsh-tb-root')[0]
const panel = exact(openTree, 'dsh-tb-panel')[0]
assert(panel && panel.type === 'div' && panel.props.role === 'dialog', 'clicking the strip opens a dialog')
assert(panel.props['aria-label'] === '本轮用量详情', 'the dialog is labelled for assistive tech')
const portal = findPortals(openTree)[0]
assert(portal && portal.container === bodyStub && portal.children.includes(panel), 'the dialog portals to document.body, clear of chat-row clipping')
assert(openTrigger.props['aria-expanded'] === true && openTrigger.props['aria-controls'] === panel.props.id, 'the open trigger points at the dialog')
assert(panel.props.id === popState.values[4] && panel.props.ref === popState.values[3], 'panel id and ref are stable across the open state')
assert(panel.props.style.visibility === 'hidden', 'the panel waits for measurement before its first paint')
assert(textOf(exact(openTree, 'dsh-tb-title')[0]) === '本轮用量', 'popover header names the Turn')
assert(textOf(exact(openTree, 'dsh-tb-subtitle')[0]) === '当前回复', 'popover subtitle says this is the current reply')
assert(exact(openTree, 'dsh-tb-avatar-bar').length === 3, 'the avatar is three decorative mini bars')
const panelSegs = exact(openTree, 'dsh-tb-panel-seg')
assert(panelSegs.length === 3 && panelSegs.every((seg) => Number(seg.props.style.flexGrow) > 0), 'the detail strip has one weighted slice per bucket')
assert(
  Math.abs(panelSegs.reduce((sum, seg) => sum + Number(seg.props.style.flexGrow), 0) - 1) < 1e-9,
  'detail slice weights sum to one',
)
assert(
  exact(openTree, 'dsh-tb-row-name').map(textOf).join('|') === '未缓存输入|缓存读取|输出',
  'detail rows list every non-zero bucket in strip order',
)
assert(
  exact(openTree, 'dsh-tb-row-value').map(textOf).join('|') === '16.7K|6.5M|7.4K',
  'detail rows print compact token counts',
)
assert(
  exact(openTree, 'dsh-tb-row-pct').map(textOf).join('|') === '0.3%|99.6%|0.1%',
  'detail rows print the same shares as the inline legend',
)
const summaryRows = exact(openTree, 'dsh-tb-summary-row')
assert(
  summaryRows.map((row) => textOf(row.props.children[0]) + '=' + textOf(row.props.children[1])).join('|') === '缓存率=99.7%|总消耗=6.5M',
  'summary prints cache rate and formatted total',
)
openTrigger.props.onClick()
const closedAgain = renderSeat(messageProps, popState)
assert(exact(closedAgain, 'dsh-tb-panel').length === 0, 'a second click closes the dialog')
assert(exact(closedAgain, 'dsh-tb-root')[0].props['aria-expanded'] === false, 'the trigger returns to collapsed')

// A Turn that billed a cache write shows it everywhere instead of losing it.
const writeUsage = { uncachedInputTokens: 100, cacheReadTokens: 200, cacheWriteTokens: 100, outputTokens: 100, totalTokens: 500 }
const writeState = { values: [], cursor: 0, id: ++nextHookId }
const writeClosed = renderSeat({ messageId: 'msg-1', useChat: () => writeUsage }, writeState)
assert(exact(writeClosed, 'dsh-tb-seg').length === 4, 'a non-zero cache write adds a fourth inline slice')
exact(writeClosed, 'dsh-tb-root')[0].props.onClick()
const writeOpen = renderSeat({ messageId: 'msg-1', useChat: () => writeUsage }, writeState)
assert(exact(writeOpen, 'dsh-tb-row-name').map(textOf).join('|') === '未缓存输入|缓存读取|输出|缓存写入', 'cache write gets its own detail row')
assert(exact(writeOpen, 'dsh-tb-panel-seg').length === 4, 'cache write gets its own detail slice')
assert(textOf(exact(writeOpen, 'dsh-tb-summary-row')[1].props.children[1]) === '500', 'total includes the cache write')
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
assert(
  renderSeat({
    messageId: 'msg-1',
    useChat: () => ({ uncachedInputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, outputTokens: 0 }),
  }) === null,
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
  sawEquality({ ...turnUsage }, { ...turnUsage }) === true,
  'two usages with identical figures compare equal even as fresh objects',
)
assert(sawEquality(turnUsage, otherUsage) === false, 'different figures compare different')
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

// -- Malformed counts must never produce a broken strip ----------------------
assert(
  renderSeat({
    messageId: 'msg-1',
    useChat: () => ({
      uncachedInputTokens: 'junk',
      cacheReadTokens: null,
      cacheWriteTokens: undefined,
      outputTokens: Number.NaN,
    }),
  }) === null,
  'a payload with no usable counts renders nothing instead of NaN%',
)

const salvage = { uncachedInputTokens: '5', cacheReadTokens: Number.NaN, cacheWriteTokens: undefined, outputTokens: -3 }
const salvageTree = renderSeat({ messageId: 'msg-1', useChat: () => salvage })
const salvageSegments = findAll(salvageTree, 'dsh-tb-seg')
assert(salvageSegments.length === 1, 'junk and negative fields collapse to zero, keeping the one real slice')
assert(
  String(findAll(salvageTree, 'dsh-tb-pct')[0].props.children) === '100.0%',
  'the surviving slice reads as the whole strip',
)

// -- Token formatting rolls into the next unit ------------------------------
const boundary = renderSeat({
  messageId: 'msg-1',
  useChat: () => ({
    uncachedInputTokens: 999950,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
  }),
})
assert(
  String(findAll(boundary, 'dsh-tb-root')[0].props['aria-label']).includes('未缓存输入 1.0M'),
  '999,950 tokens read as 1.0M, never 1000.0K',
)

console.log('\nserved bundle verification passed')
