import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  titleId: string
  onClose: () => void
  disableClose?: boolean
  maxWidthClass?: string
  alignClass?: string
  children: ReactNode
}

export default function ModalDialog({
  titleId,
  onClose,
  disableClose = false,
  maxWidthClass = 'sm:max-w-lg',
  alignClass = 'place-items-end p-0 sm:place-items-center sm:p-4',
  children,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disableClose) {
        event.preventDefault()
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      previousFocus?.focus()
    }
  }, [onClose, disableClose])

  return (
    <div className={`fixed inset-0 z-50 grid ${alignClass}`}>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close dialog"
        disabled={disableClose}
        onClick={() => {
          if (!disableClose) onClose()
        }}
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative z-10 max-h-[94vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl outline-none focus-visible:ring-2 focus-visible:ring-teal-600 sm:rounded-3xl ${maxWidthClass}`}
      >
        {children}
      </div>
    </div>
  )
}
