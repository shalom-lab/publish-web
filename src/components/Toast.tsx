import { subscribeToasts } from '../lib/toast'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

interface ToastItem {
  id: number
  message: string
}

export function ToastHost(): ReactNode {
  const [items, setItems] = useState<ToastItem[]>([])

  useEffect(() => {
    const timers = new Set<number>()
    const unsubscribe = subscribeToasts((message) => {
      const id = Date.now() + Math.random()
      setItems((prev) => [...prev.filter((item) => item.message !== message), { id, message }])
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        setItems((prev) => prev.filter((t) => t.id !== id))
      }, 2800)
      timers.add(timer)
    })
    return () => {
      unsubscribe()
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  if (!items.length) return null
  return (
    <div className="toast-host" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className="toast">
          {t.message}
        </div>
      ))}
    </div>
  )
}
