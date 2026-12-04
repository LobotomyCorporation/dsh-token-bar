// Push local commits to GitHub through the REST API.
//
// Why: on this machine `github.com:443` (the git transport) is unreachable
// while `api.github.com:443` is fine, so `git push` times out. The REST git
// data API reaches the same objects, so this replays the local history as
// blobs -> trees -> commits and then points the branch at the NEW remote SHA.
//
// Usage: node scripts/push-via-api.mjs <owner/repo> [--ref <branch>] [--dry-run] [--force]
//
// The branch is only moved with a force update when every commit the remote
// already carries is also in the local history (same tree + subject), so a
// remote commit that is missing locally is never overwritten. Pass --force
// to drop that check deliberately.
import { execFileSync, spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const repo = args[0]
const dryRun = args.includes('--dry-run')
const force = args.includes('--force')

function flagValue(name, fallback) {
  const at = args.indexOf(name)
  if (at < 0) return fallback
  const value = args[at + 1]
  if (value === undefined || value.startsWith('--')) {
    console.error(`usage: ${name} needs a value`)
    process.exit(2)
  }
  return value
}
const ref = flagValue('--ref', 'main')

if (repo === undefined || repo.startsWith('--')) {
  console.error('usage: node scripts/push-via-api.mjs <owner/repo> [--ref main] [--dry-run] [--force]')
  process.exit(2)
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const gitBuffer = (...args) => execFileSync('git', args, { maxBuffer: 256 * 1024 * 1024 })

/**
 * One `gh api` call. `gh` writes the progress spinner to stderr even on
 * success, so only a non-zero exit is treated as failure — and the real API
 * message is surfaced instead of a generic "Command failed".
 */
function ghCall(method, endpoint, body) {
  const args = ['api', '--method', method, endpoint]
  const options = { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }
  if (body !== undefined) {
    args.push('--input', '-')
    options.input = JSON.stringify(body)
  }
  const result = spawnSync('gh', args, options)
  if (result.status !== 0) {
    const detail = String(result.stderr ?? '').trim() || String(result.stdout ?? '').trim()
    throw new Error(`${method} ${endpoint} failed: ${detail.slice(0, 400)}`)
  }
  const out = String(result.stdout ?? '').trim()
  return out === '' ? {} : JSON.parse(out)
}

const headSha = git('rev-parse', 'HEAD').trim()
const order = git('rev-list', '--topo-order', '--reverse', 'HEAD').trim().split('\n')
console.log(`${order.length} local commits, HEAD ${headSha.slice(0, 7)}`)

if (dryRun) {
  console.log('dry run; would replay:', order.map((s) => s.slice(0, 7)).join(' '))
  process.exit(0)
}

// -- What does the remote already have? -------------------------------------
// The API rebuilds commits, so remote SHAs never equal local ones. Match by
// tree + subject instead, walking the branch that is already there. Without
// this every run would replay the whole history as fresh commits.
const remoteByKey = new Map() // "<tree>|<subject>" -> remote sha
const remoteShas = new Set() // every remote commit on the branch, all parents included
let remoteTip = null
try {
  remoteTip = ghCall('GET', `repos/${repo}/git/ref/heads/${ref}`).object.sha
  // Walk every parent, not only the first: a merge's second parent line holds
  // commits that would otherwise be replayed as duplicates.
  const pending = [remoteTip]
  const seen = new Set()
  while (pending.length > 0) {
    const cursor = pending.pop()
    if (cursor === undefined || seen.has(cursor)) continue
    seen.add(cursor)
    const commit = ghCall('GET', `repos/${repo}/git/commits/${cursor}`)
    remoteByKey.set(`${commit.tree.sha}|${commit.message.split('\n')[0]}`, commit.sha)
    remoteShas.add(commit.sha)
    for (const parent of commit.parents ?? []) pending.push(parent.sha)
  }
  console.log(`remote ${ref} at ${remoteTip.slice(0, 7)}; ${remoteByKey.size} commits already there`)
} catch (error) {
  if (remoteTip !== null) throw error // the branch exists but cannot be read: do not guess
  console.log(`no ${ref} branch yet (${String(error.message).slice(0, 120)})`)
}

/** Remote sha of a local commit, reusing an identical one when present. */
function replayedFor(sha) {
  const tree = git('show', '-s', '--format=%T', sha).trim()
  const subject = git('show', '-s', '--format=%s', sha).trim()
  return remoteByKey.get(`${tree}|${subject}`) ?? null
}

// -- Objects ----------------------------------------------------------------
const remoteBlobFor = new Map()
const remoteTreeFor = new Map()
const remoteCommitFor = new Map()
const sent = { blob: 0, tree: 0, commit: 0, reused: 0 }

/** Seed the local->remote map with commits the branch already carries. */
for (const sha of order) {
  const existing = replayedFor(sha)
  if (existing !== null) remoteCommitFor.set(sha, existing)
}
sent.reused = remoteCommitFor.size

function pushBlob(sha) {
  const cached = remoteBlobFor.get(sha)
  if (cached !== undefined) return cached
  const content = gitBuffer('cat-file', 'blob', sha)
  const result = ghCall('POST', `repos/${repo}/git/blobs`, {
    content: content.toString('base64'),
    encoding: 'base64',
  })
  remoteBlobFor.set(sha, result.sha)
  sent.blob += 1
  return result.sha
}

function pushTree(sha) {
  const cached = remoteTreeFor.get(sha)
  if (cached !== undefined) return cached
  // `ls-tree` prints "<mode> <type> <sha>\t<path>"; recurse into subtrees so
  // the API receives a nested shape.
  const entries = git('ls-tree', '-z', sha)
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t')
      const [mode, objectType, objectSha] = meta.split(' ')
      return { mode, objectType, objectSha, path }
    })

  const result = ghCall('POST', `repos/${repo}/git/trees`, {
    tree: entries.map(({ objectSha, objectType, path, mode }) => ({
      path,
      mode,
      type: objectType,
      sha: objectType === 'blob' ? pushBlob(objectSha) : pushTree(objectSha),
    })),
  })
  remoteTreeFor.set(sha, result.sha)
  sent.tree += 1
  return result.sha
}

