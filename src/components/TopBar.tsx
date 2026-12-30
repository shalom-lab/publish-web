import { useRef, useState } from 'react'
import { Copy, Database, Mail, Settings, Share2, X } from 'lucide-react'
import { copyText } from '../lib/copy'
import type { GithubSettings } from '../types'
import { parseRepo } from '../lib/github'

export type AppPage = 'pubs' | 'stats' | 'bio'

interface Props {
  settings: GithubSettings
  onOpenSettings: () => void
  busy?: boolean
  page?: AppPage
  onPage?: (page: AppPage) => void
}

function repoUrl(settings: GithubSettings): string {
  const { owner, name } = parseRepo(settings.repo)
  if (!/^[\w-]+$/.test(owner) || !/^[\w.-]+$/.test(name)) return ''
  return `https://github.com/${owner}/${name}`
}

export function TopBar({ settings, onOpenSettings, page, onPage, busy }: Props) {
  const href = repoUrl(settings)
  const share = useRef<HTMLDialogElement>(null)
  const [copyStatus, setCopyStatus] = useState('')
  const site = document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? location.origin + location.pathname

  return (
    <div className="top-bar">
      {onPage ? (
        <div className="page-tabs" role="tablist" aria-label="页面">
          {(['pubs', 'stats', 'bio'] as const).map((tab) => (
            <button type="button" role="tab" key={tab} aria-selected={page === tab}
              className={page === tab ? 'page-tab active' : 'page-tab'} onClick={() => onPage(tab)}>
              {{ pubs: '论文', stats: '统计', bio: '简介' }[tab]}
            </button>
          ))}
        </div>
      ) : (
        <span />
      )}
      <div className="top-bar-actions">
        {href && <a className="btn ghost top-bar-link" href={href} target="_blank" rel="noreferrer"
          title="数据仓库" aria-label="数据仓库">
          <Database size={15} /><span>数据仓库</span>
        </a>}
        <button type="button" className="btn ghost" title="分享网站" aria-label="分享网站"
          onClick={() => { setCopyStatus(''); share.current?.showModal() }}>
          <Share2 size={15} />
        </button>
        <button type="button" className="btn" title="设置" aria-label="设置" disabled={busy} onClick={onOpenSettings}>
          <Settings size={15} /><span>设置</span>
        </button>
        <dialog ref={share} className="modal share-modal" aria-labelledby="share-title">
          <header className="modal-header">
            <h2 id="share-title">分享网站</h2>
            <button type="button" className="detail-icon" aria-label="关闭分享" onClick={() => share.current?.close()}>
              <X size={17} />
            </button>
          </header>
          <p className="hint">只分享网站地址，不包含论文或仓库设置。</p>
          <div className="row-actions">
            <button className="btn primary" onClick={async () => setCopyStatus(await copyText(site) ? '已复制' : '复制失败')}>
              <Copy size={14} />{copyStatus || '复制链接'}
            </button>
            <a className="btn" href={'mailto:?subject=' + encodeURIComponent('发表论文管理') + '&body=' + encodeURIComponent(site)}>
              <Mail size={14} />邮件分享
            </a>
          </div>
        </dialog>
      </div>
    </div>
  )
}
