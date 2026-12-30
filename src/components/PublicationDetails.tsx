import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, FileText, Quote, X, Eye, Pencil, LayoutTemplate } from 'lucide-react'
import { copyText } from '../lib/copy'
import { citationText, detailGroups, groupText, publicationText, safeHttpUrl } from '../lib/publicationDetails'
import type { GithubSettings, Publication, PublicationKey } from '../types'
import { authorInfo, type Issue } from '../lib/insights'
import { impactFactorChipStyle } from '../lib/ifChip'
import { FieldEditor } from './FieldEditor'
import { PdfPreview } from './PdfPreview'
import { toast } from '../lib/toast'

const shortFields = new Set(['date', 'year', 'volume', 'issue', 'rank', 'authorTotal', 'firstAuthorRank',
  'coFirst', 'isFirstAuthor', 'isCorresponding', 'impactFactor', 'citations'])

interface Props {
  issues: Issue[]
  settings: GithubSettings
  onEdit: (pub: Publication) => void
  onUpdate: (pub: Publication) => void
  onTemplate: () => void
  publication: Publication
  index: number
  count: number
  onNavigate: (index: number) => void
  onClose: () => void
  onOpenPdf: (path: string) => void
  compact: boolean
}

export function PublicationDetails({
  issues, settings, onEdit, onUpdate, onTemplate, publication: pub, index, count, onNavigate, onClose, onOpenPdf, compact,
}: Props) {
  const { names, index: myIndex, me, roles } = authorInfo(pub)
  const [field, setField] = useState<{ key: PublicationKey; label: string } | null>(null)
  const [preview, setPreview] = useState(false)
  const [width, setWidth] = useState(() => {
    try { return Number(localStorage.getItem('publish-detail-width')) || 0 } catch { return 0 }
  })
  const resize = (n: number) => {
    const next = Math.round(Math.max(390, Math.min(n, 650, window.innerWidth * 0.48)))
    setWidth(next)
    try { localStorage.setItem('publish-detail-width', String(next)) } catch { /* Session only */ }
  }
  const citation = citationText(pub)
  const [copied, setCopied] = useState('')
  const closeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (compact) closeButton.current?.focus({ preventScroll: true })
  }, [compact])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(''), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  const copy = async (key: string, text: string) => {
    if (await copyText(text)) setCopied(pub.id + '/' + key)
    else toast('复制失败，请检查剪贴板权限')
  }

  const icon = (key: string) => copied === pub.id + '/' + key
    ? <Check className="copy-done" size={16} aria-label="已复制" />
    : <Copy size={15} aria-hidden />

  return (
    <>
      {compact && <div className="detail-backdrop" onClick={onClose} />}
      <aside id="publication-details" className="publication-details" aria-label="论文详情"
        role={compact ? 'dialog' : undefined} aria-modal={compact || undefined}
        style={!compact && width ? { width: 'min(' + width + 'px, 48vw)' } : undefined}>
        {!compact && <div className="detail-resize" role="separator" aria-orientation="vertical"
          aria-label="调整详情宽度" tabIndex={0} title="拖动调整宽度"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              resize(e.currentTarget.parentElement!.getBoundingClientRect().right - e.clientX)
            }
          }}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
            e.preventDefault()
            resize(e.currentTarget.parentElement!.offsetWidth + (e.key === 'ArrowLeft' ? 20 : -20))
          }} />}
        <header className="detail-bar">
          <h2>论文详情</h2>
          <button className="detail-icon" title="编辑论文" aria-label="编辑论文" onClick={() => onEdit(pub)}>
            <Pencil size={14} />
          </button>
          <button type="button" className="detail-icon" title="上一篇" aria-label="上一篇"
            disabled={index === 0} onClick={() => onNavigate(index - 1)}>
            <ChevronLeft size={17} />
          </button>
          <span className="detail-position" aria-live="polite">{index + 1} / {count}</span>
          <button type="button" className="detail-icon" title="下一篇" aria-label="下一篇"
            disabled={index + 1 === count} onClick={() => onNavigate(index + 1)}>
            <ChevronRight size={17} />
          </button>
          <button type="button" className="btn primary" aria-label="复制全部" onClick={() => copy('all', publicationText(pub))}>
            {icon('all')}{copied === pub.id + '/all' ? '已复制' : '复制全部'}
          </button>
          <button ref={closeButton} type="button" className="detail-icon" title="关闭详情 (Esc)"
            aria-label="关闭详情" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="detail-body" key={pub.id}>
          <div className="detail-intro">
            {pub.title ? (
              <button type="button" className="detail-copy detail-title" title="复制题目"
                aria-label="复制题目" onClick={() => copy('title', pub.title)}>
                <span>{pub.title}</span>{icon('title')}
              </button>
            ) : <strong>未命名论文</strong>}
            <div className="paper-source">
              {pub.journal && <button aria-label="复制期刊名称" title="复制刊物" onClick={() => copy('journal', pub.journal)}>{pub.journal}</button>}
              {pub.date && <button title="复制年月" onClick={() => copy('date', pub.date)}>{pub.date}</button>}
            </div>
            <div className="paper-tags">
              {roles.map((role) => <span key={role} className="chip chip-first">{role}</span>)}
              {pub.indexing && <span className="chip">{pub.indexing}</span>}
              {pub.cas && <span className="chip chip-cas">{pub.cas}</span>}
              {pub.impactFactor && <span className="chip chip-if" style={impactFactorChipStyle(pub.impactFactor)}>
                IF {pub.impactFactor}
              </span>}
            </div>
            {issues.length > 0 && <button className="audit-warning" title="编辑论文" onClick={() => onEdit(pub)}>
              {issues.map((issue) => issue.message).join(' · ')}
            </button>}
            <div className="detail-shortcuts">
              <button className="btn secondary" onClick={onTemplate}><LayoutTemplate size={14} />模板复制</button>
              <button type="button" className="btn" aria-label="复制引文" disabled={!citation} title={citation}
                onClick={() => copy('citation', citation)}>
                {copied === pub.id + '/citation' ? icon('citation') : <Quote size={14} />}复制引文
              </button>
              {pub.pdfFull && <button type="button" className="btn" onClick={() => onOpenPdf(pub.pdfFull)}>
                <FileText size={14} />全文
              </button>}
              {(pub.pdfFirst || pub.pdfFull) && <button type="button" className="btn" onClick={() => setPreview(true)}>
                <Eye size={14} />预览首页
              </button>}
            </div>
          </div>
          {detailGroups(pub).map(({ title, fields }) => (
            <section className="detail-group" key={title}>
              <h3>{title}
                <button className="detail-icon" title={'复制' + title} aria-label={'复制' + title}
                  onClick={() => copy(title, groupText({ title, fields }))}>{icon(title)}</button>
              </h3>
              {fields.map(({ key, label, value }) => {
                const href = key === 'online' || key === 'pubmed' ? safeHttpUrl(value) : null
                const authorList = key === 'authors' && names.length > 0
                const editable = key !== 'id' && key !== 'year' && key !== 'firstAuthorRank'
                return (
                  <div className={shortFields.has(key) ? 'detail-row short' : 'detail-row'} key={key}>
                    {authorList ? <div className="detail-copy detail-field author-list">
                      <span className="detail-label">全部作者</span>
                      <div>{names.map((name, i) => (
                        <button key={i} className={i === myIndex ? 'my-name' : ''}
                          title={i === myIndex ? '本人 · 复制姓名' : '复制姓名'}
                          aria-label={'复制作者 ' + name} onClick={() => copy('author-' + i, name)}>
                          {name}{copied === pub.id + '/author-' + i && <Check size={11} />}
                        </button>
                      ))}</div>
                      <button className="detail-icon" aria-label="复制全部作者" title="复制全部作者"
                        onClick={() => copy(key, value)}>{icon(key)}</button>
                    </div> : <button type="button" className="detail-copy detail-field" title={'复制' + label}
                      aria-label={'复制' + label} onClick={() => copy(key, value)}>
                      <span className="detail-label">{label}</span>
                      <span className={key === 'ris' ? 'detail-ris' : 'detail-value'}>
                        {(key === 'firstAuthor' || key === 'correspondingAuthor') && value === me
                          ? <mark className="my-name">{value}</mark> : value}
                      </span>
                      {icon(key)}
                    </button>}
                    {editable && <button className="detail-icon field-pen" title={'编辑' + label} aria-label={'编辑' + label}
                      onClick={() => typeof pub[key] === 'boolean' ? onEdit(pub) : setField({ key, label })}>
                      <Pencil size={13} />
                    </button>}
                    {href && <a className="detail-icon" href={href} target="_blank" rel="noreferrer"
                      aria-label={'打开' + label} title={'打开' + label}><ExternalLink size={15} /></a>}
                  </div>
                )
              })}
            </section>
          ))}
        </div>
        <span className="sr-only" role="status">{copied && '已复制'}</span>
      </aside>
      {field && <FieldEditor pub={pub} field={field} onSave={onUpdate} onClose={() => setField(null)} />}
      {preview && <PdfPreview pub={pub} settings={settings} onClose={() => setPreview(false)} />}
    </>
  )
}
