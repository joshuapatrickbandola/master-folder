import type { DocType } from '../../../shared/types'
import styles from './Home.module.css'
import Icon from './Icon'

const CARDS: { type: DocType; title: string; text: string }[] = [
  {
    type: 'todo',
    title: 'Write a to do',
    text: 'List the things you need to remember. Keep track of what has been.'
  },
  {
    type: 'journal',
    title: 'Journal your day',
    text: 'Write down any thoughts you have for the day and reflect.'
  },
  {
    type: 'lecture',
    title: 'Type a lecture note',
    text: 'Note down your discussions in class. Type down important points.'
  },
  {
    type: 'plan',
    title: 'Plan something',
    text: 'Brainstorm ideas by making diagrams, connecting ideas, and dumping everything.'
  }
]

interface HomeProps {
  onCreate: (type: DocType) => void
}

function Home({ onCreate }: HomeProps): React.JSX.Element {
  return (
    <div className={styles.home}>
      <h1 className={styles.headline}>What would you like to do today?</h1>
      <div className={styles.cards}>
        {CARDS.map(({ type, title, text }) => (
          <button key={type} type="button" className={styles.card} onClick={() => onCreate(type)}>
            <Icon name={type} />
            <span className={styles.title}>{title}</span>
            <span className={styles.text}>{text}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default Home
