import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import type { Publication, PublicationKey } from '../types'
import { auditRecords, type Inventory, type Issue } from '../lib/insights'
import { applyPublicationEdit, updateAuthors, updateAuthorship } from '../lib/publication'
import { PanelDialog } from './PanelDialog'
import { PublicationDetails, type PanelActions } from './PublicationDetails'

export interface EditFormHandle {
  requestLeave: (action: () => void) => void
}

interface Props extends PanelActions {
  ref: Ref<EditFormHandle>
  publications: Publication[]
  initial: Publication
  inventory: Inventory
  issues: Issue[]
  onMode: (preview: boolean, keepDraft: boolean) => void
  onSave: (pub: Publication) => void
  onDelete: () => void
}

const placeholders: Partial<Record<PublicationKey, string>> = {
  title: '填写论文题目', journal: '期刊或杂志', date: 'YYYY-MM', pages: '如 123–135',
  authors: '用逗号或分号分隔作者', firstAuthorRank: '如 1/2', indexing: '如 SCI 收录',
  cas: '输入或选择', online: 'https://doi.org/…',
}

export function EditForm({ ref, publications, initial, inventory, issues, onMode, onSave, onDelete, ...panel }: Props) {
  const { isNew, editMode } = panel
  const [draft, setDraft] = useState<Publication | null>(null)
  const [pending, setPending] = useState<{ action: () => void } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const form = draft ?? initial
  const changed = (key: PublicationKey) => form[key] !== initial[key]
  const dirty = (Object.keys(initial) as PublicationKey[]).some(changed)
  // Preview the same derived values as save, while keeping the raw form intact.
  const result = useMemo(() => dirty ? applyPublicationEdit(initial, { ...form, title: form.title.trim() }) : initial,
    [dirty, form, initial])
  const zones = useMemo(() => [...new Set([...publications.map((p) => p.cas).filter(Boolean), '1区', '2区', '3区', '4区'])],
    [publications])
  // Only title and identifiers can affect matches with other records.
  const { title, pubmed, online } = result
  const duplicates = useMemo(() => {
    if (title === initial.title && pubmed === initial.pubmed && online === initial.online) {
      return issues.filter((issue) => issue.kind === 'duplicate')
    }
    const others = publications.filter((p) => p.id !== initial.id)
    return auditRecords([...others, { ...initial, title, pubmed, online }], 'unavailable')
      .get(initial.id)?.filter((issue) => issue.kind === 'duplicate') ?? []
  }, [initial, issues, title, pubmed, online, publications])
  const draftIssues = useMemo(() => {
    if (isNew) return duplicates
    if (!dirty) return issues
    return [...(auditRecords([result], inventory).get(result.id) ?? []), ...duplicates]
  }, [dirty, isNew, result, inventory, issues, duplicates])

  useImperativeHandle(ref, () => ({
    requestLeave(action) {
      if (dirty) setPending({ action })
      else {
        setDraft(null)
        action()
      }
    },
  }), [dirty])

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
    if (!dirty) return
    // A leave dialog can also be opened from preview. Mount inputs before native validation.
    if (pending) flushSync(() => { setPending(null); onMode(false, true) })
    const element = formRef.current
    if (!element) return
    const titleInput = element.elements.namedItem('title') as HTMLTextAreaElement
    titleInput.setCustomValidity(result.title ? '' : '请填写论文题目')
    if (!element.reportValidity()) return
    setDraft(null)
    onSave(result)
    next?.()
  }

  const renderInput = (key: PublicationKey) => {
    if (key === 'isFirstAuthor' || key === 'coFirst' || key === 'isCorresponding') {
      return <span className="role-input">
        <input type="checkbox" name={key} checked={form[key]}
          onChange={(e) => setDraft(key === 'isCorresponding'
            ? { ...form, isCorresponding: e.target.checked } : updateAuthorship(form, key, e.target.checked))} />
        {form[key] ? '是' : '否'}
      </span>
    }
    const props = {
      name: key,
      value: String(form[key] ?? ''),
      placeholder: placeholders[key],
      'data-changed': changed(key) || undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const value = event.target.value
        event.target.setCustomValidity('')
        if (key === 'authors') return setDraft(updateAuthors(form, value))
        if (key === 'date') return setDraft({ ...form, date: value, year: value.match(/\d{4}/)?.[0] ?? '' })
        if (key === 'rank' || key === 'authorTotal') return setDraft({ ...form, [key]: value ? Number(value) : null })
        setDraft({ ...form, [key]: value })
      },
    }
    switch (key) {
      case 'title': return <textarea {...props} required aria-label="论文题目" autoFocus={isNew && !draft} rows={2} />
      case 'authors': case 'myContribution': case 'ris':
        return <textarea {...props} rows={key === 'ris' ? 8 : 2} />
      case 'rank': case 'authorTotal': return <input {...props} type="number" min="1" inputMode="numeric" />
      case 'date': return <input {...props} type={!initial.date || /^\d{4}-(0[1-9]|1[0-2])$/.test(initial.date) ? 'month' : 'text'} />
      case 'cas': return <input {...props} list="cas-options" />
      case 'impactFactor': return <input {...props} inputMode="decimal" />
      case 'citations': return <input {...props} inputMode="numeric" />
      default: return <input {...props} />
    }
  }

  return (
    <>
      <PublicationDetails {...panel}
        publication={result}
        issues={draftIssues}
        dirty={dirty}
        formRef={formRef}
        onSwitch={(preview) => onMode(preview, dirty || isNew)}
        onSubmit={() => save()}
        onRequestDelete={() => setDeleting(true)}
        onGenerate={(values) => setDraft({ ...form, ...values })}
        renderInput={renderInput}
      />
      {editMode && <datalist id="cas-options">
        {zones.map((value) => <option key={value} value={value} />)}
      </datalist>}
      {pending && <PanelDialog title="有未保存的修改" onClose={() => setPending(null)}>
        <p>离开前要保存到当前列表吗？</p>
        <footer className="dialog-foot">
          <button className="btn ghost" onClick={() => { setPending(null); onMode(false, true) }}>继续编辑</button>
          <button className="btn danger" onClick={() => {
            setPending(null)
            setDraft(null)
            pending.action()
          }}>放弃修改</button>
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
