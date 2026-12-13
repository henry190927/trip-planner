// 建立 passkey 卡住時的說明。
//
// 常見的兩種情況：
//   1. 在 LINE、IG 這類 App 內建的瀏覽器打開邀請連結：這些瀏覽器不能建立 passkey，要改用 Safari／Chrome 開
//   2. iPhone 沒開 iCloud 的「密碼」同步：按下建立後系統只會跳出「前往設定」，不會出現 Face ID

// 由上往下比對：微信的 UA 含「Messenger」字樣、Messenger 的 UA 也帶 FBAN，順序不能換
const IN_APP_BROWSERS: [RegExp, string][] = [
  [/\bLine\//i, 'LINE'],
  [/Instagram/i, 'Instagram'],
  [/Barcelona/i, 'Threads'],
  [/MicroMessenger/i, '微信'],
  [/Messenger/i, 'Messenger'],
  [/FBAN|FBAV|FB_IAB/i, 'Facebook'],
  [/KAKAOTALK/i, 'KakaoTalk'],
]

/** 在哪個 App 的內建瀏覽器裡；一般的 Safari／Chrome 回傳 undefined */
export function inAppBrowser(userAgent: string): string | undefined {
  return IN_APP_BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1]
}

export const isAndroid = (userAgent: string) => /Android/i.test(userAgent)
