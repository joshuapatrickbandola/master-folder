/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* Titles that type themselves */

const TYPING_DELAY = 55 // milliseconds per character

function setUpTypewriter(title) {
  const text = title.textContent.trim()
  title.setAttribute('aria-label', text)

  // The design has a space between the title and the caret, outside any highlight.
  title.append('\u00a0')

  // Every piece of text becomes a typed part and a hidden part. The hidden part keeps its
  // space, so the page does not move while the title is typed.
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (walker.nextNode()) nodes.push(walker.currentNode)

  const pieces = nodes.map((node) => {
    const typed = document.createElement('span')
    const untyped = document.createElement('span')
    typed.className = 'typed'
    untyped.className = 'untyped'
    const piece = { text: node.data, typed, untyped }
    node.replaceWith(typed, untyped)
    return piece
  })

  const caret = document.createElement('span')
  caret.className = 'caret'
  caret.textContent = '|'

  const length = pieces.reduce((sum, piece) => sum + piece.text.length, 0)
  let timer = null

  function show(count) {
    let left = count
    let current = pieces[0]
    for (const piece of pieces) {
      const shown = Math.min(left, piece.text.length)
      piece.typed.textContent = piece.text.slice(0, shown)
      piece.untyped.textContent = piece.text.slice(shown)
      if (shown > 0) current = piece
      left -= shown
    }
    current.typed.after(caret)
    title.classList.toggle('is-typed', count === length)
  }

  function reset() {
    clearInterval(timer)
    timer = null
    show(0)
  }

  function play() {
    if (timer !== null) return
    let count = 0
    timer = setInterval(() => {
      count += 1
      show(count)
      // The timer id is kept after the end, so the title types once per visit.
      if (count === length) clearInterval(timer)
    }, TYPING_DELAY)
  }

  if (reducedMotion) {
    show(length)
    return
  }

  reset()

  new IntersectionObserver(([entry]) => entry.isIntersecting && play(), {
    threshold: 0.6
  }).observe(title)

  new IntersectionObserver(([entry]) => !entry.isIntersecting && reset()).observe(
    title.closest('section')
  )
}

document.querySelectorAll('[data-typewriter]').forEach(setUpTypewriter)

/* Demo videos */

const player = document.querySelector('.player')
const videos = [...player.querySelectorAll('video')]
const folders = [...document.querySelectorAll('.folder')]
let activeVideo = videos[0]
let playerVisible = false

function playActive() {
  // The browser rejects play() when the video is paused again before it starts.
  if (playerVisible && !reducedMotion) activeVideo.play().catch(() => {})
}

function showVideo(video) {
  activeVideo.pause()
  activeVideo.classList.remove('is-active')
  activeVideo = video
  video.classList.add('is-active')
  if (video.readyState > 0) video.currentTime = 0
  playActive()
}

function clipsOf(demo) {
  return videos.filter((video) => video.dataset.demo === demo)
}

for (const video of videos) {
  const clips = clipsOf(video.dataset.demo)
  video.controls = reducedMotion
  video.loop = clips.length === 1
  video.addEventListener('ended', () => {
    showVideo(clips[(clips.indexOf(video) + 1) % clips.length])
  })
}

for (const folder of folders) {
  folder.addEventListener('click', () => {
    for (const other of folders) other.setAttribute('aria-pressed', String(other === folder))
    const clips = clipsOf(folder.dataset.demo)
    // Load the whole set now, so there is no gap between one clip and the next.
    for (const clip of clips) clip.preload = 'auto'
    showVideo(clips[0])
  })
}

new IntersectionObserver(
  ([entry]) => {
    playerVisible = entry.isIntersecting
    if (playerVisible) playActive()
    else activeVideo.pause()
  },
  { threshold: 0.25 }
).observe(player)
