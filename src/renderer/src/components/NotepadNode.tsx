import { useState } from 'react'
import { useReactFlow, type NodeProps } from '@xyflow/react'
import type { NotepadNode as NotepadNodeType } from '../lib/planCanvas'
import { useEnterToType } from '../lib/useEnterToType'
import CanvasText from './CanvasText'
import styles from './NotepadNode.module.css'
import SelectionBox from './SelectionBox'

/** A sticky note on a plan's canvas. Double-click it to type in it. */
function NotepadNode({ id, data, selected }: NodeProps<NotepadNodeType>): React.JSX.Element {
  const { updateNodeData } = useReactFlow<NotepadNodeType>()
  const [isTyping, setIsTyping] = useState(data.isNew ?? false)
  useEnterToType(id, () => setIsTyping(true))

  return (
    <>
      <div
        className={isTyping ? `${styles.notepad} ${styles.typing} nowheel` : styles.notepad}
        onDoubleClick={() => setIsTyping(true)}
      >
        <CanvasText
          content={data.content}
          isTyping={isTyping}
          onChange={(content) => updateNodeData(id, { content })}
          onDone={() => setIsTyping(false)}
        />
      </div>
      <SelectionBox isVisible={selected} />
    </>
  )
}

export default NotepadNode
