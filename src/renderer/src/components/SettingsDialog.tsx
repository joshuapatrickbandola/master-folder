import { useState } from 'react'
import { useAppInfo } from '../lib/useAppInfo'
import { saveAll } from '../lib/useDocument'
import { messageOf } from '../../../shared/messages'
import Dialog from './Dialog'
import styles from './Dialog.module.css'

/** Where the user's files are kept. */
function SettingsDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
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

export default SettingsDialog
