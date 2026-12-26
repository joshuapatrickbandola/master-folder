import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react'
import styles from './Connector.module.css'

const CORNER_RADIUS = 8

/** A line with rounded corners between two shapes, which follows them when they move. */
function Connector({
  id,
  sourceX,
  sourceY,
  sourcePosition,
  targetX,
  targetY,
  targetPosition,
  selected
}: EdgeProps): React.JSX.Element {
  const [path] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: CORNER_RADIUS
  })

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        className={selected ? `${styles.line} ${styles.selected}` : styles.line}
      />
      <EdgeLabelRenderer>
        <span
          className={styles.end}
          style={{ transform: `translate(${targetX}px, ${targetY}px)` }}
        />
      </EdgeLabelRenderer>
    </>
  )
}

export default Connector
