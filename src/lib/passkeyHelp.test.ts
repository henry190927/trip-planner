import { describe, expect, it } from 'vitest'
import { inAppBrowser, isAndroid } from './passkeyHelp'

const safari =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
const chromeAndroid =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const lineIos =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.2.0'
const instagram =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.0 (iPhone15,2; iOS 18_5; zh_TW)'
const messenger =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0]'
const facebook =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0]'
const wechat =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50 NetType/WIFI'

describe('inAppBrowser', () => {
  it('一般的 Safari、Chrome 不算', () => {
    expect(inAppBrowser(safari)).toBeUndefined()
    expect(inAppBrowser(chromeAndroid)).toBeUndefined()
  })

  it('認得 LINE、IG 的內建瀏覽器', () => {
    expect(inAppBrowser(lineIos)).toBe('LINE')
    expect(inAppBrowser(instagram)).toBe('Instagram')
  })

  it('Messenger、Facebook、微信不會互相認錯', () => {
    expect(inAppBrowser(messenger)).toBe('Messenger')
    expect(inAppBrowser(facebook)).toBe('Facebook')
    expect(inAppBrowser(wechat)).toBe('微信')
  })
})

describe('isAndroid', () => {
  it('分得出 Android 和 iPhone', () => {
    expect(isAndroid(chromeAndroid)).toBe(true)
    expect(isAndroid(safari)).toBe(false)
  })
})
