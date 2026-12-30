import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Check, ChevronLeft, ChevronRight, Copy, ExternalLink, FileText, Quote, X, Eye, Pencil, LayoutTemplate, Save, Trash2 } from 'lucide-react'
import { copyText } from '../lib/copy'
import { citationText, detailGroups, groupText, publicationText, safeHttpUrl } from '../lib/publicationDetails'
import type { GithubSettings, Publication, PublicationKey } from '../types'
import { authorInfo, type Issue } from '../lib/insights'
import { impactFactorChipStyle } from '../lib/ifChip'
import { buildPdfPaths } from '../lib/pdfName'
import { generateRis } from '../lib/ris'
import { PdfPreview } from './PdfPreview'
import { toast } from '../lib/toast'

const shortFields = new Set(['date', 'year', 'volume', 'issue', 'rank', 'authorTotal', 'firstAuthorRank',
  'coFirst', 'isFirstAuthor', 'isCorresponding', 'impactFactor', 'citations'])

export interface PanelActions {
  settings: GithubSettings
  onTemplate: (pub: Publication) => void
  index: number
  count: number
  onNavigate: (index: number) => void
  onClose: () => void
  onCancel: () => void
  onOpenPdf: (path: string) => void
  compact: boolean
  editMode: boolean
  isNew: boolean
}

interface Props extends PanelActions {
  issues: Issue[]
  publication: Publication
  dirty: boolean
  formRef: RefObject<HTMLFormElement | null>
  renderInput: (key: PublicationKey) => ReactNode
  onSwitch: (preview: boolean) => void
  onSubmit: () => void
  onRequestDelete: () => void
  onGenerate: (values: Partial<Publication>) => void
}

