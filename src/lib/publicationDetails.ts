import type { Publication, PublicationKey } from '../types'
import { COLUMNS } from './columns'
import { rankDisplay } from './publication'

const groups: { title: string; keys: PublicationKey[] }[] = [
  { title: '发表信息', keys: ['journal', 'date', 'year', 'volume', 'issue', 'pages'] },
  { title: '作者与贡献', keys: ['authors', 'firstAuthor', 'correspondingAuthor', 'rank', 'authorTotal',
    'isFirstAuthor', 'coFirst', 'firstAuthorRank', 'isCorresponding', 'myContribution'] },
  { title: '收录与影响', keys: ['indexing', 'cas', 'impactFactor', 'citations'] },
  { title: '链接与文件', keys: ['pubmed', 'online', 'pdfFull', 'pdfFirst'] },
  { title: '文献记录', keys: ['id', 'ris'] },
]

const labels = new Map(COLUMNS.map(({ key, label }) => [key, label]))
labels.set('year', '年份')
labels.set('impactFactor', '当年影响因子')
labels.set('citations', '引用次数')
labels.set('pubmed', 'PubMed')

export function fieldText(pub: Publication, key: PublicationKey): string {
  const value = pub[key]
  if (typeof value === 'boolean') return value ? '是' : '否'
  if (key === 'rank') return rankDisplay(pub)
  return String(value ?? '')
}

export function detailGroups(pub: Publication, includeEmpty = false) {
  return groups.map(({ title, keys }) => ({
    title,
    fields: keys.map((key) => ({ key, label: labels.get(key) ?? key, value: fieldText(pub, key) }))
      .filter(({ value }) => includeEmpty || value.trim()),
  })).filter(({ fields }) => fields.length)
}

export function groupText(group: ReturnType<typeof detailGroups>[number]) {
  const fields = group.fields.filter(({ value }) => value.trim())
  if (!fields.length) return ''
  return ['【' + group.title + '】', ...fields.map(({ label, value, key }) =>
    label + '：' + (key === 'ris' ? '\n' : '') + value)].join('\n')
}

export function publicationText(pub: Publication): string {
  return [
    pub.title && '题目：' + pub.title,
    ...detailGroups(pub).map(groupText),
  ].filter(Boolean).join('\n\n')
}

export function citationText(pub: Publication): string {
  const issue = pub.issue ? '(' + pub.issue + ')' : ''
  const volume = [pub.year || pub.date, pub.volume + issue].filter(Boolean).join(', ')
  const source = [volume, pub.pages].filter(Boolean).join(': ')
  return [pub.authors || pub.firstAuthor, pub.title, pub.journal, source]
    .map((s) => s?.trim()).filter(Boolean)
    .map((s) => /[.。?!？！]$/.test(s) ? s : s + '.').join(' ')
}

export function safeHttpUrl(url: string): string | null {
  try {
    const u = new URL(url)
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href
  } catch {
    // Invalid links remain available as plain text.
  }
  return null
}
