/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Adds a notepad, a text and a comment to a plan, then collapses the comment.
const TITLE = { css: 'textarea[aria-label="Title"]' }
const menuItem = (text) => ({ css: '[role="menuitem"]', text })

export default {
  async prepare(stage) {
    await stage.click({ css: 'nav[aria-label="Sidebar"] button', text: 'Plan something' })
    await stage.click(TITLE, { times: 3 })
    await stage.type('Fair booth')
    await stage.key('Enter')
    await stage.type('What to bring')
    // Long enough for the app to save the title and show it in the sidebar and the tab.
    await stage.hold(1000)
    await stage.placeMouse(960, 660)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click([610, 470])
    await stage.click(menuItem('Notepad'))
    await stage.type('Two lamps')
    await stage.key('Enter')
    await stage.type('Extra seeds')
    await stage.key('Escape')

    await stage.click([850, 500])
    await stage.click(menuItem('Text'))
    await stage.type('Set up by 8:30')
    await stage.key('Escape')

    await stage.click([850, 580])
    await stage.click(menuItem('Comment'))
    await stage.type('Ask about a power outlet')
    await stage.key('Escape')
    await stage.hold(300)

    await stage.click({ css: '.react-flow__node-comment' })
    await stage.hold(400)
    await stage.moveTo([1080, 690])
    await stage.hold(1500)
  }
}
