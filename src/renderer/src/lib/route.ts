// The route of a line between two shapes on a plan's canvas, as the corners it goes
// through. Its first and last point are where it touches the shapes.
import { getSmoothStepPath, type Position } from '@xyflow/react'
import type { Point } from '../../../shared/types'

/** Where a line touches a shape. */
export interface End extends Point {
  side: Position
}

/** Bends are the corners the user has moved. Without them, the line finds its own way. */
export function routeOf(from: End, to: End, bends?: Point[]): Point[] {
  if (!bends || bends.length < 2) return automaticRoute(from, to)
  const corners = bends.map((corner) => ({ ...corner }))
  // The shapes may have moved, so the ends of the line follow them.
  attach(corners[0], from)
  attach(corners[corners.length - 1], to)
  return [pointOf(from), ...corners, pointOf(to)]
}

/** Moves one straight part of a route sideways, and returns the new bends. */
export function movePart(route: Point[], index: number, { x, y }: Point): Point[] {
  const isUpright = route[index].x === route[index + 1].x
  return route
    .map((point, at) => {
      if (at !== index && at !== index + 1) return point
      return isUpright ? { x, y: point.y } : { x: point.x, y }
    })
    .slice(1, -1)
}

export interface Part {
  index: number
  middle: Point
  isUpright: boolean
}

/** The parts that can be moved, which are the ones that do not touch a shape. */
export function movableParts(route: Point[], minLength: number): Part[] {
  const parts: Part[] = []
  for (let index = 1; index < route.length - 2; index++) {
    const [a, b] = [route[index], route[index + 1]]
    if (distance(a, b) < minLength) continue
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    parts.push({ index, middle, isUpright: a.x === b.x })
  }
  return parts
}

/** Draws a route with rounded corners, as the path of an SVG. */
export function pathOf(route: Point[], radius: number): string {
  const steps = route.slice(1, -1).map((corner, index) => {
    const [before, after] = [route[index], route[index + 2]]
    const size = Math.min(radius, distance(before, corner) / 2, distance(corner, after) / 2)
    const start = towards(corner, before, size)
    const end = towards(corner, after, size)
    return `L${start.x} ${start.y}Q${corner.x} ${corner.y} ${end.x} ${end.y}`
  })
  const last = route[route.length - 1]
  return `M${route[0].x} ${route[0].y}${steps.join('')}L${last.x} ${last.y}`
}

function automaticRoute(from: End, to: End): Point[] {
  const [path] = getSmoothStepPath({
    sourceX: from.x,
    sourceY: from.y,
    sourcePosition: from.side,
    targetX: to.x,
    targetY: to.y,
    targetPosition: to.side,
    borderRadius: 0
  })
  const numbers = (path.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number)
  const points: Point[] = []
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index], y: numbers[index + 1] })
  }
  return withoutExtras(points)
}

/** Leaves out points that are not corners, because the line goes straight on there. */
function withoutExtras(points: Point[]): Point[] {
  const kept: Point[] = []
  points.forEach((point, index) => {
    const before = kept[kept.length - 1]
    const after = points[index + 1]
    if (before && distance(before, point) === 0) return
    const goesOn =
      before &&
      after &&
      ((before.x === point.x && point.x === after.x) ||
        (before.y === point.y && point.y === after.y))
    if (!goesOn) kept.push(point)
  })
  return kept
}

function attach(corner: Point, end: End): void {
  if (end.side === 'top' || end.side === 'bottom') corner.x = end.x
  else corner.y = end.y
}

function pointOf({ x, y }: Point): Point {
  return { x, y }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function towards(from: Point, to: Point, length: number): Point {
  const share = length / (distance(from, to) || 1)
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
}
