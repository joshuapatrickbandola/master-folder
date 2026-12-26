// Passes the mouse over the four cards of the home screen, then opens "Write a to do".
const CARD = { css: 'h1 + div > button' }
const TODO = { ...CARD, index: 0 }
const JOURNAL = { ...CARD, index: 1 }
const LECTURE = { ...CARD, index: 2 }
const PLAN = { ...CARD, index: 3 }

// Below the text of a card, so the mouse does not cover it.
const BELOW_TEXT = { at: [0.62, 0.86] }

export default {
  async prepare(stage) {
    await stage.placeMouse(1330, 200)
  },

  async play(stage) {
    await stage.hold(1000)
    // Around the cards, ending at the one that is opened.
    for (const card of [JOURNAL, PLAN, LECTURE, TODO]) {
      await stage.moveTo(card, BELOW_TEXT)
      await stage.hold(600)
    }
    await stage.click(TODO, BELOW_TEXT)
    await stage.hold(1800)
  }
}
