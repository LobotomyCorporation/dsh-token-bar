// Validate pricing.json, the generated PRICE_TABLES block and the README tables.
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)))
const pricing = JSON.parse(readFileSync(join(root, 'pricing.json'), 'utf8'))
let failed = 0
function check(condition, message) {
  if (condition) { console.log('ok  ' + message); return }
  failed += 1; console.error('FAIL ' + message)
}
const vendorIds = ['openai', 'anthropic', 'google', 'xai', 'mistral', 'meta', 'deepseek', 'moonshot', 'alibaba', 'zhipu', 'minimax', 'doubao', 'baidu', 'tencent']
check(pricing.schemaVersion === 1, 'pricing.json schemaVersion is 1')
check(/^\d{4}-\d{2}-\d{2}$/.test(pricing.updatedAt), 'pricing.json has an updatedAt date')
check(Array.isArray(pricing.vendors) && pricing.vendors.length === 14, 'all 14 vendors are recorded')
check(vendorIds.every((id) => pricing.vendors.some((vendor) => vendor.id === id)), 'vendor list covers the agreed 14 vendors')
check(['CNY', 'USD'].every((code) => pricing.tables?.[code]?.models?.length > 0), 'CNY and USD tables both contain models')
check(typeof pricing.coverage?.from === 'string' && typeof pricing.coverage?.to === 'string', 'pricing.json states the release-date coverage window')

const seenKeys = new Map()
let modelCount = 0
let tierCount = 0
for (const [currency, table] of Object.entries(pricing.tables)) {
  check(typeof table.label === 'string' && table.label.length > 0, currency + ' table has a label')
  for (const model of table.models) {
    modelCount += 1
    check(typeof model.id === 'string' && model.id === model.id.toLowerCase(), currency + '/' + model.id + ' id is lowercase')
    check(typeof model.name === 'string' && model.name.length > 0, model.id + ' has a display name')
    check(vendorIds.includes(model.vendorId), model.id + ' belongs to a known vendor')
    check(model.releaseDate === null || (/^\d{4}-\d{2}-\d{2}$/.test(model.releaseDate) && model.releaseDate >= pricing.coverage.from && model.releaseDate <= pricing.coverage.to), model.id + ' release date is inside the coverage window or null')
    check(typeof model.source === 'string' && /^https?:\/\//.test(model.source), model.id + ' has an official source URL')
    check(Array.isArray(model.tiers) && model.tiers.length > 0, model.id + ' has at least one billing tier')
    const keys = [model.id, ...(model.aliases ?? [])]
    for (const key of keys) {
      check(!seenKeys.has(key), 'model key ' + key + ' is unique')
      seenKeys.set(key, model.id)
    }
    for (const tier of model.tiers) {
      tierCount += 1
      check(typeof tier.id === 'string' && tier.id.length > 0, model.id + ' tier has an id')
      check(['input', 'cacheRead', 'cacheWrite', 'output'].every((field) => tier.rates && Object.prototype.hasOwnProperty.call(tier.rates, field)), model.id + '/' + tier.id + ' has all four rate fields')
      check(['input', 'cacheRead', 'cacheWrite', 'output'].every((field) => tier.rates[field] === null || (typeof tier.rates[field] === 'number' && Number.isFinite(tier.rates[field]) && tier.rates[field] >= 0)), model.id + '/' + tier.id + ' rates are null or non-negative numbers')
    }
  }
  const dated = table.models.filter((model) => model.releaseDate !== null).map((model) => model.releaseDate)
  check(dated.every((date, index) => index === 0 || dated[index - 1] <= date), currency + ' models are sorted by release date')
  check(table.models.slice(dated.length).every((model) => model.releaseDate === null), currency + ' undated models come last')
}
check(modelCount > 100 && tierCount > 500, 'pricing.json covers a substantial set of models and tiers (' + modelCount + ' models, ' + tierCount + ' tiers)')
check(!pricing.tables.CNY.models.some((model) => model.id === 'deepseek-v4-flash'), 'DeepSeek V4 Flash is merged into V4.1 Flash instead of duplicated')
const deepseek = pricing.tables.CNY.models.find((model) => model.id === 'deepseek-flash')
check(deepseek?.aliases?.includes('deepseek-v4.1-flash') && deepseek.aliases.includes('deepseek-v4-flash'), 'DeepSeek aliases keep the existing DSH model ids priced')
check(pricing.vendors.find((vendor) => vendor.id === 'meta')?.currency === 'USD', 'Meta is recorded with no verified first-party token prices')
check(pricing.gaps.some((gap) => gap.startsWith('[meta]')), 'Meta gap is documented instead of inventing a price')

const source = readFileSync(join(root, 'client.js'), 'utf8')
const start = source.indexOf('const PRICE_TABLES = ') + 'const PRICE_TABLES = '.length
const end = source.indexOf('\n    // <dsh-pricing:end>')
const runtime = JSON.parse(source.slice(start, end))
const runtimeModels = Object.values(runtime).reduce((sum, table) => sum + Object.keys(table.models).length, 0)
check(runtimeModels === modelCount, 'client.js PRICE_TABLES ships every model in pricing.json (' + runtimeModels + ')')
check(runtime.CNY.models['deepseek-flash']?.peak?.input === 2 && runtime.CNY.models['deepseek-flash']?.offpeak?.input === 1, 'DeepSeek peak/off-peak rates are generated correctly')
check(runtime.CNY.models['deepseek-v4-flash'] === undefined, 'DeepSeek V4 Flash alias is not duplicated as a separate runtime row')
const usdModels = runtime.USD.models
check(['gpt-6.3-astra', 'claude-opus-5-6', 'gemini-4-carbon', 'grok-4.7', 'mistral-large-4'].every((id) => id in usdModels), 'USD table includes current OpenAI, Anthropic, Google, xAI and Mistral models')
check(runtime.CNY.models['kimi-k3.2-flash']?.peak?.cacheWrite === 2, 'Kimi standard cache-write price comes from the cache-5m tier')
check(runtime.CNY.models['glm-4.7-flash']?.peak?.input === 0, 'free-tier GLM pricing is preserved as zero, not dropped')

const zh = readFileSync(join(root, 'README.md'), 'utf8')
const en = readFileSync(join(root, 'README.en.md'), 'utf8')
check(zh.includes('| 序号 | 模型 | 输入 | 缓存读取 | 输出 | 缓存写入（如有） |'), 'Chinese README uses the agreed table headers')
check(en.includes('| # | Model | Input | Cache read | Output | Cache write (if any) |'), 'English README uses the same table structure')
for (const [name, text] of [['README.md', zh], ['README.en.md', en]]) {
  const tableStart = text.indexOf('<!-- dsh-pricing-tables:start -->')
  const tableEnd = text.indexOf('<!-- dsh-pricing-tables:end -->')
  const body = text.slice(tableStart, tableEnd)
  const rows = body.split('\n').filter((line) => line.startsWith('| ') && !line.includes('---') && !line.startsWith('| # ') && !line.startsWith('| 序号 '))
  check(rows.length === modelCount, name + ' lists every model (' + rows.length + ')')
  check(rows.filter((line) => line.split('|').length === 8).length === rows.length, name + ' table rows have six columns')
}

const sync = spawnSync(process.execPath, [join(root, 'scripts', 'sync-pricing.mjs'), '--check'], { cwd: root, encoding: 'utf8' })
check(sync.status === 0, 'npm run pricing --check reports generated files in sync')
if (failed > 0) { console.error(failed + ' pricing data assertion(s) failed'); process.exit(1) }
console.log('pricing data verification passed')
