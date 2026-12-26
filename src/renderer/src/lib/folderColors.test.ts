import { expect, it } from 'vitest'
import { colorOf, withColor } from './folderColors'

const colors = { 'To do/Work': '#ffb8d2', Plans: '#b5ecb0' }

it('finds the color of a folder, ignoring case', () => {
  expect(colorOf(colors, 'to do/work')).toBe('#ffb8d2')
  expect(colorOf(colors, 'To do')).toBeNull()
  expect(colorOf({}, 'constructor')).toBeNull()
})

it('changes and removes a color without changing the old list', () => {
  expect(withColor(colors, 'TO DO/Work', '#ffcf9f')).toEqual({
    Plans: '#b5ecb0',
    'TO DO/Work': '#ffcf9f'
  })
  expect(withColor(colors, 'plans', null)).toEqual({ 'To do/Work': '#ffb8d2' })
  expect(Object.keys(colors)).toHaveLength(2)
})
