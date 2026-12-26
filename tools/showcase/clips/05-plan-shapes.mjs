/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Adds two shapes to a plan, connects them and moves one, so the line follows.
const TITLE = { css: 'textarea[aria-label="Title"]' }
const SHAPE = { css: '.react-flow__node-shape' }
const FIRST = { ...SHAPE, index: 0 }
const SECOND = { ...SHAPE, index: 1 }
const menuItem = (text) => ({ css: '[role="menuitem"]', text })

export default {
  async prepare(stage) {
    await stage.click({ css: 'nav[aria-label="Sidebar"] button', text: 'Plan something' })
    await stage.click(TITLE, { times: 3 })
    await stage.type('Group presentation')
    await stage.key('Enter')
    await stage.type('Who does what')
    // Long enough for the app to save the title and show it in the sidebar and the tab.
    await stage.hold(1000)
    await stage.placeMouse(900, 640)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click([610, 450])
    await stage.click(menuItem('Shapes'))
    await stage.click(menuItem('Square'))
    await stage.click(FIRST, { times: 2 })
    await stage.type('Research')
    await stage.key('Escape')

    await stage.click([1000, 450])
    await stage.click(menuItem('Shapes'))
    await stage.click(menuItem('Circle'))
    await stage.click(SECOND, { times: 2 })
    await stage.type('Slides')
    await stage.key('Escape')

    await stage.drag(FIRST, SECOND, {
      fromOptions: { at: [1, 0.5] },
      toOptions: { at: [0, 0.5] }
    })
    await stage.drag(SECOND, [1190, 690], { fromOptions: { at: [0.5, 0.78] } })
    await stage.hold(1500)
  }
}
