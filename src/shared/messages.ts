// Turns a technical problem into a sentence for the user. The original goes to the console.

const BUSY =
  'The file or folder may be open in another program, or you may not have permission to change it.'
const MISSING = 'The file or folder no longer exists.'

const BY_CODE: Record<string, string> = {
  ENOENT: MISSING,
  ENOTDIR: MISSING,
  EPERM: BUSY,
  EACCES: BUSY,
  EBUSY: BUSY,
  EROFS: 'The disk is read-only.',
  ENOSPC: 'The disk is full.',
  EEXIST: 'Something with that name already exists.'
}

/** Explains a problem from the storage code, in full sentences. */
export function messageOf(problem: unknown): string {
  const text = (problem instanceof Error ? problem.message : String(problem))
    // Electron adds this in front of the real message.
    .replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')

  // Windows problems look like "ENOENT: no such file or directory, open 'C:\...'".
  const code = /^(E[A-Z0-9]+): /.exec(text)?.[1]
  if (code) return BY_CODE[code] ?? `Windows reported a problem (${code}).`

  // From UnreadableFileError.
  const unreadable = /^Cannot read (.+?): (?:it |its )(.*)$/.exec(text)
  if (unreadable) {
    const name = unreadable[1].split(/[\\/]/).pop()
    const version = Number(/^schema version is (\d+)$/.exec(unreadable[2])?.[1])
    return version > 1
      ? `"${name}" was made by a newer version of Master Folder. It has not been changed.`
      : `"${name}" is damaged, or was not made by Master Folder. It has not been changed.`
  }

  // From UnsafePathError.
  if (text.startsWith('Path is not allowed: ')) return 'That name or place cannot be used.'
  return /[.!?]$/.test(text) ? text : `${text}.`
}
