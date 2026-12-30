import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import type { ColumnDef, Publication, PublicationKey } from '../types'
import { copyText } from '../lib/copy'
import {
  clampColumnWidth,
  DEFAULT_COLUMN_WIDTHS,
  splitVisibleColumns,
  type ColumnWidths,
} from '../lib/columnPrefs'
import { impactFactorChipStyle } from '../lib/ifChip'
import { authorInfo, type Issue } from '../lib/insights'
import { CircleAlert, Copy, Pencil, Trash2 } from 'lucide-react'
import { fieldText, safeHttpUrl } from '../lib/publicationDetails'
import { toast } from '../lib/toast'

export type SortDir = 'asc' | 'desc'

const SELECT_WIDTH = 36
const ACTIONS_WIDTH = 64

interface Props {
  issues: Map<string, Issue[]>
  activeId: string | null
  onShowDetails: (id: string) => void
  filtered: boolean
  onReset: () => void
  publications: Publication[]
  columns: ColumnDef[]
  visible: Set<PublicationKey>
  pinned: PublicationKey[]
  widths: ColumnWidths
  sortKey: PublicationKey
  sortDir: SortDir
  onSort: (key: PublicationKey) => void
  onTogglePin: (key: PublicationKey) => void
  onResizeColumn: (key: PublicationKey, width: number) => void
  onEdit: (pub: Publication) => void
  onDelete: (id: string) => void
  selectedIds: Set<string>
  onToggleSelect: (id: string) => void
  onToggleSelectAll: () => void
  onOpenPdf: (path: string) => void
}

interface HeaderMenu {
  x: number
  y: number
  key: PublicationKey
  label: string
}

