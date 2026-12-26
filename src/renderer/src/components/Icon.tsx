import { useId } from 'react'

export type IconName =
  | 'add'
  | 'bullet-list'
  | 'checkbox-empty'
  | 'chevron-down'
  | 'close'
  | 'dark-mode'
  | 'folder'
  | 'info'
  | 'journal'
  | 'journal-small'
  | 'lecture'
  | 'lecture-small'
  | 'plan'
  | 'plan-small'
  | 'settings'
  | 'shapes-row'
  | 'sidebar-toggle'
  | 'todo'
  | 'todo-small'

// The fixed colours in the Figma exports, replaced so icons follow the theme.
const COLOURS: Record<string, string> = {
  '#111111': 'var(--bblack-1)',
  '#333333': 'var(--bblack-2)',
  '#555555': 'var(--bblack-3)',
  '#AAAAAA': 'var(--bblack-4)'
}

const files = import.meta.glob<string>('../assets/icons/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true
})

const drawings = Object.fromEntries(
  Object.entries(files).map(([path, svg]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.svg'.length),
    svg.replace(/#[0-9A-F]{6}\b/gi, (colour) => COLOURS[colour.toUpperCase()] ?? colour)
  ])
)

interface IconProps {
  name: IconName
  /** Width in pixels. The height follows. Defaults to the size in Figma. */
  width?: number
  /** For the folder icon, whose back is then a darker shade. Null for the usual colors. */
  color?: string | null
}

/** A decorative icon. The button or link around it needs its own label. */
function Icon({ name, width, color }: IconProps): React.JSX.Element {
  // Some icons refer to their own parts by id, so every copy needs different ids.
  const prefix = useId().replace(/\W/g, '')
  let svg = drawings[name]
    .replace(/ id="/g, ` id="${prefix}-`)
    .replace(/url\(#/g, `url(#${prefix}-`)
  if (width) svg = svg.replace(/ width="[^"]*" height="[^"]*"/, ` width="${width}"`)

  return (
    <span
      aria-hidden="true"
      style={{ display: 'inline-flex', flexShrink: 0, ...(color && shades(color)) }}
      // Only the app's own bundled files are inserted here, never user content.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

/** Replaces the theme's colors inside the icon. */
function shades(color: string): React.CSSProperties {
  const back = `color-mix(in srgb, ${color} 78%, #000000)`
  return { '--bblack-1': back, '--bblack-2': color } as React.CSSProperties
}

export default Icon
