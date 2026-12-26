import { useEffect, useRef, useState } from 'react'
import Dialog from './Dialog'
import styles from './Dialog.module.css'

interface NameDialogProps {
  title: string
  confirmLabel: string
  initialName: string
  onConfirm: (name: string) => void
  onClose: () => void
}

/** Asks for a name, for a new folder or when renaming something. */
function NameDialog({
  title,
  confirmLabel,
  initialName,
  onConfirm,
  onClose
}: NameDialogProps): React.JSX.Element {
  const [name, setName] = useState(initialName)
  const input = useRef<HTMLInputElement>(null)

  // Runs after the dialog has opened, so typing replaces the whole name.
  useEffect(() => input.current?.select(), [])

  return (
    <Dialog
      title={title}
      confirmLabel={confirmLabel}
      confirmDisabled={name.trim() === ''}
      onConfirm={() => onConfirm(name.trim())}
      onClose={onClose}
    >
      <input
        ref={input}
        className={styles.input}
        aria-label="Name"
        value={name}
        spellCheck={false}
        onChange={(event) => setName(event.target.value)}
      />
    </Dialog>
  )
}

export default NameDialog
