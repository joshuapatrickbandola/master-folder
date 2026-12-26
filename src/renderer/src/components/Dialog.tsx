import { useId, useLayoutEffect, useRef } from 'react'
import styles from './Dialog.module.css'

interface DialogProps {
  title: string
  /** The label of the black button, such as "Rename". */
  confirmLabel: string
  /** Turns the black button off, for example while a name is empty. */
  confirmDisabled?: boolean
  /** Without it, the black button is the only one. For dialogs that ask nothing. */
  hasCancel?: boolean
  onConfirm: () => void
  onClose: () => void
  children: React.ReactNode
}

/** A dialog in front of the app. Enter confirms it and Escape closes it. */
function Dialog({
  title,
  confirmLabel,
  confirmDisabled,
  hasCancel = true,
  onConfirm,
  onClose,
  children
}: DialogProps): React.JSX.Element {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  // showModal keeps the keyboard inside, and close gives focus back. A layout effect
  // closes the dialog while it is still on the page, which giving focus back needs.
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => {
        // Only the backdrop is outside the dialog's own box.
        const box = event.currentTarget.getBoundingClientRect()
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
        if (inside) return
        // Otherwise the click would take the focus that closing gives back.
        event.preventDefault()
        onClose()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!confirmDisabled) onConfirm()
        }}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {children}
        <div className={styles.buttons}>
          {hasCancel && (
            <button type="button" className={styles.button} onClick={onClose}>
              Cancel
            </button>
          )}
          <button
            type="submit"
            className={`${styles.button} ${styles.primary}`}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export default Dialog
