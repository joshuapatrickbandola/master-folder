/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Switches to dark mode, opens another document there, and switches back.
const sidebar = (text) => ({ css: 'nav[aria-label="Sidebar"] button', text })

export default {
  async prepare(stage) {
    await stage.click(sidebar('Biology / Cell structure'))
    await stage.click(sidebar('Science fair / Fair project'))
    await stage.placeMouse(620, 680)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click(sidebar('Dark mode'))
    await stage.hold(1300)
    await stage.click(sidebar('Biology / Lab report'))
    await stage.hold(1300)
    await stage.click(sidebar('Light mode'))
    await stage.hold(300)
    await stage.moveTo([520, 700])
    await stage.hold(1500)
  }
}
