// 020 R3: `npm run poses` compares the pose record with baseline/poses.json; `npm run poses -- --write`
// writes it (Vitest refuses unknown flags, so --write becomes POSES_WRITE=1).
import { spawnSync } from 'node:child_process'

const write = process.argv.includes('--write')
const env = { ...process.env, POSES_WRITE: write ? '1' : '' }
const result = spawnSync('npx', ['vitest', 'run', '--config', 'vitest.poses.config.ts'], { stdio: 'inherit', env, cwd: import.meta.dirname + '/..' })
if (result.status === 0) console.log(write ? 'poses: written specs/020-codebase-tidy-up/baseline/poses.json' : 'poses: equal')
process.exit(result.status ?? 1)
