import { SHAPE_COLORS } from '../lib/planCanvas'
import styles from './ColorDots.module.css'

const NAMES: Record<string, string> = {
  '#aaaaaa': 'Grey',
  '#333333': 'Dark grey',
  '#ffec9f': 'Yellow',
  '#9fedff': 'Light blue'
}

interface ColorDotsProps {
  color: string
  onChange: (color: string) => void
}

/** The colors a shape can have. */
function ColorDots({ color, onChange }: ColorDotsProps): React.JSX.Element {
  return (
    <div role="radiogroup" aria-label="Shape color" className={styles.row}>
      {SHAPE_COLORS.map((choice) => (
        <button
          key={choice}
          type="button"
          role="radio"
          aria-checked={choice === color}
          aria-label={NAMES[choice]}
          title={NAMES[choice]}
          className={styles.color}
          onClick={() => onChange(choice)}
        >
          <span className={styles.dot} style={{ background: choice }} />
        </button>
      ))}
    </div>
  )
}

export default ColorDots
