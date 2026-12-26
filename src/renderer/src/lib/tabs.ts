// The rules for opening and closing document tabs. Tabs are saved as document ids.
import {
  ROOT_FOLDERS,
  type AppState,
  type DocSummary,
  type DocType,
  type FolderNode
} from '../../../shared/types'
import { docsOfType } from './tree'

/** The active tab is null while Home or a folder page is in front. */
export type Tabs = Pick<AppState, 'openTabs' | 'activeTab'>

/** Brings a document to the front. A new tab goes on the left of the others. */
export function openTab({ openTabs }: Tabs, id: string): Tabs {
  return { openTabs: openTabs.includes(id) ? openTabs : [id, ...openTabs], activeTab: id }
}

/**
 * Closes a tab. If it was in front, the tab to its right takes over, or the one to its
 * left if it was the last. `shown` lists the tabs on screen, from left to right.
 */
export function closeTab({ openTabs, activeTab }: Tabs, id: string, shown: string[]): Tabs {
  const index = shown.indexOf(id)
  const neighbour = index === -1 ? null : (shown[index + 1] ?? shown[index - 1] ?? null)
  return {
    openTabs: openTabs.filter((open) => open !== id),
    activeTab: activeTab === id ? neighbour : activeTab
  }
}

/**
 * The documents to show as tabs. Missing ones are left out but stay open, so they
 * return if they are restored from the Recycle Bin.
 */
export function tabDocs(tree: FolderNode[], openTabs: string[]): DocSummary[] {
  const types = Object.keys(ROOT_FOLDERS) as DocType[]
  const docs = new Map(
    types.flatMap((type) => docsOfType(tree, type)).map((doc) => [doc.id, doc] as const)
  )
  return openTabs.flatMap((id) => docs.get(id) ?? [])
}