export function PublicationDetails({
  issues, settings, onTemplate, publication: pub, index, count, onNavigate, onClose, onOpenPdf, compact,
  isNew, editMode, dirty, formRef, renderInput, onSwitch, onSubmit, onRequestDelete, onGenerate, onCancel,
}: Props) {
  const { names, index: myIndex, me, roles } = authorInfo(pub)
  const [previewPdf, setPreviewPdf] = useState(false)
  const citation = citationText(pub)
  const [copied, setCopied] = useState('')
  const closeButton = useRef<HTMLButtonElement>(null)
  const anchor = useRef<{ row: HTMLElement; top: number } | null>(null)

  useEffect(() => {
    if (compact && !isNew) closeButton.current?.focus({ preventScroll: true })
  }, [compact, isNew])

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(''), 1600)
    return () => window.clearTimeout(timer)
  }, [copied])

  // Keep the same visible row in place when a long value wraps differently in its input.
  const rememberRow = () => {
    const body = formRef.current
    anchor.current = null
    if (!body?.scrollTop) return
    const top = body.getBoundingClientRect().top
    const row = Array.from(body.querySelectorAll<HTMLElement>('.detail-row, h3'))
      .find((element) => element.getBoundingClientRect().bottom > top)
    if (row && row.getBoundingClientRect().top - top < 42) {
      anchor.current = { row, top: row.getBoundingClientRect().top }
    }
  }
  useLayoutEffect(() => {
    if (anchor.current && formRef.current) {
      const { row, top } = anchor.current
      formRef.current.scrollTop += row.getBoundingClientRect().top - top
    }
    anchor.current = null
  }, [editMode, formRef])

  const switchMode = (preview: boolean) => {
    if (preview !== editMode) return
    rememberRow()
    setCopied('')
    onSwitch(preview)
  }
  const copy = async (key: string, text: string) => {
    if (await copyText(text)) setCopied(key)
    else toast('复制失败，请检查剪贴板权限')
  }
  const icon = (key: string) => copied === key
    ? <Check className="copy-done" size={15} aria-label="已复制" />
    : <Copy size={15} aria-hidden />

  return (
    <>
      <header className="detail-bar">
        <div className="mode-switch" role="group" aria-label="论文模式">
          <button type="button" aria-pressed={!editMode} onClick={() => switchMode(true)}>
            <Eye size={14} />预览
          </button>
          <button type="button" aria-pressed={editMode} onClick={() => switchMode(false)}
            title={dirty ? '有未保存的修改' : '编辑论文'} aria-describedby={dirty ? 'draft-status' : undefined}>
            <Pencil size={13} />编辑
            {dirty && <span className="draft-dot" aria-hidden />}
          </button>
        </div>
        <span className="sr-only" id="draft-status" role="status">{dirty && '有未保存的修改'}</span>
        {isNew || index < 0 ? <span className="detail-position">{isNew ? '新增论文' : '筛选外'}</span> : (
          <div className="detail-nav">
            <button type="button" className="detail-icon" title="上一篇" aria-label="上一篇"
              disabled={index === 0} onClick={() => onNavigate(index - 1)}>
              <ChevronLeft size={17} />
            </button>
            <span className="detail-position" aria-live="polite">{index + 1} / {count}</span>
            <button type="button" className="detail-icon" title="下一篇" aria-label="下一篇"
              disabled={index + 1 === count} onClick={() => onNavigate(index + 1)}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
        {editMode ? <button type="submit" form="publication-form" className="btn primary" disabled={!dirty}>
          <Save size={14} />{isNew ? '保存新增' : '保存修改'}
        </button> : <button type="button" className="btn primary" aria-label="复制全部"
          onClick={() => copy('all', publicationText(pub))}>
          {icon('all')}{copied === 'all' ? '已复制' : '复制全部'}
        </button>}
        <button ref={closeButton} type="button" className="detail-icon" title="关闭 (Esc)"
          aria-label="关闭详情" onClick={onClose}><X size={18} /></button>
      </header>
      <form id="publication-form" className="detail-body" ref={formRef} noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (editMode) { rememberRow(); onSubmit() }
        }}>
        <div className="detail-intro">
          {editMode ? renderInput('title') : (
            <button type="button" className="detail-copy detail-title" title="复制题目"
              disabled={!pub.title} aria-label="复制题目" onClick={() => copy('title', pub.title)}>
              <span>{pub.title || '未命名论文'}</span>{pub.title && icon('title')}
            </button>
          )}
          <div className="paper-tags">
            {roles.map((role) => <span key={role} className="chip chip-first">{role}</span>)}
            {pub.indexing && <span className="chip">{pub.indexing}</span>}
            {pub.cas && <span className="chip chip-cas">{pub.cas}</span>}
            {pub.impactFactor && <span className="chip chip-if" style={impactFactorChipStyle(pub.impactFactor)}>
              IF {pub.impactFactor}
            </span>}
          </div>
          {issues.length > 0 && <button type="button" className="audit-warning" disabled={editMode}
            title={editMode ? undefined : '编辑论文'} onClick={() => switchMode(false)}>
            {issues.map((issue) => issue.message).join(' · ')}
          </button>}
          {(!isNew || pub.title) && <div className="detail-shortcuts">
            <button type="button" className="btn secondary" onClick={() => onTemplate(pub)}>
              <LayoutTemplate size={14} />模板复制
            </button>
            <button type="button" className="btn" aria-label="复制引文" disabled={!citation} title={citation}
              onClick={() => copy('citation', citation)}>
              {copied === 'citation' ? icon('citation') : <Quote size={14} />}复制引文
            </button>
            {pub.pdfFull && <button type="button" className="btn" onClick={() => onOpenPdf(pub.pdfFull)}>
              <FileText size={14} />全文
            </button>}
            {(pub.pdfFirst || pub.pdfFull) && <button type="button" className="btn" onClick={() => setPreviewPdf(true)}>
              <Eye size={14} />预览首页
            </button>}
          </div>}
        </div>
        {detailGroups(pub, true).map((group) => (
          <section className="detail-group" key={group.title}>
            <h3>{group.title}
              {editMode && group.fields.some(({ key }) => key === 'pdfFull') ?
                <button type="button" className="btn tiny" onClick={() => onGenerate(buildPdfPaths(pub))}>
                  生成 PDF 文件名
                </button> : editMode && group.fields.some(({ key }) => key === 'ris') ?
                <button type="button" className="btn tiny" onClick={() => onGenerate({ ris: generateRis(pub) })}>
                  重新生成 RIS
                </button> : !editMode && groupText(group) &&
                <button type="button" className="detail-icon" title={'复制' + group.title} aria-label={'复制' + group.title}
                  onClick={() => copy(group.title, groupText(group))}>{icon(group.title)}</button>}
            </h3>
            {group.fields.map(({ key, label, value }) => {
              const href = key === 'online' || key === 'pubmed' ? safeHttpUrl(value) : null
              const editable = editMode && key !== 'year' && key !== 'id' && (key !== 'firstAuthorRank' || pub.isFirstAuthor)
              return (
                <div className={shortFields.has(key) ? 'detail-row short' : 'detail-row'} data-field={key} key={key}>
                  {editable && <label className="detail-field edit-field">
                    <span className="detail-label">{label}</span>
                    {renderInput(key)}
                  </label>}
                  {key === 'authors' && names.length > 0 ? <div className="detail-copy detail-field author-list" inert={editable}>
                    <span className="detail-label">{label}</span>
                    <div>{names.map((name, i) => (
                      <button type="button" key={i} className={i === myIndex ? 'my-name' : ''}
                        title={i === myIndex ? '本人 · 复制姓名' : '复制姓名'}
                        aria-label={'复制作者 ' + name} onClick={() => copy('author-' + i, name)}>
                        {name}{copied === 'author-' + i && <Check size={11} />}
                      </button>
                    ))}</div>
                    <button type="button" className="detail-icon" aria-label="复制全部作者" title="复制全部作者"
                      onClick={() => copy(key, value)}>{icon(key)}</button>
                  </div> : !editable && <button type="button" className="detail-copy detail-field" title={value ? '复制' + label : undefined}
                    disabled={!value.trim()} aria-label={'复制' + label} onClick={() => copy(key, value)}>
                    <span className="detail-label">{label}</span>
                    <span className={key === 'ris' ? 'detail-ris' : 'detail-value'}>
                      {(key === 'firstAuthor' || key === 'correspondingAuthor') && value === me && me
                        ? <mark className="my-name">{value}</mark> : value.trim() ? value : '—'}
                    </span>
                    {value.trim() && icon(key)}
                  </button>}
                  {!editMode && href && <a className="detail-icon" href={href} target="_blank" rel="noreferrer"
                    aria-label={'打开' + label} title={'打开' + label}><ExternalLink size={15} /></a>}
                </div>
              )
            })}
          </section>
        ))}
        {editMode && <footer className="edit-form-footer">
          {!isNew && <button type="button" className="editor-delete" onClick={onRequestDelete}>
            <Trash2 size={14} />删除论文
          </button>}
          <button type="button" className="btn" onClick={onCancel}>取消</button>
        </footer>}
      </form>
      <span className="sr-only" role="status">{copied && '已复制'}</span>
      {previewPdf && <PdfPreview pub={pub} settings={settings} onClose={() => setPreviewPdf(false)} />}
    </>
  )
}
