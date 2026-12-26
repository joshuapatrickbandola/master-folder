import { describe, expect, it } from 'vitest'
import type { DocSummary, DocType, FolderNode } from '../../../shared/types'
import { closeTab, nextTab, openTab, tabDocs } from './tabs'

function doc(id: string, type: DocType = 'todo'): DocSummary {
  return { id, type, title: id, path: `${id}.json`, updatedAt: '' }
}

function folder(name: string, docs: DocSummary[], folders: FolderNode[] = []): FolderNode {
  return { name, path: name, folders, docs, unreadable: [] }
}

describe('openTab', () => {
  it('puts a new tab on the left and brings it to the front', () => {
    const tabs = openTab({ openTabs: ['a', 'b'], activeTab: 'b' }, 'c')
    expect(tabs).toEqual({ openTabs: ['c', 'a', 'b'], activeTab: 'c' })
  })

  it('only brings a document to the front when it is already open', () => {
    const tabs = openTab({ openTabs: ['a', 'b'], activeTab: null }, 'b')
    expect(tabs).toEqual({ openTabs: ['a', 'b'], activeTab: 'b' })
  })
})

describe('closeTab', () => {
  const openTabs = ['a', 'b', 'c']

  it('moves to the tab on the right', () => {
    const tabs = closeTab({ openTabs, activeTab: 'b' }, 'b', openTabs)
    expect(tabs).toEqual({ openTabs: ['a', 'c'], activeTab: 'c' })
  })

  it('moves to the left when the last tab closes', () => {
    const tabs = closeTab({ openTabs, activeTab: 'c' }, 'c', openTabs)
    expect(tabs).toEqual({ openTabs: ['a', 'b'], activeTab: 'b' })
  })

  it('leaves nothing in front when the only tab closes', () => {
    const tabs = closeTab({ openTabs: ['a'], activeTab: 'a' }, 'a', ['a'])
    expect(tabs).toEqual({ openTabs: [], activeTab: null })
  })

  it('keeps the front tab when another one closes', () => {
    const tabs = closeTab({ openTabs, activeTab: 'a' }, 'b', openTabs)
    expect(tabs).toEqual({ openTabs: ['a', 'c'], activeTab: 'a' })
  })

  it('skips tabs that are not on screen', () => {
    const tabs = closeTab({ openTabs, activeTab: 'a' }, 'a', ['a', 'c'])
    expect(tabs).toEqual({ openTabs: ['b', 'c'], activeTab: 'c' })
  })
})

describe('nextTab', () => {
  const shown = ['a', 'b', 'c']

  it('goes right or left, and around at the ends', () => {
    expect(nextTab('a', shown, 1)).toBe('b')
    expect(nextTab('c', shown, 1)).toBe('a')
    expect(nextTab('b', shown, -1)).toBe('a')
    expect(nextTab('a', shown, -1)).toBe('c')
    expect(nextTab('a', ['a'], 1)).toBe('a')
  })

  it('starts at an end when no tab is in front', () => {
    expect(nextTab(null, shown, 1)).toBe('a')
    expect(nextTab(null, shown, -1)).toBe('c')
    expect(nextTab(null, [], 1)).toBeNull()
  })
})

it('lists open documents in tab order, from any folder, without missing ones', () => {
  const tree = [
    folder('To do', [doc('a')], [folder('Inner', [doc('b')])]),
    folder('Plans', [doc('c', 'plan')])
  ]
  expect(tabDocs(tree, ['c', 'gone', 'b', 'a']).map(({ id }) => id)).toEqual(['c', 'b', 'a'])
})
