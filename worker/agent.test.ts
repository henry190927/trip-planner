import { afterEach, describe, expect, it, vi } from 'vitest'
import { opsSchema } from '../src/schema'
import { seoul2026 } from '../test/fixtures/seoul-2026-11'

const trips = [seoul2026]
import { checkAgentOps, linkKey, newOverlaps, normalizeOps, runAgent, searchDigest, transitLengthChanges, urlsIn, withoutImages, type ChatEvent, sensitiveData } from './agent'
import type { Env } from './env'
import { GeminiError } from './gemini'

const stored = { version: 3, updatedAt: '', summary: '', trip: trips[0] }

const sse = (parts: unknown[]) =>
  new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts } }] })}\n\n`, { headers: { 'content-type': 'text/event-stream' } })
const busyResponse = () => Response.json({ error: { message: 'high demand' } }, { status: 503 })

/** Gemini 依序回傳 geminiReplies（用完後一直回最後一個）；Tavily 與 DNS 都正常；kv 是假的 KV */
function fakeEnv(geminiReplies: (() => Response)[], kv = new Map<string, string>()) {
  let n = 0
  const gemini = vi.fn(async (_req: Request) => geminiReplies[Math.min(n++, geminiReplies.length - 1)]())
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('dns-query')) return Response.json({ Status: 0, Answer: [{ type: 1, data: '1.2.3.4' }] })
      return Response.json({
        answer: 'MISS 豬腳營業到 24:00',
        results: [{ title: '미쓰족발 홍대', url: 'https://blog.example/miss', content: '미쓰족발 영업시간 24:00' }],
      })
    }),
  )
  const env = {
    MODEL: 'main',
    FALLBACK_MODELS: 'lite',
    TAVILY_API_KEY: 'tvly-test',
    GEMINI_API_KEY: 'k',
    TRIPS: { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => void kv.set(k, v) },
    RELAY: { idFromName: () => ({}), get: () => ({ fetch: gemini }) },
  } as unknown as Env
  return { env, gemini, kv }
}

async function run(env: Env) {
  const events: ChatEvent[] = []
  const done = runAgent(env, stored, [{ role: 'user', text: 'MISS 豬腳營業到幾點？' }], (e) => events.push(e))
  // 重試之間會等幾秒，用假的計時器快轉
  const settled = done.then(
    () => null,
    (e: unknown) => e,
  )
  await vi.runAllTimersAsync()
  return { events, error: await settled }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('runAgent 遇到模型塞車', () => {
  it('已經搜尋過時，改給搜尋摘要，並在重試時告訴使用者', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { env, gemini } = fakeEnv([() => sse([{ functionCall: { name: 'web_search', args: { queries: ['미쓰족발 홍대 영업시간'] } } }]), busyResponse])
    const { events, error } = await run(env)
    expect(error).toBeNull()
    const text = events.filter((e) => e.type === 'text').map((e) => e.delta).join('')
    expect(text).toContain('先給你搜尋到的重點')
    expect(text).toContain('MISS 豬腳營業到 24:00')
    expect(events).toContainEqual({ type: 'status', text: '小樹那邊有點塞，再試一次…' })
    // 第一次成功 + 兩個模型各試兩次
    expect(gemini).toHaveBeenCalledTimes(5)
  })

  it('還沒搜尋就塞車時照常回報錯誤', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { env } = fakeEnv([busyResponse])
    const { events, error } = await run(env)
    expect(error).toBeInstanceOf(GeminiError)
    expect(events.some((e) => e.type === 'text')).toBe(false)
  })

  it('塞車後重試成功就照常回答', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { env } = fakeEnv([busyResponse, () => sse([{ text: '營業到 24:00' }])])
    const { events, error } = await run(env)
    expect(error).toBeNull()
    expect(events).toContainEqual({ type: 'text', delta: '營業到 24:00' })
  })
})

describe('searchDigest', () => {
  it('有摘要用摘要、沒有就列前兩筆連結、失敗的標出來', () => {
    const text = searchDigest([
      { query: 'A 店', answer: 'A 營業到 22:00', results: [] },
      { query: 'B 店', answer: '', results: [{ title: 'B 店官網', url: 'https://b.example', snippet: 'B 的營業時間\n是 10:00' }] },
      { query: 'C 店', error: '沒查到' },
    ])
    expect(text).toContain('**A 店**\nA 營業到 22:00')
    expect(text).toContain('- [B 店官網](https://b.example)：B 的營業時間 是 10:00')
    expect(text).toContain('**C 店**\n這一項沒查到。')
  })
})

describe('normalizeOps', () => {
  it('新地點的 null 欄位去掉，spotChanges 的 null 保留（代表刪除）', () => {
    const ops = normalizeOps([
      { op: 'add_spot', spot: { place: { name: 'A', local: null }, category: 'cafe', hours: null }, changes: null, ref: '' },
      { op: 'update_spot', ref: 'A', spotChanges: { verify: null } },
    ])
    expect(ops).toEqual([
      { op: 'add_spot', spot: { place: { name: 'A' }, category: 'cafe' } },
      { op: 'update_spot', ref: 'A', spotChanges: { verify: null } },
    ])
  })
})

describe('模型冷卻', () => {
  const modelOf = (call: unknown[]) => new URL((call[0] as Request).url).pathname.split('/').at(-1)!.split(':')[0]
  const quota = () => Response.json({ error: { message: 'quota' } }, { status: 429 })

  it('額度用完的模型記上冷卻，下一次直接跳過', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const kv = new Map<string, string>()
    const first = fakeEnv([quota, () => sse([{ text: '好' }])], kv)
    await run(first.env)
    expect(first.gemini.mock.calls.map(modelOf)).toEqual(['main', 'lite'])
    expect(kv.get('cooldown:main')).toBe('429')

    const second = fakeEnv([() => sse([{ text: '好' }])], kv)
    await run(second.env)
    expect(second.gemini.mock.calls.map(modelOf)).toEqual(['lite'])
  })

  it('全部都在冷卻時還是照順序試', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const kv = new Map([
      ['cooldown:main', '429'],
      ['cooldown:lite', '429'],
    ])
    const { env, gemini } = fakeEnv([() => sse([{ text: '好' }])], kv)
    const { error } = await run(env)
    expect(error).toBeNull()
    expect(gemini.mock.calls.map(modelOf)).toEqual(['main'])
  })
})

describe('私人小任務不給小樹看', () => {
  it('不是負責人時，送給模型的行程資料裡沒有私人小任務', async () => {
    const { applyOps } = await import('../src/lib/ops')
    const trip = applyOps(trips[0], [
      {
        op: 'add_item',
        date: '2026-11-07',
        item: { time: '19:00', kind: 'task', title: '偷偷外帶豬腳', who: ['me'], todo: { done: false }, private: true },
      },
    ]).trip
    const bodies: string[] = []
    const { env, gemini } = fakeEnv([() => sse([{ text: '好' }])])
    gemini.mockImplementation(async (req: Request) => {
      bodies.push(await req.text())
      return sse([{ text: '好' }])
    })
    const ask = (viewer?: string) => runAgent(env, { ...stored, trip }, [{ role: 'user', text: '明天有什麼？' }], () => {}, viewer)
    await ask('her')
    await ask(undefined)
    await ask('me')
    expect(bodies[0]).not.toContain('偷偷外帶豬腳')
    expect(bodies[1]).not.toContain('偷偷外帶豬腳')
    expect(bodies[2]).toContain('偷偷外帶豬腳')
    expect(bodies[0]).toContain('現在用這支手機的是：「她」')
  })
})

describe('checkAgentOps', () => {
  const spot = (extra: Record<string, unknown> = {}, mapLink = 'https://naver.me/fake') => ({
    op: 'add_spot',
    spot: { place: { name: '橋村炸雞', mapLink }, category: 'food', ...extra },
  })
  const allow = (...urls: string[]) => new Map(urls.map((u) => [linkKey(u), u] as const))

  it('新地點沒有地區就退回', () => {
    expect(checkAgentOps([spot()], allow()).problems[0]).toContain('要填 area')
    expect(checkAgentOps([spot({ area: '弘大' })], allow()).problems).toEqual([])
  })

  it('地圖連結只留搜尋結果或使用者給的；其他拿掉並說明', () => {
    const ops = [spot({ area: '弘大' })]
    const r = checkAgentOps(ops, allow('https://naver.me/real'))
    expect((ops[0].spot.place as { mapLink?: string }).mapLink).toBeUndefined()
    expect(r.notes[0]).toContain('https://naver.me/fake')
    const kept = [spot({ area: '弘大' })]
    checkAgentOps(kept, allow('https://naver.me/fake'))
    expect((kept[0].spot.place as { mapLink?: string }).mapLink).toBe('https://naver.me/fake')
  })

  it('使用者貼的連結沒有 https:// 也認得，存成完整網址（實際發生過：被當成編造的而拿掉）', () => {
    const fromUser = allow(...urlsIn('這間的 Naver 連結 naver.me/5AbCdEf 幫我更新'))
    const ops = [spot({ area: '弘大' }, 'https://naver.me/5AbCdEf/')]
    const r = checkAgentOps(ops, fromUser)
    expect(r.notes).toEqual([])
    expect((ops[0].spot.place as { mapLink?: string }).mapLink).toBe('https://naver.me/5AbCdEf')
  })
})

describe('urlsIn', () => {
  it('抓得到有 https 的網址、沒有 https 的地圖分享連結；一般文字不會被當成網址', () => {
    expect(urlsIn('https://naver.me/AAA 和 naver.me/BBB、（map.naver.com/p/entry/place/123）')).toEqual([
      'https://naver.me/AAA',
      'https://naver.me/BBB',
      'https://map.naver.com/p/entry/place/123',
    ])
    expect(urlsIn('營業到 23:00/週二休')).toEqual([])
  })
})

describe('說了「套用」卻沒有產生修改', () => {
  it('最後補一句說明，免得使用者找不到按鈕', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const { env } = fakeEnv([() => sse([{ text: '幫你加好了，請按套用。' }])])
    const { events } = await run(env)
    const text = events.filter((e) => e.type === 'text').map((e) => e.delta).join('')
    expect(text).toContain('沒有成功產生修改')
  })

  it('有產生修改就不補', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const op = { op: 'add_spot', spot: { place: { name: '測試炸雞' }, category: 'food', area: '弘大' } }
    const { env } = fakeEnv([
      () => sse([{ functionCall: { name: 'propose_changes', args: { summary: '加炸雞', operations: [op] } } }]),
      () => sse([{ text: '請按套用。' }]),
    ])
    const { events } = await run(env)
    expect(events.some((e) => e.type === 'proposal')).toBe(true)
    expect(events.filter((e) => e.type === 'text').map((e) => e.delta).join('')).not.toContain('沒有成功產生修改')
  })
})

describe('newOverlaps', () => {
  it('擋下這次新造成的重疊，例如在她出發去場館的同時排兩個人去逛街', async () => {
    const { applyOps } = await import('../src/lib/ops')
    const before = trips[0]
    const add = (who?: string[]) =>
      applyOps(before, [{ op: 'add_item', date: '2026-11-07', item: { time: '15:30', end: '16:00', kind: 'shopping', title: '逛小店', ...(who && { who }) } }]).trip
    expect(newOverlaps(before, add()).join()).toContain('「弘大 → KBS Arena」和 15:30「逛小店」')
    // 只排給我：我 15:30 已經有自由時間，還是衝突
    expect(newOverlaps(before, add(['me'])).join()).toContain('自由時間')
    // 原本就沒有重疊的行程不會被誤報
    expect(newOverlaps(before, before)).toEqual([])
  })
})

describe('搜尋次數上限', () => {
  it('一輪最多搜尋兩次，第三次直接請模型用手上的資料回答', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const search = () => sse([{ functionCall: { name: 'web_search', args: { queries: ['미쓰족발'] } } }])
    const replies: string[] = []
    const { env, gemini } = fakeEnv([search, search, search, () => sse([{ text: '好' }])])
    gemini.mockImplementation(async (req: Request) => {
      replies.push(await req.text())
      return [search, search, search, () => sse([{ text: '好' }])][Math.min(replies.length - 1, 3)]()
    })
    const { events } = await run(env)
    expect(events.filter((e) => e.type === 'status' && e.text.startsWith('搜尋：'))).toHaveLength(2)
    expect(replies.at(-1)).toContain('已經搜尋 2 次了')
  })
})

describe('transitLengthChanges', () => {
  it('只改交通的結束時間（變成搭 90 分鐘）會被抓到；整段挪動不會', async () => {
    const { applyOps } = await import('../src/lib/ops')
    const before = trips[0]
    const stretched = applyOps(before, [{ op: 'update_item', date: '2026-11-07', title: '弘大 → KBS Arena', changes: { end: '17:00' } }]).trip
    expect(transitLengthChanges(before, stretched).join()).toContain('長度從 45 分變成 90 分')
    const moved = applyOps(before, [{ op: 'update_item', date: '2026-11-07', title: '弘大 → KBS Arena', changes: { time: '16:15' } }]).trip
    expect(transitLengthChanges(before, moved)).toEqual([])
  })
})

describe('其他區塊的修改', () => {
  it('只改起飛時間：from 裡模型沒填的 null 去掉，其他沿用；第一層的 null 代表刪除', () => {
    const [op] = normalizeOps([
      { op: 'update_flight', ref: 'XX101', flightChanges: { from: { time: '09:40', code: null, terminal: null }, cabin: null }, changes: {}, spotChanges: null },
    ]) as Record<string, unknown>[]
    expect(op).toEqual({ op: 'update_flight', ref: 'XX101', flightChanges: { from: { time: '09:40' }, cabin: null } })
    expect(opsSchema.safeParse([op]).success).toBe(true)
  })

  it('新增的班機、住宿裡的 null 去掉', () => {
    const [op] = normalizeOps([{ op: 'add_stay', stay: { place: { name: '民宿', local: null }, checkIn: '15:00', checkOut: '11:00', verify: null } }]) as Record<string, unknown>[]
    expect(op.stay).toEqual({ place: { name: '民宿' }, checkIn: '15:00', checkOut: '11:00' })
  })

  it('住宿的地圖連結一樣只收使用者給的網址', () => {
    const ops = [{ op: 'add_stay', stay: { place: { name: '民宿', mapLink: 'https://map.naver.com/made-up' }, checkIn: '15:00', checkOut: '11:00' } }]
    const { notes } = checkAgentOps(ops, new Map())
    expect(notes).toHaveLength(1)
    expect((ops[0].stay.place as { mapLink?: string }).mapLink).toBeUndefined()
  })
})

describe('不存的個資', () => {
  it('護照號碼、身分證字號、信用卡號會被擋下', () => {
    expect(sensitiveData([{ op: 'add_flight', flight: { notes: ['護照號碼 312345678'] } }])).toHaveLength(1)
    expect(sensitiveData([{ notes: ['Passport No: A12345678'] }])[0]).toContain('護照號碼')
    expect(sensitiveData([{ notes: ['A123456789'] }])[0]).toContain('身分證字號')
    expect(sensitiveData([{ notes: ['卡號 4111 1111 1111 1111'] }])[0]).toContain('信用卡號')
  })

  it('訂位代號、電話、航班號碼、時間不會被誤擋', () => {
    expect(
      sensitiveData([
        { notes: ['訂位代號 ABC123', '電話 010-1234-5678', '+82 51 123 4567', 'BR170 09:40 起飛', '訂單 1234 5678 9012 3456', '護照記得帶'] },
      ]),
    ).toEqual([])
  })
})

describe('送給模型的行程資料', () => {
  it('小提醒附的圖不送給模型，其他內容照舊', () => {
    const src = `data:image/svg+xml;utf8,${'<g/>'.repeat(1000)}`
    const trip = { ...seoul2026, tips: [{ title: '西面', tips: [{ title: '燈光節在哪裡', body: ['西面 1 番街'], image: { src, alt: '西面小地圖' } }] }] }
    const sent = JSON.stringify(withoutImages(trip))
    expect(sent).not.toContain('<g/>')
    expect(sent).toContain('西面小地圖')
    expect(sent).toContain('西面 1 番街')
    expect(trip.tips[0].tips[0].image.src).toBe(src)
  })
})
