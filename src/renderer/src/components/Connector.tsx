import { useState } from 'react'
import { BaseEdge, EdgeLabelRenderer, useReactFlow, type EdgeProps } from '@xyflow/react'
import type { Point } from '../../../shared/types'
import { movableParts, movePart, pathOf, routeOf } from '../lib/route'
import styles from './Connector.module.css'

const CORNER_RADIUS = 8
// Shorter parts have no room for a handle.
const MIN_PART = 24

/**
 * A line with rounded corners between two shapes, which follows them when they move.
 * Drag a handle to move a part of it, or double-click it to undo that.
 */
function Connector({
  id,
  data,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  selected
}: EdgeProps): React.JSX.Element {
  const { screenToFlowPosition, updateEdgeData } = useReactFlow()
  const [isNear, setIsNear] = useState(false)
  /** The part that is being dragged, and the bends the line has meanwhile. */
  const [drag, setDrag] = useState<{ index: number; bends: Point[] } | null>(null)

  const route = routeOf(
    { x: sourceX, y: sourceY, side: sourcePosition },
    { x: targetX, y: targetY, side: targetPosition },
    drag?.bends ?? (data?.bends as Point[] | undefined)
  )
  const parts = selected || isNear || drag ? movableParts(route, MIN_PART) : []

  function handleMove(event: React.PointerEvent): void {
    if (!drag) return
    const { x, y } = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    const to = { x: Math.round(x), y: Math.round(y) }
    setDrag({ index: drag.index, bends: movePart(route, drag.index, to) })
  }

  function handleEnd(): void {
    if (drag) updateEdgeData(id, { bends: drag.bends })
    setDrag(null)
  }

  return (
    // The handles count as part of the line, even though they are drawn elsewhere.
    <g
      onMouseEnter={() => setIsNear(true)}
      onMouseLeave={() => setIsNear(false)}
      onDoubleClick={() => updateEdgeData(id, { bends: undefined })}
    >
      <BaseEdge
        id={id}
        path={pathOf(route, CORNER_RADIUS)}
        className={selected ? `${styles.line} ${styles.selected}` : styles.line}
      />
      <EdgeLabelRenderer>
        <span
          className={styles.end}
          style={{ transform: `translate(${targetX}px, ${targetY}px)` }}
        />
        {parts.map(({ index, middle, isUpright }) => (
          <span
            key={index}
            className={`${styles.handle} ${isUpright ? styles.upright : styles.level} nodrag nopan`}
            style={{ transform: `translate(${middle.x}px, ${middle.y}px)` }}
            onPointerDown={(event) => {
              if (event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              setDrag({ index, bends: route.slice(1, -1) })
            }}
            onPointerMove={handleMove}
            onPointerUp={handleEnd}
            onPointerCancel={() => setDrag(null)}
          />
        ))}
      </EdgeLabelRenderer>
    </g>
  )
}

export default Connector
