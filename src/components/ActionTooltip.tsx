import { cloneElement, useEffect, useRef, useState, type ReactElement, type CSSProperties } from 'react'

interface Props {
  text: string
  children: ReactElement<{ className?: string; style?: CSSProperties }>
}

export default function ActionTooltip({ text, children }: Props) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressTriggeredRef = useRef(false)

  const clearPressTimer = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current)
      pressTimerRef.current = null
    }
  }

  const clearOpenTimer = () => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }

  useEffect(() => {
    const hideOutside = (event: PointerEvent | TouchEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', hideOutside)
    document.addEventListener('touchstart', hideOutside)
    return () => {
      document.removeEventListener('pointerdown', hideOutside)
      document.removeEventListener('touchstart', hideOutside)
      clearPressTimer()
      clearOpenTimer()
    }
  }, [])

  const child = cloneElement(children, {
    className: `${children.props.className ?? ''} select-none`.trim(),
    style: { ...children.props.style, WebkitTouchCallout: 'none' },
  })

  return (
    <div
      ref={wrapperRef}
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onTouchStart={() => {
        clearPressTimer()
        clearOpenTimer()
        longPressTriggeredRef.current = false
        pressTimerRef.current = setTimeout(() => {
          longPressTriggeredRef.current = true
          setOpen(true)
          openTimerRef.current = setTimeout(() => setOpen(false), 2800)
        }, 450)
      }}
      onTouchMove={clearPressTimer}
      onTouchCancel={() => {
        clearPressTimer()
        longPressTriggeredRef.current = false
        setOpen(false)
      }}
      onTouchEnd={() => {
        clearPressTimer()
        if (longPressTriggeredRef.current) {
          setTimeout(() => { longPressTriggeredRef.current = false }, 700)
        }
      }}
      onClickCapture={event => {
        if (longPressTriggeredRef.current) {
          event.preventDefault()
          event.stopPropagation()
        }
      }}
    >
      {child}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 w-56 rounded-lg bg-slate-900 px-2.5 py-1.5 text-left text-xs leading-snug text-white shadow-lg"
        >
          {text}
        </span>
      )}
    </div>
  )
}
