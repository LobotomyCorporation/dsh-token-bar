// Rebuild the generated PRICE_TABLES block in client.js from pricing.json.
// The browser bundle cannot load a separate JSON file, so pricing.json is the
// editable source of truth and this script bakes the rates the panel needs
// (one primary tier per model, plus peak/off-peak when both are published)
// into client.js. Run `npm run pricing` after editing pricing.json; `--check`
// verifies the generated block is current without writing anything.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pricing = JSON.parse(readFileSync(join(root, 'pricing.json'), 'utf8'))
const clientPath = join(root, 'client.js')
const START = '    // <dsh-pricing:start>'
const END = '    // <dsh-pricing:end>'
const CURRENCY_CODES = ['CNY', 'USD']

function fail(message) {
  console.error('pricing.json: ' + message)
  process.exit(2)
}

function num(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

// Return the sibling 5-minute cache tier that belongs to this standard tier.
// Published ids come in several families:
//   standard -> cache-5m, standard-le100k -> cache-5m-le100k,
//   cn-std-b1 -> cn-cache-write-5m-b1.
function cacheTierFor(tier, tiers = []) {
  let candidateId = null
  if (tier.id === 'standard') candidateId = 'cache-5m'
  else if (/^standard[-_]/.test(tier.id)) candidateId = 'cache-5m-' + tier.id.replace(/^standard[-_]/, '')
  else if (/^cn-std-b\d+$/.test(tier.id)) candidateId = tier.id.replace(/^cn-std-/, 'cn-cache-write-5m-')
  return candidateId === null ? null : tiers.find((candidate) => candidate.id === candidateId) ?? null
}

function billsCacheWriteAsInput(tiers = []) {
  return tiers.some((tier) => typeof tier.notes === 'string' && /按(?:普通|未命中)?输入价计费/.test(tier.notes))
}

function standardTier(tiers = []) {
  return tiers.find((tier) => tier.id === 'standard') ??
    tiers.find((tier) => tier.kind === 'standard') ??
    tiers.find((tier) => tier.id.startsWith('standard-') || tier.id.startsWith('standard_')) ??
    tiers.find((tier) => tier.id === 'cn-std-b1') ??
    null
}

function validSchedule(schedule) {
  return schedule !== null && typeof schedule === 'object' &&
    (schedule.days === 'workdays' || schedule.days === 'daily') &&
    (schedule.holidays === 'china' || schedule.holidays === 'none') &&
    Array.isArray(schedule.windows) && schedule.windows.length > 0 &&
    schedule.windows.every((window) => Array.isArray(window) && window.length === 2 &&
      window.every((minute) => Number.isInteger(minute) && minute >= 0 && minute <= 1440) &&
      window[0] < window[1])
}

function runtimeRates(tier, tiers = [], options = {}) {
  const rates = tier?.rates
  if (rates === null || typeof rates !== 'object') return null
  const input = num(rates.input)
  const output = num(rates.output)
  if (input === null || output === null) return null
  const cacheTier = cacheTierFor(tier, tiers)
  let cacheWrite = num(rates.cacheWrite)
  // Standard-tier panel billing assumes the provider's default 5-minute cache
  // TTL; use that sibling tier when the standard row does not repeat the write
  // price (Claude Haiku's length tiers, Qwen's cn-std-bN families).
  if (cacheWrite === null) cacheWrite = num(cacheTier?.rates?.cacheWrite)
  if (cacheWrite === null && options.cacheWriteAsInput) cacheWrite = input
  return {
    input,
    // Prefer the standard tier's own published cache-read price; if it is not
    // published, use the sibling 5-minute cache tier before falling back to
    // normal input pricing.
    cacheRead: num(rates.cacheRead) ?? num(cacheTier?.rates?.cacheRead) ?? input,
    cacheWrite: cacheWrite ?? 0,
    output,
  }
}

if (pricing?.schemaVersion !== 1) fail('unsupported schemaVersion')
if (typeof pricing.updatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pricing.updatedAt)) fail('updatedAt must be YYYY-MM-DD')
if (pricing.tables === null || typeof pricing.tables !== 'object') fail('tables is required')

