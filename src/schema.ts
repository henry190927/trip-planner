import { z } from 'zod'

// 旅程資料的唯一規格：型別由這裡推導，寫入前一律用 validateTrip 檢查（後端、scripts/push-trip.ts、測試資料）。
// app 只 import 型別，所以 zod 不會進到前端 bundle。

const hhmm = z.string().regex(/^\d{2}:\d{2}$/, '時間格式要是 HH:MM')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式要是 YYYY-MM-DD')

export const placeSchema = z.object({
  name: z.string(),
  /** 當地語言名稱（地圖搜尋、給當地人看） */
  local: z.string().optional(),
  address: z.string().optional(),
  /** 當地語言地址，「給司機看」全螢幕卡會用大字顯示 */
  addressLocal: z.array(z.string()).optional(),
  /** 地圖搜尋字串；省略時用 local ?? name */
  mapQuery: z.string().optional(),
  /** 指定地圖連結（例如 Naver 的地點分享連結），優先於搜尋 */
  mapLink: z.url().optional(),
})

export const itemKinds = ['flight', 'transit', 'stay', 'food', 'sight', 'shopping', 'concert', 'task'] as const

/** 什麼情況下啟用備案 */
export const triggers = ['full', 'closed', 'rain', 'tired', 'early', 'late', 'other'] as const

/** 行程項目的備案。啟用時跟目前的內容交換：換上來的就是行程，被換掉的變成備案（第一次換時標 original =「原本排的」），可以換回來也可以刪 */
export const alternativeSchema = z.object({
  trigger: z.enum(triggers),
  /** 補充觸發條件，例如「排隊超過 30 分鐘」；trigger 是 other 時用來說明 */
  when: z.string().optional(),
  title: z.string(),
  kind: z.enum(itemKinds).optional(),
  /** 省略時沿用目前的時間 */
  time: hhmm.optional(),
  end: hhmm.optional(),
  place: placeSchema.optional(),
  spotId: z.string().optional(),
  routeId: z.string().optional(),
  note: z.string().optional(),
  /** 原本排的（第一次換成備案時，被換掉的那個） */
  original: z.boolean().optional(),
})

export const itemSchema = z.object({
  time: hhmm.optional(),
  end: hhmm.optional(),
  /** 時間不是旅程當地時區時填（例如出發地的起飛時間） */
  tzLabel: z.string().optional(),
  kind: z.enum(itemKinds),
  title: z.string(),
  /** 只有部分旅伴參加時填 traveler id；省略 = 全員 */
  who: z.array(z.string()).optional(),
  place: placeSchema.optional(),
  note: z.string().optional(),
  /** 連到「交通」分頁的某條路線 */
  routeId: z.string().optional(),
  /** 只是建議、尚未確定 */
  tentative: z.boolean().optional(),
  /** 出發前還要確認的事 */
  verify: z.string().optional(),
  /** 對應「地點」分頁的哪一個地點 */
  spotId: z.string().optional(),
  /** 時間不能動（班機、演唱會預設就是）；整段挪時間時不會移動它，也不會把別的項目推過它 */
  fixed: z.boolean().optional(),
  /** 小任務：有這個欄位就是可以打勾的待辦；time–end 是可以做的時間範圍，who 是負責人 */
  todo: z.object({ done: z.boolean(), doneAt: z.string().optional() }).optional(),
  /** 這件事是為了哪個行程（例如外帶豬腳 → 回住宿吃宵夜） */
  for: z.object({ time: hhmm.optional(), title: z.string() }).optional(),
  /** 私人（驚喜用）：只有負責人選自己的視角時才看得到，修改紀錄也不寫內容 */
  private: z.boolean().optional(),
  alternatives: z.array(alternativeSchema).optional(),
  /** 目前顯示的是因為什麼情況啟用的備案；省略 = 原本的安排 */
  usedAlternative: z
    .object({
      trigger: z.enum(triggers),
      when: z.string().optional(),
      /** 這個備案本來沒寫、啟用時沿用原本的欄位；換回去時不寫進備案，讓它繼續沿用 */
      inherited: z.array(z.enum(['kind', 'time', 'end'])).optional(),
    })
    .optional(),
})

