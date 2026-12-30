import { useState } from 'react'
import type { GithubSettings } from '../types'
import { DEFAULT_REPO, probeConnection, saveSettings } from '../lib/github'

interface Props {
  settings: GithubSettings
  onUnlocked: (settings: GithubSettings) => void
  onOpenSettings: () => void
}

export function AuthGate({ settings, onUnlocked, onOpenSettings }: Props) {
  const [repo, setRepo] = useState(settings.repo || DEFAULT_REPO)
  const [token, setToken] = useState(settings.token || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const unlock = async () => {
    const next = { repo: repo.trim(), token: token.trim() }
    if (!next.repo || !next.token) return
    setBusy(true)
    setError('')
    try {
      await probeConnection(next)
      saveSettings(next)
      onUnlocked(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : '连接失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-gate">
      <div className="auth-card">
        <div className="auth-lock" aria-hidden>
          <span className="auth-lock-shackle" />
          <span className="auth-lock-body" />
        </div>
        <h1>发表记录已锁定</h1>
        <p className="auth-desc">
          连接 GitHub 仓库查看论文。访问令牌仅保存在当前浏览器。
        </p>
        <label className="auth-label">
          数据仓库
          <input
            value={repo}
            autoComplete="off"
            onChange={(e) => setRepo(e.target.value)}
            placeholder="owner/repo"
          />
        </label>
        <label className="auth-label">
          GitHub Token
          <input
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void unlock()
            }}
            placeholder="ghp_… 或 github_pat_…"
          />
        </label>
        {error ? <p className="hint">{error}</p> : null}
        <div className="auth-actions">
          <button type="button" className="btn primary" disabled={!repo.trim() || !token.trim() || busy} onClick={() => void unlock()}>
            {busy ? '正在验证…' : '保存并加载'}
          </button>
          <button type="button" className="btn ghost" onClick={onOpenSettings}>
            仓库设置
          </button>
        </div>
      </div>
    </div>
  )
}
