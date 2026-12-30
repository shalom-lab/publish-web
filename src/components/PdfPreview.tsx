import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { fetchPdfFromRepo } from '../lib/github'
import type { GithubSettings, Publication } from '../types'
import { PanelDialog } from './PanelDialog'

export function PdfPreview({ pub, settings, onClose }: {
  pub: Publication; settings: GithubSettings; onClose: () => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [source, setSource] = useState('')
  const [status, setStatus] = useState('正在加载首页…')
  useEffect(() => {
    let cancelled = false
    let url = ''
    let task: import('pdfjs-dist').PDFDocumentLoadingTask | undefined
    async function render() {
      const file = await fetchPdfFromRepo(settings, pub.pdfFirst)
        ?? await fetchPdfFromRepo(settings, pub.pdfFull)
      if (cancelled) return
      if (!file) {
        setStatus('无法读取 PDF，请检查文件和访问权限。')
        return
      }
      url = URL.createObjectURL(file)
      setSource(url)
      const [pdf, data] = await Promise.all([import('pdfjs-dist'), file.arrayBuffer()])
      if (cancelled) return
      pdf.GlobalWorkerOptions.workerSrc = workerUrl
      task = pdf.getDocument({ data })
      const doc = await task.promise
      const page = await doc.getPage(1)
      const node = canvas.current
      if (!node || cancelled) return
      const size = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(1650 / size.width, 2400 / size.height) })
      node.width = viewport.width
      node.height = viewport.height
      await page.render({ canvas: node, viewport }).promise
      if (!cancelled) setStatus('')
    }
    void render().catch(() => {
      if (!cancelled) setStatus('预览失败，请尝试单独打开 PDF。')
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
      void task?.destroy()
    }
  }, [pub, settings])

  return (
    <PanelDialog title="首页预览" className="pdf-preview" onClose={onClose}>
      {source && <a href={source} target="_blank" rel="noreferrer" className="btn">
        <ExternalLink size={14} />打开 PDF
      </a>}
      {status && <p className="loading" role="status">{status}</p>}
      <canvas ref={canvas} hidden={Boolean(status)} aria-label={pub.title + ' 首页'} />
    </PanelDialog>
  )
}
