import { Fragment } from 'react'
import { useAppInfo } from '../lib/useAppInfo'
import Dialog from './Dialog'
import styles from './Dialog.module.css'

const SHORTCUTS = [
  ['Undo', 'Ctrl + Z'],
  ['Redo', 'Ctrl + Shift + Z'],
  ['Bold, italic, underline', 'Ctrl + B, I, U'],
  ['Add an image', '/img'],
  ['Zoom in a plan', 'Ctrl + scroll'],
  ['Bigger, smaller, usual size', 'Ctrl + +, −, 0'],
  ['Type in a selected item', 'Enter'],
  ['Add something', 'Menu key'],
  ['Next tab', 'Ctrl + Tab'],
  ['Close tab', 'Ctrl + W']
]

/** What the app is, and what is good to know about it. */
function InfoDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const info = useAppInfo()

  return (
    <Dialog
      title="Master Folder"
      confirmLabel="Close"
      hasCancel={false}
      onConfirm={onClose}
      onClose={onClose}
    >
      <p className={styles.text}>Version {info?.version}, made by hoxxvii</p>
      <p className={styles.text}>Everything you write stays on this computer.</p>

      <h3 className={styles.heading}>Shortcuts</h3>
      <dl className={styles.shortcuts}>
        {SHORTCUTS.map(([name, keys]) => (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd>{keys}</dd>
          </Fragment>
        ))}
      </dl>

      <h3 className={styles.heading}>Made with</h3>
      <p className={styles.text}>Electron, React, TipTap and React Flow</p>
    </Dialog>
  )
}

export default InfoDialog
