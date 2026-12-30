import { Plus, RefreshCw, Search, X } from 'lucide-react'
import { ColumnToggle } from './ColumnToggle'
import type { ColumnDef, PublicationKey } from '../types'

interface Props {
  filters: React.ReactNode
  onTemplate: () => void
  query: string
  onQuery: (value: string) => void
  onReload: () => void
  loading: boolean
  adding: boolean
  editing: boolean
  onClearSelection: () => void
  columns: ColumnDef[]
  visible: Set<PublicationKey>
  pinned: Set<PublicationKey>
  onToggleColumn: (key: PublicationKey) => void
  onTogglePin: (key: PublicationKey) => void
  onReorderColumns: (from: number, to: number) => void
  onAdd: () => void
  onSaveRemote: () => void
  onExportExcel: () => void
  onCopyCsv: () => void
  onCopyDetails: () => void
  onDownloadFullPdfs: () => void
  onDownloadFirstPdfs: () => void
  onDownloadRis: () => void
  onCopyRis: () => void
  onSelectAll: () => void
  saving: boolean
  canSave: boolean
  dirty: boolean
  selectedCount: number
  totalCount: number
}

export function Toolbar({
  filters, onTemplate, query, onQuery, onReload, loading, adding, editing, onClearSelection,
  columns,
  visible,
  pinned,
  onToggleColumn,
  onTogglePin,
  onReorderColumns,
  onAdd,
  onSaveRemote,
  onExportExcel,
  onCopyCsv,
  onCopyDetails,
  onDownloadFullPdfs,
  onDownloadFirstPdfs,
  onDownloadRis,
  onCopyRis,
  onSelectAll,
  saving,
  canSave,
  dirty,
  selectedCount,
  totalCount,
}: Props) {
  const hasSelection = selectedCount > 0
  const allSelected = totalCount > 0 && selectedCount === totalCount
  const remoteDisabled = editing || loading || !canSave || saving || !dirty
  const remoteTitle = editing ? '请先完成右侧编辑' : !canSave
    ? '请先连接仓库'
    : saving
      ? '正在写入 GitHub…'
      : dirty
        ? '将本地改动写入 GitHub'
        : '没有未同步的改动'

  return (
    <div className="toolbar">
      <label className="search-box">
        <Search size={16} aria-hidden />
        <input type="search" aria-label="搜索论文" placeholder="搜索题目、作者、期刊、年份或 DOI"
          value={query} onChange={(e) => onQuery(e.target.value)} />
      </label>
      {filters}
      <span className="result-count" aria-live="polite">{totalCount} 篇</span>
      <div className="toolbar-group toolbar-end">
        <button type="button" className="btn primary" disabled={adding || loading || !canSave} onClick={onAdd}>
          <Plus size={15} />新增
        </button>
        <button
          type="button"
          className={`btn ${dirty ? 'primary' : 'secondary'}`}
          onClick={onSaveRemote}
          disabled={remoteDisabled}
          title={remoteTitle}
        >
          {saving ? '保存中…' : editing ? '编辑中' : dirty ? '保存到 GitHub' : loading ? '加载中…' : canSave ? '已同步' : '未连接'}
        </button>
        <button type="button" className="btn" title="重新加载" aria-label="重新加载" disabled={editing || loading || saving} onClick={onReload}>
          <RefreshCw size={14} />
        </button>
        <ColumnToggle
          columns={columns}
          visible={visible}
          pinned={pinned}
          onToggle={onToggleColumn}
          onTogglePin={onTogglePin}
          onReorder={onReorderColumns}
        />
      </div>
      {hasSelection && <div className="toolbar-group batch-actions">
        <span className="select-count">已选 {selectedCount} / {totalCount}</span>
        <button
          type="button"
          className="btn secondary"
          onClick={onSelectAll}
          disabled={totalCount === 0}
          title={allSelected ? '取消全选' : '选中当前列表全部论文'}
        >
          {allSelected ? '取消全选' : '全部选中'}
        </button>
        <button type="button" className="btn secondary" onClick={onTemplate}>模板复制</button>
        <button type="button" className="btn secondary" onClick={onCopyDetails}>
          复制所选详情
        </button>
        <button type="button" className="btn secondary" onClick={onCopyCsv}>
          复制 CSV
        </button>
        <button type="button" className="btn secondary" onClick={onExportExcel}>
          下载 Excel
        </button>
        <button type="button" className="btn secondary" onClick={onDownloadFullPdfs}>
          下载全文 PDF
        </button>
        <button type="button" className="btn secondary" onClick={onDownloadFirstPdfs}>
          下载首页 PDF
        </button>
        <button type="button" className="btn secondary" onClick={onCopyRis}>
          复制 RIS
        </button>
        <button type="button" className="btn secondary" onClick={onDownloadRis}>
          下载 RIS
        </button>
        {!allSelected && <button type="button" className="btn ghost" onClick={onClearSelection}>
          <X size={14} />取消选择
        </button>}
      </div>}
    </div>
  )
}
