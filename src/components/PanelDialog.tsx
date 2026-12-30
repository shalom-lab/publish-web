import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function PanelDialog({ title, onClose, children, className = '' }: {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className={'modal panel-dialog ' + className} aria-label={title} ref={ref}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="dialog-inner">
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="detail-icon" type="button" aria-label="关闭窗口" onClick={onClose}><X size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