export const scenes = ['depart', 'concert', 'stroll', 'home'] as const
export const tripIcons = ['sprout', 'castle', 'plane'] as const
export const mapProviders = ['naver', 'kakao', 'google'] as const

export const daySchema = z.object({
  date: isoDate,
  title: z.string(),
  /** 每日頁首的插圖 */
  scene: z.enum(scenes),
  items: z.array(itemSchema),
})

const flightEndSchema = z.object({
  code: z.string(),
  name: z.string(),
  terminal: z.string(),
  time: hhmm,
  tzLabel: z.string(),
})

export const flightSchema = z.object({
  label: z.string(),
  date: isoDate,
  airline: z.string(),
  number: z.string(),
  aircraft: z.string().optional(),
  cabin: z.string().optional(),
  duration: z.string(),
  from: flightEndSchema,
  to: flightEndSchema,
  notes: z.array(z.string()).optional(),
})

export const staySchema = z.object({
  place: placeSchema,
  checkIn: z.string(),
  checkOut: z.string(),
  notes: z.array(z.string()).optional(),
  verify: z.string().optional(),
})

export const routeOptionSchema = z.object({
  label: z.string(),
  mode: z.string(),
  /** 分頁標籤用的短名稱，省略時用 mode */
  tab: z.string().optional(),
  recommended: z.boolean().optional(),
  duration: z.string(),
  cost: z.string(),
  steps: z.array(z.string()).min(1),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
  verify: z.string().optional(),
})

export const routeSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** 這條路線是誰在走；省略 = 全員 */
  who: z.array(z.string()).optional(),
  when: z.string().optional(),
  summary: z.string(),
  options: z.array(routeOptionSchema).min(1),
  /** 出狀況時的備案 */
  fallback: z.array(z.string()).optional(),
})

export const linkSchema = z.object({ label: z.string(), url: z.url() })

/**
 * 附在小提醒上的圖（例如手繪風的區域小地圖）。只收內嵌的圖片資料（data: 網址），不收外部連結：
 * 圖跟行程一起存，要登入才看得到，也不會從別的網站載入東西
 */
export const imageSchema = z.object({
  src: z
    .string()
    .max(400_000, '圖片太大了')
    .regex(/^data:image\/(svg\+xml|png|jpeg|webp)[;,]/, '圖片要是內嵌的 data: 網址'),
  alt: z.string(),
})

export const tipSchema = z.object({
  title: z.string(),
  body: z.array(z.string()),
  image: imageSchema.optional(),
  level: z.enum(['info', 'warn']).optional(),
  links: z.array(linkSchema).optional(),
})

export const tipSectionSchema = z.object({ title: z.string(), tips: z.array(tipSchema) })

export const checklistGroupSchema = z.object({
  title: z.string(),
  /** done：已經勾掉；兩個人看到的是同一份 */
  items: z.array(z.object({ id: z.string(), label: z.string(), done: z.boolean().optional() })),
})

export const spotCategories = ['food', 'cafe', 'shopping', 'sight', 'other'] as const

/** 一段營業時間。to 小於等於 from 代表營業到隔天（例如 18:00–02:00）；整天營業寫 00:00–24:00 */
export const openRangeSchema = z.object({
  /** 0 = 星期日 … 6 = 星期六 */
  days: z.array(z.number().int().min(0).max(6)).min(1),
  from: hhmm,
  to: hhmm,
})

