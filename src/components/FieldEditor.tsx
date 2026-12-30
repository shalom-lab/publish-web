import { useState } from 'react'
import { applyPublicationEdit } from '../lib/publication'
import type { Publication, PublicationKey } from '../types'
import { PanelDialog } from './PanelDialog'

export function FieldEditor({ pub, field, onClose, onSave }: {
  pub: Publication
  field: { key: PublicationKey; label: string }
  onClose: () => void
  onSave: (pub: Publication) => void
}) {
  const { key, label } = field
  const initial = String(pub[key] ?? '')
  const [value, setValue] = useState(initial)
  const numeric = key === 'rank' || key === 'authorTotal'
  const multiline = ['title', 'authors', 'myContribution', 'ris'].includes(key)
  const input = {
    'aria-label': label,
    autoFocus: true,
    required: key === 'title',
    value,
    onChange: (event: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => setValue(event.target.value),
  }
  return (
    <PanelDialog title={'编辑' + label} onClose={onClose}>
      <form className="field-editor" onSubmit={(event) => {
        event.preventDefault()
        const next = numeric ? (value ? Number(value) : null) : value.trim()
        onSave(applyPublicationEdit(pub, { ...pub, [key]: next }))
        onClose()
      }}>
        {multiline ? <textarea {...input} rows={key === 'ris' ? 10 : 4} />
          : <input {...input} type={numeric ? 'number' : 'text'} min={numeric ? 1 : undefined} />}
        <footer className="dialog-foot">
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn primary" disabled={value === initial || key === 'title' && !value.trim()}>保存</button>
        </footer>
      </form>
    </PanelDialog>
  )
}
