/**
 * Puts the cursor in the text of an item on a plan's canvas. The canvas hides a new item
 * until it has measured it, and hidden text cannot get the cursor. The wait also lets
 * React finish mounting, which can move the text and would take the cursor away again.
 * Returns how to stop waiting.
 */
export function focusWhenVisible(element: HTMLElement): () => void {
  let frame = requestAnimationFrame(function focus() {
    if (getComputedStyle(element).visibility === 'visible') element.focus()
    else frame = requestAnimationFrame(focus)
  })
  return () => cancelAnimationFrame(frame)
}
