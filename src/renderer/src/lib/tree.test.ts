import { describe, expect, it } from 'vitest'
import type { DocSummary, DocType, FolderNode } from '../../../shared/types'
import { docsOfType, findFolder, pinnedItems } from './tree'

function doc(id: string, folder: string, day: number, type: DocType = 'todo'): DocSummary {
  const updatedAt = new Date(Date.UTC(2027, 0, day)).toISOString()
  return { id, type, title: id, path: `${folder}/${id}.${type}.json`, updatedAt }
}

function folder(path: string, docs: DocSummary[] = [], folders: FolderNode[] = []): FolderNode {
  return { name: path.slice(path.lastIndexOf('/') + 1), path, docs, folders, unreadable: [] }
}

const tree: FolderNode[] = [
  folder(
    'To do',
    [doc('old', 'To do', 1), doc('newest', 'To do', 9)],
    [
      folder('To do/A', [doc('middle', 'To do/A', 5)], [folder('To do/A/B')]),
      folder('To do/AB', [doc('b', 'To do/AB', 3), doc('a', 'To do/AB', 3)])
    ]
  ),
  folder('Journal', [doc('diary', 'Journal', 4, 'journal')]),
  folder('Lectures'),
  folder('Plans')
]

describe('docsOfType', () => {
  it('lists documents from every folder, most recently edited first', () => {
    const ids = docsOfType(tree, 'todo').map(({ id }) => id)
    expect(ids).toEqual(['newest', 'middle', 'a', 'b', 'old'])
  })

  it('keeps types apart', () => {
    expect(docsOfType(tree, 'journal').map(({ id }) => id)).toEqual(['diary'])
    expect(docsOfType(tree, 'plan')).toEqual([])
  })
})

describe('findFolder', () => {
  it.each(['To do', 'To do/A', 'To do/A/B', 'To do/AB'])('finds %j', (path) => {
    expect(findFolder(tree, path)?.path).toBe(path)
  })

  it('ignores case', () => {
    expect(findFolder(tree, 'to do/a/b')?.path).toBe('To do/A/B')
  })

  it.each(['', 'To do/Missing', 'To do/A/B/C', 'Other'])('returns null for %j', (path) => {
    expect(findFolder(tree, path)).toBeNull()
  })
})

describe('pinnedItems', () => {
  it('keeps the pinned order and leaves out missing items', () => {
    const items = pinnedItems(tree, [
      { kind: 'folder', path: 'To do/A/B' },
      { kind: 'doc', id: 'gone' },
      { kind: 'doc', id: 'diary' },
      { kind: 'folder', path: 'Plans/Gone' },
      { kind: 'doc', id: 'middle' }
    ])
    expect(items.map((item) => (item.kind === 'doc' ? item.doc.id : item.folder.path))).toEqual([
      'To do/A/B',
      'diary',
      'middle'
    ])
  })
})
