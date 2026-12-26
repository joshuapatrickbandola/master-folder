import { useState } from 'react'
import type { FolderNode } from '../../../shared/types'
import { itemName, type Item } from '../lib/items'
import Dialog from './Dialog'
import styles from './Dialog.module.css'
import FolderIcon from './FolderIcon'

interface MoveDialogProps {
  item: Item
  /** The folders the item can move to. */
  targets: FolderNode[]
  onConfirm: (folder: string) => void
  onClose: () => void
}

/** Asks which folder to move a document or folder to. */
function MoveDialog({ item, targets, onConfirm, onClose }: MoveDialogProps): React.JSX.Element {
  const [chosen, setChosen] = useState<string | null>(null)

  return (
    <Dialog
      title={`Move "${itemName(item)}" to`}
      confirmLabel="Move"
      confirmDisabled={chosen === null}
      onConfirm={() => chosen !== null && onConfirm(chosen)}
      onClose={onClose}
    >
      {targets.length === 0 ? (
        <p className={styles.text}>There is no other folder to move this to. Create one first.</p>
      ) : (
        <div className={styles.folders} role="radiogroup" aria-label="Folder">
          {targets.map(({ path }) => (
            <label key={path} className={styles.folder}>
              <input
                type="radio"
                name="folder"
                checked={chosen === path}
                onChange={() => setChosen(path)}
              />
              <FolderIcon path={path} width={17} />
              {path.split('/').join(' / ')}
            </label>
          ))}
        </div>
      )}
    </Dialog>
  )
}

export default MoveDialog