/** 「地點」分頁的一筆：已排進行程的地點，或還沒排的口袋名單 */
export const spotSchema = z.object({
  id: z.string(),
  place: placeSchema,
  category: z.enum(spotCategories),
  /** 所在地區，例如「弘大」，篩選與找同區備案用 */
  area: z.string().optional(),
  /** 顯示用的營業時間文字，例如「12:30–24:00（最後點餐 23:00）」 */
  hours: z.string().optional(),
  /** 判斷「現在營業中」用；沒有可靠資料就不要填 */
  open: z.array(openRangeSchema).optional(),
  /** 公休日說明 */
  closed: z.string().optional(),
  /** 怎麼去，例如「弘大入口站 9 號出口走路 3 分」 */
  access: z.string().optional(),
  tags: z.array(z.string()).optional(),
  note: z.string().optional(),
  /** 營業時間等資訊最後一次確認的日期 */
  checkedAt: isoDate.optional(),
  verify: z.string().optional(),
})

export const travelerSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** 這個人在畫面上的代表色（淺色底）與文字色 */
  color: z.string(),
  ink: z.string(),
})

export const tripSchema = z.object({
  id: z.string(),
  title: z.string(),
  subtitle: z.string(),
  /** 代表插圖（不用系統 emoji，各平台長得不一樣） */
  icon: z.enum(tripIcons).optional(),
  /** IANA 時區，用來判斷「現在」與倒數 */
  timezone: z.string(),
  startDate: isoDate,
  endDate: isoDate,
  mapProvider: z.enum(mapProviders),
  /** 給司機看的卡片上方那句話（當地語言） */
  driverPhrase: z.string().optional(),
  travelers: z.array(travelerSchema).min(1),
  flights: z.array(flightSchema),
  stays: z.array(staySchema),
  days: z.array(daySchema).min(1),
  routes: z.array(routeSchema),
  tips: z.array(tipSectionSchema),
  checklist: z.array(checklistGroupSchema),
  /** 地點清單（含口袋名單） */
  spots: z.array(spotSchema).optional(),
  /** 尚未提供的資料 */
  pending: z.array(z.string()).optional(),
})

// ---- AI 能對行程做的修改動作 ----
// AI 不直接改整份資料，只能送出這幾種動作；套用後再整份用 tripSchema 驗證一次。

/** 修改既有項目時要改的欄位；值給 null 代表刪掉那個欄位 */
const itemChangesSchema = z
  .object({
    time: hhmm.nullable(),
    end: hhmm.nullable(),
    tzLabel: z.string().nullable(),
    kind: z.enum(itemKinds),
    title: z.string(),
    who: z.array(z.string()).nullable(),
    place: placeSchema.nullable(),
    note: z.string().nullable(),
    routeId: z.string().nullable(),
    tentative: z.boolean().nullable(),
    verify: z.string().nullable(),
    spotId: z.string().nullable(),
    fixed: z.boolean().nullable(),
    todo: z.object({ done: z.boolean(), doneAt: z.string().optional() }).nullable(),
    for: z.object({ time: hhmm.optional(), title: z.string() }).nullable(),
    private: z.boolean().nullable(),
  })
  .partial()

/** 修改既有地點時要改的欄位；值給 null 代表刪掉那個欄位 */
const spotChangesSchema = z
  .object({
    /** 只給要改的部分（例如只給 mapLink），其他沿用原本的 */
    place: placeSchema.partial(),
    category: z.enum(spotCategories),
    area: z.string().nullable(),
    hours: z.string().nullable(),
    open: z.array(openRangeSchema).nullable(),
    closed: z.string().nullable(),
    access: z.string().nullable(),
    tags: z.array(z.string()).nullable(),
    note: z.string().nullable(),
    checkedAt: isoDate.nullable(),
    verify: z.string().nullable(),
  })
  .partial()

// ---- 行程其他區塊（基本資料、天數、旅伴、班機、住宿、交通、資訊、清單分組）的修改 ----
// ref 都是用來找目前那一筆的文字：班機用航班號碼或標籤、住宿用名稱、路線用 id 或標題、旅伴用 id 或名字

