import { useRef, useState } from 'react'
import { hasBody } from '../../../shared/hasBody'
import { messageOf } from '../../../shared/messages'
import type { DocSummary, FolderNode } from '../../../shared/types'
import { moveTargets, type Item } from '../lib/items'
import { keepDoc, useDocument } from '../lib/useDocument'
import DocHeader from './DocHeader'
import styles from './DocPage.module.css'
import MoveDialog from './MoveDialog'
import PlanCanvas from './PlanCanvas'
import RichText from './RichText'
import TodoList from './TodoList'
import ZoomControl from './ZoomControl'

const PLACEHOLDERS = {
  journal: 'What did you do today? type /img to upload and attach a photo',
  lecture: 'What did you discuss today? type /img to upload and attach a photo'
}

interface DocPageProps {
  /** The document in the latest scan. Its contents are read from its file. */
  summary: DocSummary
  /** It was just created, so the cursor goes where typing starts. */
  isNew: boolean
  tree: FolderNode[]
  /** The size of the contents, or null if it could not be loaded. Plans have their own. */
  zoom: number | null
  onZoomChange: (zoom: number) => void
  refresh: () => Promise<void>
  /** Shows a problem, or clears the last one for null. */
  onError: (message: string | null) => void
  /** The same, for a problem with saving, which clears itself after the next save. */
  onSaveError: (message: string | null) => void
}

/** An open document. Give it a key with the document's id. */
function DocPage({
  summary,
  isNew,
  tree,
  zoom,
  onZoomChange,
  refresh,
  onError,
  onSaveError
}: DocPageProps): React.JSX.Element | null {
  const { id, path, title } = summary
  const { doc, error, edit } = useDocument({ id, path, refresh, onSaveError })
  const toolbarPlace = useRef<HTMLDivElement>(null)
  const [moving, setMoving] = useState(false)
  const item: Item = { kind: 'doc', doc: summary }

  async function move(toFolder: string): Promise<void> {
    setMoving(false)
    onError(null)
    keepDoc(id)
    try {
      await window.api.moveItem(path, toFolder)
    } catch (problem) {
      console.error(problem)
      onError(`"${title}" could not be moved. ${messageOf(problem)}`)
    }
    await refresh()
  }

  async function saveImage(file: File): Promise<string> {
    return window.api.addImage(
      id,
      summary.type,
      file.name,
      new Uint8Array(await file.arrayBuffer())
    )
  }

  if (error) {
    return (
      <div className={styles.page}>
        <p role="alert" className={styles.message}>
          {`"${title}" could not be opened. ${error}`}
        </p>
      </div>
    )
  }
  if (!doc) return null

  const header = (
    <DocHeader
      hasBody={hasBody(doc)}
      hasCursor={isNew && doc.type === 'plan'}
      title={doc.title}
      subtitle={doc.subtitle}
      folder={path.slice(0, path.lastIndexOf('/'))}
      onEdit={edit}
      onMove={() => setMoving(true)}
    />
  )

  return (
    <>
      {doc.type === 'plan' ? (
        <PlanCanvas plan={{ nodes: doc.nodes, edges: doc.edges }} header={header} onChange={edit} />
      ) : (
        <>
          {zoom !== null && <ZoomControl zoom={zoom} onChange={onZoomChange} />}
          <div className={styles.page} style={{ zoom: zoom ?? 1 }}>
            {header}
            {doc.type === 'todo' ? (
              <TodoList items={doc.items} hasCursor={isNew} onChange={(items) => edit({ items })} />
            ) : (
              <RichText
                content={doc.content}
                hasCursor={isNew}
                placeholder={PLACEHOLDERS[doc.type]}
                onChange={(content) => edit({ content })}
                saveImage={saveImage}
                toolbarPlace={toolbarPlace}
                onError={onError}
              />
            )}
          </div>
          <div ref={toolbarPlace} />
        </>
      )}

      {moving && (
        <MoveDialog
          item={item}
          targets={moveTargets(tree, item)}
          onConfirm={move}
          onClose={() => setMoving(false)}
        />
      )}
    </>
  )
}

export default DocPage
