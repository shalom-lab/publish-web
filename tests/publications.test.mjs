import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'

// Use the same TS module resolution as the application without opening a port.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
after(() => vite.close())
const { auditRecords, authorInfo, impactBands, matchesFilters, zoneOf, isSci } =
  await vite.ssrLoadModule('/src/lib/insights.ts')
const { formatRecord, presets } = await vite.ssrLoadModule('/src/lib/templates.ts')
const { detailGroups, groupText, publicationText } = await vite.ssrLoadModule('/src/lib/publicationDetails.ts')
const { applyPublicationEdit, createEmptyPublication, syncDerivedFields, updateAuthors, updateAuthorship } =
  await vite.ssrLoadModule('/src/lib/publication.ts')

const paper = {
  ...createEmptyPublication(),
  title: '测试论文', authors: '张三，李四；王五', rank: 2, authorTotal: 3,
  coFirst: true, isFirstAuthor: true, isCorresponding: true, journal: '期刊',
  indexing: 'SCI收录', year: '2025', date: '2025-10', impactFactor: '5', cas: '医学二区',
  online: 'https://doi.org/10.0000/Abcd', pdfFull: 'paper/a.pdf', pdfFirst: 'paper/b.pdf',
}
const options = { bold: true, annotate: true }
const plain = (parts) => parts.map((part) => part.text).join('')

test('rank identifies exactly one name even when names repeat', () => {
  const pub = { ...paper, authors: 'A, A; B' }
  const parts = formatRecord(pub, presets[0], options)
  assert.equal(parts.filter((part) => part.bold).length, 1)
  assert.match(plain(parts), /^A, A（共同第一作者、通讯作者）; B/)
  for (const bad of [{ rank: 5 }, { authorTotal: 4 }, { rank: null }]) {
    const input = { ...pub, ...bad }
    assert.equal(authorInfo(input).me, '')
    assert.ok(!formatRecord(input, presets[0], options).some((part) => part.bold))
    assert.ok(auditRecords([input], 'unavailable').get(pub.id).some((issue) => issue.kind === 'author'))
  }
})

test('templates handle multiline content, missing fields, and punctuation', () => {
  const template = { name: '自选', body: '{年份} / {本人姓名}\n{DOI}' }
  assert.equal(plain(formatRecord(paper, template, { bold: false, annotate: false })), '2025 / 李四\n10.0000/Abcd')
  const sparse = { ...paper, title: 'Test?', impactFactor: '', cas: '', online: '' }
  assert.ok(!plain(formatRecord(sparse, presets[1], options)).includes('，，'))
  assert.match(plain(formatRecord(sparse, presets[4], options)), /Test\? 期刊\. 2025\.$/)
  assert.equal(plain(formatRecord(createEmptyPublication(), presets[0], options)), '')
})

test('IF bands never overlap, zero differs from a missing value', () => {
  for (const [i, raw] of ['0', '3', '5', '10', '15', ''].entries()) {
    const matches = impactBands.filter((band) => matchesFilters({ ...paper, impactFactor: raw }, { band }, []))
    assert.deepEqual(matches, [impactBands[i]])
  }
  assert.equal(matchesFilters({ ...paper, impactFactor: '' }, { min: '0' }, []), false)
})

test('compound filters combine year, impact, zone, journal, roles and audit results', () => {
  const filter = { from: '2025', to: '2025', zone: '2区', min: '5', max: '5', journal: '期刊', role: 'co', check: 'pdf' }
  assert.equal(zoneOf(paper), '2区')
  assert.equal(isSci({ ...paper, indexing: 'SCI收录' }), true)
  assert.equal(isSci({ ...paper, indexing: 'SSCI' }), false)
  assert.equal(matchesFilters(paper, filter, [{ kind: 'pdf' }]), true)
  assert.equal(matchesFilters(paper, filter, []), false)
  assert.equal(matchesFilters({ ...paper, coFirst: false }, filter, [{ kind: 'pdf' }]), false)
  assert.equal(matchesFilters({ ...paper, year: '' }, { to: '2025' }, []), false)
})

