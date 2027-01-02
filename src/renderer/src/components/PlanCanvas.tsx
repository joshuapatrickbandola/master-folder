import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  addEdge,
  ConnectionLineType,
  ConnectionMode,
  NodeToolbar,
  ReactFlow,
  ViewportPortal,
  type Connection,
  type Edge,
  type OnConnectEnd,
  type ReactFlowInstance,
  type Viewport
} from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import type { PlanEdge, PlanNode, Side } from '../../../shared/types'
import { SHAPE_COLORS } from '../lib/colors'
import { isBusy, isMenuKey } from '../lib/keys'
import { record, redo, startHistory, undo, type History } from '../lib/history'
import {
  newPlanNode,
  restore,
  toCanvasEdge,
  toCanvasNode,
  toPlanEdge,
  toPlanNode,
  typedItem,
  type CanvasNode,
  type NewItem
} from '../lib/planCanvas'
import AddMenu from './AddMenu'
import ColorDots from './ColorDots'
import CommentNode from './CommentNode'
import Connector from './Connector'
import styles from './PlanCanvas.module.css'
import NotepadNode from './NotepadNode'
import ShapeNode from './ShapeNode'
import TextNode from './TextNode'

export interface PlanContent {
  nodes: PlanNode[]
  edges: PlanEdge[]
}

interface PlanCanvasProps {
  /** The saved plan. Only read when the page opens. */
  plan: PlanContent
  /** The title, subtitle and folder button, which move with the canvas. */
  header: ReactNode
  onChange: (plan: PlanContent) => void
}

// The header starts in the same place as in other documents.
const HEADER_WIDTH = 712
// The same space above the title as in other documents.
const HEADER_TOP = 56
const MIN_MARGIN = 48

// The room a new item needs, and how far it is from the one in use, for the menu key.
const NEW_ITEM_SIZE = 150
const NEW_ITEM_GAP = 40

const NODE_TYPES = { shape: ShapeNode, notepad: NotepadNode, text: TextNode, comment: CommentNode }
const EDGE_TYPES = { default: Connector }
const MIDDLE_BUTTON = [1]
// Not every keyboard has a Delete key that is easy to reach.
const DELETE_KEYS = ['Delete', 'Backspace']