const runtimeTables = {}
const seenIds = new Map()
const seenPriceKeys = new Map()
const skipped = []
for (const [currency, table] of Object.entries(pricing.tables)) {
  if (!CURRENCY_CODES.includes(currency)) fail('unsupported currency table ' + currency)
  if (!Array.isArray(table.models)) fail(currency + '.models must be an array')
  const models = {}
  for (const model of table.models) {
    if (typeof model?.id !== 'string' || model.id.length === 0) fail(currency + ': model id is required')
    const id = model.id.trim().toLowerCase()
    if (seenIds.has(id)) fail('duplicate model id ' + id + ' (' + seenIds.get(id) + ' and ' + currency + ')')
    seenIds.set(id, currency)
    if (typeof model.name !== 'string' || model.name.length === 0) fail(id + ': name is required')
    if (model.releaseDate !== null && (typeof model.releaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(model.releaseDate))) fail(id + ': releaseDate must be YYYY-MM-DD or null')
    if (!Array.isArray(model.tiers) || model.tiers.length === 0) fail(id + ': tiers must be a non-empty array')
    for (const tier of model.tiers) {
      if (typeof tier?.id !== 'string' || tier.id.length === 0) fail(id + ': every tier needs an id')
      if (tier.rates === null || typeof tier.rates !== 'object') fail(id + '/' + tier.id + ': rates object is required')
      for (const field of ['input', 'cacheRead', 'cacheWrite', 'output']) {
        const value = tier.rates[field]
        if (value !== null && value !== undefined && num(value) === null) fail(id + '/' + tier.id + ': bad rate ' + field)
      }
    }
    if (model.peakSchedule !== undefined && !validSchedule(model.peakSchedule)) fail(id + ': peakSchedule is invalid')
    const peakTier = model.tiers.find((tier) => tier.id === 'peak')
    const offpeakTier = model.tiers.find((tier) => tier.id === 'offpeak')
    const cacheWriteAsInput = billsCacheWriteAsInput(model.tiers)
    const peak = peakTier ? runtimeRates(peakTier, model.tiers, { cacheWriteAsInput }) : null
    const offpeak = offpeakTier ? runtimeRates(offpeakTier, model.tiers, { cacheWriteAsInput }) : null
    let entry = null
    if (peak !== null && offpeak !== null) {
      if (model.peakSchedule === undefined) fail(id + ': peak/off-peak models need peakSchedule')
      entry = { name: model.name, peak, offpeak, schedule: model.peakSchedule }
    } else {
      // Never fall back to an arbitrary tier (for example a retired batch-only
      // row): panel billing only ships published standard or peak/off-peak rates.
      const primary = standardTier(model.tiers)
      const rates = primary === null ? null : runtimeRates(primary, model.tiers, { cacheWriteAsInput })
      if (rates !== null) entry = { name: model.name, peak: rates, offpeak: rates }
    }
    if (entry === null) {
      skipped.push(currency + '/' + id)
      continue
    }
    const aliases = Array.isArray(model.aliases)
      ? model.aliases.filter((alias) => typeof alias === 'string' && alias.trim().length > 0 && !/\s/.test(alias.trim()))
      : []
    if (aliases.length > 0) entry.aliases = aliases
    for (const key of [model.id, ...aliases]) {
      const normalized = String(key).split('/').pop().trim().toLowerCase()
      if (seenPriceKeys.has(normalized)) fail('duplicate normalized price key ' + normalized + ' (' + seenPriceKeys.get(normalized) + ' and ' + model.id + ')')
      seenPriceKeys.set(normalized, model.id)
    }
    models[model.id] = entry
  }
  runtimeTables[currency] = {
    label: table.label ?? currency,
    updatedAt: pricing.updatedAt,
    source: table.source ?? 'pricing.json',
    models,
  }
}
for (const currency of CURRENCY_CODES) {
  if (!(currency in runtimeTables)) runtimeTables[currency] = { label: currency === 'CNY' ? '人民币' : '美元', updatedAt: pricing.updatedAt, source: 'pricing.json', models: {} }
}

const generated = START + '\n' +
  '    // Generated from pricing.json by scripts/sync-pricing.mjs. Edit pricing.json, then run `npm run pricing`.\n' +
  '    const PRICE_TABLES = ' + JSON.stringify(runtimeTables, null, 2).split('\n').join('\n    ') + '\n' +
  END
const source = readFileSync(clientPath, 'utf8')
const startAt = source.indexOf(START)
const endAt = source.indexOf(END)
if (startAt < 0 || endAt < 0 || endAt < startAt) {
  console.error('client.js is missing the <dsh-pricing:start>/<dsh-pricing:end> markers')
  process.exit(2)
}
const next = source.slice(0, startAt) + generated + source.slice(endAt + END.length)

// -- README tables (between the dsh-pricing-tables markers) ------------------
function formatRate(value) {
  if (value === null || value === undefined) return '—'
  const rounded = Number(value.toFixed(6))
  const text = String(rounded)
  if (!text.includes('.')) return text + '.00'
  const decimals = text.split('.')[1].length
  return decimals < 2 ? text + '0'.repeat(2 - decimals) : text
}

function symbolOf(currency) {
  return currency === 'CNY' ? '¥' : '$'
}

function readmeRow(model) {
  const tiers = model.tiers
  const standard = standardTier(tiers)
  const primary = standard ?? tiers.find((tier) => tier.id === 'peak')
  if (primary === null) return null
  const cacheTier = cacheTierFor(primary, tiers)
  // README shows published prices (never the runtime's input-price fallback);
  // when a standard row omits a cache price, show the sibling 5-minute cache
  // tier's published value if one exists, otherwise a dash.
  const cacheRead = num(primary.rates?.cacheRead) ?? num(cacheTier?.rates?.cacheRead)
  const cacheWrite = num(primary.rates?.cacheWrite) ?? num(cacheTier?.rates?.cacheWrite)
  const suffix = standard ? '' : primary.id === 'peak' ? 'zh:高峰价|en:peak rate' : 'zh:' + (primary.label ?? primary.id) + '|en:' + (primary.label ?? primary.id)
  return {
    name: model.name,
    nameEn: model.nameEn ?? model.name,
    releaseDate: model.releaseDate,
    suffix,
    input: num(primary.rates?.input),
    cacheRead,
    output: num(primary.rates?.output),
    cacheWrite,
  }
}

