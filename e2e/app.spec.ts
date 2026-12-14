import { expect, test } from './fixtures'
import { seoul2026 } from '../test/fixtures/seoul-2026-11'

const trip = '#/trip/seoul-2026-11'

// 不連線上的後端：測試結果不能跟著線上資料變，一律回傳網站內建的行程
test.beforeEach(async ({ page }) => {
  await page.route('**/api/trips', (r) => r.fulfill({ json: { trips: [{ version: 0, trip: seoul2026, log: [] }] } }))
})

test('首頁顯示旅程卡', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: '首爾' })).toBeVisible()
  await page.screenshot({ path: 'e2e/screenshots/home.png', fullPage: true })
})

test('只看「她」的行程時，不會出現「我」的項目', async ({ page }) => {
  await page.goto(`./${trip}`)
  await expect(page.getByText('帶兩人的行李搭計程車')).toBeVisible()
  await page.getByRole('radio', { name: '她' }).click()
  await expect(page.getByText('帶兩人的行李搭計程車')).toHaveCount(0)
  await expect(page.getByText(/取票・吃晚餐/)).toBeVisible()
  await page.getByRole('radio', { name: '全部' }).click()
  await page.screenshot({ path: 'e2e/screenshots/plan.png', fullPage: true })
})

test('交通指南連結會捲到對應路線', async ({ page }) => {
  await page.goto(`./${trip}`)
  await page.getByRole('link', { name: '交通指南' }).first().click()
  await expect(page).toHaveURL(/routes\/icn-to-arena/)
  await expect(page.locator('#route-icn-to-arena')).toBeInViewport()
  await page.screenshot({ path: 'e2e/screenshots/routes.png', fullPage: true })
})

test('給司機看：全螢幕顯示韓文地址', async ({ page }) => {
  await page.goto(`./${trip}/info`)
  await page.getByRole('button', { name: '給司機看' }).first().click()
  await expect(page.getByRole('dialog').getByText('서교동 123-45')).toBeVisible()
  await page.waitForTimeout(500)
  await page.screenshot({ path: 'e2e/screenshots/driver.png' })
  await page.getByRole('dialog').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.screenshot({ path: 'e2e/screenshots/info.png', fullPage: true })
})

test('清單：顯示行程裡已勾掉的項目', async ({ page }) => {
  const checked = structuredClone(seoul2026)
  checked.checklist[0].items[0].done = true
  await page.route('**/api/trips', (r) => r.fulfill({ json: { trips: [{ version: 1, trip: checked, log: [] }] } }))
  await page.goto(`./${trip}/list`)
  await expect(page.getByRole('checkbox', { name: checked.checklist[0].items[0].label })).toHaveAttribute('aria-checked', 'true')
  await page.screenshot({ path: 'e2e/screenshots/list.png', fullPage: true })
})

test('左右滑動切換天數', async ({ page }) => {
  await page.goto(`./${trip}`)
  const box = (await page.getByRole('heading', { name: '落地直奔場館' }).boundingBox())!
  await page.mouse.move(box.x + 200, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, box.y + 200, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('heading', { name: '逛街・第二場' })).toBeVisible()
})

test('往上捲時手指往旁邊偏，不會切到下一天', async ({ page }) => {
  await page.goto(`./${trip}`)
  const box = (await page.getByRole('heading', { name: '落地直奔場館' }).boundingBox())!
  await page.mouse.move(box.x + 200, box.y + 300)
  await page.mouse.down()
  // 斜斜往上撥：往左 60、往上 150，很快
  await page.mouse.move(box.x + 140, box.y + 150, { steps: 3 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: '落地直奔場館' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '逛街・第二場' })).toHaveCount(0)
})

test('在「遇到狀況？」那一列左右滑，是捲動那一列，不會切到別天', async ({ page }) => {
  await page.goto(`./${trip}`)
  await page.getByRole('button', { name: /DAY 2/ }).click()
  const row = page.getByText('遇到狀況？點一下看有哪些備案').locator('..').getByRole('button').first().locator('..')
  const box = (await row.boundingBox())!
  await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 10, box.y + box.height / 2, { steps: 8 })
  await page.mouse.up()
  await page.waitForTimeout(500)
  await expect(page.getByRole('button', { name: /DAY 2/ })).toHaveAttribute('aria-pressed', 'true')
  // iPhone Safari 會把上層的 touch-action: pan-y 套到這一列，讓它不能左右捲：這一列和它的上層都不能限制成只能上下捲
  const restricted = await row.evaluate((el) => {
    const found: string[] = []
    for (let e: Element | null = el; e; e = e.parentElement) {
      const ta = getComputedStyle(e).touchAction
      if (ta !== 'auto' && !ta.includes('pan-x') && ta !== 'manipulation') found.push(`${e.tagName}.${e.className}: ${ta}`)
    }
    return found
  })
  expect(restricted).toEqual([])

  // 同一天的其他地方照樣可以滑動換天
  const card = (await page.getByRole('heading', { name: '逛街・第二場' }).boundingBox())!
  await page.mouse.move(card.x + 200, card.y + 200)
  await page.mouse.down()
  await page.mouse.move(card.x + 20, card.y + 200, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: /DAY 3/ })).toHaveAttribute('aria-pressed', 'true')
})

test('資訊分頁：小提醒附的圖，點一下全螢幕放大、可以關掉', async ({ page }) => {
  const withMap = structuredClone(seoul2026)
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="%2397d7ff"/></svg>')
  withMap.tips.push({ title: '區域小地圖', tips: [{ title: '弘大附近', body: ['藍色是要逛的街'], image: { src, alt: '弘大小地圖' } }] })
  await page.route('**/api/trips', (r) => r.fulfill({ json: { trips: [{ version: 1, trip: withMap, log: [] }] } }))
  await page.goto(`./${trip}/info`)
  await page.getByText('弘大附近').click()
  await page.getByRole('button', { name: '放大看：弘大小地圖' }).click()
  const dialog = page.getByRole('dialog', { name: '弘大小地圖' })
  await expect(dialog.getByRole('img', { name: '弘大小地圖' })).toBeVisible()
  await dialog.getByRole('button', { name: '關閉' }).click()
  await expect(dialog).toHaveCount(0)
})

// 回歸測試：離開「交通 / 資訊 / 清單」分頁時曾經整頁空白（effect 回傳了 scrollTo 的 Promise）。
// 當機發生在舊分頁退場動畫結束、真正卸載的時候，所以每次切換都要等動畫跑完再檢查。
test('用底部導覽列切遍所有分頁，畫面都不會消失', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`./${trip}`)
  for (const tab of ['交通', '地點', '資訊', '清單', '行程', '清單', '地點', '資訊', '交通', '行程']) {
    const link = page.getByRole('link', { name: tab, exact: true })
    await link.click()
    await expect(link).toHaveAttribute('aria-current', 'page')
    await page.waitForTimeout(500)
    await expect(page.getByText('畫面出了點問題')).toHaveCount(0)
    await expect(page.locator('main')).not.toBeEmpty()
  }
  await page.getByRole('link', { name: '回首頁' }).click()
  await expect(page.getByRole('heading', { name: '首爾' })).toBeVisible()
  expect(errors).toEqual([])
})
