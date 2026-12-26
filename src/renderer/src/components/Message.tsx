import { useState } from 'react'
import Icon from './Icon'
import styles from './Message.module.css'

interface MessageProps {
  text: string
  onClose: () => void
}

/**
 * A problem, with a button to close it. Give it a key with the text: a closed message then
 * stays closed while the same problem goes on, and a new one is shown.
 */
function Message({ text, onClose }: MessageProps): React.JSX.Element | null {
  const [isClosed, setIsClosed] = useState(false)
  if (isClosed) return null

  return (
    <div role="alert" className={styles.message}>
      <p className={styles.text}>{text}</p>
      <button
        type="button"
        className={styles.close}
        aria-label="Close message"
        // Keeps the cursor in the document.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          setIsClosed(true)
          onClose()
        }}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}

export default Message
