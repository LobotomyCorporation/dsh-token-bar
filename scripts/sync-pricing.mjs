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

function runtimeRates(tier, tiers = []) {
  const rates = tier?.rates
  if (rates === null || typeof rates !== 'object') return null
  const input = num(rates.input)
  const output = num(rates.output)
  if (input === null || output === null) return null
  let cacheWrite = num(rates.cacheWrite)
  if (cacheWrite === null && tier.id === 'standard') {
    // Standard-tier panel billing assumes the provider's default cache TTL;
    // cache-5m is the shortest/default TTL in the published tables.
    const cache5m = tiers.find((candidate) => candidate.id === 'cache-5m')
    cacheWrite = num(cache5m?.rates?.cacheWrite)
  }
  return {
    input,
    // No published cache-read price means cached tokens are billed as normal
    // input; a missing cache-write price means no separate write charge.
    cacheRead: num(rates.cacheRead) ?? input,
    cacheWrite: cacheWrite ?? 0,
    output,
  }
}

if (pricing?.schemaVersion !== 1) fail('unsupported schemaVersion')
if (typeof pricing.updatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(pricing.updatedAt)) fail('updatedAt must be YYYY-MM-DD')
if (pricing.tables === null || typeof pricing.tables !== 'object') fail('tables is required')

const runtimeTables = {}
const seenIds = new Map()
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
    const peakTier = model.tiers.find((tier) => tier.id === 'peak')
    const offpeakTier = model.tiers.find((tier) => tier.id === 'offpeak')
    const peak = peakTier ? runtimeRates(peakTier, model.tiers) : null
    const offpeak = offpeakTier ? runtimeRates(offpeakTier, model.tiers) : null
    let entry = null
    if (peak !== null && offpeak !== null) {
      entry = { name: model.name, peak, offpeak }
    } else {
      const primary = model.tiers.find((tier) => tier.id === 'standard') ??
        model.tiers.find((tier) => tier.kind === 'standard') ??
        model.tiers.find((tier) => tier.id.startsWith('standard-') || tier.id.startsWith('standard_')) ??
        model.tiers[0]
      const rates = runtimeRates(primary, model.tiers)
      if (rates !== null) entry = { name: model.name, peak: rates, offpeak: rates }
    }
    if (entry === null) {
      skipped.push(currency + '/' + id)
      continue
    }
    const aliases = Array.isArray(model.aliases) ? model.aliases.filter((alias) => typeof alias === 'string' && alias.trim().length > 0) : []
    if (aliases.length > 0) entry.aliases = aliases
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
  const standard = tiers.find((tier) => tier.id === 'standard' || tier.kind === 'standard') ?? tiers.find((tier) => tier.id.startsWith('standard-') || tier.id.startsWith('standard_'))
  const peak = tiers.find((tier) => tier.id === 'peak')
  const primary = standard ?? peak ?? tiers.find((tier) => num(tier.rates?.input) !== null && num(tier.rates?.output) !== null) ?? tiers[0]
  let cacheWrite = num(primary.rates?.cacheWrite)
  if (cacheWrite === null && primary.id === 'standard') {
    const cache5m = tiers.find((tier) => tier.id === 'cache-5m')
    cacheWrite = num(cache5m?.rates?.cacheWrite)
  }
  const suffix = standard ? '' : primary.id === 'peak' ? 'zh:高峰价|en:peak rate' : 'zh:' + (primary.label ?? primary.id) + '|en:' + (primary.label ?? primary.id)
  return {
    name: model.name,
    nameEn: model.nameEn ?? model.name,
    releaseDate: model.releaseDate,
    suffix,
    input: num(primary.rates?.input),
    cacheRead: num(primary.rates?.cacheRead),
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
    const rows = table.models.map((model) => ({ model, row: readmeRow(model) }))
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