/** The canvas of a plan. Click it to add something, scroll to move around. */
function PlanCanvas({ plan, header, onChange }: PlanCanvasProps): React.JSX.Element {
  const [nodes, setNodes] = useState<CanvasNode[]>(() => plan.nodes.map(toCanvasNode))
  const [edges, setEdges] = useState<Edge[]>(() => plan.edges.map(toCanvasEdge))
  const [start, setStart] = useState<Viewport | null>(null)
  const [flow, setFlow] = useState<ReactFlowInstance<CanvasNode, Edge> | null>(null)
  const [color, setColor] = useState(SHAPE_COLORS[0].value)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])

  // The canvas is added once the size of the page is known, so it opens in place.
  const measure = useCallback((page: HTMLDivElement | null) => {
    if (page) setStart((start) => start ?? startOf(page))
  }, [])

  // A click that closes the menu or ends typing does only that, and does not open the
  // menu. This runs before either happens, because the window hears of the click first.
  // In an empty plan it does open, because the cursor of a new plan starts in the title.
  const isEmpty = nodes.length === 0
  const onlyCloses = useRef(false)
  useEffect(() => {
    const note = (): void => {
      onlyCloses.current = menu !== null || (isTyping() && !isEmpty)
    }
    window.addEventListener('pointerdown', note, true)
    return () => window.removeEventListener('pointerdown', note, true)
  }, [menu, isEmpty])

  // Saves a move or resize once it is done, and ignores what is not saved, such as
  // which item is selected.
  const [opened] = useState(() => startHistory(JSON.stringify(plan)))
  const history = useRef(opened)
  /** Typing has ended, so more typing in the same item is a new step to undo. */
  const typingEnded = useRef(false)
  const isMoving = nodes.some((node) => node.dragging || node.resizing)
  useEffect(() => {
    if (isMoving) return
    const next = { nodes: nodes.map(toPlanNode), edges: edges.map(toPlanEdge) }
    const text = JSON.stringify(next)
    const { present } = history.current
    if (text === present) return
    const item = typedItem((JSON.parse(present) as PlanContent).nodes, next.nodes)
    // An item left empty is removed after typing in it has ended, but still belongs to it.
    if (typingEnded.current && next.nodes.some(({ id }) => id === item)) {
      history.current = { ...history.current, group: null }
    }
    typingEnded.current = false
    history.current = record(history.current, text, item)
    onChange(next)
  }, [nodes, edges, isMoving, onChange])

  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      const step = stepFor(event)
      // Text fields undo their own typing.
      if (!step || isTyping() || document.querySelector('dialog[open]')) return
      event.preventDefault()
      const changed = step(history.current)
      if (isMoving || changed === history.current) return
      history.current = changed
      const plan = JSON.parse(changed.present) as PlanContent
      setNodes((nodes) => restore(plan.nodes, nodes, toCanvasNode, toPlanNode))
      setEdges((edges) => restore(plan.edges, edges, toCanvasEdge, toPlanEdge))
      onChange(plan)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isMoving, onChange])

  // The menu key opens the add menu next to the item in use, or in the middle.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if (!isMenuKey(event) || isBusy()) return
      event.preventDefault()
      setMenu(placeForNew())
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [])

  function add(item: NewItem): void {
    if (!flow || !menu) return
    const { x, y } = flow.screenToFlowPosition(menu)
    const added = toCanvasNode(newPlanNode(item, { x: Math.round(x), y: Math.round(y) }))
    if (added.type !== 'shape') added.data.isNew = true
    setNodes([...nodes.map((node) => ({ ...node, selected: false })), { ...added, selected: true }])
  }

  function connect(connection: Connection): void {
    setEdges((edges) => addEdge({ ...connection, id: crypto.randomUUID() }, edges))
  }

  /** A line dropped on a shape, but not on one of its dots, goes to the nearest side. */
  const connectToNearest: OnConnectEnd = (event, { isValid, fromNode, fromHandle }) => {
    if (isValid || !fromNode || !fromHandle?.id || !(event instanceof MouseEvent)) return
    const { clientX, clientY } = event
    const target = document.elementFromPoint(clientX, clientY)?.closest('.react-flow__node-shape')
    const id = target?.getAttribute('data-id')
    if (!target || !id || id === fromNode.id) return
    connect({
      source: fromNode.id,
      sourceHandle: fromHandle.id,
      target: id,
      targetHandle: nearestSide(target.getBoundingClientRect(), clientX, clientY)
    })
  }

  const selected = nodes.filter((node) => node.selected)
  const shape = selected.length === 1 && selected[0].type === 'shape' ? selected[0] : null

  function changeColor(color: string): void {
    setNodes(
      nodes.map((node) =>
        node.type === 'shape' && node.id === shape?.id
          ? { ...node, data: { ...node.data, color } }
          : node
      )
    )
  }

  return (
    <div
      ref={measure}
      className={styles.canvas}
      onBlur={({ target }) => {
        // By now, the text may no longer be editable.
        if (target.matches('textarea, [contenteditable]')) typingEnded.current = true
      }}
    >
      {start && (
        <ReactFlow
          defaultViewport={start}
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onInit={setFlow}
          onNodesChange={(changes) => setNodes((nodes) => changes.applyTo(nodes))}
          onEdgesChange={(changes) => setEdges((edges) => changes.applyTo(edges))}
          onPaneClick={({ clientX, clientY }) => {
            if (!onlyCloses.current) setMenu({ x: clientX, y: clientY })
          }}
          connectionMode={ConnectionMode.Loose}
          connectionLineType={ConnectionLineType.SmoothStep}
          connectOnClick={false}
          isValidConnection={({ source, target }) => source !== target}
          onConnect={connect}
          onConnectEnd={connectToNearest}
          nodeDragThreshold={0}
          deleteKeyCode={DELETE_KEYS}
          panOnScroll
          panOnDrag={MIDDLE_BUTTON}
          zoomOnDoubleClick={false}
          minZoom={0.25}
        >
          <ViewportPortal>
            <div className={styles.header}>
              {header}
              <p className={styles.hint}>Click anywhere to add something.</p>
            </div>
          </ViewportPortal>
          <NodeToolbar nodeId={shape?.id} isVisible={shape !== null && !shape.dragging}>
            {shape && <ColorDots color={shape.data.color} onChange={changeColor} />}
          </NodeToolbar>
        </ReactFlow>
      )}
      {menu && (
        <AddMenu {...menu} color={color} onColorChange={setColor} onAdd={add} onClose={closeMenu} />
      )}
    </div>
  )
}

