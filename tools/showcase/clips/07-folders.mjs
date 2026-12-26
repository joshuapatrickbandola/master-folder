/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Creates a folder with a right-click, opens it, adds a to-do list and pins that.
const EMPTY_SPACE = [1000, 620]
const FOLDER = 'Chemistry'
const menuItem = (text) => ({ css: '[role="menuitem"]', text })
const item = (title) => ({ css: 'button[aria-pressed]', text: title })
const sidebar = (text) => ({ css: 'nav[aria-label="Sidebar"] button', text })

export default {
  async prepare(stage) {
    await stage.click(sidebar('To do'))
    await stage.placeMouse(1200, 480)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click(EMPTY_SPACE, { button: 'right' })
    await stage.click(menuItem('New folder'))
    await stage.type(FOLDER)
    await stage.key('Enter')
    await stage.hold(200)

    await stage.click(item(FOLDER), { times: 2 })
    await stage.click(EMPTY_SPACE, { button: 'right' })
    await stage.click(menuItem('New task'))
    await stage.click({ css: 'textarea[aria-label="Title"]' }, { times: 3 })
    await stage.type('Lab safety quiz')
    await stage.hold(600)

    // Back in the folder, where documents can be pinned.
    await stage.click(sidebar('To do'))
    await stage.click(item(FOLDER), { times: 2 })
    await stage.click(item('Lab safety quiz'), { button: 'right' })
    await stage.click(menuItem('Pin to sidebar'))
    // The first one is in the list of pinned items. The mouse stops after its name.
    const pinned = { ...sidebar('To do / Chemistry / Lab safety quiz'), index: 0 }
    await stage.moveTo(pinned, { at: [0.96, 0.5] })
    await stage.hold(1500)
  }
}
