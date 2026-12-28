import { expect, it } from 'vitest'
import { nextZoom, zoomForKey } from './zoom'

it('goes one size up or down, and stops at the ends', () => {
  expect(nextZoom(1, 1)).toBe(1.1)
  expect(nextZoom(1, -1)).toBe(0.9)
  expect(nextZoom(1.5, 1)).toBeNull()
  expect(nextZoom(0.8, -1)).toBeNull()
})

it('goes to the nearest size from one that is not in the list', () => {
  expect(nextZoom(1.2, 1)).toBe(1.25)
  expect(nextZoom(1.2, -1)).toBe(1.1)
})

it('knows the keys', () => {
  expect(zoomForKey('+', 1)).toBe(1.1)
  expect(zoomForKey('=', 1)).toBe(1.1)
  expect(zoomForKey('-', 1)).toBe(0.9)
  expect(zoomForKey('0', 1.5)).toBe(1)
  expect(zoomForKey('b', 1)).toBeNull()
})
