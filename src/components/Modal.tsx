import {
  useEffect,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'

interface ModalProps {
  title: string
  onClose: () => void
  dialogRef?: RefObject<HTMLDivElement | null>
  children: ReactNode
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function Modal({ title, onClose, dialogRef, children }: ModalProps) {
  const ownDialogRef = useRef<HTMLDivElement>(null)
  const ref = dialogRef ?? ownDialogRef
  const pressStartedOnOverlayRef = useRef(false)
  const titleId = useId()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Escape during IME composition only cancels the conversion.
      if (event.isComposing) {
        return
      }

      if (event.key === 'Escape') {
        onClose()
        return
      }

      if (event.key !== 'Tab' || ref.current === null) {
        return
      }

      const focusable = Array.from(
        ref.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      )
      if (focusable.length === 0) {
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, ref])

  const handleOverlayMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    pressStartedOnOverlayRef.current = event.target === event.currentTarget
  }

  // Dragging a text selection out of the dialog also clicks the overlay.
  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.target === event.currentTarget &&
      pressStartedOnOverlayRef.current
    ) {
      onClose()
    }
  }

  return (
    <div
      className="modal-overlay"
      onMouseDown={handleOverlayMouseDown}
      onClick={handleOverlayClick}
    >
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="閉じる"
          >
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}
