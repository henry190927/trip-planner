import { useState } from 'react'
import { Check, ChevronDown, Copy, TriangleAlert } from 'lucide-react'
import { inAppBrowser, isAndroid } from '../lib/passkeyHelp'

// 建立 passkey 卡住時的提醒與說明：加入頁和「帳號」裡補建 passkey 都會用到

const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent
const browserName = isAndroid(userAgent) ? 'Chrome' : 'Safari'

/** 在 LINE、IG 裡打開的話先提醒換瀏覽器：那些內建瀏覽器建立不了 passkey */
export function InAppNotice() {
  const app = inAppBrowser(userAgent)
  const [copied, setCopied] = useState(false)
  if (!app) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      // 複製不了就讓使用者從選單開啟
    }
  }
  return (
    <div className="mt-6 w-full max-w-72 rounded-2xl bg-peach/40 p-3 text-left text-sm leading-relaxed">
      <p className="flex items-center gap-1.5 font-black text-peach-ink">
        <TriangleAlert className="size-4 shrink-0" />
        請改用 {browserName} 打開
      </p>
      <p className="mt-1">
        現在是在 {app} 裡打開的，{app} 內建的瀏覽器不能使用 passkey。按畫面角落的「⋯」選「用瀏覽器開啟」，或複製連結貼到 {browserName}。
      </p>
      <button type="button" onClick={() => void copy()} className="mt-2 inline-flex items-center gap-1 rounded-full bg-card px-3 py-1.5 text-xs font-bold">
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? '已複製' : '複製連結'}
      </button>
    </div>
  )
}

/** 按下建立之後只跳出「設定」、沒有 Face ID：通常是手機沒開密碼同步 */
export function PasskeyHelp({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const steps = isAndroid(userAgent)
    ? [
        '用 Chrome 打開這個連結。',
        '手機要先設定螢幕鎖定（密碼、指紋或臉部解鎖）。',
        '設定 → Google → 自動填入 → 打開「Google 密碼管理工具」。',
        '回到這頁，再按一次「建立 passkey」。',
      ]
    : [
        '用 Safari 打開這個連結。',
        '設定 → 最上面你的名字 → iCloud → 密碼（舊版叫「密碼與鑰匙圈」），打開「同步此 iPhone」。',
        '設定 → 一般 → 自動填寫與密碼，打開「自動填寫密碼與通行密鑰」，下面勾「密碼」（舊版 iOS 在 設定 → 密碼 → 密碼選項）。',
        '手機要先設定解鎖密碼。',
        '回到這頁，再按一次「建立 passkey」。跳出「儲存通行密鑰」時按「繼續」，用 Face ID 確認。',
      ]
  return (
    <div className="mt-4 w-full max-w-72 text-left">
      <button type="button" onClick={onToggle} className="mx-auto flex items-center gap-1 text-xs font-bold text-mute">
        按了只跳出「設定」、沒有出現 Face ID？
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ol className="mt-2 list-decimal space-y-1 rounded-2xl bg-cream py-3 pr-3 pl-8 text-xs leading-relaxed">
          {steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </div>
  )
}
