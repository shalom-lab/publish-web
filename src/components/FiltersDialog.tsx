import { useState } from 'react'
import { checks, roles, matchesFilters, type Filters, type Inventory, type Issue } from '../lib/insights'
import type { Publication } from '../types'
import { PanelDialog } from './PanelDialog'

interface Props {
  initial: Filters
  records: Publication[]
  issues: Map<string, Issue[]>
  inventory: Inventory
  onApply: (filters: Filters) => void
  onClose: () => void
}

export function FiltersDialog({ initial, records, issues, inventory, onApply, onClose }: Props) {
  const [draft, setDraft] = useState(initial)
  const years = [...new Set([initial.from, initial.to, ...records.map((p) => p.year)].filter(Boolean))].sort().reverse()
  const journals = [...new Set([initial.journal, ...records.map((p) => p.journal?.trim())].filter(Boolean))].sort()
  const field = (key: keyof Filters) => ({
    value: draft[key] ?? '',
    onChange: (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) =>
      setDraft({ ...draft, [key]: e.target.value }),
  })
  const invalid = draft.from && draft.to && draft.from > draft.to ? '起始年份不能晚于结束年份'
    : draft.min && draft.max && Number(draft.min) > Number(draft.max) ? '影响因子下限不能大于上限' : ''
  const count = (f: Filters) => records.filter((pub) => matchesFilters(pub, f, issues.get(pub.id) ?? [])).length

  return (
    <PanelDialog title="组合筛选" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (!invalid) onApply(draft) }}>
        <div className="filter-fields">
          <fieldset><legend>发表年份</legend>
            <select aria-label="起始年份" {...field('from')}><option value="">不限</option>
              {years.map((y) => <option key={y}>{y}</option>)}</select>
            至
            <select aria-label="结束年份" {...field('to')}><option value="">不限</option>
              {years.map((y) => <option key={y}>{y}</option>)}</select>
          </fieldset>
          {draft.band ? <fieldset><legend>影响因子</legend>
            <button className="btn secondary" type="button" title="取消此区间"
              onClick={() => setDraft({ ...draft, band: '' })}>{draft.band} ×</button>
          </fieldset> : <fieldset><legend>影响因子</legend>
            <input aria-label="最低影响因子" type="number" min="0" step="any" placeholder="最低" {...field('min')} />
            至
            <input aria-label="最高影响因子" type="number" min="0" step="any" placeholder="最高" {...field('max')} />
          </fieldset>}
          <label>中科院分区
            <select aria-label="中科院分区" {...field('zone')}><option value="">不限</option>
              {['1区', '2区', '3区', '4区', '其他', '未填写'].map((z) => <option key={z}>{z}</option>)}</select>
          </label>
          <label>本人身份
            <select aria-label="本人身份" {...field('role')}><option value="">不限</option>
              {Object.entries(roles).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
          </label>
          <label className="span-all">期刊
            <select aria-label="期刊" {...field('journal')}><option value="">不限</option>
              {journals.map((j) => <option key={j}>{j}</option>)}</select>
          </label>
        </div>
        <h3>数据检查</h3>
        <div className="check-options">
          {Object.entries(checks).map(([key, label]) => {
            const check = key as keyof typeof checks
            const unknown = key === 'pdf' && !(inventory instanceof Set)
            return <button type="button" key={key} disabled={unknown} aria-pressed={draft.check === key}
              onClick={() => setDraft({ ...draft, check: draft.check === key ? '' : check })}>
              {label} <b>{unknown ? '—' : count({ ...draft, check })}</b>
            </button>
          })}
        </div>
        {typeof inventory === 'string' && <p className="hint">
          {inventory === 'loading' ? '正在核对 PDF…' : '未能核对 PDF 文件，请稍后重新加载。'}
        </p>}
        <footer className="dialog-foot">
          <button type="button" className="btn ghost" onClick={() => setDraft({})}>重置</button>
          <span className="hint warn" role="alert">{invalid}</span>
          <button className="btn primary" disabled={Boolean(invalid)}>查看 {count(draft)} 篇</button>
        </footer>
      </form>
    </PanelDialog>
  )
}
