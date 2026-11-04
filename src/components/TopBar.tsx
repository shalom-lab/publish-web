import type { GithubSettings } from '../types'
import { parseRepo } from '../lib/github'

export type AppPage = 'pubs' | 'bio'

interface Props {
  settings: GithubSettings
  onOpenSettings: () => void
  page?: AppPage
  onPage?: (page: AppPage) => void
}

export function repoUrl(settings: GithubSettings): string {
  const { owner, name } = parseRepo(settings.repo)
  if (!owner || !name) return 'https://github.com/shalom-lab/publish'
  return `https://github.com/${owner}/${name}`
}

export function TopBar({ settings, onOpenSettings, page, onPage }: Props) {
  const href = repoUrl(settings)

  return (
    <div className="top-bar">
      {onPage ? (
        <div className="page-tabs" role="tablist" aria-label="页面">
          <button
            type="button"
            role="tab"
            aria-selected={page === 'pubs'}
            className={`page-tab ${page === 'pubs' ? 'active' : ''}`}
            onClick={() => onPage('pubs')}
          >
            发表
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={page === 'bio'}
            className={`page-tab ${page === 'bio' ? 'active' : ''}`}
            onClick={() => onPage('bio')}
          >
            简介
          </button>
        </div>
      ) : (
        <span />
      )}
      <div className="top-bar-actions">
        <a className="btn ghost top-bar-link" href={href} target="_blank" rel="noreferrer">
          数据仓库
        </a>
        <button type="button" className="btn secondary" onClick={onOpenSettings}>
          设置
        </button>
      </div>
    </div>
  )
}
