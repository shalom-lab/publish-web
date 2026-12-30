import { useState } from 'react'
import type { GithubSettings } from '../types'
import { ConfirmDialog } from './ConfirmDialog'
import {
  clearSettings,
  DEFAULT_REPO,
  maskToken,
  probeConnection,
  saveSettings,
} from '../lib/github'

interface Props {
  dirty?: boolean
  open: boolean
  settings: GithubSettings
  onChange: (s: GithubSettings) => void
  onClose: () => void
  onSaved?: (s: GithubSettings) => void
  onClearToken?: () => void
}

export function SettingsModal(props: Props) {
  return props.open ? <SettingsForm {...props} /> : null
}

function SettingsForm({ dirty, settings, onChange, onClose, onSaved, onClearToken }: Props) {
  const [repo, setRepo] = useState(settings.repo || DEFAULT_REPO)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [discardOpen, setDiscardOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)

  const savedToken = settings.token.trim()

  const save = async () => {
    const nextToken = token.trim() || savedToken
    const next = { repo: repo.trim(), token: nextToken }
    if (!next.repo || !next.token) {
      setError('请填写仓库和 Token')
      return
    }
    if (dirty && !discardOpen) {
      setDiscardOpen(true)
      return
    }
    setDiscardOpen(false)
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
    <div className="modal-backdrop" onClick={() => { if (!busy && !clearOpen && !discardOpen) onClose() }}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h2>仓库设置</h2>
          <button type="button" className="btn ghost" disabled={busy} onClick={onClose}>
            关闭
          </button>
        </header>
        <p className="hint">
          {savedToken ? `已解锁 ${maskToken(savedToken)}` : '未设置'}
          。验证通过后保存在当前浏览器。
        </p>
        <div className="form-grid">
          <label className="full">
            数据仓库
            <input
              disabled={busy}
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
              disabled={busy}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder={savedToken ? '留空则保持已保存的 Token' : 'ghp_…'}
            />
          </label>
        </div>
        <p className="hint">
          浏览论文需要仓库读取权限，保存修改还需要写入权限。
        </p>
        {error ? <p className="hint">{error}</p> : null}
        <div className="row-actions end" style={{ marginTop: 12 }}>
          <button type="button" className="btn ghost" onClick={() => setClearOpen(true)} disabled={busy || !savedToken}>
            清除
          </button>
          <button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>
            {busy ? '正在验证…' : '保存'}
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={discardOpen}
        title="保存设置并重新加载？"
        message="连接成功后将重新加载论文，未同步的修改会丢失。"
        hint=""
        confirmLabel="继续"
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => void save()}
      />
      <ConfirmDialog
        open={clearOpen}
        title="清除本机 Token？"
        message="将清除本机连接设置和页面上的论文、简介。未同步的修改会丢失。"
        hint="GitHub 仓库中的文件不受影响。"
        confirmLabel="清除"
        cancelLabel="再想想"
        onCancel={() => setClearOpen(false)}
        onConfirm={clear}
      />
    </div>
  )
}