test('duplicates are flagged on both records, PDF checks require a complete inventory', () => {
  const b = { ...paper, id: 'b', online: 'doi:10.0000/abcd', title: '测试 论文。' }
  const records = [paper, b]
  const both = auditRecords(records, 'unavailable')
  for (const id of [paper.id, b.id]) assert.deepEqual(both.get(id).map((i) => i.kind), ['duplicate', 'duplicate'])
  const paths = new Set(['public/paper/a.pdf'])
  assert.match(auditRecords([paper], paths).get(paper.id)[0].message, /首页/)
  paths.add('paper/b.pdf')
  assert.deepEqual(auditRecords([paper], paths).get(paper.id), [])
})

test('form changes refresh derived fields and preserve imported RIS', () => {
  const initial = syncDerivedFields(paper)
  const next = applyPublicationEdit(initial, { ...initial, date: '2026-02' })
  assert.equal(next.year, '2026')
  assert.match(next.ris, /PY  - 2026/)
  const imported = { ...initial, ris: 'custom RIS' }
  assert.equal(applyPublicationEdit(imported, { ...imported, title: 'new title' }).ris, imported.ris)
})

test('preview keeps empty field positions without adding blanks to copied text', () => {
  const blank = createEmptyPublication()
  const layout = (record) => detailGroups(record, true).map(({ title, fields }) =>
    [title, fields.map(({ key }) => key)])
  assert.deepEqual(layout(blank), layout(paper))
  const keys = layout(blank).flatMap(([, keys]) => keys)
  assert.deepEqual(keys.sort(), Object.keys(blank).filter((key) => key !== 'title').sort())
  assert.deepEqual(detailGroups(paper, true).map(groupText).filter(Boolean), detailGroups(paper).map(groupText))
  assert.ok(!publicationText(paper).includes('页码：'))
  assert.ok(publicationText(blank).includes('是否共一：否'))
})

test('draft copies use the edited values without changing the source or raw inputs', () => {
  const initial = syncDerivedFields(paper)
  const draft = { ...initial, title: '新题目', date: '2027-04', citations: '0' }
  const preview = applyPublicationEdit(initial, draft)
  const text = publicationText(preview)
  assert.match(text, /题目：新题目/)
  assert.match(text, /年份：2027/)
  assert.match(text, /引用次数：0/)
  assert.match(text, /TI  - 新题目/)
  assert.equal(initial.title, paper.title)
  assert.equal(draft.ris, initial.ris)
})

test('author edits update inferred fields without overwriting manual values', () => {
  const first = updateAuthors(createEmptyPublication(), '张三，李四；王五')
  assert.equal(first.firstAuthor, '张三')
  assert.equal(first.authorTotal, 3)
  const second = updateAuthors(first, 'Li X, Wang Y')
  assert.equal(second.firstAuthor, 'Li X')
  assert.equal(second.authorTotal, 2)
  const custom = updateAuthors({ ...second, firstAuthor: 'X. Li', authorTotal: 10 }, 'Wang Y')
  assert.equal(custom.firstAuthor, 'X. Li')
  assert.equal(custom.authorTotal, 10)
  assert.equal(updateAuthors(second, '').authorTotal, null)
})

test('co-first authorship is linked to first author rank', () => {
  const first = updateAuthorship(createEmptyPublication(), 'isFirstAuthor', true)
  assert.equal(first.firstAuthorRank, '1/1')
  const shared = updateAuthorship(first, 'coFirst', true)
  assert.equal(shared.firstAuthorRank, '1/2')
  assert.equal(updateAuthorship(shared, 'coFirst', false).firstAuthorRank, '1/1')
  const removed = updateAuthorship(shared, 'isFirstAuthor', false)
  assert.equal(removed.coFirst, false)
  assert.equal(removed.firstAuthorRank, '')
  assert.equal(updateAuthorship(removed, 'coFirst', true).isFirstAuthor, true)
})
