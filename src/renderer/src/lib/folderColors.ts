// The colors the user gave to folders, for every place that shows a folder's icon.
import { createContext, useContext } from 'react'
import type { AppState } from '../../../shared/types'

type FolderColors = NonNullable<AppState['folderColors']>

export const FolderColorsContext = createContext<FolderColors>({})

/** The color of a folder, or null for the usual one. */
export function useFolderColor(path: string): string | null {
  return colorOf(useContext(FolderColorsContext), path)
}

/** Ignores case, as Windows does. */
export function colorOf(colors: FolderColors, path: string): string | null {
  const wanted = path.toLowerCase()
  const saved = Object.keys(colors).find((key) => key.toLowerCase() === wanted)
  return saved === undefined ? null : colors[saved]
}

/** Gives a folder a color, or its usual one for null. Returns a new list. */
export function withColor(colors: FolderColors, path: string, color: string | null): FolderColors {
  const wanted = path.toLowerCase()
  const others = Object.entries(colors).filter(([key]) => key.toLowerCase() !== wanted)
  return Object.fromEntries(color === null ? others : [...others, [path, color]])
}
