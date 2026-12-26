import { useState } from 'react'
import { Handle, NodeResizer, Position, useReactFlow, type NodeProps } from '@xyflow/react'
import type { ShapeKind } from '../../../shared/types'
import type { ShapeNode as ShapeNodeType } from '../lib/planCanvas'
import styles from './ShapeNode.module.css'

const MIN_SIZE = 20

// The same as the usual box, so a shape in this color gets a dark one.
const BOX_COLOR = '#9fedff'
const DARK_COLOR = '#333333'

// Each shape fills a box of 100 by 100. The inset is where its text fits, in the
// same order as in CSS: top, right, bottom, left.
const SIDES = Object.values(Position)

// The side is how far the left and right edges are from the box, halfway up.
const SHAPES: Record<ShapeKind, { path: string; inset: string; side?: string }> = {
  square: { path: 'M0 0H100V100H0Z', inset: '6%' },
  triangle: { path: 'M50 0L100 100H0Z', inset: '45% 24% 5%', side: '25%' },
  circle: { path: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z', inset: '15%' },
  pentagon: { path: 'M50 0L100 38.2L80.9 100H19.1L0 38.2Z', inset: '25% 16% 6%', side: '3.65%' },
  diamond: { path: 'M50 0L100 50L50 100L0 50Z', inset: '25%' }
}

/**
 * A shape on a plan's canvas. Drag it to move it, drag a corner to resize it, or
 * double-click it to type in it.
 */
function ShapeNode({ id, data, selected }: NodeProps<ShapeNodeType>): React.JSX.Element {
  const { updateNodeData } = useReactFlow<ShapeNodeType>()
  const [isTyping, setIsTyping] = useState(false)
  const { path, inset, side } = SHAPES[data.shape]
  const box = data.color === BOX_COLOR ? { borderColor: 'var(--bblack-2)' } : undefined
  const textColor = data.color === DARK_COLOR ? 'var(--bwhite-1)' : 'var(--bblack-1)'

  return (
    <>
      <svg
        className={styles.shape}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        onDoubleClick={() => setIsTyping(true)}
      >
        <path d={path} fill={data.color} />
      </svg>
      <div
        className={styles.label}
        style={{ inset, color: textColor }}
        onDoubleClick={() => setIsTyping(true)}
      >
        {isTyping ? (
          <textarea
            // The canvas does not move the shape while its text is selected.
            className={`${styles.text} ${styles.field} nodrag`}
            rows={1}
            aria-label="Text in the shape"
            autoFocus
            value={data.text}
            onFocus={({ target }) =>
              target.setSelectionRange(target.value.length, target.value.length)
            }
            onChange={(event) => updateNodeData(id, { text: event.target.value })}
            onBlur={() => setIsTyping(false)}
            onKeyDown={(event) => event.key === 'Escape' && setIsTyping(false)}
          />
        ) : (
          <p className={styles.text}>{data.text}</p>
        )}
      </div>
      {SIDES.map((position) => (
        <Handle
          key={position}
          id={position}
          type="source"
          position={position}
          className={selected ? `${styles.connect} ${styles.selected}` : styles.connect}
          style={{
            color: data.color === BOX_COLOR ? 'var(--bblack-2)' : 'var(--selection)',
            ...((position === 'left' || position === 'right') && { [position]: side })
          }}
        />
      ))}
      <NodeResizer
        isVisible={selected}
        minWidth={MIN_SIZE}
        minHeight={MIN_SIZE}
        handleClassName={styles.corner}
        lineClassName={styles.side}
        handleStyle={box}
        lineStyle={box}
      />
    </>
  )
}

export default ShapeNode
