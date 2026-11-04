import { useEffect, useState } from 'react'
import type { GithubSettings } from '../types'
import { ConfirmDialog } from './ConfirmDialog'
import {
  clearSettings,
  DEFAULT_REPO,
  maskToken,
  probeConnection,
  REPO_KEY,
  saveSettings,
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
  const [clearOpen, setClearOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setRepo(settings.repo || DEFAULT_REPO)
    setToken('')
    setError('')
    setBusy(false)
  }, [open, settings.repo])

  if (!open) return null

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
    setClearOpen(false)
    clearSettings()
    onClose()
    if (onClearToken) {
      onClearToken()
      return
    }
    onChange({ repo: DEFAULT_REPO, token: '' })
  }

  return (
    <div className="modal-backdrop" onClick={() => { if (!clearOpen) onClose() }}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>BYOK 设置</h2>
          <button type="button" className="btn ghost" onClick={onClose}>
            关闭
          </button>
        </header>
        <p className="hint">
          {savedToken ? `已解锁 ${maskToken(savedToken)}` : '未设置'}
          。可在此填写，也可事先写入 localStorage；启动会自动读。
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
          <button type="button" className="btn ghost" onClick={() => setClearOpen(true)} disabled={!savedToken}>
            清除
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>
            {busy ? '正在验证…' : '保存'}
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={clearOpen}
        title="清除本机 Token？"
        message="只删除 gh-publish-repo 和 gh-publish-token，页面上的论文和简介会马上消失。"
        hint="不会动其他键。没有这两个键就读不到私有仓，论文也没有放在网页缓存里。"
        confirmLabel="清除"
        cancelLabel="再想想"
        onCancel={() => setClearOpen(false)}
        onConfirm={clear}
      />
    </div>
  )
}
