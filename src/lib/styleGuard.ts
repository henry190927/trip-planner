// 換新版的那一刻，畫面可能還是舊版的網頁，而伺服器上只剩新版的樣式檔：
// 舊的樣式檔拿不到，畫面就變成沒有樣式的純文字和超大插圖。偵測到就重新整理一次，換成新版。
const KEY = 'reloaded-for-missing-styles'

/** index.css 有定義 --paper；讀不到就代表樣式檔沒載入 */
export const stylesLoaded = () => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() !== ''

export function reloadIfUnstyled() {
  if (stylesLoaded()) {
    sessionStorage.removeItem(KEY)
    return
  }
  // 只重新整理一次：連不上網或伺服器真的壞掉時，不要一直重新整理
  if (sessionStorage.getItem(KEY)) return
  sessionStorage.setItem(KEY, '1')
  window.location.reload()
}
