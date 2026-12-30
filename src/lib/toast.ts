const messages = new EventTarget()

export function toast(message: string) {
  messages.dispatchEvent(new CustomEvent('toast', { detail: message }))
}

export function subscribeToasts(onMessage: (message: string) => void) {
  const listener = (event: Event) => onMessage((event as CustomEvent<string>).detail)
  messages.addEventListener('toast', listener)
  return () => messages.removeEventListener('toast', listener)
}
