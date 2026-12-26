/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Draws the mouse cursor, click effect and typing caret over the app. The recorder runs
// this file inside the page and calls frame() before every picture. Nothing here moves by
// itself: the same calls always give the same pictures.
;(() => {
  const CURSOR_SCALE = 1.5
  const PRESSED_SCALE = 0.92
  const RING_MS = 400
  const RING_RADIUS = 20
  const CARET_BLINK_MS = 530
  const CARET_WIDTH = 1.25

  const HAND =
    'M8.5 12.6V3.4a1.6 1.6 0 0 1 3.2 0v6l.2-1.2a1.55 1.55 0 0 1 3 .3v1.1l.2-.4a1.5 1.5 0 0 1 2.8.7v1l.2-.2a1.4 1.4 0 0 1 2.4 1v4.6c0 4-2.3 6.2-6 6.2-3 0-4.6-1.1-6-3.3L4.9 14.8c-.6-1 .1-2 1-2.2.8-.1 1.5.2 2.6 1.5Z'
  const OPEN_HAND =
    'M6.7 13.5V6.4a1.4 1.4 0 0 1 2.8 0V4.3a1.45 1.45 0 0 1 2.9 0v.6a1.45 1.45 0 0 1 2.9 0v1.9a1.4 1.4 0 0 1 2.8 0v8.3c0 4.3-2.3 6.9-6 6.9-3 0-4.7-1.2-6-3.5l-2.6-4.5c-.6-1.1.2-2.1 1.1-2.2.8 0 1.3.3 2.1 1.3Z'
  const CLOSED_HAND =
    'M6.7 12.2v-1.7a1.4 1.4 0 0 1 2.8-.6 1.45 1.45 0 0 1 2.9-.3 1.45 1.45 0 0 1 2.9.3 1.4 1.4 0 0 1 2.8.7v4.5c0 4.3-2.3 6.9-6 6.9-3.6 0-6.7-2.3-6.7-6.1 0-1.7.3-3 1.3-3.7Z'
  const RESIZE = 'M2 12 7 7v3.4h10V7l5 5-5 5v-3.4H7V17Z'
  const TEXT = 'M8 4.5h2.6L12 5.7l1.4-1.2H16M12 5.7v12.6M8 19.5h2.6l1.4-1.2 1.4 1.2H16'
  const CROSS = 'M12 4v16M4 12h16'

  /** The hot spot is the point of the drawing that is exactly on the mouse position. */
  const SHAPES = {
    arrow: {
      hotSpot: [1, 1],
      drawing: filled('M1 1v16.2l3.8-3.6 2.5 5.9 2.7-1.1-2.5-5.8h5.3Z')
    },
    hand: { hotSpot: [10, 2], drawing: filled(HAND) },
    grab: { hotSpot: [12, 12], drawing: filled(OPEN_HAND) },
    grabbing: { hotSpot: [12, 12], drawing: filled(CLOSED_HAND) },
    text: { hotSpot: [12, 12], drawing: lines(TEXT) },
    cross: { hotSpot: [12, 12], drawing: lines(CROSS) },
    'ew-resize': { hotSpot: [12, 12], drawing: filled(RESIZE) },
    'ns-resize': { hotSpot: [12, 12], drawing: filled(RESIZE, 90) },
    'nwse-resize': { hotSpot: [12, 12], drawing: filled(RESIZE, 45) },
    'nesw-resize': { hotSpot: [12, 12], drawing: filled(RESIZE, -45) }
  }

  const SHAPE_OF_CURSOR = {
    default: 'arrow',
    pointer: 'hand',
    text: 'text',
    crosshair: 'cross',
    grab: 'grab',
    move: 'grab',
    grabbing: 'grabbing',
    'ew-resize': 'ew-resize',
    'ns-resize': 'ns-resize',
    'nwse-resize': 'nwse-resize',
    'nesw-resize': 'nesw-resize'
  }

  function filled(path, turn = 0) {
    return `<path d="${path}" transform="rotate(${turn} 12 12)" fill="#fff" stroke="#111" stroke-width="1.1" stroke-linejoin="round"/>`
  }

  // The white edge keeps thin lines visible on dark pages.
  function lines(path) {
    return `<path d="${path}" fill="none" stroke="#fff" stroke-width="2.8"/><path d="${path}" fill="none" stroke="#111" stroke-width="1.2"/>`
  }

  const hideCaret = document.createElement('style')
  hideCaret.textContent = '* { caret-color: transparent !important }'
  document.head.append(hideCaret)

  // A popover can be above the app's dialogs, which are above everything else.
  const layer = document.createElement('div')
  layer.popover = 'manual'
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText =
    'position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;overflow:hidden;background:none;pointer-events:none'
  const root = layer.attachShadow({ mode: 'open' })
  root.innerHTML = `
    <style>
      div, svg { position: absolute; left: 0; top: 0; pointer-events: none }
      #ring { border-radius: 50%; box-sizing: border-box; border: 1.5px solid #888; background: #8883 }
      #cursor { width: 24px; height: 24px; overflow: visible; filter: drop-shadow(0 1px 1px #0004) }
      #measure { visibility: hidden }
    </style>
    <div id="measure"></div><div id="caret"></div><div id="ring"></div>
    <svg id="cursor" viewBox="0 0 24 24"></svg>`
  document.documentElement.append(layer)
  layer.showPopover()
  const [measure, caret, ring, cursor] = ['measure', 'caret', 'ring', 'cursor'].map((id) =>
    root.getElementById(id)
  )

  let openDialogs = 0
  let shape = ''
  let wasPressed = false
  let click = null
  let caretPlace = ''
  let caretSince = 0

  /** Draws one picture. The time is in milliseconds since the start of the clip. */
  function frame({ time, x, y, isPressed }) {
    keepOnTop()
    // A cursor keeps its shape while the button is down, also when it leaves the text.
    if (!(isPressed && wasPressed && shape === 'text')) showShape(shapeAt(x, y))
    if (isPressed && !wasPressed) click = { x, y, time }
    wasPressed = isPressed

    const [spotX, spotY] = SHAPES[shape].hotSpot
    const scale = CURSOR_SCALE * (isPressed ? PRESSED_SCALE : 1)
    cursor.style.transformOrigin = `${spotX}px ${spotY}px`
    cursor.style.transform = `translate(${x - spotX}px, ${y - spotY}px) scale(${scale})`
    drawRing(time)
    const place = drawCaret(time)
    return { cursor: shape, caret: place }
  }

  function keepOnTop() {
    const count = document.querySelectorAll('dialog:modal').length
    if (count > openDialogs) {
      layer.hidePopover()
      layer.showPopover()
    }
    openDialogs = count
  }

  function showShape(name) {
    if (name === shape) return
    shape = name
    cursor.innerHTML = SHAPES[name].drawing
  }

  function shapeAt(x, y) {
    const element = document.elementFromPoint(x, y)
    if (!element) return 'arrow'
    const style = getComputedStyle(element)
    if (style.cursor !== 'auto') return SHAPE_OF_CURSOR[style.cursor] ?? 'arrow'
    // "auto" is left to the browser, which shows the text cursor on text.
    if (element.closest('textarea, input, [contenteditable="true"]')) return 'text'
    return style.userSelect !== 'none' && isOnText(x, y) ? 'text' : 'arrow'
  }

  function isOnText(x, y) {
    const node = document.caretPositionFromPoint(x, y)?.offsetNode
    if (node?.nodeType !== Node.TEXT_NODE) return false
    const range = document.createRange()
    range.selectNodeContents(node)
    return [...range.getClientRects()].some(
      ({ left, right, top, bottom }) => x >= left && x <= right && y >= top && y <= bottom
    )
  }

  function drawRing(time) {
    const progress = click ? (time - click.time) / RING_MS : 1
    ring.style.display = progress < 1 ? 'block' : 'none'
    if (progress >= 1) return
    const radius = RING_RADIUS * (0.3 + 0.7 * (1 - (1 - progress) ** 3))
    ring.style.width = ring.style.height = `${radius * 2}px`
    ring.style.transform = `translate(${click.x - radius}px, ${click.y - radius}px)`
    ring.style.opacity = String(0.8 * (1 - progress))
  }

  /** Like a real caret, it stays on while it moves and starts to blink when it stops. */
  function drawCaret(time) {
    const place = placeOfCaret()
    const text = place ? [place.x, place.y, place.height].map((n) => n.toFixed(1)).join() : ''
    if (text !== caretPlace) {
      caretPlace = text
      caretSince = time
    }
    const isOn = Math.floor((time - caretSince) / CARET_BLINK_MS) % 2 === 0
    caret.style.display = place && isOn ? 'block' : 'none'
    if (!place) return null
    caret.style.width = `${CARET_WIDTH}px`
    caret.style.height = `${place.height}px`
    caret.style.background = place.color
    caret.style.transform = `translate(${place.x}px, ${place.y}px)`
    return place
  }

  function placeOfCaret() {
    const field = document.activeElement
    if (!field) return null
    if (field.matches('textarea, input:not([type]), input[type="text"]')) return placeInField(field)
    return field.isContentEditable ? placeInEditor() : null
  }

  /** A text field does not tell where its caret is, so a copy of its text is measured. */
  function placeInField(field) {
    if (field.selectionStart !== field.selectionEnd) return null
    const style = getComputedStyle(field)
    const box = field.getBoundingClientRect()
    copyTextStyle(style)
    const isOneLine = field.tagName === 'INPUT'
    measure.style.whiteSpace = isOneLine ? 'pre' : style.whiteSpace
    measure.style.padding = style.padding
    measure.style.borderWidth = style.borderWidth
    measure.style.borderStyle = 'solid'
    measure.style.boxSizing = 'border-box'
    measure.style.width = `${field.offsetWidth}px`
    const mark = document.createElement('span')
    mark.textContent = '\u200b'
    measure.replaceChildren(
      field.value.slice(0, field.selectionStart),
      mark,
      field.value.slice(field.selectionStart)
    )
    const from = measure.getBoundingClientRect()
    const at = mark.getClientRects()[0]
    // A single line is centered in its field, whatever the height of the field.
    const down = isOneLine ? (field.offsetHeight - from.height) / 2 : 0
    // Items of a plan are drawn larger or smaller when its canvas is zoomed.
    const zoom = box.width / field.offsetWidth
    return {
      x: box.left + (at.left - from.left - field.scrollLeft) * zoom,
      y: box.top + (at.top - from.top + down - field.scrollTop) * zoom,
      height: at.height * zoom,
      color: style.color
    }
  }

  function placeInEditor() {
    const selection = getSelection()
    if (!selection.rangeCount || !selection.isCollapsed) return null
    const range = selection.getRangeAt(0)
    const { startContainer: node, startOffset } = range
    const inside = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
    const { color } = getComputedStyle(inside)
    const at = [...range.getClientRects()].pop()
    if (at?.height) return { x: at.left, y: at.top, height: at.height, color }

    // An empty line has no text to measure, only the box around it.
    const child = node.childNodes[startOffset]
    const line = child instanceof HTMLElement && child.tagName !== 'BR' ? child : inside
    const style = getComputedStyle(line)
    const box = line.getBoundingClientRect()
    const zoom = line.offsetWidth ? box.width / line.offsetWidth : 1
    copyTextStyle(style)
    const mark = document.createElement('span')
    mark.textContent = '\u200b'
    measure.style.cssText += ';padding:0;border:0;width:auto;white-space:pre'
    measure.replaceChildren(mark)
    const from = measure.getBoundingClientRect()
    const text = mark.getBoundingClientRect()
    return {
      x: box.left + parseFloat(style.paddingLeft) * zoom,
      y: box.top + (parseFloat(style.paddingTop) + text.top - from.top) * zoom,
      height: text.height * zoom,
      color
    }
  }

  function copyTextStyle(style) {
    for (const name of [
      'fontFamily',
      'fontSize',
      'fontStyle',
      'fontWeight',
      'fontKerning',
      'letterSpacing',
      'lineHeight',
      'overflowWrap',
      'textAlign',
      'wordBreak'
    ]) {
      measure.style[name] = style[name]
    }
  }

  window.showcaseOverlay = { frame }
})()
