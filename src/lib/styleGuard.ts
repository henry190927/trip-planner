// 打開時樣式檔沒載入（畫面變成沒有樣式的純文字和超大插圖），就清掉 service worker 存的舊檔案，重新整理一次。
//
// 會發生的情況：換新版的那一刻，service worker 可能把「樣式檔找不到時伺服器回的首頁 HTML」當成樣式檔存起來，
// 之後每次打開都從這份壞掉的存檔讀，只重新整理沒有用，要把存檔清掉才會重新下載。
const KEY = 'reloaded-for-missing-styles'

/** index.css 有定義 --paper；讀不到就代表樣式檔沒載入 */
export const stylesLoaded = () => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() !== ''

export async function reloadIfUnstyled() {
  if (stylesLoaded()) {
    sessionStorage.removeItem(KEY)
    return
  }
  // 只處理一次：連不上網或伺服器真的壞掉時，不要一直重新整理
  if (sessionStorage.getItem(KEY)) return
  sessionStorage.setItem(KEY, '1')
  try {
    const registrations = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(registrations.map((r) => r.unregister()))
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  } catch {
    // 清不掉也照樣重新整理
  }
  window.location.reload()
}
