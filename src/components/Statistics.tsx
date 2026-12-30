import { useState } from 'react'
import { Copy, ArrowUpRight } from 'lucide-react'
import { impactBand, impactBands, isFirst, isSci, zoneOf, type Filters } from '../lib/insights'
import { copyText } from '../lib/copy'
import { toast } from '../lib/toast'
import type { Publication } from '../types'

type Item = { label: string; count: number; open?: () => void }

function Distribution({ title, rows, color }: { title: string; rows: Item[]; color: string }) {
  const max = Math.max(1, ...rows.map((item) => item.count))
  return (
    <section className="distribution">
      <h2>{title}</h2>
      <div className="bar-rows">
        {rows.map(({ label, count, open }) => (
          <button key={label} type="button" title={label + ' · ' + count + ' 篇'}
            disabled={!open || !count} onClick={open}>
            <span>{label}</span>
            <span className="track"><i style={{ background: color, width: count * 100 / max + '%' }} /></span>
            <b>{count}</b>
          </button>
        ))}
        {!rows.length && <p className="hint">暂未填写</p>}
      </div>
    </section>
  )
}

interface Props {
  publications: Publication[]
  onBrowse: (filters: Filters, category?: number) => void
}

export function Statistics({ publications, onBrowse }: Props) {
  const [recent, setRecent] = useState(false)
  const year = new Date().getFullYear()
  const range = recent ? { from: String(year - 4), to: String(year) } : {}
  const list = recent ? publications.filter((p) => /^\d{4}$/.test(p.year) && +p.year >= year - 4 && +p.year <= year) : publications
  const count = (fn: (p: Publication) => boolean) => list.filter(fn).length
  const browse = (filters: Filters, category = 0) => () => onBrowse({ ...range, ...filters }, category)
  const metrics = [
    { label: '论文总数', count: list.length, open: browse({}) },
    { label: 'SCI', count: count(isSci), open: browse({}, 1) },
    { label: '第一作者', count: count(isFirst), open: browse({ role: 'first' }) },
    { label: '共同第一作者', count: count((p) => p.coFirst), open: browse({ role: 'co' }) },
    { label: '通讯作者', count: count((p) => p.isCorresponding), open: browse({ role: 'corresponding' }) },
  ]
  const years = recent ? Array.from({ length: 5 }, (_, i) => String(year - 4 + i))
    : [...new Set(list.map((p) => p.year).filter((v) => /^\d{4}$/.test(v)))].sort()
  const annual = years.map((y) => ({
    label: y, count: count((p) => p.year === y), open: browse({ from: y, to: y }),
  }))
  const zones = ['1区', '2区', '3区', '4区', '其他', '未填写'].map((zone) => ({
    label: zone, count: count((p) => zoneOf(p) === zone), open: browse({ zone }),
  })).filter((r) => r.count || r.label.endsWith('区'))
  const impacts = impactBands.map((band) => ({
    label: band, count: count((p) => impactBand(p) === band), open: browse({ band }),
  })).filter((row) => row.count || row.label !== impactBands.at(-1))
  const journalCounts = new Map<string, Item>()
  for (const pub of list) {
    const label = pub.journal?.trim()
    if (!label) continue
    const key = label.toLowerCase()
    const item = journalCounts.get(key) ?? { label, count: 0, open: browse({ journal: label }) }
    item.count++
    journalCounts.set(key, item)
  }
  const journals = [...journalCounts.values()].sort((a, b) => b.count - a.count).slice(0, 6)
  const period = recent ? (year - 4) + '–' + year + ' 年' : '全部年份'
  const summary = [
    period + '科研成果',
    metrics.map((item) => item.label + ' ' + item.count + ' 篇').join('，') + '（第一作者含共同第一作者）',
    '年度发表：' + annual.map((item) => item.label + ' 年 ' + item.count + ' 篇').join('，'),
    '中科院分区：' + zones.map((item) => item.label + ' ' + item.count + ' 篇').join('，'),
    '影响因子：' + impacts.map((item) => item.label + ' 共 ' + item.count + ' 篇').join('，'),
    journals.length ? '常发期刊：' + journals.map((item) => item.label + ' ' + item.count + ' 篇').join('，') : '',
  ].filter(Boolean).join('\n')

  return (
    <div className="analytics">
      <div className="stat-tools">
        <div className="check-options">
          <button aria-pressed={!recent} onClick={() => setRecent(false)}>全部年份</button>
          <button aria-pressed={recent} onClick={() => setRecent(true)}>近五年</button>
        </div>
        {recent && <span className="muted">{period}</span>}
        <button className="btn" disabled={!list.length}
          onClick={async () => toast(await copyText(summary) ? '已复制成果概览' : '复制失败')}>
          <Copy size={14} />复制概览
        </button>
      </div>
      {!list.length ? <div className="loading">{recent ? '近五年暂无论文' : '暂无论文'}
        <button className="btn" onClick={() => recent ? setRecent(false) : onBrowse({})}>
          {recent ? '查看全部年份' : '返回论文'}
        </button>
      </div> : <>
        <div className="metric-strip">
          {metrics.map(({ label, count: total, open }) => (
            <button key={label} disabled={!total} onClick={open}>
              <span>{label} <ArrowUpRight size={13} /></span><strong>{total}</strong>
            </button>
          ))}
        </div>
        <p className="stat-note">第一作者包含共同第一作者，身份可重叠。{list.length - annual.reduce((a, b) => a + b.count, 0) > 0 &&
          '年度趋势仅统计已填写有效年份的论文。'}</p>
        <div className="chart-grid">
          <Distribution title="年度发表" rows={annual} color="#218463" />
          <Distribution title="中科院分区" rows={zones} color="#5080b5" />
          <Distribution title="当年影响因子" rows={impacts} color="#c18449" />
          <Distribution title="常发期刊 · 前 6 名" rows={journals} color="#608e82" />
        </div>
      </>}
    </div>
  )
}
