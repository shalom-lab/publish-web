import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthGate } from './components/AuthGate'
import { BioView } from './components/BioView'
import { BookOpen, ChartColumn, SlidersHorizontal, X } from 'lucide-react'
import { FiltersDialog } from './components/FiltersDialog'
import { Statistics } from './components/Statistics'
import { TemplateDialog } from './components/TemplateDialog'
import { auditRecords, categories, checks, matchesFilters, roles, type Filters, type Inventory } from './lib/insights'
import { ConfirmDialog } from './components/ConfirmDialog'
import { EditForm, type EditFormHandle } from './components/EditForm'
import { PublicationPanel } from './components/PublicationPanel'
import { PubTable } from './components/PubTable'
import type { SortDir } from './components/PubTable'
import { SettingsModal } from './components/SettingsModal'
import { ToastHost } from './components/Toast'
import { toast } from './lib/toast'
import { Toolbar } from './components/Toolbar'
import { TopBar, type AppPage } from './components/TopBar'
import {
  columnsInOrder,
  loadColumnPrefs,
  saveColumnPrefs,
} from './lib/columnPrefs'
import { downloadAllRis, downloadPdfZip, exportExcel, publicationsToCsv, publicationsToRis } from './lib/export'
import { copyText } from './lib/copy'
import { publicationText } from './lib/publicationDetails'
import {
  clearSettings,
  DEFAULT_REPO,
  fetchPdfFromRepo,
  loadBioMarkdown,
  loadPublicationsJson,
  loadPdfInventory,
  loadSettings,
  parseRepo,
  savePublicationsJson,
} from './lib/github'
import { createEmptyPublication, dateSortKey, lastAuthor, splitPubmedAndOnline, defaultFirstAuthorRank, syncDerivedFields } from './lib/publication'
import type { GithubSettings, Publication, PublicationKey } from './types'

type LegacyPublication = Publication & { totalAuthors?: number | null }

function normalizePublication(raw: LegacyPublication): Publication {
  const base = createEmptyPublication()
  const { totalAuthors: legacyTotal, ...rest } = raw
  const date = (rest.date || '').replace(/^(\d{4})\/(\d{1,2})$/, (_, y, m) => `${y}-${String(m).padStart(2, '0')}`)
  const authorTotal = rest.authorTotal ?? legacyTotal ?? null
  const links = splitPubmedAndOnline(rest.pubmed || '', rest.online || '')
  let correspondingAuthor = (rest.correspondingAuthor || '').trim()
  if (!correspondingAuthor || /[;；,]/.test(correspondingAuthor)) {
    correspondingAuthor = lastAuthor(rest.authors || '') || correspondingAuthor.split(/[;；,]/).pop()?.trim() || ''
  }
  const merged: Publication = {
    ...base,
    ...rest,
    id: raw.id || base.id,
    journal: raw.journal ?? '',
    authors: raw.authors ?? '',
    date,
    authorTotal,
    ...links,
    correspondingAuthor,
    isFirstAuthor: raw.coFirst || (raw.isFirstAuthor ?? raw.rank === 1),
    isCorresponding: raw.isCorresponding ?? false,
    coFirst: raw.coFirst ?? false,
    volume: raw.volume ?? '',
    issue: raw.issue ?? '',
    pages: raw.pages ?? '',
    firstAuthorRank: raw.firstAuthorRank || '',
  }
  merged.firstAuthorRank = defaultFirstAuthorRank(merged)
  return syncDerivedFields(merged)
}

function comparePubs(a: Publication, b: Publication, key: PublicationKey, dir: SortDir): number {
  const mul = dir === 'asc' ? 1 : -1
  if (key === 'date' || key === 'year') {
    const ka = dateSortKey(a.date, a.year)
    const kb = dateSortKey(b.date, b.year)
    return mul * ka.localeCompare(kb)
  }
  if (key === 'rank' || key === 'authorTotal') {
    const na = a[key] ?? -1
    const nb = b[key] ?? -1
    return mul * (Number(na) - Number(nb))
  }
  if (key === 'impactFactor' || key === 'citations') {
    const na = parseFloat(String(a[key]))
    const nb = parseFloat(String(b[key]))
    return mul * ((Number.isFinite(na) ? na : -1) - (Number.isFinite(nb) ? nb : -1))
  }
  if (key === 'coFirst' || key === 'isFirstAuthor' || key === 'isCorresponding') {
    return mul * (Number(a[key]) - Number(b[key]))
  }
  const sa = String(a[key] ?? '')
  const sb = String(b[key] ?? '')
  return mul * sa.localeCompare(sb, 'zh-CN')
}

