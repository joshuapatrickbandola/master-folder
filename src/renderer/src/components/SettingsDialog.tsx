import { useState } from 'react'
import { nextZoom } from '../lib/zoom'
import { useAppInfo } from '../lib/useAppInfo'
import { keepAllDocs, saveAll } from '../lib/useDocument'
import { messageOf } from '../../../shared/messages'
import Dialog from './Dialog'
import styles from './Dialog.module.css'

interface SettingsDialogProps {
  /** The size of the app, or null if it could not be loaded. */
  zoom: number | null
  onZoomChange: (zoom: number) => void
  onClose: () => void
}

/** The size of the app, and where the user's files are kept. */
function SettingsDialog({ zoom, onZoomChange, onClose }: SettingsDialogProps): React.JSX.Element {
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

      <h3 className={styles.heading}>Where your files are kept</h3>
      <p className={styles.text}>{info?.dataFolder}</p>
      <div className={styles.pills}>
        <button
          type="button"
          className={`${styles.button} ${styles.pill}`}
          disabled={isChanging}
          onClick={open}
        >
          Open folder
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.pill}`}
          disabled={isChanging}
          onClick={change}
        >
          {isChanging ? 'Changing...' : 'Change'}
        </button>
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
