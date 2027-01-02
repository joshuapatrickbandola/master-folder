import { useEffect, useRef, useState } from 'react'
import { messageOf } from '../../../shared/messages'
import { saveAll } from '../lib/useDocument'
import Dialog from './Dialog'
import styles from './Dialog.module.css'

export type PasscodeTask = 'unlock' | 'set' | 'change' | 'remove'

const MIN_LENGTH = 6

const TEXTS: Record<PasscodeTask, { title: string; confirm: string; busy: string }> = {
  unlock: { title: 'Unlock your journals', confirm: 'Unlock', busy: 'Unlocking...' },
  set: { title: 'Set a passcode', confirm: 'Set passcode', busy: 'Encrypting...' },
  change: { title: 'Change the passcode', confirm: 'Change', busy: 'Changing...' },
  remove: { title: 'Remove the passcode', confirm: 'Remove', busy: 'Decrypting...' }
}

interface PasscodeDialogProps {
  task: PasscodeTask
  /** Scans the disk again, which shows or hides the journals. */
  refresh: () => Promise<void>
  /** Runs once it worked. The journals are unlocked then, or have no passcode anymore. */
  onDone: () => void
  onClose: () => void
}

/** Asks for the passcode of the journals, a new one, or both. */
function PasscodeDialog({
  task,
  refresh,
  onDone,
  onClose
}: PasscodeDialogProps): React.JSX.Element {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeated, setRepeated] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const fields = useRef<HTMLDivElement>(null)
  const { title, confirm, busy } = TEXTS[task]
  const asksCurrent = task !== 'set'
  const asksNext = task === 'set' || task === 'change'

  const focusFirst = (): void => fields.current?.querySelector('input')?.focus()
  // Runs after the dialog has opened.
  useEffect(focusFirst, [])

  async function run(): Promise<boolean> {
    if (task === 'unlock') return window.api.unlockJournals(current)
    if (task === 'change') return window.api.changePasscode(current, next)
    // These rewrite the files, so the last edits have to be in them.
    if (!(await saveAll())) {
      throw new Error('Your last changes could not be saved, so nothing was changed.')
    }
    if (task === 'remove') return window.api.removePasscode(current)
    await window.api.setPasscode(next)
    return true
  }

  async function submit(): Promise<void> {
    if (isBusy) return
    if (asksNext && next !== repeated) {
      setProblem('The two passcodes are not the same.')
      return
    }
    setProblem(null)
    setIsBusy(true)
    try {
      const isRight = await run()
      await refresh()
      if (isRight) {
        onDone()
        return
      }
      setProblem('That passcode is not right.')
      setCurrent('')
      focusFirst()
    } catch (error) {
      console.error(error)
      setProblem(messageOf(error))
      // Some journals may have changed before it failed.
      await refresh()
    }
    setIsBusy(false)
  }

  // Stays open while busy, so nothing can be edited in the meantime.
  const close = (): void => {
    if (!isBusy) onClose()
  }

  return (
    <Dialog
      title={title}
      confirmLabel={isBusy ? busy : confirm}
      confirmDisabled={
        isBusy || (asksCurrent && current === '') || (asksNext && next.length < MIN_LENGTH)
      }
      onConfirm={submit}
      onClose={close}
    >
      {task === 'set' && (
        <>
          <p className={styles.text}>
            Your journals and their photos are encrypted, and the app asks for the passcode once
            each time it is started.
          </p>
          <p className={`${styles.text} ${styles.warning}`}>
            If you forget the passcode, your journals are lost. Nobody can reset it or open them
            without it.
          </p>
          <p className={styles.text}>
            Older copies, such as in the Recycle Bin or a backup, are not encrypted.
          </p>
        </>
      )}
      {task === 'remove' && (
        <p className={styles.text}>
          Your journals become normal files again, which anyone who uses this computer can read.
        </p>
      )}
      <div ref={fields} className={styles.fields}>
        {asksCurrent && (
          <PasscodeInput
            label={asksNext ? 'Current passcode' : 'Passcode'}
            value={current}
            onChange={setCurrent}
          />
        )}
        {asksNext && (
          <>
            <PasscodeInput
              label={`New passcode, at least ${MIN_LENGTH} characters`}
              value={next}
              onChange={setNext}
            />
            <PasscodeInput
              label="The same passcode again"
              value={repeated}
              onChange={setRepeated}
            />
          </>
        )}
      </div>
      {problem && (
        <p role="alert" className={styles.text}>
          {problem}
        </p>
      )}
    </Dialog>
  )
}

interface PasscodeInputProps {
  label: string
  value: string
  onChange: (value: string) => void
}

function PasscodeInput({ label, value, onChange }: PasscodeInputProps): React.JSX.Element {
  return (
    <input
      type="password"
      className={styles.input}
      aria-label={label}
      placeholder={label}
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

export default PasscodeDialog
