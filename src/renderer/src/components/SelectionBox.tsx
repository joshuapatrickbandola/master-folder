import { NodeResizer } from '@xyflow/react'
import styles from './SelectionBox.module.css'

interface SelectionBoxProps {
  isVisible: boolean
  color?: string
}

const MIN_SIZE = 20

/** The box around a selected item on a plan's canvas. Its corners resize the item. */
function SelectionBox({
  isVisible,
  color = 'var(--selection)'
}: SelectionBoxProps): React.JSX.Element {
  const style = { borderColor: color }
  return (
    <NodeResizer
      isVisible={isVisible}
      minWidth={MIN_SIZE}
      minHeight={MIN_SIZE}
      handleClassName={styles.corner}
      lineClassName={styles.side}
      handleStyle={style}
      lineStyle={style}
    />
  )
}

export default SelectionBox
