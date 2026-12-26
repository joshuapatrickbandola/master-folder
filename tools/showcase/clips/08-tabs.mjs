/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Opens four documents from the sidebar and switches between their tabs.
const sidebar = (text) => ({ css: 'nav[aria-label="Sidebar"] button', text })
const tab = (text) => ({ css: 'nav[aria-label="Open documents"] button', text })

export default {
  async prepare(stage) {
    await stage.placeMouse(540, 700)
  },

  async play(stage) {
    await stage.hold(1000)
    for (const name of [
      'Biology / Lab report',
      'January / Rainy Sunday',
      'Economics / Supply and demand',
      'Science fair / Fair project'
    ]) {
      await stage.click(sidebar(name))
      await stage.hold(450)
    }
    for (const name of [
      'Lectures / Economics / Supply and demand',
      'To do / Biology / Lab report',
      'Plans / Science fair / Fair project'
    ]) {
      await stage.click(tab(name))
      await stage.hold(800)
    }
    await stage.hold(900)
  }
}
