import { describe, expect, it } from 'vitest'
import { docLabel, pinnedDocLabel, pinnedFolderLabel, type PathLabel } from './paths'

function text({ parents, name }: PathLabel): string {
  return [...parents, name].join(' / ')
}

describe('docLabel', () => {
  it.each([
    ['To do/a.todo.json', '01-01-2027'],
    ['To do/MATA 2627/a.todo.json', 'MATA 2627 / 01-01-2027'],
    ['To do/MATA 2627/TINDIG/a.todo.json', 'MATA 2627 / TINDIG / 01-01-2027'],
    ['To do/MATA 2627/TINDIG/NYT/a.todo.json', 'MATA 2627 / ... / NYT / 01-01-2027'],
    ['To do/MATA 2627/A/B/C/NYT/a.todo.json', 'MATA 2627 / ... / NYT / 01-01-2027']
  ])('shows %j as %j', (path, expected) => {
    expect(text(docLabel(path, '01-01-2027'))).toBe(expected)
  })

  it('shows the title, not the file name, and keeps the full path', () => {
    const label = docLabel('To do/A/B/C/Week 1-2.todo.json', 'Week 1/2')
    expect(label.name).toBe('Week 1/2')
    expect(label.full).toBe('To do / A / B / C / Week 1/2')
  })
})

describe('pinned labels', () => {
  it.each([
    ['Journal/a.journal.json', '01-01-2027'],
    ['Lectures/CSCI 51.1/a.lecture.json', 'Lectures / CSCI 51.1 / 01-01-2027'],
    ['Lectures/CSCI 51.1/DUMP/a.lecture.json', 'Lectures / ... / DUMP / 01-01-2027']
  ])('shows the document %j as %j', (path, expected) => {
    expect(text(pinnedDocLabel(path, '01-01-2027'))).toBe(expected)
  })

  it.each([
    ['To do', 'To do'],
    ['To do/MATA 2627', 'To do / MATA 2627'],
    ['To do/MATA 2627/TINDIG', 'To do / MATA 2627 / TINDIG'],
    ['To do/MATA 2627/TINDIG/NYT', 'To do / ... / TINDIG / NYT']
  ])('shows the folder %j as %j', (path, expected) => {
    expect(text(pinnedFolderLabel(path))).toBe(expected)
  })
})
