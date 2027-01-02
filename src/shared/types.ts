// Shapes shared by the storage code (main process) and the page (renderer).

export type DocType = 'todo' | 'journal' | 'lecture' | 'plan'

/** The fixed top-level folder for each document type. */
export const ROOT_FOLDERS = {
  todo: 'To do',
  journal: 'Journal',
  lecture: 'Lectures',
  plan: 'Plans'
} as const satisfies Record<DocType, string>

// Documents, as saved on disk

/** The title of a new document, and of one whose title is emptied. */
export const DEFAULT_TITLE = 'Untitled'

export interface BaseDoc {
  schemaVersion: 1
  /** UUID. This is the document's identity; the file name can change. */
  id: string
  type: DocType
  /** Never empty. See DEFAULT_TITLE. */
  title: string
  subtitle: string
  /** ISO 8601 */
  createdAt: string
  /** ISO 8601 */
  updatedAt: string
}

export interface TodoItem {
  id: string
  text: string
  notes: string
  done: boolean
}

export interface TodoDoc extends BaseDoc {
  type: 'todo'
  items: TodoItem[]
}

export interface NoteDoc extends BaseDoc {
  type: 'journal' | 'lecture'
  /** Rich-text editor JSON */
  content: unknown
}

export type Side = 'top' | 'right' | 'bottom' | 'left'

export type ShapeKind = 'square' | 'triangle' | 'circle' | 'pentagon' | 'diamond'

export type PlanNode = { id: string; x: number; y: number } & (
  | {
      kind: 'shape'
      shape: ShapeKind
      w: number
      h: number
      color: string
      /** Left out when the shape has no text. */
      text?: string
    }
  | { kind: 'notepad'; w: number; h: number; content: unknown }
  | { kind: 'text'; content: unknown }
  | { kind: 'comment'; text: string; collapsed: boolean }
)

export interface Point {
  x: number
  y: number
}

export interface PlanEdge {
  id: string
  from: string
  fromSide: Side
  to: string
  toSide: Side
  /** The corners of the line, left out until the user moves a part of it. */
  bends?: Point[]
}

export interface PlanDoc extends BaseDoc {
  type: 'plan'
  nodes: PlanNode[]
  edges: PlanEdge[]
}

export type Doc = TodoDoc | NoteDoc | PlanDoc

/**
 * Whether journals have a passcode, and whether it was entered since the app started.
 * While they are locked, the Journal folder is empty in the folder tree.
 */
export type JournalLock = 'off' | 'locked' | 'unlocked'

// Folder tree, built by scanning the disk and never saved.
// Paths are relative to the data folder and use "/", such as "To do/MATA 2627".

export interface DocSummary {
  id: string
  type: DocType
  title: string
  path: string
  updatedAt: string
}

export interface FolderNode {
  name: string
  path: string
  folders: FolderNode[]
  docs: DocSummary[]
  /** Paths of document files that could not be read. They are left untouched. */
  unreadable: string[]
}

// App state, saved in .masterfolder/state.json

export type Pin = { kind: 'doc'; id: string } | { kind: 'folder'; path: string }

export interface AppState {
  schemaVersion: 1
  pins: Pin[]
  /** Document ids */
  openTabs: string[]
  activeTab: string | null
  theme: 'light' | 'dark'
  sidebarCollapsed: boolean
  /** Colors such as "#ffb8d2" by folder path, for folders that have their own. */
  folderColors?: Record<string, string>
  /** The size of everything in the app, such as 1.25. Left out for the usual size. */
  zoom?: number
  /** The size of the contents of to-dos, journal entries and lecture notes, like zoom. */
  pageZoom?: number
}
