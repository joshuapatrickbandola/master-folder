// Types short class notes with a bullet list, and highlights a word.
const TITLE = { css: 'textarea[aria-label="Title"]' }
const FIRST_LINE = { css: '.ProseMirror > p', index: 0 }
const BULLET = { css: '.ProseMirror li > p' }

// The middle of the word "chloroplasts", as a part of the width of the first bullet.
const KEY_WORD = { at: [0.219, 0.5] }

export default {
  async prepare(stage) {
    await stage.click({ css: 'nav[aria-label="Sidebar"] button', text: 'Type a lecture note' })
    await stage.click(TITLE, { times: 3 })
    await stage.type('Photosynthesis')
    await stage.key('Enter')
    await stage.type('Biology, week 3')
    // Long enough for the app to save the title and show it in the sidebar and the tab.
    await stage.hold(1000)
    await stage.placeMouse(1180, 620)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click(FIRST_LINE, { at: [0.8, 0.5] })
    await stage.type('Plants turn sunlight into sugar.')
    await stage.key('Enter')
    await stage.hold(150)
    // The app turns the dash into a bullet list.
    await stage.type('- Happens in the chloroplasts')
    await stage.key('Enter')
    await stage.type('Needs light, water and CO2')
    await stage.key('Enter')
    await stage.type('Releases oxygen')
    await stage.hold(250)

    await stage.click({ ...BULLET, index: 0 }, { ...KEY_WORD, times: 2 })
    await stage.click({ css: '[role="toolbar"] button', text: 'Highlight' })
    await stage.click({ css: '[role="menuitemradio"]', text: 'Yellow' })
    // Ends the selection, so the highlight itself can be seen.
    await stage.click(FIRST_LINE, { at: [0.8, 0.5] })
    await stage.hold(1500)
  }
}
