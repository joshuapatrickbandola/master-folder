import { useState } from 'react'
import type { DocSummary, FolderNode } from '../../../shared/types'
import { moveTargets, type Item } from '../lib/items'
import { useDocument } from '../lib/useDocument'
import { messageOf } from '../lib/useLibrary'
import DocHeader from './DocHeader'
import styles from './DocPage.module.css'
import MoveDialog from './MoveDialog'
import RichText from './RichText'
import TodoList from './TodoList'

const PLACEHOLDERS = {
  journal: 'What did you do today? type /img to upload and attach a photo',
  lecture: 'What did you discuss today? type /img to upload and attach a photo'
}

interface DocPageProps {
  /** The document in the latest scan. Its contents are read from its file. */
  summary: DocSummary
  tree: FolderNode[]
  refresh: () => Promise<void>
  /** Shows a problem, or clears the last one for null. */
  onError: (message: string | null) => void
  /** The same, for a problem with saving, which clears itself after the next save. */
  onSaveError: (message: string | null) => void
}

/** An open document. Give it a key with the document's id. */
function DocPage({
  summary,
  tree,
  refresh,
  onError,
  onSaveError
}: DocPageProps): React.JSX.Element | null {
  const { id, path, title } = summary
  const { doc, error, edit } = useDocument({ id, path, refresh, onSaveError })
  const [moving, setMoving] = useState(false)
  const item: Item = { kind: 'doc', doc: summary }

  async function move(toFolder: string): Promise<void> {
    setMoving(false)
    onError(null)
    try {
      await window.api.moveItem(path, toFolder)
    } catch (problem) {
      console.error(problem)
      onError(
        `"${title}" could not be moved. It may be open in another program or no longer exist. (${messageOf(problem)})`
      )
    }
    await refresh()
  }

  async function saveImage(file: File): Promise<string> {
    return window.api.addImage(id, file.name, new Uint8Array(await file.arrayBuffer()))
  }

  if (error) {
    return (
      <div className={styles.page}>
        <p role="alert" className={styles.message}>
          {`"${title}" could not be opened. Its file has not been changed. (${error})`}
        </p>
      </div>
    )
  }
  if (!doc) return null

  return (
    <div className={styles.page}>
      <DocHeader
        title={doc.title}
        subtitle={doc.subtitle}
        createdAt={doc.createdAt}
        folder={path.slice(0, path.lastIndexOf('/'))}
        onEdit={edit}
        onMove={() => setMoving(true)}
      />

      {doc.type === 'todo' && <TodoList items={doc.items} onChange={(items) => edit({ items })} />}
      {(doc.type === 'journal' || doc.type === 'lecture') && (
        <RichText
          content={doc.content}
          placeholder={PLACEHOLDERS[doc.type]}
          onChange={(content) => edit({ content })}
          saveImage={saveImage}
          onError={onError}
        />
      )}
      {/* Until plans are built. */}
      {doc.type === 'plan' && <p className={styles.message}>This page is not built yet.</p>}

      {moving && (
        <MoveDialog
          item={item}
          targets={moveTargets(tree, item)}
          onConfirm={move}
          onClose={() => setMoving(false)}
        />
      )}
    </div>
  )
}

export default DocPage
