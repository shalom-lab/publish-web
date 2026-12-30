export async function copyText(text: string): Promise<boolean> {
  if (!text?.trim()) return false
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    const previous = document.activeElement
    try {
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.left = '-9999px'
      const host = document.querySelector('dialog[open]') ?? document.body
      host.appendChild(ta)
      ta.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      ta.remove()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }
}
