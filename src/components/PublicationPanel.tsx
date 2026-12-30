import { useState, type ReactNode } from 'react'

interface Props {
  label: string
  compact: boolean
  onClose: () => void
  children: ReactNode
}

export function PublicationPanel({ label, compact, onClose, children }: Props) {
  const [width, setWidth] = useState(() => {
    try { return Number(localStorage.getItem('publish-detail-width')) || 0 } catch { return 0 }
  })
  const resize = (n: number) => {
    const next = Math.round(Math.max(390, Math.min(n, 650, window.innerWidth * 0.48)))
    setWidth(next)
    try { localStorage.setItem('publish-detail-width', String(next)) } catch { /* Session only */ }
  }

  return (
    <>
      {compact && <div className="detail-backdrop" onClick={onClose} />}
      <aside id="publication-details" className="publication-details" aria-label={label}
        role={compact ? 'dialog' : undefined} aria-modal={compact || undefined}
        style={!compact && width ? { width: 'min(' + width + 'px, 48vw)' } : undefined}>
        {!compact && <div className="detail-resize" role="separator" aria-orientation="vertical"
          aria-label="调整详情宽度" tabIndex={0} title="拖动调整宽度"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              resize(e.currentTarget.parentElement!.getBoundingClientRect().right - e.clientX)
            }
          }}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
            e.preventDefault()
            resize(e.currentTarget.parentElement!.offsetWidth + (e.key === 'ArrowLeft' ? 20 : -20))
          }} />}
        {children}
      </aside>
    </>
  )
}