function englishTierLabel(text) {
  if (!text) return text
  const phrases = [
    ['批量推理（现行页面残留列价）', 'Batch inference (legacy column price still shown on page)'],
    ['标准', 'Standard'],
    ['北京', 'Beijing'],
    ['长上下文', 'Long context'],
    ['输入', 'input'],
    ['输出', 'output'],
    ['高峰', 'peak'],
    ['空闲', 'off-peak'],
  ]
  let result = text
  for (const [from, to] of phrases) result = result.split(from).join(to)
  return result
}

function markdownPricingTables(lang) {
  const zh = lang === 'zh'
  const parts = []
  for (const [currency, table] of Object.entries(pricing.tables)) {
    if (!CURRENCY_CODES.includes(currency)) continue
    const rows = table.models.filter((model) => model.featured === true).map((model) => ({ model, row: readmeRow(model) })).filter(({ row }) => row !== null)
    rows.sort((left, right) => {
      const a = left.row.releaseDate
      const b = right.row.releaseDate
      if (a === b) return left.row.name.localeCompare(right.row.name)
      if (a === null) return 1
      if (b === null) return -1
      return a < b ? -1 : 1
    })
    parts.push(zh ? '**' + table.label + '（' + currency + '）· 每百万 token**' : '**' + (table.labelEn ?? table.label) + ' (' + currency + ') · per million tokens**')
    parts.push('')
    parts.push(zh ? '| 序号 | 模型 | 输入 | 缓存读取 | 输出 | 缓存写入（如有） |' : '| # | Model | Input | Cache read | Output | Cache write (if any) |')
    parts.push('| ---: | --- | ---: | ---: | ---: | ---: |')
    const symbol = symbolOf(currency)
    rows.forEach(({ row }, index) => {
      const suffix = row.suffix === '' ? '' : '；' + row.suffix.split('|').find((part) => part.startsWith(lang + ':'))?.slice(lang.length + 1) + (zh ? '' : '')
      const suffixEn = row.suffix === '' ? '' : englishTierLabel(row.suffix.split('|').find((part) => part.startsWith('en:'))?.slice(3))
      const when = row.releaseDate === null ? (zh ? '未公开具体日期' : 'release date not published') : row.releaseDate
      const label = zh ? row.name + '（' + when + suffix + '）' : row.nameEn + ' (' + when + (suffixEn ? '; ' + suffixEn : '') + ')'
      const cell = (value) => value === null ? '—' : symbol + formatRate(value)
      parts.push('| ' + (index + 1) + ' | ' + label + ' | ' + cell(row.input) + ' | ' + cell(row.cacheRead) + ' | ' + cell(row.output) + ' | ' + cell(row.cacheWrite) + ' |')
    })
    parts.push('')
  }
  return parts.join('\n').trimEnd()
}

function syncReadme(file, lang, check) {
  const mdStart = '<!-- dsh-pricing-tables:start -->'
  const mdEnd = '<!-- dsh-pricing-tables:end -->'
  const path = join(root, file)
  const text = readFileSync(path, 'utf8')
  const startAt = text.indexOf(mdStart)
  const endAt = text.indexOf(mdEnd)
  if (startAt < 0 || endAt < 0 || endAt < startAt) {
    console.error(file + ' is missing the pricing table markers')
    process.exit(2)
  }
  const next = text.slice(0, startAt + mdStart.length) + '\n' + markdownPricingTables(lang) + '\n' + text.slice(endAt)
  if (next === text) return true
  if (check) {
    console.error(file + ' pricing tables are stale: run npm run pricing')
    return false
  }
  writeFileSync(path, next)
  console.log('updated pricing tables in ' + file)
  return true
}

const check = process.argv.includes('--check')
let readmeOk = true
readmeOk = syncReadme('README.md', 'zh', check) && readmeOk
readmeOk = syncReadme('README.en.md', 'en', check) && readmeOk
if (next === source) {
  console.log('PRICE_TABLES is in sync with pricing.json (' + Object.values(runtimeTables).reduce((sum, table) => sum + Object.keys(table.models).length, 0) + ' models)')
  if (skipped.length > 0) console.log('note  models without complete primary rates are not shipped to the panel: ' + skipped.join(', '))
  if (!readmeOk) process.exit(1)
} else if (check) {
  console.error('client.js PRICE_TABLES is stale: run npm run pricing')
  process.exit(1)
} else {
  writeFileSync(clientPath, next)
  console.log('updated PRICE_TABLES in client.js (' + Object.values(runtimeTables).reduce((sum, table) => sum + Object.keys(table.models).length, 0) + ' models)')
  if (skipped.length > 0) console.log('note  models without complete primary rates are not shipped to the panel: ' + skipped.join(', '))
  if (!readmeOk) process.exit(1)
}
