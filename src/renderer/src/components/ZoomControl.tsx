import { nextZoom } from '../lib/zoom'
import styles from './ZoomControl.module.css'

interface ZoomControlProps {
  zoom: number
  onChange: (zoom: number) => void
}

/** Buttons in the corner of a document that make its contents smaller or bigger. */
function ZoomControl({ zoom, onChange }: ZoomControlProps): React.JSX.Element {
  const smaller = nextZoom(zoom, -1)
  const bigger = nextZoom(zoom, 1)

  return (
    <div role="group" aria-label="Page size" className={styles.control}>
      <button
        type="button"
        className={styles.button}
        aria-label="Zoom out"
        title="Zoom out"
        disabled={smaller === null}
        onClick={() => smaller !== null && onChange(smaller)}
      >
        −
      </button>
      <output className={styles.value}>{Math.round(zoom * 100)}%</output>
      <button
        type="button"
        className={styles.button}
        aria-label="Zoom in"
        title="Zoom in"
        disabled={bigger === null}
        onClick={() => bigger !== null && onChange(bigger)}
      >
        +
      </button>
    </div>
  )
}

export default ZoomControl
