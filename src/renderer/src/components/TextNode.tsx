import { useState } from 'react'
import { useReactFlow, type NodeProps } from '@xyflow/react'
import type { TextNode as TextNodeType } from '../lib/planCanvas'
import { useEnterToType } from '../lib/useEnterToType'
import CanvasText from './CanvasText'
import styles from './TextNode.module.css'

/** Text anywhere on a plan's canvas. Double-click it to change it. */
function TextNode({ id, data, selected }: NodeProps<TextNodeType>): React.JSX.Element {
  const { updateNodeData, deleteElements } = useReactFlow<TextNodeType>()
  const [isTyping, setIsTyping] = useState(data.isNew ?? false)
  useEnterToType(id, () => setIsTyping(true))

  function finish(isEmpty: boolean): void {
    setIsTyping(false)
    // Without text there is nothing left to see or click.
    if (isEmpty) deleteElements({ nodes: [{ id }] })
  }

  return (
    <div
      className={selected ? `${styles.text} ${styles.selected}` : styles.text}
      onDoubleClick={() => setIsTyping(true)}
    >
      <CanvasText
        content={data.content}
        isTyping={isTyping}
        onChange={(content) => updateNodeData(id, { content })}
        onDone={finish}
      />
    </div>
  )
}

export default TextNode
