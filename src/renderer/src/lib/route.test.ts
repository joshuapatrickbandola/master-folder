import { Position } from '@xyflow/react'
import { expect, it } from 'vitest'
import { movableParts, movePart, pathOf, routeOf, type End } from './route'

// The right side of one shape to the left side of another, which is lower.
const from: End = { x: 0, y: 0, side: Position.Right }
const to: End = { x: 200, y: 100, side: Position.Left }

it('finds its own way until a part is moved', () => {
  expect(routeOf(from, to)).toEqual([
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 200, y: 100 }
  ])
  expect(routeOf(from, { ...to, y: 0 })).toHaveLength(2)
})

it('moves an upright part sideways only', () => {
  const bends = movePart(routeOf(from, to), 1, { x: 40, y: 999 })
  expect(bends).toEqual([
    { x: 40, y: 0 },
    { x: 40, y: 100 }
  ])
  expect(routeOf(from, to, bends)).toEqual([{ x: 0, y: 0 }, ...bends, { x: 200, y: 100 }])
})

it('moves a level part up and down only', () => {
  const down: End = { x: 0, y: 0, side: Position.Bottom }
  const up: End = { x: 200, y: 100, side: Position.Top }
  expect(movePart(routeOf(down, up), 1, { x: 999, y: 70 })).toEqual([
    { x: 0, y: 70 },
    { x: 200, y: 70 }
  ])
})

it('keeps its ends on the shapes when they move', () => {
  const bends = [
    { x: 40, y: 0 },
    { x: 40, y: 100 }
  ]
  expect(routeOf({ ...from, y: -30 }, { ...to, x: 250, y: 160 }, bends)).toEqual([
    { x: 0, y: -30 },
    { x: 40, y: -30 },
    { x: 40, y: 160 },
    { x: 250, y: 160 }
  ])
  expect(bends[0]).toEqual({ x: 40, y: 0 })
})

it('can only move parts that do not touch a shape and are long enough', () => {
  const part = { index: 1, middle: { x: 100, y: 50 }, isUpright: true }
  expect(movableParts(routeOf(from, to), 24)).toEqual([part])
  expect(movableParts(routeOf(from, { ...to, y: 20 }), 24)).toEqual([])
  expect(movableParts(routeOf(from, { ...to, y: 0 }), 24)).toEqual([])
})

it('rounds corners, less where there is little room', () => {
  expect(pathOf(routeOf(from, to), 8)).toBe('M0 0L92 0Q100 0 100 8L100 92Q100 100 108 100L200 100')
  expect(pathOf(routeOf(from, { ...to, y: 6 }), 8)).toContain('Q100 0 100 3')
  expect(pathOf(routeOf(from, { ...to, y: 0 }), 8)).toBe('M0 0L200 0')
})
