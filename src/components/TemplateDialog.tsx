import { useRef, useState } from 'react'
import { Copy, Pencil, Plus, Trash2 } from 'lucide-react'
import { copyFormatted, formatRecord, loadTemplates, placeholders, presets, type Template } from '../lib/templates'
import { toast } from '../lib/toast'
import type { Publication } from '../types'
import { PanelDialog } from './PanelDialog'

export function TemplateDialog({ records, onClose }: { records: Publication[]; onClose: () => void }) {
  const [saved, setSaved] = useState(loadTemplates)
  const templates = [...presets, ...saved]
  const [index, setIndex] = useState(() => {
    try {
      const last = localStorage.getItem('publish-last-template')
      return Math.max(0, templates.findIndex((item) => item.name === last))
    } catch { return 0 }
  })
  const [draft, setDraft] = useState<Template | null>(null)
  const [editing, setEditing] = useState(-1)
  const [remove, setRemove] = useState(false)
  const [message, setMessage] = useState('')
  const [bold, setBold] = useState(true)
  const [annotate, setAnnotate] = useState(false)
  const editor = useRef<HTMLTextAreaElement>(null)
  const selected = templates[index]
  const current = draft ?? selected
  const lines = records.map((pub) => formatRecord(pub, current, { bold, annotate }))
  const unknown = [...current.body.matchAll(/\{([^{}\n]+)\}/g)].find(([, key]) => !placeholders.includes(key))
  const invalid = unknown ? '未识别字段：' + unknown[1] : !current.body.trim() ? '请填写模板内容' : ''
  const blank = lines.filter((parts) => !parts.some((part) => part.text.trim())).length
  const persist = (next: Template[], nextIndex: number) => {
    try {
      localStorage.setItem('publish-templates', JSON.stringify(next))
      setSaved(next)
      setIndex(nextIndex)
      setDraft(null)
      setRemove(false)
      setMessage('')
    } catch {
      setMessage('浏览器无法保存模板，请检查存储设置')
    }
  }
  const save = () => {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) return setMessage('请填写模板名称')
    if (templates.some((t, i) => t.name === name && i !== editing)) return setMessage('模板名称已存在')
    const next = [...saved]
    const target = editing < 0 ? saved.length : editing - presets.length
    next[target] = { ...draft, name }
    persist(next, target + presets.length)
  }
  const copy = async () => {
    const result = await copyFormatted(lines.filter((parts) => parts.some((part) => part.text.trim())))
    if (result === 'failed') return setMessage('复制失败，请检查剪贴板权限')
    if (!draft) {
      try { localStorage.setItem('publish-last-template', selected.name) } catch { /* Session only */ }
    }
    toast('已复制 ' + (records.length - blank) + ' 篇' + (result === 'plain' ? '（纯文本）' : ''))
    onClose()
  }
  return (
    <PanelDialog title={'模板复制 · ' + records.length + ' 篇'} onClose={onClose} className="template-dialog">
      {draft ? <div className="template-form">
        <input aria-label="模板名称" placeholder="模板名称" value={draft.name} maxLength={40}
          onChange={(e) => { setMessage(''); setDraft({ ...draft, name: e.target.value }) }} />
        <textarea ref={editor} rows={3} aria-label="模板内容" value={draft.body}
          onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
        <div className="template-insert">
          <select aria-label="插入字段" value="" onChange={(e) => {
            const input = editor.current!
            input.setRangeText('{' + e.target.value + '}', input.selectionStart, input.selectionEnd, 'end')
            setDraft({ ...draft, body: input.value })
            input.focus()
          }}>
            <option value="" disabled>＋ 插入字段</option>
            {placeholders.map((key) => <option key={key}>{key}</option>)}
          </select>
          <span>可自由调整顺序、文字和换行</span>
        </div>
      </div> : <div className="template-tools">
        <select aria-label="复制模板" value={index} onChange={(e) => {
          setIndex(Number(e.target.value)); setRemove(false); setMessage('')
        }}>
          {templates.map((t, i) => <option key={t.name} value={i}>{t.name}</option>)}
        </select>
        <button className="btn" onClick={() => {
          setEditing(-1); setDraft({ name: '', body: selected.body }); setRemove(false); setMessage('')
        }}><Plus size={14} />自定义</button>
        {index >= presets.length && <>
          <button className="detail-icon" aria-label="编辑模板" title="编辑模板"
            onClick={() => { setEditing(index); setDraft(selected); setRemove(false) }}><Pencil size={15} /></button>
          <button className="detail-icon" aria-label="删除模板" title="删除模板"
            onClick={() => setRemove(true)}><Trash2 size={15} /></button>
        </>}
      </div>}
      {remove && <div className="template-remove">
        删除本机模板「{selected.name}」？
        <button className="btn" onClick={() => setRemove(false)}>取消</button>
        <button className="btn danger" onClick={() => persist(saved.filter((_, i) => i + presets.length !== index), 0)}>
          确认删除
        </button>
      </div>}
      <div className="template-options">
        <label><input type="checkbox" checked={bold} onChange={(e) => setBold(e.target.checked)} />加粗本人</label>
        <label><input type="checkbox" checked={annotate} onChange={(e) => setAnnotate(e.target.checked)} />标注本人身份</label>
      </div>
      <div className="template-preview" aria-label="复制预览">
        {lines.map((line, i) => <p key={records[i].id}>{line.map((part, j) =>
          part.bold ? <strong key={j}>{part.text}</strong> : part.sup ? <sup key={j}>{part.text}</sup> : part.text)}</p>)}
      </div>
      <footer className="dialog-foot">
        <span className="hint warn" role="status">{invalid || message || (blank ? blank + ' 篇内容为空，将跳过' : '')}</span>
        {draft && <>
          <button className="btn" onClick={() => { setDraft(null); setMessage('') }}>取消</button>
          <button className="btn secondary" disabled={Boolean(invalid)} onClick={save}>保存模板</button>
        </>}
        <button className="btn primary" disabled={Boolean(invalid || remove) || blank === records.length} onClick={copy}>
          <Copy size={14} />{draft ? '仅复制' : '复制'}
        </button>
      </footer>
    </PanelDialog>
  )
}
