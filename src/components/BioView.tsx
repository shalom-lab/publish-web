import type { ComponentProps } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { copyText } from '../lib/copy'
import { toast } from '../lib/toast'

function lengthLabel(text: string): string {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
  if (han > 0) return `${han} 字`
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return `${words} words`
}

function fenceText(children: ComponentProps<'code'>['children']): string {
  return String(children ?? '').replace(/\n$/, '')
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="8" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

function BioFence({ text }: { text: string }) {
  const label = lengthLabel(text)
  const copy = async () => {
    const ok = await copyText(text)
    toast(ok ? `已复制（${label}）` : '复制失败')
  }
  return (
    <div className="bio-fence">
      <button type="button" className="btn ghost tiny bio-copy" onClick={() => void copy()} aria-label="复制">
        <CopyIcon />
      </button>
      <pre>
        <code>{text}</code>
      </pre>
      <span className="bio-count">{label}</span>
    </div>
  )
}

function MarkdownCode({ className, children }: ComponentProps<'code'>) {
  const text = fenceText(children)
  const block = Boolean(className) || text.includes('\n')
  if (!block) return <code className="bio-inline">{text}</code>
  return <BioFence text={text} />
}

interface Props {
  markdown: string
  loading: boolean
  error: string
  onReload: () => void
}

export function BioView({ markdown, loading, error, onReload }: Props) {
  return (
    <section className="bio-page">
      <div className="toolbar-extra">
        <button type="button" className="btn ghost" onClick={onReload}>
          重新加载
        </button>
      </div>
      {loading ? <p className="loading">正在加载简介…</p> : null}
      {!loading && error ? <p className="loading">{error}</p> : null}
      {!loading && !error && markdown ? (
        <article className="bio-doc">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              pre({ children }) {
                return <>{children}</>
              },
              code: MarkdownCode,
            }}
          >
            {markdown}
          </ReactMarkdown>
        </article>
      ) : null}
    </section>
  )
}
