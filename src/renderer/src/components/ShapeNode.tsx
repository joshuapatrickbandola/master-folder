import { NodeResizer, type NodeProps } from '@xyflow/react'
import type { ShapeKind } from '../../../shared/types'
import type { ShapeNode as ShapeNodeType } from '../lib/planCanvas'
import styles from './ShapeNode.module.css'

const MIN_SIZE = 20

// The same as the usual outline, so a shape in this color gets a dark one.
const OUTLINE_COLOR = '#9fedff'

// Each shape fills a box of 100 by 100.
const PATHS: Record<ShapeKind, string> = {
  square: 'M0 0H100V100H0Z',
  triangle: 'M50 0L100 100H0Z',
  circle: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0Z',
  pentagon: 'M50 0L100 38.2L80.9 100H19.1L0 38.2Z',
  diamond: 'M50 0L100 50L50 100L0 50Z'
}

/** A shape on a plan's canvas. Drag it to move it, or drag a corner to resize it. */
function ShapeNode({ data, selected }: NodeProps<ShapeNodeType>): React.JSX.Element {
  const outline = data.color === OUTLINE_COLOR ? 'var(--bblack-2)' : undefined

  return (
    <>
      <svg className={styles.shape} viewBox="0 0 100 100" preserveAspectRatio="none">
        <path
          d={PATHS[data.shape]}
          fill={data.color}
          className={selected ? styles.selected : undefined}
          style={selected ? { stroke: outline } : undefined}
          // Keeps the outline even when the shape is stretched.
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <NodeResizer
        isVisible={selected}
        minWidth={MIN_SIZE}
        minHeight={MIN_SIZE}
        handleClassName={styles.corner}
        lineClassName={styles.side}
      />
    </>
  )
}

export default ShapeNode
