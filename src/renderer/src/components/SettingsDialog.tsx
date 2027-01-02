import { useState } from 'react'
import { nextZoom } from '../lib/zoom'
import { useAppInfo } from '../lib/useAppInfo'
import { keepAllDocs, lockJournals, saveAll } from '../lib/useDocument'
import { messageOf } from '../../../shared/messages'
import type { JournalLock } from '../../../shared/types'
import Dialog from './Dialog'
import styles from './Dialog.module.css'
import type { PasscodeTask } from './PasscodeDialog'

interface SettingsDialogProps {
  /** The size of the app, or null if it could not be loaded. */
  zoom: number | null
  onZoomChange: (zoom: number) => void
  /** Null if the files could not be read. */
  lock: JournalLock | null
  /** Opens the dialog that asks for a passcode. */
  onPasscode: (task: PasscodeTask) => void
  onClose: () => void
}

const LOCK_TEXTS: Record<JournalLock, string> = {
  off: 'A passcode encrypts all your journals, so nobody else can read them.',
  unlocked: 'Your journals are encrypted. They are unlocked until you close the app.',
  locked: 'Your journals are encrypted and locked.'
}

/** The size of the app, the passcode for journals, and where the user's files are kept. */
function SettingsDialog({
  zoom,
  onZoomChange,
  lock,
  onPasscode,
  onClose
}: SettingsDialogProps): React.JSX.Element {
  const info = useAppInfo()
  const [problem, setProblem] = useState<string | null>(null)
  /** The user is picking a folder, or the files are being copied. */
  const [isChanging, setIsChanging] = useState(false)

  async function open(): Promise<void> {
    setProblem(null)
    try {
      await window.api.openDataFolder()
    } catch (error) {
      setProblem(`The folder could not be opened. ${messageOf(error)}`)
    }
  }

  async function change(): Promise<void> {
    setProblem(null)
    setIsChanging(true)
    try {
      // The copy is made from the files, so the last edits have to be in them.
      if (!(await saveAll())) {
        setProblem('Your last changes could not be saved, so the folder was not changed.')
      } else if (await window.api.changeDataFolder()) {
        keepAllDocs()
        // Everything on the page belongs to the old folder.
        window.location.reload()
        return
      }
    } catch (error) {
      setProblem(`The folder was not changed. ${messageOf(error)}`)
    }
    setIsChanging(false)
  }

  async function lockNow(): Promise<void> {
    setProblem(null)
    try {
      await lockJournals()
    } catch (error) {
      setProblem(messageOf(error))
    }
  }

  // Stays open while changing, so nothing can be edited in the old folder.
  const close = (): void => {
    if (!isChanging) onClose()
  }

  return (
    <Dialog
      title="Settings"
      confirmLabel="Close"
      confirmDisabled={isChanging}
      hasCancel={false}
      onConfirm={close}
      onClose={close}
    >
      {zoom !== null && (
        <>
          <h3 className={styles.heading}>Size</h3>
          <div className={styles.pills}>
            <ZoomButton label="Smaller" sign="−" to={nextZoom(zoom, -1)} onChange={onZoomChange} />
            <output className={styles.size}>{Math.round(zoom * 100)}%</output>
            <ZoomButton label="Bigger" sign="+" to={nextZoom(zoom, 1)} onChange={onZoomChange} />
          </div>
        </>
      )}

      {lock !== null && (
        <>
          <h3 className={styles.heading}>Journal passcode</h3>
          <p className={styles.text}>{LOCK_TEXTS[lock]}</p>
          <div className={styles.pills}>
            {lock === 'off' && (
              <Pill disabled={isChanging} onClick={() => onPasscode('set')}>
                Set passcode
              </Pill>
            )}
            {lock === 'locked' && (
              <Pill disabled={isChanging} onClick={() => onPasscode('unlock')}>
                Unlock
              </Pill>
            )}
            {lock === 'unlocked' && (
              <Pill disabled={isChanging} onClick={lockNow}>
                Lock journals
              </Pill>
            )}
            {lock !== 'off' && (
              <>
                <Pill disabled={isChanging} onClick={() => onPasscode('change')}>
                  Change
                </Pill>
                <Pill disabled={isChanging} onClick={() => onPasscode('remove')}>
                  Remove
                </Pill>
              </>
            )}
          </div>
        </>
      )}

      <h3 className={styles.heading}>Where your files are kept</h3>
      <p className={styles.text}>{info?.dataFolder}</p>
      <div className={styles.pills}>
        <Pill disabled={isChanging} onClick={open}>
          Open folder
        </Pill>
        <Pill disabled={isChanging} onClick={change}>
          {isChanging ? 'Changing...' : 'Change'}
        </Pill>
      </div>
      <p className={styles.text}>
        Changing it copies your files to the new folder. The old folder is left as it is.
      </p>
      {problem && (
        <p role="alert" className={styles.text}>
          {problem}
        </p>
      )}
    </Dialog>
  )
}

interface PillProps {
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}

function Pill({ disabled, onClick, children }: PillProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={`${styles.button} ${styles.pill}`}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

interface ZoomButtonProps {
  label: string
  sign: string
  /** Null at the smallest or biggest size. */
  to: number | null
  onChange: (zoom: number) => void
}

function ZoomButton({ label, sign, to, onChange }: ZoomButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={`${styles.button} ${styles.pill}`}
      aria-label={label}
      title={label}
      disabled={to === null}
      onClick={() => to !== null && onChange(to)}
    >
      {sign}
    </button>
  )
}

export default SettingsDialog
