import { useEffect, useState } from 'react'
import type { GithubSettings } from '../types'
import {
  clearSettings,
  DEFAULT_REPO,
  maskToken,
  probeConnection,
  REPO_KEY,
  saveSettings,
  secretsPersisted,
  TOKEN_KEY,
} from '../lib/github'

interface Props {
  open: boolean
  settings: GithubSettings
  onChange: (s: GithubSettings) => void
  onClose: () => void
  onSaved?: (s: GithubSettings) => void
  onClearToken?: () => void
}

export function SettingsModal({ open, settings, onChange, onClose, onSaved, onClearToken }: Props) {
  const [repo, setRepo] = useState(settings.repo || DEFAULT_REPO)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setRepo(settings.repo || DEFAULT_REPO)
    setToken('')
    setError('')
    setBusy(false)
  }, [open, settings.repo])

  if (!open) return null

  const persisted = secretsPersisted()
  const savedToken = settings.token.trim()

  const save = async () => {
    const nextToken = token.trim() || savedToken
    const next = { repo: repo.trim(), token: nextToken }
    if (!next.repo || !next.token) {
      setError('请填写仓库和 Token')
      return
    }
    setBusy(true)
    setError('')
    try {
      await probeConnection(next)
      saveSettings(next)
      onChange(next)
      onSaved?.(next)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '连接失败')
    } finally {
      setBusy(false)
    }
  }

  const clear = () => {
    if (!window.confirm('清除后需要重新填写仓库和 Token，页面上的论文也会清空。继续？')) return
    clearSettings()
    onClose()
    if (onClearToken) {
      onClearToken()
      return
    }
    const next = { repo: DEFAULT_REPO, token: '' }
    onChange(next)
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>BYOK 设置</h2>
          <button type="button" className="btn ghost" onClick={onClose}>
            关闭
          </button>
        </header>
        <p className="hint">
          {persisted.token ? `已保存 ${maskToken(savedToken)}` : '未设置'}。可在此填写，也可事先写入 localStorage；启动会自动读。
        </p>
        <div className="form-grid">
          <label className="full">
            数据仓库
            <input
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder="owner/repo"
              autoComplete="off"
            />
          </label>
          <label className="full">
            GitHub Personal Access Token
            <input
              type="password"
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={savedToken ? '留空则保持已保存的 Token' : 'ghp_…'}
            />
          </label>
        </div>
        <p className="hint">
          键名 <code>{REPO_KEY}</code>、<code>{TOKEN_KEY}</code>。私有数据仓需要 Contents 读（保存论文时还需写）。
        </p>
        {error ? <p className="hint">{error}</p> : null}
        <div className="row-actions end" style={{ marginTop: 12 }}>
          <button type="button" className="btn ghost" onClick={clear} disabled={!savedToken && !persisted.token}>
            清除
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>
            {busy ? '正在验证…' : '保存'}
          </button>
        </div>
      </div>
    </div>
  )
}
