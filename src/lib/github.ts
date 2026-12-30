import type { GithubSettings } from '../types'
import { BIO_PATH, DATA_PATH } from '../types'

/** 应用简称。扁平键，不要把多个 secret 塞进一个 JSON。 */
export const APP_SLUG = 'publish'
export const REPO_KEY = `gh-${APP_SLUG}-repo`
export const TOKEN_KEY = `gh-${APP_SLUG}-token`
export const DEFAULT_REPO = 'shalom-lab/publish'
const BRANCH = 'main'

export function maskToken(token: string): string {
  const t = token.trim()
  if (t.length <= 4) return t ? '••••' : ''
  return `••••${t.slice(-4)}`
}

export function parseRepo(repo: string): { owner: string; name: string } {
  const trimmed = repo
    .trim()
    .replace(/^https?:\/\/github\.com\//, '')
    .replace(/\.git$/, '')
    .replace(/\/$/, '')
  const [owner, name] = trimmed.split('/')
  return { owner: (owner || '').trim(), name: (name || '').trim() }
}

export function secretsPersisted(): { repo: boolean; token: boolean } {
  try {
    return {
      repo: Boolean(localStorage.getItem(REPO_KEY)?.trim()),
      token: Boolean(localStorage.getItem(TOKEN_KEY)?.trim()),
    }
  } catch {
    return { repo: false, token: false }
  }
}

export function loadSettings(): GithubSettings {
  try {
    const repo = (localStorage.getItem(REPO_KEY) || '').trim()
    const token = (localStorage.getItem(TOKEN_KEY) || '').trim()
    return { repo: repo || DEFAULT_REPO, token }
  } catch {
    return { repo: DEFAULT_REPO, token: '' }
  }
}

export function saveSettings(settings: GithubSettings): void {
  const repo = settings.repo.trim()
  const token = settings.token.trim()
  if (repo) localStorage.setItem(REPO_KEY, repo)
  else localStorage.removeItem(REPO_KEY)
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export function clearSettings(): void {
  localStorage.removeItem(REPO_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

function authHeaders(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

function repoCoords(settings: GithubSettings): { owner: string; name: string; token: string } {
  const { owner, name } = parseRepo(settings.repo)
  if (!owner || !name) throw new Error('仓库格式应为 owner/repo')
  const token = settings.token.trim()
  if (!token) throw new Error('缺少 Token')
  return { owner, name, token }
}

function shortErr(status: number, body: string, path = DATA_PATH): string {
  const clipped = body.replace(/\s+/g, ' ').slice(0, 180)
  if (status === 409) return '远端论文已更新，本次未保存。请先备份本地修改，再重新加载。'
  if (status === 401 || status === 403) return '无法访问仓库，请检查 Token 权限与仓库名'
  if (status === 404) return `未找到文件 (${status})：${path}`
  return `请求失败 (${status}): ${clipped}`
}

export interface FileContentResult {
  content: string
  sha: string
}

export async function getFileContent(
  settings: GithubSettings,
  path: string = DATA_PATH,
): Promise<FileContentResult> {
  const { owner, name, token } = repoCoords(settings)
  const url = `https://api.github.com/repos/${owner}/${name}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(BRANCH)}`
  const res = await fetch(url, { headers: authHeaders(token) })
  if (!res.ok) throw new Error(shortErr(res.status, await res.text(), path))
  const data = (await res.json()) as { content: string; encoding: string; sha: string }
  const decoded = decodeURIComponent(
    atob(data.content.replace(/\n/g, ''))
      .split('')
      .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join(''),
  )
  return { content: decoded, sha: data.sha }
}

export async function putFileContent(
  settings: GithubSettings,
  content: string,
  sha: string,
  message: string,
  path: string = DATA_PATH,
): Promise<string> {
  const { owner, name, token } = repoCoords(settings)
  const url = `https://api.github.com/repos/${owner}/${name}/contents/${path}`
  const encoded = btoa(
    encodeURIComponent(content).replace(/%([0-9A-F]{2})/g, (_, p1) =>
      String.fromCharCode(parseInt(p1, 16)),
    ),
  )
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...authHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      content: encoded,
      sha,
      branch: BRANCH,
    }),
  })
  if (!res.ok) throw new Error(shortErr(res.status, await res.text(), path))
  const data = (await res.json()) as { content: { sha: string } }
  return data.content.sha
}

function encodeRepoPath(path: string): string {
  return path
    .replace(/^\//, '')
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/')
}

/** Data stores `paper/x.pdf`; on GitHub the file lives in `public/paper/`. */
export function candidatePdfRepoPaths(relativePath: string): string[] {
  const p = relativePath.replace(/^\//, '')
  const out: string[] = []
  if (p.startsWith('paper/')) out.push(`public/${p}`, p)
  else if (p.startsWith('public/')) out.push(p, p.replace(/^public\//, ''))
  else out.push(p, `public/paper/${p}`, `paper/${p}`)
  return [...new Set(out)]
}

export async function fetchRepoRawBlob(settings: GithubSettings, path: string): Promise<Blob> {
  const { owner, name, token } = repoCoords(settings)
  const url = `https://api.github.com/repos/${owner}/${name}/contents/${encodeRepoPath(path)}?ref=${encodeURIComponent(BRANCH)}`
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github.raw',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  })
  if (!res.ok) throw new Error(shortErr(res.status, await res.text(), path))
  return res.blob()
}

export async function fetchPdfFromRepo(
  settings: GithubSettings,
  relativePath: string,
): Promise<Blob | null> {
  if (!relativePath) return null
  for (const path of candidatePdfRepoPaths(relativePath)) {
    try {
      const blob = await fetchRepoRawBlob(settings, path)
      if (blob.size < 8) continue
      const head = await blob.slice(0, 8).text()
      if (head.startsWith('{') || head.startsWith('<')) continue
      if (head.startsWith('%PDF') || blob.type.includes('pdf') || blob.size > 256) {
        return blob.type.includes('pdf') ? blob : new Blob([blob], { type: 'application/pdf' })
      }
    } catch {
      /* try next path */
    }
  }
  return null
}

export async function probeConnection(settings: GithubSettings): Promise<void> {
  await getFileContent(settings)
}

export async function loadBioMarkdown(settings: GithubSettings): Promise<string> {
  const file = await getFileContent(settings, BIO_PATH)
  return file.content
}

export async function loadPublicationsJson(
  settings: GithubSettings,
): Promise<{ publications: unknown; sha: string }> {
  const file = await getFileContent(settings)
  const parsed = JSON.parse(file.content) as unknown
  return { publications: parsed, sha: file.sha }
}

export async function savePublicationsJson(
  settings: GithubSettings,
  data: unknown,
  sha: string | null,
): Promise<string> {
  const content = JSON.stringify(data, null, 2) + '\n'
  if (!sha) throw new Error('请先加载论文，再保存修改')
  return putFileContent(settings, content, sha, 'chore: update publications.json via BYOK')
}

/** Only compare paths when GitHub returned the complete tree. */
export async function loadPdfInventory(settings: GithubSettings): Promise<Set<string>> {
  const { owner, name, token } = repoCoords(settings)
  const res = await fetch(`https://api.github.com/repos/${owner}/${name}/git/trees/${BRANCH}?recursive=1`,
    { headers: authHeaders(token) })
  if (!res.ok) throw new Error('无法核对文件')
  const data = await res.json() as { truncated: boolean; tree: { type: string; path: string }[] }
  if (data.truncated || !Array.isArray(data.tree)) throw new Error('文件列表不完整')
  return new Set(data.tree.filter((file) => file.type === 'blob').map((file) => file.path))
}