const tripChangesSchema = z
  .object({
    title: z.string().min(1),
    subtitle: z.string(),
    icon: z.enum(tripIcons).nullable(),
    timezone: z.string(),
    mapProvider: z.enum(mapProviders),
    driverPhrase: z.string().nullable(),
  })
  .partial()

const dayChangesSchema = z.object({ title: z.string().min(1), scene: z.enum(scenes) }).partial()

const travelerChangesSchema = z.object({ name: z.string().min(1), color: z.string(), ink: z.string() }).partial()

const flightChangesSchema = z
  .object({
    label: z.string(),
    date: isoDate,
    airline: z.string(),
    number: z.string(),
    aircraft: z.string().nullable(),
    cabin: z.string().nullable(),
    duration: z.string(),
    /** 只給要改的部分，其他沿用 */
    from: flightEndSchema.partial(),
    to: flightEndSchema.partial(),
    notes: z.array(z.string()).nullable(),
  })
  .partial()

const stayChangesSchema = z
  .object({
    /** 只給要改的部分，其他沿用 */
    place: placeSchema.partial(),
    checkIn: z.string(),
    checkOut: z.string(),
    notes: z.array(z.string()).nullable(),
    verify: z.string().nullable(),
  })
  .partial()

const routeChangesSchema = z
  .object({
    title: z.string().min(1),
    who: z.array(z.string()).nullable(),
    when: z.string().nullable(),
    summary: z.string(),
    options: z.array(routeOptionSchema).min(1),
    fallback: z.array(z.string()).nullable(),
  })
  .partial()

const tipChangesSchema = z
  .object({
    title: z.string().min(1),
    body: z.array(z.string()),
    level: z.enum(['info', 'warn']).nullable(),
    links: z.array(linkSchema).nullable(),
    image: imageSchema.nullable(),
  })
  .partial()

export const sectionOpSchemas = [
  /** 行程基本資料（名稱、時區、地圖 App…）；日期用 set_dates */
  z.object({ op: z.literal('update_trip'), tripChanges: tripChangesSchema }),
  /** 改旅程日期：多出來的日子補成空白的一天；少掉的日子必須已經沒有項目 */
  z.object({ op: z.literal('set_dates'), startDate: isoDate, endDate: isoDate }),
  z.object({ op: z.literal('update_day'), date: isoDate, dayChanges: dayChangesSchema }),
  /** id、顏色省略時自動產生 */
  z.object({
    op: z.literal('add_traveler'),
    traveler: travelerSchema.partial({ id: true, color: true, ink: true }),
  }),
  z.object({ op: z.literal('update_traveler'), ref: z.string(), travelerChanges: travelerChangesSchema }),
  z.object({ op: z.literal('remove_traveler'), ref: z.string() }),
  z.object({ op: z.literal('add_flight'), flight: flightSchema }),
  z.object({ op: z.literal('update_flight'), ref: z.string(), flightChanges: flightChangesSchema }),
  z.object({ op: z.literal('remove_flight'), ref: z.string() }),
  z.object({ op: z.literal('add_stay'), stay: staySchema }),
  z.object({ op: z.literal('update_stay'), ref: z.string(), stayChanges: stayChangesSchema }),
  z.object({ op: z.literal('remove_stay'), ref: z.string() }),
  /** id 省略時從標題產生 */
  z.object({ op: z.literal('add_route'), route: routeSchema.extend({ id: z.string().optional() }) }),
  z.object({ op: z.literal('update_route'), ref: z.string(), routeChanges: routeChangesSchema }),
  z.object({ op: z.literal('remove_route'), ref: z.string() }),
  /** 加進資訊分頁的某個分組；分組不存在時自動建立 */
  z.object({ op: z.literal('add_tip'), section: z.string().min(1), tip: tipSchema }),
  /** ref：小提醒的標題；不同分組有同樣標題時再加 section 區分 */
  z.object({ op: z.literal('update_tip'), ref: z.string(), section: z.string().optional(), tipChanges: tipChangesSchema }),
  z.object({ op: z.literal('remove_tip'), ref: z.string(), section: z.string().optional() }),
  z.object({ op: z.literal('add_checklist_group'), title: z.string().min(1) }),
  z.object({ op: z.literal('update_checklist_group'), ref: z.string(), title: z.string().min(1) }),
  z.object({ op: z.literal('remove_checklist_group'), ref: z.string() }),
] as const