export function PubTable({
  issues,
  activeId,
  onShowDetails,
  filtered,
  onReset,
  publications,
  columns,
  visible,
  pinned,
  widths,
  sortKey,
  sortDir,
  onSort,
  onTogglePin,
  onResizeColumn,
  onEdit,
  onDelete,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onOpenPdf,
}: Props) {
  const { pinnedCols, scrollCols } = useMemo(
    () => splitVisibleColumns(columns, visible, pinned),
    [columns, visible, pinned],
  )
  const allCols = useMemo(() => [...pinnedCols, ...scrollCols], [pinnedCols, scrollCols])
  const pinSet = useMemo(() => new Set(pinned), [pinned])

  const allSelected = publications.length > 0 && publications.every((p) => selectedIds.has(p.id))
  const someSelected = publications.some((p) => selectedIds.has(p.id))

  const [menu, setMenu] = useState<HeaderMenu | null>(null)
  const activeRow = useRef<HTMLTableRowElement>(null)
  useLayoutEffect(() => {
    const row = activeRow.current
    const viewport = row?.closest('.table-wrap')
    if (!row || !viewport) return
    const bounds = viewport.getBoundingClientRect()
    const top = bounds.top + (viewport.querySelector('thead')?.offsetHeight ?? 0)
    const bottom = bounds.top + viewport.clientHeight
    const rect = row.getBoundingClientRect()
    if (rect.top < top) viewport.scrollTop += rect.top - top
    else if (rect.bottom > bottom) viewport.scrollTop += rect.bottom - bottom
  }, [activeId, publications])

  const resizeRef = useRef<{ key: PublicationKey; startX: number; startW: number } | null>(null)

  const colWidth = (key: PublicationKey): number =>
    widths[key] ?? DEFAULT_COLUMN_WIDTHS[key] ?? 120

  const pinLefts: Partial<Record<PublicationKey, number>> = {}
  let left = SELECT_WIDTH
  for (const col of pinnedCols) {
    pinLefts[col.key] = left
    left += colWidth(col.key)
  }

  const colBoxStyle = (key: PublicationKey, sticky?: boolean): CSSProperties => {
    const w = colWidth(key)
    const style: CSSProperties = {
      width: w,
      minWidth: w,
      maxWidth: w,
    }
    if (sticky) style.left = pinLefts[key] ?? SELECT_WIDTH
    return style
  }

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('click', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = resizeRef.current
      if (!drag) return
      const next = clampColumnWidth(drag.startW + (e.clientX - drag.startX))
      onResizeColumn(drag.key, next)
    }
    const onUp = () => {
      if (!resizeRef.current) return
      resizeRef.current = null
      document.body.classList.remove('col-resizing')
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [onResizeColumn])

  const startResize = (key: PublicationKey, e: ReactPointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    resizeRef.current = { key, startX: e.clientX, startW: colWidth(key) }
    document.body.classList.add('col-resizing')
  }

  const resetWidth = (key: PublicationKey, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onResizeColumn(key, DEFAULT_COLUMN_WIDTHS[key] ?? 120)
  }

  const renderDataCell = (c: ColumnDef, pub: Publication, sticky?: boolean) => {
    const text = fieldText(pub, c.key)
    const isLastPinned = sticky && pinnedCols.at(-1)?.key === c.key
    const className = [
      sticky && 'sticky-col sticky-left pinned-col',
      isLastPinned && 'sticky-edge-left',
      c.key === 'title' && 'col-title',
    ].filter(Boolean).join(' ')

    let content: ReactNode = text || <span className="muted">—</span>
    const isLink = c.key === 'pubmed' || c.key === 'online'
    const isPdf = c.key === 'pdfFull' || c.key === 'pdfFirst'
    const href = isLink && safeHttpUrl(text)
    if (c.key === 'title' && issues.get(pub.id)?.length) {
      const message = issues.get(pub.id)!.map((issue) => issue.message).join(' · ')
      content = <><span title={message} className="issue-flag" aria-label={message}><CircleAlert size={13} /></span>{content}</>
    } else if (c.key === 'authors') {
      const { names, index } = authorInfo(pub)
      if (index >= 0) content = names.map((name, i) => <span key={i}>
        {i > 0 && ', '}{i === index ? <mark className="my-name">{name}</mark> : name}
      </span>)
    } else if ((c.key === 'firstAuthor' || c.key === 'correspondingAuthor') && text && text === authorInfo(pub).me) {
      content = <mark className="my-name">{text}</mark>
    } else if (href) {
      content = <a className="text-link" href={href} target="_blank" rel="noreferrer">
        {c.key === 'pubmed' ? 'PubMed' : '在线'}
      </a>
    } else if (isPdf && text) {
      content = <button type="button" className="text-link btn-link" onClick={() => onOpenPdf(text)}>
        {c.key === 'pdfFull' ? '全文' : '首页'}
      </button>
    } else if (typeof pub[c.key] === 'boolean') {
      content = <span className={`chip yesno ${pub[c.key] ? 'on' : 'off'}`}>{text}</span>
    } else if (c.key === 'impactFactor' && text) {
      content = <span className="chip chip-if" style={impactFactorChipStyle(text)}>{text}</span>
    } else if (c.key === 'cas' && text) {
      content = <span className="chip chip-cas">{text}</span>
    } else if ((c.key === 'rank' || c.key === 'firstAuthorRank') && text) {
      content = <span className="chip chip-rank">{text}</span>
    }

    return (
      <td key={c.key} className={className} style={colBoxStyle(c.key, sticky)}>
        <div className="table-value" title={text || undefined}>
          <span className="trunc-inner">{content}</span>
          {c.key === 'title' && <span className="mobile-source">{[pub.date || pub.year, pub.journal].filter(Boolean).join(' · ')}</span>}
          {text && !isPdf && !isLink && (
            <button type="button" className="quick-copy" title={'复制' + c.label}
              aria-label={'复制' + c.label} tabIndex={-1}
              onClick={async () => toast(await copyText(text) ? '已复制' + c.label : '复制失败')}>
              <Copy size={13} />
            </button>
          )}
        </div>
      </td>
    )
  }

  const renderHeader = (c: ColumnDef, sticky: boolean) => {
    const active = sortKey === c.key
    const canSort =
      c.sortable !== false &&
      c.key !== 'ris' &&
      c.key !== 'pdfFull' &&
      c.key !== 'pdfFirst' &&
      c.key !== 'pubmed' &&
      c.key !== 'online'
    const isPinned = pinSet.has(c.key)
    const isLastPinned = sticky && pinnedCols[pinnedCols.length - 1]?.key === c.key
    const style = colBoxStyle(c.key, sticky)

    return (
      <th
        key={c.key}
        aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
        className={[
          sticky ? 'sticky-col sticky-left pinned-col' : '',
          isLastPinned ? 'sticky-edge-left' : '',
          c.key === 'title' ? 'col-title' : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined}
        style={style}
        onContextMenu={(e) => {
          e.preventDefault()
          setMenu({ x: e.clientX, y: e.clientY, key: c.key, label: c.label })
        }}
        title="左键排序 · 右键固定 · 右缘拖拽调宽"
      >
        <div className="th-inner">
          {canSort ? (
            <button
              type="button"
              className={`th-sort ${active ? 'active' : ''}`}
              onClick={() => onSort(c.key)}
            >
              {isPinned && <span className="pin-mark" aria-hidden />}
              {c.label}
              <span className="sort-icon">{active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}</span>
            </button>
          ) : (
            <span className="th-label">
              {isPinned && <span className="pin-mark" aria-hidden />}
              {c.label}
            </span>
          )}
        </div>
        <span
          className="col-resize-handle"
          onPointerDown={(e) => startResize(c.key, e)}
          onDoubleClick={(e) => resetWidth(c.key, e)}
          title="拖拽调节列宽 · 双击恢复默认"
        />
      </th>
    )
  }

  const actionsHeader = (
    <th
      className="sticky-col sticky-right actions-col sticky-edge-right"
      style={{ width: ACTIONS_WIDTH, minWidth: ACTIONS_WIDTH, maxWidth: ACTIONS_WIDTH }}
    >
      操作
    </th>
  )

  const actionsCell = (pub: Publication) => (
    <td
      className="sticky-col sticky-right actions-col sticky-edge-right"
      style={{ width: ACTIONS_WIDTH, minWidth: ACTIONS_WIDTH, maxWidth: ACTIONS_WIDTH }}
    >
      <div className="row-btns">
        <button
          type="button"
          className="btn tiny icon-btn"
          onClick={() => onEdit(pub)}
          title="编辑"
          aria-label="编辑"
        >
          <Pencil size={14} />
        </button>
        <button
          type="button"
          className="btn tiny icon-btn danger"
          onClick={() => onDelete(pub.id)}
          title="删除"
          aria-label="删除"
        >
          <Trash2 size={14} />
        </button>
      </div>
    </td>
  )

  return (
    <div className="table-wrap">
      <table className="pub-table">
        <colgroup>
          <col style={{ width: SELECT_WIDTH }} />
          {allCols.map((c) => (
            <col key={c.key} className={c.key === 'title' ? 'col-title' : undefined} style={{ width: colWidth(c.key) }} />
          ))}
          <col style={{ width: ACTIONS_WIDTH }} />
        </colgroup>
        <thead>
          <tr>
            <th
              className="sticky-col sticky-left select-col"
              style={{ left: 0, width: SELECT_WIDTH, minWidth: SELECT_WIDTH, maxWidth: SELECT_WIDTH }}
            >
              <input
                type="checkbox"
                checked={allSelected}
                ref={(el) => {
                  if (el) el.indeterminate = someSelected && !allSelected
                }}
                onChange={onToggleSelectAll}
                title={allSelected ? '取消全选' : '全部选中'}
                aria-label={allSelected ? '取消全选' : '全部选中'}
              />
            </th>
            {pinnedCols.map((c) => renderHeader(c, true))}
            {scrollCols.map((c) => renderHeader(c, false))}
            {actionsHeader}
          </tr>
        </thead>
        <tbody>
          {publications.map((pub) => (
            <tr key={pub.id} tabIndex={0} ref={pub.id === activeId ? activeRow : undefined}
              className={selectedIds.has(pub.id) ? 'row-selected' : undefined}
              aria-current={pub.id === activeId || undefined}
              aria-controls={pub.id === activeId ? 'publication-details' : undefined}
              onClick={(event) => {
                if ((event.target as Element).closest('button, a, input, .actions-col, .select-col')) return
                onShowDetails(pub.id)
              }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget || !['Enter', ' '].includes(event.key)) return
                event.preventDefault()
                onShowDetails(pub.id)
                requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('#publication-details .btn.primary')?.focus())
              }}>
              <td
                className="sticky-col sticky-left select-col"
                style={{ left: 0, width: SELECT_WIDTH, minWidth: SELECT_WIDTH, maxWidth: SELECT_WIDTH }}
              >
                <input
                  type="checkbox"
                  checked={selectedIds.has(pub.id)}
                  onChange={() => onToggleSelect(pub.id)}
                  aria-label={`选中 ${pub.title || pub.id}`}
                />
              </td>
              {pinnedCols.map((c) => renderDataCell(c, pub, true))}
              {scrollCols.map((c) => renderDataCell(c, pub, false))}
              {actionsCell(pub)}
            </tr>
          ))}
          {!publications.length && (
            <tr>
              <td colSpan={allCols.length + 2} className="empty">
                {filtered ? <>没有匹配的论文。 <button className="btn" onClick={onReset}>清除筛选</button></>
                  : '暂无记录，点击「新增」添加。'}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {menu && (
        <div
          className="col-context-menu"
          style={{ left: menu.x, top: menu.y }}
          role="menu"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onTogglePin(menu.key)
              setMenu(null)
              toast(pinSet.has(menu.key) ? `已取消固定「${menu.label}」` : `已固定「${menu.label}」`)
            }}
          >
            {pinSet.has(menu.key) ? `取消固定「${menu.label}」` : `固定「${menu.label}」列`}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onResizeColumn(menu.key, DEFAULT_COLUMN_WIDTHS[menu.key] ?? 120)
              setMenu(null)
              toast(`已重置「${menu.label}」列宽`)
            }}
          >
            重置「{menu.label}」列宽
          </button>
        </div>
      )}
    </div>
  )
}
