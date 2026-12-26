// A tour of the app, made from the best moments of the other clips. The times are in seconds.
export default {
  seconds: { shortest: 30, longest: 45 },
  parts: [
    // Opens a new to-do list from the home screen.
    { clip: '01-home', from: 4.3, to: 7.2, still: 0.6 },
    // Adds a note and checks an item off.
    { clip: '02-todo', from: 8.4, to: 13.4 },
    // Formats text and adds a photo.
    { clip: '03-journal', from: 6.9, to: 14 },
    // Highlights a word.
    { clip: '04-lecture', from: 10.6, to: 15.2 },
    // Connects two shapes and moves one.
    { clip: '05-plan-shapes', from: 10.3, to: 15 },
    // Collapses a comment.
    { clip: '06-plan-notes', from: 12.2, to: 15 },
    // Creates a folder and opens it.
    { clip: '07-folders', from: 1.2, to: 5.8 },
    // Switches between tabs.
    { clip: '08-tabs', from: 7.2, to: 12.4 },
    // Turns dark mode on and off.
    { clip: '09-dark-mode', from: 1.1, to: 9.55 }
  ]
}
