import type { Publication, PublicationKey } from '../types'
import { fieldText } from './publicationDetails'
import { authorInfo, doiOf } from './insights'
import { COLUMNS } from './columns'
import { copyText } from './copy'

export interface Template { name: string; body: string }
export interface Segment { text: string; bold?: boolean; sup?: boolean }
export interface FormatOptions { bold: boolean; annotate: boolean }

export const presets: Template[] = [
  { name: '简历', body: '{全部作者}. {题目}. {刊物}, {年卷期页}.' },
  { name: '项目申报', body: '{题目}，{刊物}，{年份}，{收录}，{中科院分区}，{影响因子}，{本人身份}，{署名排名}' },
  { name: '成果清单', body: '{年份}｜{题目}｜{刊物}｜{本人身份}｜{收录}｜{中科院分区}' },
  { name: '中文期刊引文', body: '{全部作者}. {题目}[J]. {刊物}, {年卷期页}.' },
  { name: '英文期刊引文', body: '{全部作者}. {题目}. {刊物}. {英文年卷期页}. {DOI链接}' },
]

const fields = new Map<string, PublicationKey>(COLUMNS.map((col) => [col.label, col.key]))
fields.set('年份', 'year')
export const placeholders = ['本人姓名', '本人身份', 'DOI', '年卷期页', '影响因子', '署名排名',
  '英文年卷期页', 'DOI链接', ...fields.keys()]

export function loadTemplates(): Template[] {
  try {
    const items = JSON.parse(localStorage.getItem('publish-templates') || '[]')
    return Array.isArray(items) ? items.filter((item) =>
      typeof item?.name === 'string' && typeof item?.body === 'string') : []
  } catch {
    return []
  }
}

function source(p: Publication, english: boolean) {
  const volume = p.volume + (p.issue ? '(' + p.issue + ')' : '')
  const base = [p.year, volume].filter(Boolean).join(english ? ';' : ', ')
  return [base, p.pages].filter(Boolean).join(english ? ':' : ': ')
}

export function formatRecord(p: Publication, template: Template, options: FormatOptions): Segment[] {
  const { names, index, roles, me } = authorInfo(p)
  const doi = doiOf(p)
  const extra: Record<string, string> = {
    本人身份: roles.join('、') || (me ? '其他作者' : ''),
    DOI: doi, DOI链接: doi ? 'https://doi.org/' + doi : '',
    年卷期页: source(p, false), 英文年卷期页: source(p, true),
    影响因子: p.impactFactor ? 'IF ' + p.impactFactor : '',
    署名排名: p.rank ? '本人排名 ' + fieldText(p, 'rank') : '',
  }
  const segments: Segment[] = []
  const append = (text: string, own = false) => {
    if (!text) return
    segments.push({ text, bold: own && options.bold })
    if (own && options.annotate && roles.length) {
      segments.push({ text: '（' + roles.join('、') + '）', sup: true })
    }
  }
  const tokens = template.body.split(/(\{[^{}\n]+\})/g)
  const builtin = presets.includes(template)
  let pending = ''
  for (const [i, token] of tokens.entries()) {
    if (i % 2 === 0) {
      pending = token
      if (!builtin) append(token)
      continue
    }
    const label = token.slice(1, -1)
    const key = fields.get(label)
    let value = key ? fieldText(p, key) : Object.hasOwn(extra, label) ? extra[label] : ''
    if (label === '本人姓名') value = me
    if (label === '全部作者' && !names.length && builtin) value = p.firstAuthor
    if (!value) continue
    if (builtin && segments.length) {
      const last = segments.at(-1)!.text
      append(/[.。?!？！]$/.test(last) && pending.startsWith('.') ? pending.slice(1) : pending)
    }
    if (label === '全部作者' && names.length) {
      const pieces = p.authors.split(/([,，;；]\s*)/g)
      let position = 0
      for (const [part, text] of pieces.entries()) {
        const isName = part % 2 === 0 && Boolean(text.trim())
        append(text, isName && position === index)
        if (isName) position++
      }
    } else {
      const own = ['本人姓名', '第一作者', '通讯作者'].includes(label) && value.trim() === me
      append(value, own)
    }
  }
  if (builtin && segments.length && (pending === '.' || template.name === '英文期刊引文' && !doi)
    && !/[.。?!？！]$/.test(segments.at(-1)!.text)) append('.')
  return segments
}

export async function copyFormatted(records: Segment[][]): Promise<'rich' | 'plain' | 'failed'> {
  const text = records.map((line) => line.map((part) => part.text).join('')).join('\n')
  if (!text.trim()) return 'failed'
  try {
    const container = document.createElement('div')
    for (const line of records) {
      const p = document.createElement('p')
      for (const part of line) {
        const el = document.createElement(part.bold ? 'strong' : part.sup ? 'sup' : 'span')
        const pieces = part.text.split(/\r?\n/)
        pieces.forEach((piece, index) => {
          if (index) el.append(document.createElement('br'))
          el.append(piece)
        })
        p.append(el)
      }
      container.append(p)
    }
    await navigator.clipboard.write([new ClipboardItem({
      'text/plain': new Blob([text], { type: 'text/plain' }),
      'text/html': new Blob([container.innerHTML], { type: 'text/html' }),
    })])
    return 'rich'
  } catch {
    return await copyText(text) ? 'plain' : 'failed'
  }
}
