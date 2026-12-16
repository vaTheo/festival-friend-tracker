// 018: `npm run quick [-- --list] [-- --base <ref>]`: type check, related unit tests, then the e2e specs linked to
// the files changed since the merge base with origin/main (committed or not, plus untracked). The full
// `npm run e2e` and CI still gate the merge.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { selectE2e } from './quick-select.mjs'

const root = path.resolve(import.meta.dirname, '..')
// Same filter as `npm run e2e` in package.json.
const TAGS = '@screenshots|@perf|@bench|@scenes|@gallery|@pwa'
const UNIT_RELATED = /\.(ts|tsx|mts|mjs)$/
// Rule 6: types and unit tests run only when code or a config changed.
const CHECKED = /\.(ts|tsx|mts|mjs|js|json)$/

const args = process.argv.slice(2)
const list = args.includes('--list')
const baseAt = args.indexOf('--base')
const base = baseAt >= 0 ? args[baseAt + 1] : 'origin/main'

function fail(message) {
  console.error(`quick: ${message}`)
  process.exit(1)
}

function git(...gitArgs) {
  const result = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8' })
  return result.status === 0 ? result.stdout : null
}

// -z: paths come raw, never quoted (`core.quotePath` turns é into "\303\251").
function paths(text) {
  return text.split('\0').filter(Boolean)
}

function walk(dir) {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    return entry.isDirectory() ? walk(rel) : [rel]
  })
}

function run(command, commandArgs) {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}`)
  const result = spawnSync(command, commandArgs, { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

if (!base) fail('--base needs a ref')
// A missing base would otherwise give an empty diff and a silent empty run.
if (git('rev-parse', '--verify', '--quiet', `${base}^{commit}`) === null) {
  fail(`base ref ${base} not found: run \`git fetch origin\` (or pass --base <ref>)`)
}
const mergeBase = git('merge-base', base, 'HEAD')?.trim()
if (!mergeBase) fail(`no merge base between ${base} and HEAD: run \`git fetch origin\``)

// --no-renames lists both sides of a rename, so the old path counts as deleted.
const changed = [
  ...new Set([
    ...paths(git('diff', '-z', '--name-only', '--no-renames', mergeBase) ?? ''),
    ...paths(git('ls-files', '-z', '--others', '--exclude-standard') ?? ''),
  ]),
].sort()

let decision = selectE2e({
  changed,
  specFiles: walk('tests/e2e').filter((file) => file.endsWith('.spec.ts')),
  readFile: (file) => readFileSync(path.join(root, file), 'utf8'),
  listSrc: () => walk('src'),
})

// Anti-goal: specs whose tests are all tagged out would make Playwright fail with "No tests found".
// Playwright reads each spec path as a regex; an overlap could only add a spec, never drop one.
if (decision.mode === 'some') {
  const listed = spawnSync('npx', ['playwright', 'test', '--list', '--grep-invert', TAGS, ...decision.specs], { cwd: root, encoding: 'utf8' })
  const total = /Total: (\d+) tests?/.exec(listed.stdout ?? '')
  if (!total || Number(total[1]) === 0) decision = { mode: 'full', specs: [], reasons: {}, fullReason: 'no runnable test in the linked specs' }
}

console.log(`quick: ${changed.length} changed file(s) since ${base} (${mergeBase.slice(0, 7)})`)
if (decision.mode === 'full') console.log(`e2e: full run, ${decision.fullReason}`)
else if (decision.mode === 'none') console.log('e2e: none (no change linked to the app)')
else {
  console.log(`e2e: ${decision.specs.length} spec(s)`)
  for (const spec of decision.specs) console.log(`  ${spec}  <- ${decision.reasons[spec]}`)
}
if (list) process.exit(0)

if (changed.some((file) => CHECKED.test(file))) run('npx', ['tsc', '-b'])
else console.log('\ntypes: no changed code file, skipped')
const related = changed.filter((file) => UNIT_RELATED.test(file) && existsSync(path.join(root, file)))
if (related.length > 0) run('npx', ['vitest', 'related', '--run', '--passWithNoTests', ...related])
else console.log('\nunit: no changed code file, skipped')
if (decision.mode === 'full') run('npm', ['run', 'e2e'])
else if (decision.mode === 'some') run('npx', ['playwright', 'test', '--grep-invert', TAGS, ...decision.specs])
