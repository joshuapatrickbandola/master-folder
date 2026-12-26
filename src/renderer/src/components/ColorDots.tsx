import { SHAPE_COLORS, type ColorChoice } from '../lib/colors'
import styles from './ColorDots.module.css'

type ShapeColor = (typeof SHAPE_COLORS)[number]

interface ColorDotsProps<Choice extends ColorChoice> {
  /** What the colors are for. */
  label?: string
  /** The colors of shapes if left out. */
  choices?: Choice[]
  color: string | null
  onChange: (color: Choice['value']) => void
  /** Without its own background, for inside a menu. */
  isPlain?: boolean
}

/** A row of colors to choose from. */
function ColorDots<Choice extends ColorChoice = ShapeColor>({
  label = 'Shape color',
  choices = SHAPE_COLORS as ColorChoice[] as Choice[],
  color,
  onChange,
  isPlain = false
}: ColorDotsProps<Choice>): React.JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={isPlain ? `${styles.row} ${styles.plain}` : styles.row}
    >
      {choices.map(({ value, name }) => (
        <button
          key={name}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={name}
          title={name}
          className={styles.color}
          onClick={() => onChange(value)}
        >
          <span className={styles.dot} style={{ background: value ?? 'var(--bblack-2)' }} />
        </button>
      ))}
    </div>
  )
}

export default ColorDots
