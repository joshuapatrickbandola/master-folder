// Keys that several pages listen for.

/** The menu key, or Shift+F10 on keyboards without one. */
export function isMenuKey(event: KeyboardEvent): boolean {
  return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')
}

/** The keys belong to a text field, dialog or open menu, and not to the page. */
export function isBusy(): boolean {
  const isTyping = document.activeElement?.matches('input, textarea, [contenteditable="true"]')
  return isTyping === true || document.querySelector('dialog[open], [role="menu"]') !== null
}