function isTyping(): boolean {
  return document.activeElement?.matches('textarea, [contenteditable="true"]') ?? false
}

/**
 * Where the add menu opens for the keyboard, in window coordinates: beside or below the
 * item in use, or else in the first free place from the middle down.
 */
function placeForNew(): { x: number; y: number } {
  const canvas = document.querySelector('.react-flow')?.getBoundingClientRect() ?? new DOMRect()
  const items = [...document.querySelectorAll('.react-flow__node')]
  const boxes = items.map((item) => item.getBoundingClientRect())
  const isFree = ({ x, y }: { x: number; y: number }): boolean =>
    x >= canvas.left &&
    y >= canvas.top &&
    x + NEW_ITEM_SIZE <= canvas.right &&
    y + NEW_ITEM_SIZE <= canvas.bottom &&
    boxes.every(
      ({ left, right, top, bottom }) =>
        x >= right || y >= bottom || x + NEW_ITEM_SIZE <= left || y + NEW_ITEM_SIZE <= top
    )

  const middle = { x: canvas.left + canvas.width / 2, y: canvas.top + canvas.height / 2 }
  const places = [middle]
  const step = NEW_ITEM_SIZE + NEW_ITEM_GAP
  for (let y = middle.y; y < canvas.bottom; y += step) {
    for (let x = canvas.left + NEW_ITEM_GAP; x < canvas.right; x += step) places.push({ x, y })
  }
  const inUse = boxes[items.findIndex((item) => item.matches(':focus, .selected'))]
  if (inUse) {
    const { left, right, top, bottom } = inUse
    places.unshift({ x: right + NEW_ITEM_GAP, y: top }, { x: left, y: bottom + NEW_ITEM_GAP })
  }
  return places.find(isFree) ?? middle
}

/** Ctrl+Z undoes, and Ctrl+Shift+Z or Ctrl+Y redoes. */
function stepFor(event: KeyboardEvent): ((history: History<string>) => History<string>) | null {
  if (!event.ctrlKey || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? redo : undo
  return key === 'y' && !event.shiftKey ? redo : null
}

function nearestSide({ x, y, width, height }: DOMRect, atX: number, atY: number): Side {
  const middles: [Side, number, number][] = [
    ['top', x + width / 2, y],
    ['right', x + width, y + height / 2],
    ['bottom', x + width / 2, y + height],
    ['left', x, y + height / 2]
  ]
  const distances = middles.map(([, sideX, sideY]) => Math.hypot(sideX - atX, sideY - atY))
  return middles[distances.indexOf(Math.min(...distances))][0]
}

function startOf(page: HTMLElement): Viewport {
  return {
    x: Math.round(Math.max(MIN_MARGIN, (page.clientWidth - HEADER_WIDTH) / 2)),
    y: HEADER_TOP,
    zoom: 1
  }
}

export default PlanCanvas
