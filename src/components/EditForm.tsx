import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import { ChevronDown, Trash2, X } from 'lucide-react'
import type { Publication, PublicationKey } from '../types'
import { buildPdfPaths } from '../lib/pdfName'
import { generateRis } from '../lib/ris'
import { auditRecords } from '../lib/insights'
import { applyPublicationEdit, updateAuthors, updateAuthorship } from '../lib/publication'
import { PanelDialog } from './PanelDialog'

export interface EditFormHandle {
  requestLeave: (action: () => void) => void
}

interface Props {
  ref: Ref<EditFormHandle>
  publications: Publication[]
  initial: Publication
  isNew: boolean
  onClose: () => void
  onCancel: () => void
  onSave: (pub: Publication) => void
  onDelete: () => void
}

export function EditForm({ ref, publications, initial, isNew, onClose, onCancel, onSave, onDelete }: Props) {
  const [form, setForm] = useState(initial)
  const [pending, setPending] = useState<{ action: () => void } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const changed = (key: PublicationKey) => form[key] !== initial[key]
  const dirty = (Object.keys(initial) as PublicationKey[]).some(changed)
  const { id, title, pubmed, online } = form
  const duplicates = useMemo(() => {
    const others = publications.filter((p) => p.id !== id)
    return auditRecords([...others, { ...initial, title, pubmed, online }], 'unavailable')
      .get(id)?.filter((item) => item.kind === 'duplicate')
  }, [publications, id, initial, title, pubmed, online])

  const requestLeave = (action: () => void) => {
    if (dirty) setPending({ action })
    else action()
  }
  useImperativeHandle(ref, () => ({ requestLeave }))

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = (next?: () => void) => {
    const element = formRef.current
    if (!element || !dirty) return
    const titleInput = element.elements.namedItem('title') as HTMLTextAreaElement
    titleInput.setCustomValidity(title.trim() ? '' : '请填写论文题目')
    if (!element.checkValidity()) {
      setPending(null)
      requestAnimationFrame(() => element.reportValidity())
      return
    }
    onSave(applyPublicationEdit(initial, { ...form, title: title.trim() }))
    next?.()
  }

  const field = (key: PublicationKey) => ({
    name: key,
    value: String(form[key] ?? ''),
    'data-changed': changed(key) || undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const value = event.target.value
      event.target.setCustomValidity('')
      if (key === 'authors') return setForm(updateAuthors(form, value))
      if (key === 'date') return setForm({ ...form, date: value, year: value.match(/\d{4}/)?.[0] ?? '' })
      if (key === 'rank' || key === 'authorTotal') return setForm({ ...form, [key]: value ? Number(value) : null })
      setForm({ ...form, [key]: value })
    },
  })
  const monthInput = !initial.date || /^\d{4}-(0[1-9]|1[0-2])$/.test(initial.date)

  return (
    <>
      <header className="detail-bar editor-bar">
        <h2>{isNew ? '新增论文' : '编辑论文'}</h2>
        {dirty && <span className="unsaved-note">未保存</span>}
        <button type="button" className="detail-icon" aria-label="关闭表单" title="关闭表单" onClick={onClose}>
          <X size={18} />
        </button>
      </header>
      <form className="edit-form" ref={formRef} noValidate
        onSubmit={(e) => { e.preventDefault(); save() }}>
        <div className="edit-form-body">
          {duplicates && duplicates.length > 0 && <p className="audit-warning" role="status">
            疑似重复 · {duplicates.map((issue) => issue.message).join('，')}
          </p>}
          <section className="editor-grid">
            <h3>基本信息</h3>
            <label className="full">论文题目
              <textarea {...field('title')} required autoFocus rows={2} placeholder="填写论文题目" />
            </label>
            <label>刊物名称<input {...field('journal')} placeholder="期刊或杂志" /></label>
            <label>发表年月<input {...field('date')} type={monthInput ? 'month' : 'text'} placeholder="YYYY-MM" /></label>
            <label className="quarter">卷<input {...field('volume')} /></label>
            <label className="quarter">期<input {...field('issue')} /></label>
            <label>页码<input {...field('pages')} placeholder="如 123–135" /></label>
          </section>
          <section className="editor-grid">
            <h3>作者信息</h3>
            <label className="full">全部作者
              <textarea {...field('authors')} rows={2} placeholder="用逗号或分号分隔作者" />
            </label>
            <label>第一作者<input {...field('firstAuthor')} /></label>
            <label>通讯作者<input {...field('correspondingAuthor')} /></label>
            <label>本人排名<input {...field('rank')} type="number" min="1" inputMode="numeric" /></label>
            <label>作者总数<input {...field('authorTotal')} type="number" min="1" inputMode="numeric" /></label>
            <div className="author-roles full" role="group" aria-label="本人身份">
              <label><input type="checkbox" checked={form.isFirstAuthor}
                onChange={(e) => setForm(updateAuthorship(form, 'isFirstAuthor', e.target.checked))} />第一作者</label>
              <label><input type="checkbox" checked={form.coFirst}
                onChange={(e) => setForm(updateAuthorship(form, 'coFirst', e.target.checked))} />共同一作</label>
              <label><input type="checkbox" checked={form.isCorresponding}
                onChange={(e) => setForm({ ...form, isCorresponding: e.target.checked })} />通讯作者</label>
            </div>
            {form.isFirstAuthor && <label className="full">一作排名
              <input {...field('firstAuthorRank')} placeholder="如 1/2" />
            </label>}
          </section>
          <section className="editor-grid">
            <h3>收录与影响</h3>
            <label>收录情况<input {...field('indexing')} placeholder="如 SCI 收录" /></label>
            <label>中科院分区<input {...field('cas')} list="cas-options" placeholder="输入或选择" /></label>
            <datalist id="cas-options">
              {[...new Set([...publications.map((p) => p.cas).filter(Boolean), '1区', '2区', '3区', '4区'])]
                .map((value) => <option key={value} value={value} />)}
            </datalist>
            <label>当年影响因子<input {...field('impactFactor')} inputMode="decimal" /></label>
            <label>引用次数<input {...field('citations')} inputMode="numeric" /></label>
          </section>
          <details className="editor-extra">
            <summary><ChevronDown size={15} />链接与附件</summary>
            <div className="editor-grid">
              <label className="full">PubMed<input {...field('pubmed')} /></label>
              <label className="full">在线链接<input {...field('online')} placeholder="https://doi.org/…" /></label>
              <label className="full">全文 PDF 路径<input {...field('pdfFull')} /></label>
              <label className="full">首页 PDF 路径<input {...field('pdfFirst')} /></label>
              <button type="button" className="btn" onClick={() => setForm({ ...form, ...buildPdfPaths(form) })}>
                生成 PDF 文件名
              </button>
            </div>
          </details>
          <details className="editor-extra">
            <summary><ChevronDown size={15} />本人贡献</summary>
            <textarea {...field('myContribution')} aria-label="本人贡献" rows={4} />
          </details>
          <details className="editor-extra">
            <summary><ChevronDown size={15} />RIS 文献记录</summary>
            <div className="editor-grid">
              <textarea {...field('ris')} className="full" aria-label="RIS 文献记录" rows={8} />
              <button type="button" className="btn" onClick={() => setForm({ ...form, ris: generateRis(form) })}>
                重新生成 RIS
              </button>
            </div>
          </details>
        </div>
        <footer className="edit-form-footer">
          {!isNew && <button type="button" className="editor-delete" onClick={() => setDeleting(true)}>
            <Trash2 size={14} />删除论文
          </button>}
          <button type="button" className="btn" onClick={() => requestLeave(onCancel)}>取消</button>
          <button type="submit" className="btn primary" disabled={!dirty}>{isNew ? '保存新增' : '保存修改'}</button>
        </footer>
      </form>
      {pending && <PanelDialog title="有未保存的修改" onClose={() => setPending(null)}>
        <p>离开前要保存到当前列表吗？</p>
        <footer className="dialog-foot">
          <button className="btn ghost" onClick={() => setPending(null)}>继续编辑</button>
          <button className="btn danger" onClick={pending.action}>放弃修改</button>
          <button className="btn primary" onClick={() => save(pending.action)}>保存并继续</button>
        </footer>
      </PanelDialog>}
      {deleting && <PanelDialog title="确认删除这篇论文？" onClose={() => setDeleting(false)}>
        <p className="confirm-detail">{initial.title || '未命名论文'}</p>
        <p>删除会放弃本次编辑。保存到 GitHub 后，仓库中的这条记录也将删除。</p>
        <footer className="dialog-foot">
          <button className="btn" onClick={() => setDeleting(false)}>取消</button>
          <button className="btn danger-solid" onClick={onDelete}>确认删除</button>
        </footer>
      </PanelDialog>}
    </>
  )
}
