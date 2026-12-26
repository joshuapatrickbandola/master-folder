// Adds three items to a to-do list, writes a note beside one and checks one off.
const TITLE = { css: 'textarea[aria-label="Title"]' }
const ITEM = { css: 'textarea[aria-label="Item"]' }
const NOTES = { css: 'textarea[aria-label="Notes"]' }
const CHECK = { css: '[role="checkbox"]' }

// Near the end of a field, so the mouse does not cover what is typed.
const FIELD_END = { at: [0.92, 0.5] }

export default {
  async prepare(stage) {
    await stage.click({ css: 'nav[aria-label="Sidebar"] button', text: 'Write a to do' })
    await stage.click(TITLE, { times: 3 })
    await stage.type('Study plan')
    await stage.key('Enter')
    await stage.type('For the weekend')
    // Long enough for the app to save the title and show it in the sidebar and the tab.
    await stage.hold(1000)
    await stage.placeMouse(1120, 640)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click(ITEM, FIELD_END)
    await stage.type('Review biology flashcards')
    await stage.key('Enter')
    await stage.hold(150)
    await stage.type('Finish economics worksheet')
    await stage.key('Enter')
    await stage.hold(150)
    await stage.type('Email the group slides')
    await stage.hold(250)

    await stage.click({ ...NOTES, index: 1 }, FIELD_END)
    await stage.type('Questions 1 to 10')
    await stage.hold(250)

    await stage.click({ ...CHECK, index: 0 })
    await stage.hold(300)
    // Out of the way, so the finished list can be read.
    await stage.moveTo([1010, 640])
    await stage.hold(1500)
  }
}
