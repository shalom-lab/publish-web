import type { Publication } from '../types'
import { candidatePdfRepoPaths } from './github'
import { splitAuthorList } from './publication'

export function authorInfo(pub: Publication) {
  const names = splitAuthorList(pub.authors)
  const index = (pub.rank ?? 0) - 1
  const valid = Number.isInteger(index) && index >= 0 && index < names.length &&
    (pub.authorTotal == null || pub.authorTotal === names.length)
  const roles = [
    pub.coFirst ? '共同第一作者' : pub.isFirstAuthor ? '第一作者' : '',
    pub.isCorresponding ? '通讯作者' : '',
  ].filter(Boolean)
  return { names, index: valid ? index : -1, me: valid ? names[index] : '', roles }
}

export const isSci = (p: Publication) => /\bSCIE?\b/i.test(p.indexing)
export const isFirst = (p: Publication) => p.isFirstAuthor || p.coFirst
export const categories = [
  { label: '全部', matches: () => true },
  { label: 'SCI', matches: isSci },
  { label: '第一作者', matches: isFirst },
  { label: '通讯作者', matches: (p: Publication) => p.isCorresponding },
]

export function zoneOf(pub: Publication) {
  const zone = pub.cas?.match(/([1-4一二三四])\s*区/)?.[1]
  if (!zone) return pub.cas?.trim() ? '其他' : '未填写'
  return (Number(zone) || '一二三四'.indexOf(zone) + 1) + '区'
}

export function impactOf(pub: Publication) {
  const raw = String(pub.impactFactor ?? '').trim()
  const value = Number(raw)
  return raw && Number.isFinite(value) && value >= 0 ? value : null
}

export const impactBands = ['IF < 3', '3 ≤ IF < 5', '5 ≤ IF < 10', '10 ≤ IF < 15', 'IF ≥ 15', 'IF 未填写或无效']

export function impactBand(pub: Publication) {
  const value = impactOf(pub)
  if (value === null) return impactBands[5]
  return impactBands[[3, 5, 10, 15, Infinity].findIndex((limit) => value < limit)]
}

export function doiOf(pub: Publication) {
  return pub.online?.trim().match(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/[^?#\s]+)/i)?.[1] ?? ''
}

export type Issue = { kind: 'missing' | 'duplicate' | 'author' | 'pdf'; message: string }
export type Inventory = Set<string> | 'loading' | 'unavailable'

export function auditRecords(pubs: Publication[], inventory: Inventory) {
  const issues = new Map<string, Issue[]>()
  const byKey = new Map<string, string[]>()
  for (const p of pubs) {
    const list: Issue[] = []
    const missing = [
      !p.title?.trim() && '题目', !p.journal?.trim() && '期刊', !/^\d{4}$/.test(p.year) && '年份',
      !p.authors?.trim() && '作者', !p.indexing?.trim() && '收录',
      !p.online?.trim() && !p.pubmed?.trim() && '文献链接',
      isSci(p) && impactOf(p) === null && '影响因子', isSci(p) && !p.cas?.trim() && '分区',
    ].filter(Boolean)
    if (missing.length) list.push({ kind: 'missing', message: '待补充：' + missing.join('、') })
    const { names, index } = authorInfo(p)
    if (names.length && (index < 0 || p.authorTotal == null || (p.isFirstAuthor && !p.coFirst && p.rank !== 1))) {
      list.push({ kind: 'author', message: '请核对本人排名、署名身份与作者总数' })
    }
    if (inventory instanceof Set) {
      const absent = [p.pdfFull, p.pdfFirst].map((path, i) =>
        path && candidatePdfRepoPaths(path).some((x) => inventory.has(x)) ? '' : ['全文', '首页'][i])
        .filter(Boolean)
      if (absent.length) list.push({ kind: 'pdf', message: '未找到' + absent.join('、') + ' PDF' })
    }
    issues.set(p.id, list)

    const title = p.title?.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '')
    const doi = doiOf(p).toLowerCase()
    const pmid = p.pubmed?.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d+)/i)?.[1]
    for (const key of [title && '题目:' + title, doi && 'DOI:' + doi, pmid && 'PMID:' + pmid]) {
      if (!key) continue
      const ids = byKey.get(key) ?? []
      ids.push(p.id)
      byKey.set(key, ids)
    }
  }
  for (const [key, ids] of byKey) {
    if (ids.length < 2) continue
    for (const id of ids) {
      issues.get(id)?.push({ kind: 'duplicate', message: ids.length + ' 篇论文的' + key.split(':')[0] + '相同' })
    }
  }
  return issues
}

export const checks = {
  any: '全部待核对', missing: '信息缺失', duplicate: '疑似重复', author: '署名异常', pdf: '缺少 PDF',
}
export const roles = {
  first: '第一作者（含共一）', co: '共同第一作者', corresponding: '通讯作者', other: '其他作者',
}
export interface Filters {
  from?: string
  to?: string
  zone?: string
  band?: string
  min?: string
  max?: string
  role?: keyof typeof roles | ''
  check?: keyof typeof checks | ''
  journal?: string
}

export function matchesFilters(pub: Publication, filters: Filters, issues: Issue[]) {
  const { from, to, zone, min, max, role, check, journal } = filters
  if ((from || to) && !/^\d{4}$/.test(pub.year)) return false
  if (from && pub.year < from || to && pub.year > to) return false
  if (zone && zone !== zoneOf(pub)) return false
  if (filters.band && filters.band !== impactBand(pub)) return false
  const impact = impactOf(pub)
  if (min && (impact === null || impact < Number(min))) return false
  if (max && (impact === null || impact > Number(max))) return false
  if (role === 'first' && !isFirst(pub) || role === 'co' && !pub.coFirst ||
    role === 'corresponding' && !pub.isCorresponding ||
    role === 'other' && (isFirst(pub) || pub.isCorresponding)) return false
  if (journal && pub.journal.trim().toLowerCase() !== journal.toLowerCase()) return false
  return !check || issues.some((issue) => check === 'any' || issue.kind === check)
}
