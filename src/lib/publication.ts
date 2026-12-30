import type { Publication } from '../types'
import { buildPdfPaths } from './pdfName'
import { generateRis } from './ris'

export function splitAuthorList(authors: string): string[] {
  if (!authors.trim()) return []
  return authors
    .replace(/，/g, ',')
    .replace(/；/g, ';')
    .split(/[,;]/)
    .map((a) => a.trim())
    .filter(Boolean)
}

/** Keep inferred values in sync without replacing manual corrections. */
export function updateAuthors(pub: Publication, authors: string): Publication {
  const before = splitAuthorList(pub.authors)
  const after = splitAuthorList(authors)
  return {
    ...pub,
    authors,
    firstAuthor: !pub.firstAuthor || pub.firstAuthor === before[0] ? after[0] ?? '' : pub.firstAuthor,
    authorTotal: pub.authorTotal == null || pub.authorTotal === before.length ? after.length || null : pub.authorTotal,
  }
}

export function updateAuthorship(pub: Publication, key: 'isFirstAuthor' | 'coFirst', checked: boolean): Publication {
  const isFirstAuthor = key === 'isFirstAuthor' ? checked : checked || pub.isFirstAuthor
  const coFirst = key === 'coFirst' ? checked : checked && pub.coFirst
  let firstAuthorRank = pub.firstAuthorRank
  if (!isFirstAuthor) firstAuthorRank = ''
  else if (!coFirst) firstAuthorRank = '1/1'
  else if (!firstAuthorRank || firstAuthorRank === '1/1') firstAuthorRank = '1/2'
  return { ...pub, isFirstAuthor, coFirst, firstAuthorRank }
}

export function lastAuthor(authors: string): string {
  const list = splitAuthorList(authors)
  return list[list.length - 1] ?? ''
}

export function rankDisplay(pub: Pick<Publication, 'rank' | 'authorTotal'>): string {
  if (pub.rank == null) return ''
  if (pub.authorTotal == null) return String(pub.rank)
  return `${pub.rank}/${pub.authorTotal}`
}

export function defaultFirstAuthorRank(pub: Pick<Publication, 'isFirstAuthor' | 'coFirst' | 'firstAuthorRank'>): string {
  if (pub.firstAuthorRank?.trim()) return pub.firstAuthorRank.trim()
  if (!pub.isFirstAuthor) return ''
  return pub.coFirst ? '1/2' : '1/1'
}

export function splitPubmedAndOnline(pubmed: string, online: string): { pubmed: string; online: string } {
  const p = (pubmed || '').trim()
  const o = (online || '').trim()
  if (o) return { pubmed: p.includes('pubmed') ? p : p.includes('doi.org') ? '' : p, online: o || (p.includes('doi.org') ? p : '') }
  if (/pubmed\.ncbi\.nlm\.nih\.gov/i.test(p)) return { pubmed: p, online: '' }
  if (/doi\.org/i.test(p)) return { pubmed: '', online: p }
  return { pubmed: p, online: '' }
}

export function createEmptyPublication(): Publication {
  const id = 'pub_' + (crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(3)).join('_'))
  const base: Publication = {
    id,
    date: '',
    year: '',
    title: '',
    journal: '',
    volume: '',
    issue: '',
    pages: '',
    impactFactor: '',
    cas: '',
    indexing: '',
    firstAuthor: '',
    authors: '',
    isFirstAuthor: false,
    coFirst: false,
    firstAuthorRank: '',
    isCorresponding: false,
    correspondingAuthor: '',
    rank: null,
    authorTotal: null,
    myContribution: '',
    citations: '',
    pubmed: '',
    online: '',
    pdfFull: '',
    pdfFirst: '',
    ris: '',
  }
  return base
}

export function syncDerivedFields(pub: Publication): Publication {
  const year = pub.year || (pub.date.match(/(\d{4})/)?.[1] ?? '')
  const links = splitPubmedAndOnline(pub.pubmed, pub.online)
  let correspondingAuthor = pub.correspondingAuthor.trim()
  if (!correspondingAuthor || /[;；,]/.test(correspondingAuthor)) {
    correspondingAuthor = lastAuthor(pub.authors) || correspondingAuthor.split(/[;；,]/).pop()?.trim() || correspondingAuthor
  }
  const withYear = {
    ...pub,
    year,
    ...links,
    correspondingAuthor,
    firstAuthorRank: defaultFirstAuthorRank(pub),
  }
  const paths = buildPdfPaths(withYear)
  const next = {
    ...withYear,
    pdfFull: pub.pdfFull || paths.pdfFull,
    pdfFirst: pub.pdfFirst || paths.pdfFirst,
  }
  return { ...next, ris: pub.ris?.trim() ? pub.ris : generateRis(next) }
}

export function dateSortKey(date: string, year: string): string {
  const m = date?.match(/(\d{4})\D+(\d{1,2})/)
  if (m) return `${m[1]}${m[2].padStart(2, '0')}`
  if (year) return `${year}00`
  return '000000'
}

/** Preserve imported RIS and refresh only the auto-generated record. */
export function applyPublicationEdit(initial: Publication, form: Publication) {
  const generated = form.ris === initial.ris && initial.ris === generateRis(initial)
  const year = initial.date !== form.date ? form.date.match(/\d{4}/)?.[0] ?? '' : form.year
  return syncDerivedFields({ ...form, year, ris: generated ? '' : form.ris })
}
