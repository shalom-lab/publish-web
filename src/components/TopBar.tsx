import type { GithubSettings } from '../types'
import { parseRepo } from '../lib/github'

interface Props {
  settings: GithubSettings
  onOpenSettings: () => void
}

export function repoUrl(settings: GithubSettings): string {
  const { owner, name } = parseRepo(settings.repo)
  if (!owner || !name) return 'https://github.com/shalom-lab/publish'
  return `https://github.com/${owner}/${name}`
}

export function TopBar({ settings, onOpenSettings }: Props) {
  const href = repoUrl(settings)

  return (
    <div className="top-bar">
      <a className="btn ghost top-bar-link" href={href} target="_blank" rel="noreferrer">
        数据仓库
      </a>
      <button type="button" className="btn secondary" onClick={onOpenSettings}>
        设置
      </button>
    </div>
  )
}