// -- Commits, oldest first ---------------------------------------------------
for (const sha of order) {
  if (remoteCommitFor.has(sha)) {
    console.log(`  ${sha.slice(0, 7)} already on remote, skipped`)
    continue
  }
  const treeSha = git('show', '-s', '--format=%T', sha).trim()
  const parentLine = git('show', '-s', '--format=%P', sha).trim()
  const parents = parentLine === '' ? [] : parentLine.split(' ')
  // A parent that was never replayed has no SHA the API knows about. Sending the
  // local SHA instead makes GitHub answer 422 with a confusing "not found".
  const remoteParents = parents.map((p) => {
    const remote = remoteCommitFor.get(p)
    if (remote === undefined) throw new Error(`parent ${p.slice(0, 7)} of ${sha.slice(0, 7)} was not replayed`)
    return remote
  })

  const result = ghCall('POST', `repos/${repo}/git/commits`, {
    message: git('show', '-s', '--format=%B', sha),
    tree: pushTree(treeSha),
    parents: remoteParents,
    author: {
      name: git('show', '-s', '--format=%an', sha).trim(),
      email: git('show', '-s', '--format=%ae', sha).trim(),
      date: git('show', '-s', '--format=%aI', sha).trim(),
    },
    // Without this GitHub fills the committer with the token's own user, so a
    // rebased/amended commit (author != committer) would be attributed to the
    // pusher. GPG signatures cannot travel through the API; git log --show-signature
    // will report them as unsigned after a replay.
    committer: {
      name: git('show', '-s', '--format=%cn', sha).trim(),
      email: git('show', '-s', '--format=%ce', sha).trim(),
      date: git('show', '-s', '--format=%cI', sha).trim(),
    },
  })
  remoteCommitFor.set(sha, result.sha)
  sent.commit += 1
  console.log(`  ${sha.slice(0, 7)} -> ${result.sha.slice(0, 7)}  ${git('show', '-s', '--format=%s', sha).trim()}`)
}

// -- Branch ------------------------------------------------------------------
const headRemote = remoteCommitFor.get(headSha)
if (headRemote === undefined) {
  console.error('HEAD was not replayed; nothing to point the branch at')
  process.exit(1)
}

if (remoteTip === null) {
  ghCall('POST', `repos/${repo}/git/refs`, { ref: `refs/heads/${ref}`, sha: headRemote })
  console.log(`created ${ref} at ${headRemote.slice(0, 7)}`)
} else if (remoteTip === headRemote) {
  console.log(`${ref} already at ${headRemote.slice(0, 7)}; nothing to do`)
} else if (sent.commit === 0) {
  console.log(`${ref} carries no new commits; leaving it at ${remoteTip.slice(0, 7)}`)
} else {
  // Force only when the remote branch is fully contained in the local history:
  // every remote commit must have been matched by a local one. Otherwise the
  // remote holds work this clone does not have, and a force would erase it.
  const replayed = new Set(remoteCommitFor.values())
  const orphaned = [...remoteShas].filter((sha) => !replayed.has(sha))
  if (orphaned.length > 0 && !force) {
    console.error(
      `refusing to force-move ${ref}: ${orphaned.length} remote commit(s) are not in the local history (e.g. ${orphaned[0].slice(0, 7)}).` +
        ' Fetch them first, or pass --force to overwrite.',
    )
    process.exit(1)
  }
  ghCall('PATCH', `repos/${repo}/git/refs/heads/${ref}`, { sha: headRemote, force: true })
  console.log(`moved ${ref}: ${remoteTip.slice(0, 7)} -> ${headRemote.slice(0, 7)}${orphaned.length > 0 ? ' (forced)' : ''}`)
}

ghCall('PATCH', `repos/${repo}`, { default_branch: ref })
console.log(
  `pushed ${sent.commit} new commits (${sent.reused} reused), ${sent.tree} trees, ${sent.blob} blobs to ${repo}#${ref}`,
)
