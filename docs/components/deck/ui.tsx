'use client'

import { Check, Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'

// Small building blocks shared by the home page and the playground.

const KEYWORDS = new Set([
  'import', 'from', 'export', 'function', 'const', 'let', 'return', 'type', 'interface', 'as', 'new', 'if', 'else',
  'true', 'false', 'null', 'undefined', 'Infinity',
])

/** A tiny TSX highlighter: enough for the generated snippets, no runtime dependency. */
export function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = []
  const re =
    /(\/\/[^\n]*)|('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|(<\/?)([A-Za-z][\w.]*)|([A-Za-z_$][\w$]*)(?==)|([A-Za-z_$][\w$]*)/g
  let last = 0
  let m: RegExpExecArray | null
  let k = 0
  while ((m = re.exec(code)) !== null) {
    if (m.index > last) out.push(code.slice(last, m.index))
    if (m[1]) out.push(<span key={k++} className="tok-comment">{m[1]}</span>)
    else if (m[2]) out.push(<span key={k++} className="tok-string">{m[2]}</span>)
    else if (m[3]) out.push(<span key={k++} className="tok-number">{m[3]}</span>)
    else if (m[4]) {
      out.push(<span key={k++} className="tok-punct">{m[4]}</span>)
      out.push(<span key={k++} className="tok-tag">{m[5]}</span>)
    } else if (m[6]) out.push(<span key={k++} className="tok-attr">{m[6]}</span>)
    else if (m[7]) {
      const w = m[7]
      if (KEYWORDS.has(w)) out.push(<span key={k++} className="tok-keyword">{w}</span>)
      else if (/^[A-Z]/.test(w)) out.push(<span key={k++} className="tok-type">{w}</span>)
      else out.push(w)
    }
    last = re.lastIndex
  }
  if (last < code.length) out.push(code.slice(last))
  return out
}

export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1400)
        })
      }}
      className={`inline-flex items-center gap-1.5 rounded-md border bg-fd-background/80 px-2 py-1 text-xs font-medium text-fd-muted-foreground backdrop-blur transition hover:text-fd-foreground ${className ?? ''}`}
      aria-label={done ? 'Copied' : label}
    >
      {done ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
      {done ? 'Copied' : label}
    </button>
  )
}

export function Code({ code, className }: { code: string; className?: string }) {
  return (
    <div className={`group relative ${className ?? ''}`}>
      <pre className="code-surface overflow-auto rounded-xl border p-4 text-[12.5px] leading-[1.65]">
        <code>{highlight(code)}</code>
      </pre>
      <CopyButton text={code} className="absolute right-2.5 top-2.5" />
    </div>
  )
}

export function InstallCommand({ className }: { className?: string }) {
  const cmd = 'bun add nitro-ui-card-swipe'
  return (
    <div className={`flex items-center gap-3 rounded-xl border bg-fd-card py-2 pl-4 pr-2 font-mono text-sm ${className ?? ''}`}>
      <span className="select-none text-fd-primary">$</span>
      <span className="min-w-0 flex-1 truncate">{cmd}</span>
      <CopyButton text={cmd} />
    </div>
  )
}

/** A phone outline around the deck. Not a specific device. */
export function Phone({ children, className, title = 'Discover' }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <div className={`relative rounded-[46px] bg-[#16110e] p-[9px] shadow-[0_40px_80px_-30px_rgba(40,20,10,0.55),0_0_0_1px_rgba(255,255,255,0.06)_inset] ${className ?? ''}`}>
      <div className="relative flex size-full flex-col overflow-hidden rounded-[38px] bg-[#f6f3ee] dark:bg-[#211913]">
        <div className="flex h-11 shrink-0 items-center justify-between px-7 pt-1 text-[12px] font-semibold text-[#2b2118] dark:text-[#f3f0e8]">
          <span>9:41</span>
          <span className="absolute left-1/2 top-2.5 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-[#16110e]" />
          <span className="flex items-center gap-1">
            <span className="h-2 w-3.5 rounded-[2px] border border-current opacity-80" />
          </span>
        </div>
        <div className="px-5 pb-1 pt-1 text-[17px] font-semibold tracking-tight text-[#2b2118] dark:text-[#f3f0e8]">{title}</div>
        {children}
      </div>
    </div>
  )
}

export function RoundButton({
  children,
  onClick,
  tone = 'neutral',
  size = 'md',
  label,
  disabled,
}: {
  children: ReactNode
  onClick: () => void
  tone?: 'neutral' | 'red' | 'green' | 'blue' | 'violet'
  size?: 'sm' | 'md'
  label: string
  disabled?: boolean
}) {
  const tones = {
    neutral: 'text-[#8a7766]',
    red: 'text-[#ff4d6d]',
    green: 'text-[#22b866]',
    blue: 'text-[#3ba3ff]',
    violet: 'text-[#7048e8]',
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid place-items-center rounded-full bg-white shadow-[0_6px_16px_-6px_rgba(60,40,20,0.35)] transition active:scale-90 disabled:opacity-35 dark:bg-[#2e231b] ${tones[tone]} ${size === 'sm' ? 'size-10' : 'size-[52px]'}`}
    >
      {children}
    </button>
  )
}