export const opSchema = z.discriminatedUnion('op', [
  ...sectionOpSchemas,
  z.object({ op: z.literal('add_item'), date: isoDate, item: itemSchema }),
  /** 插入到已經有安排的時段：自動把後面被蓋到的彈性項目往後推（要有開始與結束時間） */
  z.object({ op: z.literal('insert_item'), date: isoDate, item: itemSchema.extend({ time: hhmm, end: hhmm }) }),
  z.object({
    op: z.literal('update_item'),
    date: isoDate,
    /** 用目前的標題找項目；同一天有同名項目時再加 time 區分 */
    title: z.string(),
    time: hhmm.optional(),
    changes: itemChangesSchema,
  }),
  z.object({ op: z.literal('remove_item'), date: isoDate, title: z.string(), time: hhmm.optional() }),
  z.object({ op: z.literal('add_checklist_item'), group: z.string(), label: z.string() }),
  /** ref：清單項目的 id 或文字；不同分組有同樣文字時再加 group 區分 */
  z.object({ op: z.literal('remove_checklist_item'), ref: z.string(), group: z.string().optional() }),
  /** 改清單項目的文字；ref 同上 */
  z.object({ op: z.literal('update_checklist_item'), ref: z.string(), group: z.string().optional(), label: z.string().min(1) }),
  /** 勾掉（done: true）或取消勾選清單項目；ref 同上 */
  z.object({ op: z.literal('check_checklist_item'), ref: z.string(), group: z.string().optional(), done: z.boolean() }),
  z.object({ op: z.literal('add_pending'), text: z.string() }),
  z.object({ op: z.literal('remove_pending'), text: z.string() }),
  /** 加進地點清單；id 省略時自動產生 */
  z.object({ op: z.literal('add_spot'), spot: spotSchema.extend({ id: z.string().optional() }) }),
  /** ref：地點的 id、名稱或當地語言名稱 */
  z.object({ op: z.literal('update_spot'), ref: z.string(), spotChanges: spotChangesSchema }),
  z.object({ op: z.literal('remove_spot'), ref: z.string() }),
  /** 幫行程項目加一個備案 */
  z.object({ op: z.literal('add_alternative'), date: isoDate, title: z.string(), time: hhmm.optional(), alternative: alternativeSchema.omit({ original: true }) }),
  /** index：第幾個備案（從 0 開始） */
  z.object({ op: z.literal('remove_alternative'), date: isoDate, title: z.string(), time: hhmm.optional(), index: z.number().int().min(0) }),
  /**
   * 把 from 開始的彈性項目整段挪動 minutes 分鐘（正數往後、負數往前），固定的項目不動。
   * 預設只挪到下一個固定行程之前；until 可以指定挪到幾點（不含）。who 只挪那位旅伴自己的項目（不含全員一起的）
   */
  z.object({
    op: z.literal('shift_items'),
    date: isoDate,
    from: hhmm,
    until: hhmm.optional(),
    minutes: z.number().int().min(-240).max(240).refine((n) => n !== 0, '不能是 0'),
    who: z.string().optional(),
  }),
  /** 小任務打勾或取消 */
  z.object({ op: z.literal('complete_task'), date: isoDate, title: z.string(), time: hhmm.optional(), done: z.boolean() }),
  /** 啟用備案：跟目前的內容交換 */
  z.object({ op: z.literal('use_alternative'), date: isoDate, title: z.string(), time: hhmm.optional(), index: z.number().int().min(0) }),
])

// 建立新行程後一次補齊班機、住宿、每天的標題，動作會比較多
export const opsSchema = z.array(opSchema).min(1).max(40)
