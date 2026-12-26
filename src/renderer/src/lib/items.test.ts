import { describe, expect, it } from 'vitest'
import type { DocType, FolderNode, Pin } from '../../../shared/types'
import { isPinned, itemName, itemPath, moveTargets, togglePin, type Item } from './items'

function folder(path: string, folders: FolderNode[] = []): FolderNode {
  return { name: path.slice(path.lastIndexOf('/') + 1), path, folders, docs: [], unreadable: [] }
}

function docItem(path: string, type: DocType = 'todo'): Item {
  return { kind: 'doc', doc: { id: `id of ${path}`, type, title: 'Title', path, updatedAt: '' } }
}

function folderItem(path: string): Item {
  return { kind: 'folder', folder: folder(path) }
}

const tree = [
  folder('To do', [
    folder('To do/A', [folder('To do/A/Inner', [folder('To do/A/Inner/Deep')])]),
    folder('To do/AB')
  ]),
  folder('Journal', [folder('Journal/A')]),
  folder('Lectures'),
  folder('Plans')
]

it('gives the path and shown name of documents and folders', () => {
  const doc = docItem('To do/a.todo.json')
  expect([itemPath(doc), itemName(doc)]).toEqual(['To do/a.todo.json', 'Title'])
  const inner = folderItem('To do/A/Inner')
  expect([itemPath(inner), itemName(inner)]).toEqual(['To do/A/Inner', 'Inner'])
})

describe('togglePin', () => {
  const doc = docItem('To do/a.todo.json')
  const first: Pin = { kind: 'folder', path: 'Journal/A' }

  it('adds documents and folders at the end, then removes them', () => {
    const withDoc = togglePin([first], doc)
    const withBoth = togglePin(withDoc, folderItem('To do/A'))
    expect(withBoth).toEqual([
      first,
      { kind: 'doc', id: 'id of To do/a.todo.json' },
      { kind: 'folder', path: 'To do/A' }
    ])
    expect(isPinned(withBoth, doc)).toBe(true)
    expect(togglePin(withBoth, doc)).toEqual([first, { kind: 'folder', path: 'To do/A' }])
  })

  it('does not confuse a folder with one that has a similar name', () => {
    expect(isPinned([{ kind: 'folder', path: 'To do/A' }], folderItem('To do/AB'))).toBe(false)
    expect(isPinned([{ kind: 'folder', path: 'to do/a' }], folderItem('To do/A'))).toBe(true)
  })

  it('does not change the original list', () => {
    const pins = [first]
    togglePin(pins, doc)
    expect(pins).toEqual([first])
  })
})

describe('moveTargets', () => {
  function targets(item: Item): string[] {
    return moveTargets(tree, item).map(({ path }) => path)
  }

  it('lists the other folders in the same root folder', () => {
    expect(targets(docItem('To do/a.todo.json'))).toEqual([
      'To do/A',
      'To do/A/Inner',
      'To do/A/Inner/Deep',
      'To do/AB'
    ])
    expect(targets(docItem('To do/A/a.todo.json'))).toContain('To do')
    expect(targets(docItem('Lectures/a.lecture.json', 'lecture'))).toEqual([])
  })

  it('leaves out a folder itself and everything inside it', () => {
    expect(targets(folderItem('To do/A'))).toEqual(['To do/AB'])
    expect(targets(folderItem('To do/A/Inner'))).toEqual(['To do', 'To do/AB'])
  })

  it('offers a misplaced document the folders for its own type', () => {
    expect(targets(docItem('To do/a.journal.json', 'journal'))).toEqual(['Journal', 'Journal/A'])
  })
})