export default function App() {
  const [settings, setSettings] = useState<GithubSettings>(() => loadSettings())
  const [unlocked, setUnlocked] = useState(Boolean(settings.token))
  const [publications, setPublications] = useState<Publication[]>([])
  const [loading, setLoading] = useState(unlocked)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [session, setSession] = useState<{ initial: Publication; preview: boolean } | null>(null)
  const editing = session?.initial
  const editMode = session?.preview === false
  const [prefs] = useState(loadColumnPrefs)
  const [columnOrder, setColumnOrder] = useState(prefs.order)
  const [visible, setVisible] = useState(() => new Set(prefs.visible))
  const [pinned, setPinned] = useState(prefs.pinned)
  const [widths, setWidths] = useState(prefs.widths)
  const orderedColumns = useMemo(() => columnsInOrder(columnOrder), [columnOrder])
  const pinnedSet = useMemo(() => new Set(pinned), [pinned])
  const [saving, setSaving] = useState(false)
  const [fileSha, setFileSha] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [sortKey, setSortKey] = useState<PublicationKey>('date')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const editor = useRef<EditFormHandle>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [page, setPage] = useState<AppPage>('pubs')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(categories[0])
  const [filters, setFilters] = useState<Filters>({})
  const [filterOpen, setFilterOpen] = useState(false)
  const [templatePubs, setTemplatePubs] = useState<Publication[] | null>(null)
  const [inventory, setInventory] = useState<Inventory>('loading')
  const issues = useMemo(() => auditRecords(publications, inventory), [publications, inventory])
  const [activeId, setActiveId] = useState<string | null>(null)
  useEffect(() => {
    document.title = { pubs: '发表论文管理', stats: '成果统计 · 发表论文管理', bio: '简介 · 发表论文管理' }[page]
  }, [page])
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 900px)').matches)
  const [reloadOpen, setReloadOpen] = useState(false)
  const [loadError, setLoadError] = useState('')
  const dataRequest = useRef(0)
  const bioRequest = useRef(0)
  const revision = useRef(0)
  const [bio, setBio] = useState('')
  const [bioLoading, setBioLoading] = useState(false)
  const [bioError, setBioError] = useState('')

  const fetchBio = useCallback(async (s: GithubSettings) => {
    if (!s.token) {
      setBio('')
      setBioError('')
      return
    }
    const request = ++bioRequest.current
    setBioLoading(true)
    setBioError('')
    try {
      const markdown = await loadBioMarkdown(s)
      if (request === bioRequest.current) setBio(markdown)
    } catch (err) {
      if (request !== bioRequest.current) return
      setBio('')
      setBioError(err instanceof Error ? err.message : '简介加载失败')
    } finally {
      if (request === bioRequest.current) setBioLoading(false)
    }
  }, [])

  const fetchData = useCallback(async (s: GithubSettings) => {
    if (!s.token) {
      setUnlocked(false)
      setPublications([])
      setFileSha(null)
      return
    }
    const request = ++dataRequest.current
    setLoading(true)
    setLoadError('')
    try {
      const { publications: raw, sha } = await loadPublicationsJson(s)
      if (request !== dataRequest.current) return
      if (!Array.isArray(raw)) throw new Error('数据格式错误：应为数组')
      setPublications((raw as Publication[]).map(normalizePublication))
      setFileSha(sha)
      setDirty(false)
      setUnlocked(true)
      setActiveId(null)
      setSelectedIds(new Set())
      void fetchBio(s)
      setInventory('loading')
      void loadPdfInventory(s).then(
        (paths) => { if (request === dataRequest.current) setInventory(paths) },
        () => { if (request === dataRequest.current) setInventory('unavailable') },
      )
    } catch (err) {
      if (request !== dataRequest.current) return
      const message = err instanceof Error ? err.message : '加载失败'
      setLoadError(message)
      toast(message)
    } finally {
      if (request === dataRequest.current) setLoading(false)
    }
  }, [fetchBio])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px)')
    const resize = () => setCompact(media.matches)
    media.addEventListener('change', resize)
    const s = loadSettings()
    const timer = window.setTimeout(() => {
      if (s.token) void fetchData(s)
    }, 0)
    return () => {
      media.removeEventListener('change', resize)
      window.clearTimeout(timer)
    }
  }, [fetchData])

  const resetFilters = () => {
    setQuery('')
    setCategory(categories[0])
    setFilters({})
  }

  const filterLabels = [
    filters.from && '从 ' + filters.from + ' 年', filters.to && '至 ' + filters.to + ' 年',
    filters.zone, filters.band, filters.role && roles[filters.role], filters.journal,
    filters.min && 'IF ≥ ' + filters.min, filters.max && 'IF ≤ ' + filters.max,
    filters.check && checks[filters.check],
  ].filter(Boolean)

  const searched = useMemo(() => {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return publications.filter((pub) => {
      if (!category.matches(pub)) return false
      if (!words.length) return true
      const text = [pub.title, pub.authors, pub.firstAuthor, pub.correspondingAuthor, pub.journal,
        pub.year, pub.date, pub.online, pub.pubmed, pub.indexing, pub.cas].join(' ').toLowerCase()
      return words.every((word) => text.includes(word))
    })
  }, [publications, query, category])

  const sortedPublications = useMemo(() => searched
    .filter((pub) => matchesFilters(pub, filters, issues.get(pub.id) ?? []))
    .sort((a, b) => comparePubs(a, b, sortKey, sortDir)),
  [searched, filters, issues, sortKey, sortDir])

  const activeIndex = sortedPublications.findIndex((p) => p.id === activeId)
  const activePub = page === 'pubs' && !loading ? sortedPublications[activeIndex] : undefined
  const panelPub = editing ?? activePub
  const panelOpen = Boolean(panelPub)
  const modalDetails = compact && panelOpen
  const isNew = Boolean(editing && !publications.some((pub) => pub.id === editing.id))

  const leaveEditor = useCallback((action?: () => void) => {
    const proceed = () => {
      setSession(null)
      action?.()
    }
    if (editor.current) editor.current.requestLeave(proceed)
    else proceed()
  }, [])

  const closeDetails = useCallback(() => {
    const row = document.querySelector<HTMLElement>('.pub-table tr[aria-current]')
    leaveEditor(() => {
      setActiveId(null)
      requestAnimationFrame(() => row?.focus({ preventScroll: true }))
    })
  }, [leaveEditor])

  useEffect(() => {
    if (!panelOpen || settingsOpen || reloadOpen) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing &&
        !document.querySelector('.col-context-menu, .column-toggle[open], dialog[open]') &&
        !(event.target instanceof HTMLInputElement && event.target.type === 'search' && event.target.value)) {
        event.preventDefault()
        if (editMode && !isNew) leaveEditor()
        else closeDetails()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [panelOpen, closeDetails, leaveEditor, settingsOpen, editMode, isNew, reloadOpen])

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const selectedPublications = useMemo(
    () => sortedPublications.filter((p) => selectedIds.has(p.id)),
    [sortedPublications, selectedIds],
  )

  // Keep bulk actions restricted to the current result set.
  if (!editing && activeId && activeIndex < 0) setActiveId(null)
  if (selectedIds.size > selectedPublications.length) {
    setSelectedIds(new Set(selectedPublications.map((p) => p.id)))
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    const ids = sortedPublications.map((p) => p.id)
    const allOn = ids.length > 0 && ids.every((id) => selectedIds.has(id))
    setSelectedIds(allOn ? new Set() : new Set(ids))
  }

  const handleSort = (key: PublicationKey) => {
    if (key === sortKey) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortKey(key)
      setSortDir(key === 'date' || key === 'year' || key === 'impactFactor' ? 'desc' : 'asc')
    }
  }

  const canSave = Boolean(parseRepo(settings.repo).owner && parseRepo(settings.repo).name && settings.token && unlocked && fileSha)

  const persistColumnPrefs = useCallback(
    (
      order: PublicationKey[],
      vis: Set<PublicationKey>,
      pins: PublicationKey[],
      nextWidths: typeof widths,
    ) => {
      saveColumnPrefs({ order, visible: [...vis], pinned: pins, widths: nextWidths })
    },
    [],
  )

  const toggleColumn = (key: PublicationKey) => {
    setVisible((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      persistColumnPrefs(columnOrder, next, pinned, widths)
      return next
    })
  }

  const togglePin = (key: PublicationKey) => {
    setPinned((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      persistColumnPrefs(columnOrder, visible, next, widths)
      return next
    })
  }

  const resizeColumn = useCallback(
    (key: PublicationKey, width: number) => {
      setWidths((prev) => {
        const next = { ...prev, [key]: width }
        persistColumnPrefs(columnOrder, visible, pinned, next)
        return next
      })
    },
    [columnOrder, visible, pinned, persistColumnPrefs],
  )

  const reorderColumns = (from: number, to: number) => {
    setColumnOrder((prev) => {
      if (from < 0 || to < 0 || from >= prev.length || to >= prev.length) return prev
      const next = [...prev]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      persistColumnPrefs(next, visible, pinned, widths)
      return next
    })
  }

  const markDirty = useCallback((next: Publication[]) => {
    revision.current++
    setPublications(next)
    setDirty(true)
  }, [])

  const handleSaveLocal = (pub: Publication) => {
    const exists = publications.some((p) => p.id === pub.id)
    const next = exists
      ? publications.map((p) => (p.id === pub.id ? pub : p))
      : [pub, ...publications]
    markDirty(next)
    if (!exists) {
      resetFilters()
      setActiveId(pub.id)
    }
    setSession(null)
    toast(exists ? '已更新（记得保存到 GitHub）' : '已新增（记得保存到 GitHub）')
  }

  const handleDelete = (id: string) => {
    markDirty(publications.filter((p) => p.id !== id))
    setSession(null)
    setActiveId(null)
    toast('已删除（记得保存到 GitHub）')
  }

  const handleSaveRemote = async () => {
    if (!canSave) {
      setSettingsOpen(true)
      toast('请先连接仓库')
      return
    }
    const savingRevision = revision.current
    setSaving(true)
    try {
      const sha = await savePublicationsJson(settings, publications, fileSha)
      setFileSha(sha)
      if (revision.current === savingRevision) setDirty(false)
      toast(revision.current === savingRevision ? '已保存到 GitHub' : '已保存，后续修改仍待同步')
    } catch (err) {
      toast(err instanceof Error ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const lockSession = () => {
    dataRequest.current++
    bioRequest.current++
    setLoading(false)
    setBioLoading(false)
    setActiveId(null)
    setInventory('unavailable')
    setTemplatePubs(null)
    setFilterOpen(false)
    resetFilters()
    clearSettings()
    setSettings({ repo: DEFAULT_REPO, token: '' })
    setUnlocked(false)
    setPublications([])
    setFileSha(null)
    setDirty(false)
    setSelectedIds(new Set())
    setBio('')
    setBioError('')
    setPage('pubs')
    toast('已清除 Token，页面数据已清空')
  }

  const openPdf = (path: string) => {
    const tab = window.open('', '_blank')
    void (async () => {
      try {
        const blob = await fetchPdfFromRepo(settings, path)
        if (!blob) {
          tab?.close()
          toast('数据仓库里没有这份 PDF')
          return
        }
        const url = URL.createObjectURL(blob)
        if (tab) tab.location.href = url
        else window.open(url, '_blank', 'noopener')
        window.setTimeout(() => URL.revokeObjectURL(url), 120_000)
      } catch (err) {
        tab?.close()
        toast(err instanceof Error ? err.message : 'PDF 打开失败')
      }
    })()
  }

  const counts = useMemo(() => categories.map((c) => publications.filter(c.matches).length), [publications])

  if (!unlocked) {
    return (
      <div className="app">
        <TopBar settings={settings} onOpenSettings={() => setSettingsOpen(true)} />
        <AuthGate
          settings={settings}
          onUnlocked={(s) => {
            setSettings(s)
            void fetchData(s)
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <SettingsModal
          open={settingsOpen}
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
          onClearToken={lockSession}
          onSaved={(s) => {
            if (s.token) void fetchData(s)
          }}
        />
        <ToastHost />
      </div>
    )
  }

  return (
    <div className="app">
      <div inert={modalDetails}>
        <TopBar
          settings={settings}
          onOpenSettings={() => setSettingsOpen(true)}
          page={page}
          onPage={(next) => {
            if (page !== next) leaveEditor(() => setPage(next))
          }}
          busy={saving || Boolean(editing)}
        />
        <header className="hero">
          <h1>{page === 'stats' ? <ChartColumn size={20} /> : <BookOpen size={20} />}
            {{ pubs: '发表论文管理', stats: '成果统计', bio: '简介' }[page]}
          </h1>
          {page === 'pubs' && (
            <div className="stats" role="group" aria-label="筛选论文">
              {categories.map((item, i) => (
                <button type="button" key={item.label} aria-pressed={category === item}
                  onClick={() => setCategory(category === item ? categories[0] : item)}>
                  {item.label} <strong>{counts[i]}</strong>
                </button>
              ))}
            </div>
          )}
        </header>
      </div>

      {page === 'stats' ? (
        loading ? <p className="loading">正在加载论文…</p> :
          !fileSha && loadError ? <p className="loading">{loadError}</p> :
            <Statistics publications={publications} onBrowse={(next, cat = 0) => {
              setQuery('')
              setActiveId(null)
              setFilters(next)
              setCategory(categories[cat])
              setPage('pubs')
            }} />
      ) : page === 'bio' ? (
        <BioView
          markdown={bio}
          loading={bioLoading}
          error={bioError}
          onReload={() => void fetchBio(settings)}
        />
      ) : (
        <>
          <div inert={modalDetails}>
            <Toolbar
              filters={<div className="filter-actions">
                <button type="button" className="btn" aria-label="组合筛选" title="组合筛选与数据检查"
                  aria-pressed={filterLabels.length > 0} onClick={() => setFilterOpen(true)}>
                  <SlidersHorizontal size={14} />筛选{filterLabels.length > 0 && ' · ' + filterLabels.length}
                </button>
                {filterLabels.length > 0 && <button className="detail-icon" title="清除组合筛选" aria-label="清除组合筛选"
                  onClick={() => setFilters({})}><X size={15} /></button>}
              </div>}
              onTemplate={() => setTemplatePubs(selectedPublications)}
              query={query}
              onQuery={setQuery}
              onReload={() => dirty ? setReloadOpen(true) : void fetchData(settings)}
              loading={loading}
              onClearSelection={() => setSelectedIds(new Set())}
              columns={orderedColumns}
              visible={visible}
              pinned={pinnedSet}
              onToggleColumn={toggleColumn}
              onTogglePin={togglePin}
              onReorderColumns={reorderColumns}
              editing={Boolean(editing)}
              adding={isNew}
              onAdd={() => leaveEditor(() => {
                setActiveId(null)
                setSession({ initial: createEmptyPublication(), preview: false })
              })}
              onSaveRemote={handleSaveRemote}
              onSelectAll={toggleSelectAll}
              selectedCount={selectedPublications.length}
              totalCount={sortedPublications.length}
              onExportExcel={async () => {
                if (!selectedPublications.length) return
                try {
                  await exportExcel(selectedPublications)
                  toast(`Excel 已下载（${selectedPublications.length} 篇）`)
                } catch {
                  toast('Excel 导出失败，请重试')
                }
              }}
              onCopyDetails={async () => {
                const ok = await copyText(selectedPublications.map(publicationText).join('\n\n———\n\n'))
                toast(ok ? `已复制 ${selectedPublications.length} 篇论文详情` : '复制失败')
              }}
              onCopyCsv={async () => {
                if (!selectedPublications.length) return
                const csv = publicationsToCsv(selectedPublications)
                const ok = await copyText(csv)
                toast(ok ? '复制成功' : '复制失败')
              }}
              onDownloadFullPdfs={async () => {
                if (!selectedPublications.length) return
                try {
                  const r = await downloadPdfZip(selectedPublications, 'full', 'pdfs-full.zip', settings)
                  toast(`全文 PDF：成功 ${r.ok}，缺失 ${r.missing}`)
                } catch (err) {
                  toast(err instanceof Error ? err.message : '下载失败')
                }
              }}
              onDownloadFirstPdfs={async () => {
                if (!selectedPublications.length) return
                try {
                  const r = await downloadPdfZip(selectedPublications, 'first', 'pdfs-first.zip', settings)
                  toast(`首页 PDF：成功 ${r.ok}，缺失 ${r.missing}`)
                } catch (err) {
                  toast(err instanceof Error ? err.message : '下载失败')
                }
              }}
              onCopyRis={async () => {
                if (!selectedPublications.length) return
                const text = publicationsToRis(selectedPublications)
                if (!text) {
                  toast('选中条目没有 RIS')
                  return
                }
                const ok = await copyText(text)
                toast(ok ? '复制成功' : '复制失败')
              }}
              onDownloadRis={() => {
                if (!selectedPublications.length) return
                downloadAllRis(selectedPublications)
                toast(`RIS 已下载（${selectedPublications.length} 篇）`)
              }}
              saving={saving}
              canSave={canSave}
              dirty={dirty}
            />
          </div>
          {filterLabels.length > 0 && <div className="applied-filters" inert={modalDetails}>
            <button type="button" onClick={() => setFilterOpen(true)}>{filterLabels.join(' · ')}</button>
          </div>}
          <div className={panelOpen ? 'workspace has-detail' : 'workspace'}>
            <div className="table-area" inert={modalDetails}>
              {loading ? (
                <p className="loading">正在加载论文…</p>
              ) : !fileSha && loadError ? (
                <div className="loading" role="alert">{loadError} <button className="btn" onClick={() => void fetchData(settings)}>重试</button></div>
              ) : (
                <PubTable
                  activeId={activeId}
                  onShowDetails={(id) => {
                    if (editing?.id !== id) leaveEditor(() => setActiveId(id))
                  }}
                  issues={issues}
                  filtered={filterLabels.length > 0 || Boolean(query.trim()) || category !== categories[0]}
                  onReset={resetFilters}
                  publications={sortedPublications}
                  columns={orderedColumns}
                  visible={visible}
                  pinned={pinned}
                  widths={widths}
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={handleSort}
                  onTogglePin={togglePin}
                  onResizeColumn={resizeColumn}
                  selectedIds={selectedIds}
                  onToggleSelect={toggleSelect}
                  onToggleSelectAll={toggleSelectAll}
                  onOpenPdf={openPdf}
                />
              )}
            </div>
            {panelPub && (
              <PublicationPanel
                label={isNew ? '新增论文' : editMode ? '编辑论文' : '论文详情'}
                compact={compact}
                onClose={closeDetails}
              >
                <EditForm
                  key={panelPub.id}
                  ref={editor}
                  initial={panelPub}
                  publications={publications}
                  inventory={inventory}
                  issues={issues.get(panelPub.id) ?? []}
                  isNew={isNew}
                  editMode={editMode}
                  onMode={(preview, keepDraft) => setSession(preview && !keepDraft ? null : { initial: panelPub, preview })}
                  onCancel={() => leaveEditor()}
                  onClose={closeDetails}
                  onSave={handleSaveLocal}
                  onDelete={() => handleDelete(panelPub.id)}
                  settings={settings}
                  onTemplate={(pub) => setTemplatePubs([pub])}
                  index={activeIndex}
                  count={sortedPublications.length}
                  onNavigate={(index) => leaveEditor(() => setActiveId(sortedPublications[index].id))}
                  onOpenPdf={openPdf}
                  compact={compact}
                />
              </PublicationPanel>
            )}
          </div>
        </>
      )}

      {filterOpen && <FiltersDialog initial={filters} records={searched} issues={issues} inventory={inventory}
        onApply={(next) => { setFilters(next); setFilterOpen(false) }} onClose={() => setFilterOpen(false)} />}
      {templatePubs && <TemplateDialog records={templatePubs} onClose={() => setTemplatePubs(null)} />}

      <ConfirmDialog
        open={reloadOpen}
        title="重新加载论文？"
        message="重新加载成功后，未同步的修改将丢失。"
        hint=""
        confirmLabel="放弃修改并加载"
        onCancel={() => setReloadOpen(false)}
        onConfirm={() => {
          setReloadOpen(false)
          void fetchData(settings)
        }}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        dirty={dirty}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        onClearToken={lockSession}
        onSaved={(s) => {
          if (s.repo !== settings.repo || s.token !== settings.token) {
            bioRequest.current++
            setBio('')
            setBioLoading(false)
            setBioError('')
            setPage('pubs')
            setPublications([])
            setFileSha(null)
            setDirty(false)
            resetFilters()
          }
          void fetchData(s)
        }}
      />
      <ToastHost />
    </div>
  )
}
