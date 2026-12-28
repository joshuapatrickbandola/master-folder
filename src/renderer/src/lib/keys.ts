// Keys that several pages listen for.

/**
 * The menu key, or Shift+F10 on keyboards without one, when it is meant for the page. A row
 * in the sidebar opens its own menu, unless it is the row of the open page.
 */
export function isMenuKey(event: KeyboardEvent): boolean {
  if (document.activeElement?.matches('[data-has-menu]:not([aria-current])')) return false
  return event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')
}

/** The keys belong to a text field, dialog or open menu, and not to the page. */
export function isBusy(): boolean {
  const isTyping = document.activeElement?.matches('input, textarea, [contenteditable="true"]')
  return isTyping === true || document.querySelector('dialog[open], [role="menu"]') !== null
}
