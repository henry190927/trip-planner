// 在電腦上對線上最新版的行程套用修改動作（跟小樹、App 用的是同一套，見 src/schema.ts 的 opSchema）。
// 一律套在最新版上，存成新的一版，鈴鐺看得到、可以復原。
//
//   npm run apply-ops -- <行程 id> <修改動作.json>
//   SUMMARY=<鈴鐺上的說明> 可以自訂說明
//
// Cloudflare KV 的讀取有快取，剛寫完的一分鐘內可能還讀到舊版。照舊版套用再存回去，就會蓋掉剛寫的那一版，
// 所以存檔前先確認讀到的真的是最新版，讀到舊的就停下來，等一下再跑。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { applyOps } from '../src/lib/ops'
import { opsSchema } from '../src/schema'
import { loadTrip, saveTrip } from '../worker/store'
import { env } from './kv'

const [id, file] = process.argv.slice(2)
if (!id || !file) {
  console.error('用法：npm run apply-ops -- <行程 id> <修改動作.json>')
  process.exit(1)
}
const parsed = opsSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')))
if (!parsed.success) {
  console.error('修改動作格式不對：\n' + parsed.error.issues.map((i) => `- ${i.path.join('.')}：${i.message}`).join('\n'))
  process.exit(1)
}
const current = await loadTrip(env, id)
if (!current) {
  console.error(`線上沒有 ${id}`)
  process.exit(1)
}
// 這台電腦上次寫到第幾版：讀到比它舊的，一定是快取
const stateFile = `private/.applied-${id}.json`
const lastWritten: number = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')).version : 0
// App 或小樹剛存的新版：版本快照是新的 key，通常比主資料先讀得到（一分鐘內查過「不存在」的話，這個結果也會被快取）
const newer = await env.TRIPS.get(`trip:${id}:v:${current.version + 1}`)
if (current.version < lastWritten || newer) {
  console.error(
    `讀到的是第 ${current.version} 版，但線上已經有更新的版本（Cloudflare 的快取還沒更新）。` +
      '現在套用會蓋掉新版，等一分鐘再跑一次。',
  )
  process.exit(1)
}
const applied = applyOps(current.trip, parsed.data)
if (applied.errors.length) {
  console.error('套不上去：\n' + applied.errors.map((e) => `- ${e}`).join('\n'))
  process.exit(1)
}
const summary = process.env.SUMMARY || `從電腦套用 ${parsed.data.length} 個修改`
const next = await saveTrip(env, id, applied.trip, summary, current, { source: 'manual', changes: applied.changes, by: 'Claude Code' })
mkdirSync('private', { recursive: true })
writeFileSync(stateFile, JSON.stringify({ version: next.version, at: new Date().toISOString() }) + '\n')
console.log(`已更新：${id} 第 ${current.version} 版 → 第 ${next.version} 版`)
for (const c of applied.changes) console.log(`  ${c.kind === 'add' ? '+' : c.kind === 'remove' ? '-' : '~'} ${c.text}`)
