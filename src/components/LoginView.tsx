import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Check, ChevronDown, Copy, Fingerprint, LoaderCircle, TriangleAlert } from 'lucide-react'
import { inviteInfo } from '../lib/api'
import { isCancelled, useAuth } from '../lib/authStore'
import { inAppBrowser, isAndroid } from '../lib/passkeyHelp'
import { TwoFriends } from './illustrations'
import { gradient } from './ui'

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="pt-safe mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-8 pb-16 text-center">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex w-full flex-col items-center">
        <TwoFriends className="w-44" />
        <p className="mt-4 text-xs font-extrabold tracking-[0.25em] text-peach-ink">TRAVEL NOTES</p>
        <h1 className="mt-1 text-3xl font-black">旅行手帖</h1>
        {children}
      </motion.div>
    </div>
  )
}

function PasskeyButton({ busy, onClick, children }: { busy: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`mt-8 inline-flex w-full max-w-72 items-center justify-center gap-2 rounded-full py-3.5 font-black ${gradient} active:scale-[0.98] disabled:opacity-60`}
    >
      {busy ? <LoaderCircle className="size-5 animate-spin" /> : <Fingerprint className="size-5" />}
      {children}
    </button>
  )
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e))

const userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent
const browserName = isAndroid(userAgent) ? 'Chrome' : 'Safari'

/** 在 LINE、IG 裡打開的話先提醒換瀏覽器：那些內建瀏覽器建立不了 passkey */
function InAppNotice() {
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
function PasskeyHelp({ open, onToggle }: { open: boolean; onToggle: () => void }) {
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

export function LoginView() {
  const login = useAuth((s) => s.login)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    try {
      await login()
    } catch (e) {
      if (!isCancelled(e)) setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Shell>
      <p className="mt-2 text-sm text-mute">我們兩個人的旅行</p>
      <InAppNotice />
      <PasskeyButton busy={busy} onClick={() => void run()}>
        用 Face ID／指紋登入
      </PasskeyButton>
      {error && <p className="mt-3 max-w-72 rounded-2xl bg-peach/40 px-3 py-2 text-sm font-bold text-peach-ink">{error}</p>}
      <p className="mt-8 max-w-72 text-xs leading-relaxed text-mute">
        第一次在這支手機使用？請已經登入的旅伴到首頁右上角的「帳號」，產生邀請連結傳給你。
      </p>
    </Shell>
  )
}

export function JoinView({ code }: { code: string }) {
  const join = useAuth((s) => s.join)
  const [info, setInfo] = useState<{ name?: string; newDevice: boolean }>()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    inviteInfo(code).then(
      (i) => {
        setInfo(i)
        setName(i.name ?? '')
      },
      (e: unknown) => setError(errorMessage(e)),
    )
  }, [code])

  const needsName = info && !info.newDevice
  const run = async () => {
    if (needsName && !name.trim()) return setError('請輸入名字')
    setBusy(true)
    setError('')
    try {
      await join(code, needsName ? name.trim() : undefined)
      // 加入完成：回首頁，邀請碼不要留在網址上
      window.location.replace('#/')
    } catch (e) {
      // 系統視窗被關掉（包括只跳出「前往設定」的情況）：沒有錯誤訊息可看，直接打開說明
      if (isCancelled(e)) setShowHelp(true)
      else setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      {info ? (
        <>
          <p className="mt-4 text-lg font-black">{info.newDevice ? `${info.name}，把這台裝置加進來` : '歡迎加入'}</p>
          {needsName && (
            <label className="mt-4 block w-full max-w-72 text-left">
              <span className="text-xs font-extrabold text-mute">你的名字</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                autoComplete="nickname"
                placeholder="旅伴看到的名字"
                className="mt-1 w-full rounded-2xl border-2 border-butter bg-card px-4 py-2.5 text-center text-[16px] font-bold outline-none focus:border-sky"
              />
              <span className="mt-1 block text-[11px] text-mute">修改紀錄會顯示這個名字，之後可以在「帳號」裡改。</span>
            </label>
          )}
          <p className="mt-4 max-w-72 text-sm leading-relaxed text-mute">
            按下面的按鈕，用 Face ID 或指紋建立 passkey。之後打開旅行手帖，用同樣的方式就能登入，不用記密碼。
          </p>
          <InAppNotice />
          <PasskeyButton busy={busy || (!!needsName && !name.trim())} onClick={() => void run()}>
            建立 passkey
          </PasskeyButton>
          <PasskeyHelp open={showHelp} onToggle={() => setShowHelp((v) => !v)} />
        </>
      ) : (
        !error && <LoaderCircle className="mt-8 size-6 animate-spin text-mute" />
      )}
      {error && <p className="mt-6 max-w-72 rounded-2xl bg-peach/40 px-3 py-2 text-sm font-bold text-peach-ink">{error}</p>}
      <a href="#/" className="mt-8 text-xs font-bold text-mute underline">
        已經有帳號了，直接登入
      </a>
    </Shell>
  )
}

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <LoaderCircle className="size-6 animate-spin text-mute" aria-label="載入中" />
    </div>
  )
}
