import { create } from 'zustand'
import { useEffect } from 'react'

interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
}

interface ToastState {
  toasts: Toast[]
  push: (text: string, tone?: Toast['tone']) => void
  dismiss: (id: number) => void
}

let nextId = 1

export const useToasts = create<ToastState>()((set) => ({
  toasts: [],
  push: (text, tone = 'info') => set((state) => ({ toasts: [...state.toasts, { id: nextId++, text, tone }].slice(-3) })),
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}))

export function notify(text: string, tone: Toast['tone'] = 'info'): void {
  useToasts.getState().push(text, tone)
}

function ToastItem({ toast }: { toast: Toast }) {
  const dismiss = useToasts((state) => state.dismiss)
  useEffect(() => {
    const timer = setTimeout(() => dismiss(toast.id), toast.tone === 'error' ? 7000 : 3200)
    return () => clearTimeout(timer)
  }, [toast, dismiss])
  return (
    <div
      className={`glass pointer-events-auto rounded-control px-3 py-2 text-[13px] ${toast.tone === 'error' ? 'text-bad' : 'text-fg'}`}
    >
      {toast.text}
    </div>
  )
}

/** Polite live region so confirmations reach screen readers without stealing focus. */
export function Toaster() {
  const toasts = useToasts((state) => state.toasts)
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 left-1/2 z-[90] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  )
}
