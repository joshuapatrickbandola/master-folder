/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Makes the demo files for the showcase clips. Every clip starts from the same made-up
// student files, in its own home folder and app profile inside showcase-output/.
import { mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const OUTPUT = join(REPO, 'showcase-output')

const CLIP_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * Replaces the demo files of one clip and returns where they are. The app must be started
 * with `home` as its home folder, or it would open the real Master Folder.
 */
export async function resetDemo(clip) {
  if (!CLIP_NAME.test(clip)) throw new Error(`"${clip}" is not a clip name`)
  const demos = join(OUTPUT, 'demo')
  await mkdir(demos, { recursive: true })
  // A link to somewhere else would make the steps below delete files there.
  const expected = join(await realpath(REPO), 'showcase-output', 'demo')
  if (relative(expected, await realpath(demos)) !== '') {
    throw new Error(`${demos} is a link to another folder, so it was not touched`)
  }

  const base = join(demos, clip)
  // The app may have closed only just now, and Windows lets go of its files a little later.
  await rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })

  const home = join(base, 'home')
  const profile = join(base, 'profile')
  const dataFolder = join(home, 'Master Folder')
  await mkdir(profile, { recursive: true })
  for (const folder of FOLDERS) await mkdir(join(dataFolder, folder), { recursive: true })
  for (const { folder, ...doc } of DOCS) {
    await writeJson(join(dataFolder, folder, `${doc.title}.${doc.type}.json`), doc)
  }
  await mkdir(join(dataFolder, '.masterfolder'))
  await writeJson(join(dataFolder, '.masterfolder', 'state.json'), STATE)
  return { home, profile, dataFolder }
}

function writeJson(path, data) {
  return writeFile(path, JSON.stringify(data, null, 2) + '\n', 'utf8')
}

const FOLDERS = [
  'To do/Biology',
  'To do/Economics',
  'Journal/January',
  'Lectures/Biology',
  'Lectures/Economics',
  'Plans/Science fair'
]

// The ids and dates are fixed, so the sidebar has the same order in every clip.
let lastId = 0
function newId() {
  lastId += 1
  return `00000000-0000-4000-8000-${String(lastId).padStart(12, '0')}`
}

function base(type, folder, title, subtitle, day) {
  const date = `2027-01-${day}T09:00:00.000Z`
  return {
    folder,
    schemaVersion: 1,
    id: newId(),
    type,
    title,
    subtitle,
    createdAt: date,
    updatedAt: date
  }
}

function todo(folder, title, subtitle, day, items) {
  return {
    ...base('todo', folder, title, subtitle, day),
    items: items.map(([text, notes, done = false]) => ({ id: newId(), text, notes, done }))
  }
}

function note(type, folder, title, subtitle, day, ...content) {
  return { ...base(type, folder, title, subtitle, day), content: { type: 'doc', content } }
}

function paragraph(text) {
  return { type: 'paragraph', content: [{ type: 'text', text }] }
}

function bullets(...texts) {
  const items = texts.map((text) => ({ type: 'listItem', content: [paragraph(text)] }))
  return { type: 'bulletList', content: items }
}

function shape(kind, x, y, color, text) {
  return { id: newId(), x, y, kind: 'shape', shape: kind, w: 181, h: 125, color, text }
}

function fairPlan() {
  const question = shape('square', 0, 260, '#9fedff', 'Pick a question')
  const test = shape('circle', 270, 260, '#ffec9f', 'Test the plants')
  const poster = shape('square', 540, 260, '#b5ecb0', 'Make the poster')
  const line = (from, to) => ({
    id: newId(),
    from: from.id,
    fromSide: 'right',
    to: to.id,
    toSide: 'left'
  })
  return {
    ...base(
      'plan',
      'Plans/Science fair',
      'Fair project',
      'Do plants grow faster with music?',
      '15'
    ),
    nodes: [question, test, poster],
    edges: [line(question, test), line(test, poster)]
  }
}

const DOCS = [
  todo('To do/Biology', 'Lab report', 'Due on Friday', '14', [
    ['Finish the results table', 'Use the numbers from Tuesday', true],
    ['Draw the cell diagram', 'Label all eight parts'],
    ['Write the conclusion', 'Half a page is enough']
  ]),
  todo('To do/Economics', 'Quiz review', 'Chapters 3 and 4', '12', [
    ['Reread the chapter summaries', '', true],
    ['Practice the graph questions', 'Odd numbers only']
  ]),
  todo('To do', 'Weekend errands', '', '09', [
    ['Return library books', 'Before the desk closes at 4'],
    ['Buy index cards', '']
  ]),
  note(
    'journal',
    'Journal/January',
    'First week back',
    'Getting used to early mornings again',
    '08',
    paragraph('The new schedule is busy, but I like having my afternoons free.'),
    paragraph('I found a quiet table by the window in the library.')
  ),
  note(
    'journal',
    'Journal/January',
    'Rainy Sunday',
    '',
    '10',
    paragraph('Stayed in, made soup, and finally sorted my notes from last term.')
  ),
  note(
    'lecture',
    'Lectures/Biology',
    'Cell structure',
    'Week 2',
    '13',
    paragraph('Every part of the cell has its own job.'),
    bullets(
      'The nucleus stores the instructions',
      'Mitochondria release energy from food',
      'The membrane controls what goes in and out'
    )
  ),
  note(
    'lecture',
    'Lectures/Economics',
    'Supply and demand',
    'Week 2',
    '11',
    paragraph('Prices move until buyers and sellers agree.'),
    bullets('Higher price, lower demand', 'Higher price, higher supply')
  ),
  fairPlan()
]

const STATE = {
  schemaVersion: 1,
  pins: [
    { kind: 'folder', path: 'To do/Biology' },
    { kind: 'doc', id: DOCS.find(({ title }) => title === 'Cell structure').id }
  ],
  openTabs: [],
  activeTab: null,
  theme: 'light',
  sidebarCollapsed: false
}
