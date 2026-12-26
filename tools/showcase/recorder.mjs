/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Runs one showcase clip in the real app and saves every frame as a 4K picture:
//
//   npx electron tools/showcase/recorder.mjs tools/showcase/clips/02-todo.mjs [--dry]
//
// --dry plays the clip without saving pictures, to check its steps and length quickly.
//
// Taking a picture is slower than 1/60 second, so the app does not run on real time. Its
// clock and timers are replaced, and move ahead by one frame for every picture.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { app, ipcMain } from 'electron'
import { OUTPUT, REPO, resetDemo } from './demo-data.mjs'

const WIDTH = 1600
const HEIGHT = 900
const SCALE = 2.4
const FPS = 60
const FRAME_MS = 1000 / FPS
// The day after the newest demo document, so what a clip changes comes first in the sidebar.
const START = Date.parse('2027-01-16T09:00:00.000Z')
const STUCK_MS = 15000

const MOVE_MS = { shortest: 500, longest: 900, perPixel: 0.5 }
const BEFORE_CLICK_MS = 150
const CLICK_MS = 90
const AFTER_CLICK_MS = 200
const KEY_MS = { shortest: 1000 / 15, longest: 1000 / 12 }

const KEYS = {
  Enter: { code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Tab: { code: 'Tab', windowsVirtualKeyCode: 9 },
  Escape: { code: 'Escape', windowsVirtualKeyCode: 27 },
  Backspace: { code: 'Backspace', windowsVirtualKeyCode: 8 },
  Home: { code: 'Home', windowsVirtualKeyCode: 36 },
  End: { code: 'End', windowsVirtualKeyCode: 35 }
}
const MODIFIERS = { Alt: 1, Control: 2, Shift: 8 }
const BUTTONS = { left: 1, right: 2 }

const clipFile = resolve(process.argv[2] ?? '')
const clipName = basename(clipFile, extname(clipFile))
const isDry = process.argv.includes('--dry')

let clipTime = 0
/** Requests from the page that the app has not answered yet. */
let unanswered = 0

try {
  const { default: clip } = await import(pathToFileURL(clipFile))
  const demo = await resetDemo(clipName)
  useDemo(demo)
  useClipTime()
  countRequests()
  const opened = openWindow()
  await import(pathToFileURL(join(REPO, 'out', 'main', 'index.js')))
  opened.then((page) => record(page, clip, demo)).then(() => app.exit(0), fail)
} catch (error) {
  fail(error)
}

function fail(error) {
  console.error(`${clipName} failed at ${(clipTime / 1000).toFixed(2)} s:`, error)
  app.exit(1)
}

/** The app keeps its files in the home folder, so it is given another one. */
function useDemo({ home, profile }) {
  process.env.USERPROFILE = home
  process.env.HOME = home
  if (relative(home, homedir()) !== '') throw new Error('The demo home folder is not in use')
  app.setPath('userData', profile)
}

/** The dates that the app saves follow the clip too. Its file code uses real timers. */
function useClipTime() {
  const RealDate = Date
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(START + clipTime)
      else super(...args)
    }
    static now() {
      return START + clipTime
    }
  }
}

function countRequests() {
  const handle = ipcMain.handle.bind(ipcMain)
  ipcMain.handle = (channel, answer) =>
    handle(channel, async (...args) => {
      unanswered += 1
      try {
        return await answer(...args)
      } finally {
        unanswered -= 1
      }
    })
}

/** Waits for the app's window, and prepares it before the app loads its page. */
function openWindow() {
  // A window that is out of sight has to keep drawing.
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
  app.commandLine.appendSwitch('disable-renderer-backgrounding')
  // The real scale, not a simulated one: with that, Chromium sometimes puts the mouse in the
  // wrong place while it takes a picture, and the wrong button lights up.
  app.commandLine.appendSwitch('force-device-scale-factor', String(SCALE))
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

  return new Promise((done, failed) => {
    app.once('browser-window-created', (_, window) => {
      window.setPosition(-10000, 0)
      window.setSkipTaskbar(true)
      window.show = () => window.showInactive()
      const load = window.loadFile.bind(window)
      window.loadFile = async (...args) => {
        try {
          // Without any page, nothing answers the recorder yet.
          await window.loadURL('about:blank')
          const page = await connect(window)
          await load(...args)
          done(page)
        } catch (error) {
          failed(error)
        }
      }
    })
  })
}

async function connect({ webContents }) {
  const { debugger: devTools } = webContents
  devTools.attach('1.3')
  const send = (method, params = {}) => inTime(devTools.sendCommand(method, params), method)
  const page = { send, problems: [], nextFile: null }

  webContents.on('console-message', ({ level, message }) => {
    if (level === 'error') page.problems.push(message)
  })
  devTools.on('message', (_, method, { backendNodeId, exceptionDetails }) => {
    if (method === 'Runtime.exceptionThrown') {
      page.problems.push(exceptionDetails.exception?.description ?? exceptionDetails.text)
    }
    if (method !== 'Page.fileChooserOpened') return
    // The system's file picker cannot be shown, so the file is chosen right away.
    if (!page.nextFile) page.problems.push('The app asked for a file, but the clip has none')
    else {
      send('DOM.setFileInputFiles', { files: [page.nextFile], backendNodeId }).catch((error) =>
        page.problems.push(String(error))
      )
    }
  })

  await send('Page.enable')
  await send('DOM.enable')
  await send('Runtime.enable')
  await send('Page.setInterceptFileChooserDialog', { enabled: true })
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    // Keeps the real one.
    deviceScaleFactor: 0,
    mobile: false
  })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${pageClock})(${START})` })

  /** Runs a function in the page and returns its result. */
  page.run = async (code, ...args) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: `(${code})(...${JSON.stringify(args)})`,
      awaitPromise: true,
      returnByValue: true
    })
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    }
    return result.value
  }
  return page
}

function inTime(promise, what) {
  let timer
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} got no answer`)), STUCK_MS)
  })
  return Promise.race([promise, tooLate]).finally(() => clearTimeout(timer))
}

/** Runs in the page, before the app's own code. */
function pageClock(start) {
  const nextFrame = window.requestAnimationFrame.bind(window)
  const RealDate = Date
  let now = 0
  let lastId = 0
  let timers = []
  let frames = []

  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(start + now)
      else super(...args)
    }
    static now() {
      return Math.floor(start + now)
    }
  }
  performance.now = () => now

  const add = (run, delay, every) => {
    lastId += 1
    timers.push({ id: lastId, run, every, at: now + Math.max(0, Number(delay) || 0) })
    return lastId
  }
  const remove = (id) => {
    timers = timers.filter((timer) => timer.id !== id)
  }
  window.setTimeout = (run, delay, ...args) => add(() => run(...args), delay)
  window.setInterval = (run, delay, ...args) =>
    add(() => run(...args), delay, Math.max(1, Number(delay) || 0))
  window.clearTimeout = remove
  window.clearInterval = remove
  window.requestAnimationFrame = (run) => {
    lastId += 1
    frames.push({ id: lastId, run })
    return lastId
  }
  window.cancelAnimationFrame = (id) => {
    frames = frames.filter((frame) => frame.id !== id)
  }

  window.showcaseClock = {
    /** Moves the clock ahead, and runs what is due on the way in the right order. */
    advanceTo(time) {
      for (;;) {
        const due = timers.filter(({ at }) => at <= time).sort((a, b) => a.at - b.at || a.id - b.id)
        if (due.length === 0) break
        const [timer] = due
        now = Math.max(now, timer.at)
        if (timer.every) timer.at = now + timer.every
        else remove(timer.id)
        timer.run()
      }
      now = time
      const current = frames
      frames = []
      for (const { run } of current) run(now)
    },
    /** Waits until the page has drawn what changed, including what follows from its size. */
    async settle() {
      for (let i = 0; i < 2; i += 1) {
        await new Promise((done) => nextFrame(done))
        await new Promise((done) => {
          const { port1, port2 } = new MessageChannel()
          port1.onmessage = done
          port2.postMessage(null)
        })
      }
      await Promise.all(
        [...document.images].map((image) => image.complete || image.decode().catch(() => {}))
      )
    }
  }
}

async function record(page, clip, { dataFolder }) {
  const frameFolder = join(OUTPUT, 'frames', clipName)
  if (!isDry) {
    await rm(frameFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
    await mkdir(frameFolder, { recursive: true })
  }
  const overlay = join(dirname(fileURLToPath(import.meta.url)), 'overlay.js')
  await page.send('Runtime.evaluate', { expression: await readFile(overlay, 'utf8') })

  const inUse = await page.run('async () => (await window.api.appInfo()).dataFolder')
  if (relative(dataFolder, inUse) !== '') throw new Error(`The app is using ${inUse}`)

  const stage = createStage(page, frameFolder)
  await stage.hold(500)
  await clip.prepare?.(stage)
  await stage.start()
  await clip.play(stage)
  await stage.finish()
}

/** What a clip can do. Every step takes as long in the clip as it says. */
function createStage(page, frameFolder) {
  const random = seededRandom(clipName)
  const mouse = { x: 1010, y: 610, button: 'none' }
  const clicks = []
  let isRecording = false
  let frameCount = 0
  let firstTime = 0
  let ticks = 0
  let lastWrite = Promise.resolve()

  async function frame() {
    ticks += 1
    clipTime = ticks * FRAME_MS
    await page.run('(time) => showcaseClock.advanceTo(time)', clipTime)
    await settle()
    if (page.problems.length > 0) throw new Error(page.problems.join('\n'))
    if (!isRecording) return

    await followMouse()
    await page.run('(state) => { showcaseOverlay.frame(state) }', {
      time: clipTime - firstTime,
      x: mouse.x,
      y: mouse.y,
      isPressed: mouse.button !== 'none'
    })
    frameCount += 1
    if (isDry) return
    const { data } = await page.send('Page.captureScreenshot', {
      format: 'png',
      optimizeForSpeed: true
    })
    if (!(await isHoverRight())) throw new Error('The picture shows the mouse in another place')
    await lastWrite
    const name = `${String(frameCount).padStart(5, '0')}.png`
    lastWrite = writeFile(join(frameFolder, name), Buffer.from(data, 'base64'))
    // Reported by the next frame, which waits for it.
    lastWrite.catch(() => {})
  }

  /** When a page changes under a still mouse, what is under it has to light up too. */
  async function followMouse() {
    for (let tries = 0; tries < 10; tries += 1) {
      if (await isHoverRight()) return
      await sendMouse('mouseMoved')
      await settle()
    }
    throw new Error('The page does not follow the mouse')
  }

  /** While a button is down, the page keeps to what was pressed. */
  async function isHoverRight() {
    if (mouse.button !== 'none') return true
    return page.run(
      `(x, y) => {
        const control = (element) => element?.closest('button, a, textarea, input') ?? null
        const hovered = [...document.querySelectorAll(':hover')].at(-1)
        return control(hovered) === control(document.elementFromPoint(x, y))
      }`,
      mouse.x,
      mouse.y
    )
  }

  /** An answer can lead to another request, so this ends only when none are left. */
  async function settle() {
    const giveUp = performance.now() + STUCK_MS
    do {
      while (unanswered > 0) {
        if (performance.now() > giveUp) throw new Error('The app is still busy')
        await new Promise((done) => setTimeout(done, 1))
      }
      await page.run('() => showcaseClock.settle()')
    } while (unanswered > 0)
  }

  async function hold(ms) {
    const count = Math.round(ms / FRAME_MS)
    for (let i = 0; i < count; i += 1) await frame()
  }

  function sendMouse(type, clickCount = 0, button = mouse.button) {
    const buttons = BUTTONS[mouse.button] ?? 0
    const { x, y } = mouse
    return page.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount })
  }

  /** Moves along a slight curve, slowly at both ends. */
  async function moveTo(target, options) {
    const to = await placeOf(target, options)
    const from = { x: mouse.x, y: mouse.y }
    const distance = Math.hypot(to.x - from.x, to.y - from.y)
    if (distance < 1) return
    const { shortest, longest, perPixel } = MOVE_MS
    const ms = Math.min(longest, shortest + distance * perPixel)
    const bend = (random() < 0.5 ? -1 : 1) * (0.05 + random() * 0.05)
    const middleFor = (bend) => ({
      x: (from.x + to.x) / 2 - (to.y - from.y) * bend,
      y: (from.y + to.y) / 2 + (to.x - from.x) * bend
    })
    // Next to an edge, only a curve to the other side stays inside the window.
    const isInside = ({ x, y }) => x > 0 && y > 0 && x < WIDTH && y < HEIGHT
    const middle = isInside(middleFor(bend)) ? middleFor(bend) : middleFor(-bend)
    const count = Math.round(ms / FRAME_MS)
    for (let i = 1; i <= count; i += 1) {
      const t = i / count
      const done = t * t * t * (t * (t * 6 - 15) + 10)
      const along = (axis) =>
        (1 - done) ** 2 * from[axis] + 2 * done * (1 - done) * middle[axis] + done ** 2 * to[axis]
      mouse.x = along('x')
      mouse.y = along('y')
      await sendMouse('mouseMoved')
      await frame()
    }
  }

  async function press(button, clickCount) {
    mouse.button = button
    await sendMouse('mousePressed', clickCount)
    if (isRecording) clicks.push({ frame: frameCount + 1, x: mouse.x, y: mouse.y, button })
  }

  async function release(clickCount) {
    const { button } = mouse
    mouse.button = 'none'
    await sendMouse('mouseReleased', clickCount, button)
  }

  async function click(target, { button = 'left', times = 1, ...options } = {}) {
    await moveTo(target, options)
    await hold(BEFORE_CLICK_MS)
    if (!Array.isArray(target)) await checkHit(target)
    for (let count = 1; count <= times; count += 1) {
      await press(button, count)
      await hold(CLICK_MS)
      await release(count)
      if (count < times) await hold(CLICK_MS)
    }
    await hold(AFTER_CLICK_MS)
  }

  async function drag(from, to, { fromOptions, toOptions } = {}) {
    await moveTo(from, fromOptions)
    await hold(BEFORE_CLICK_MS)
    await press('left', 1)
    await hold(CLICK_MS)
    await moveTo(to, toOptions)
    await hold(BEFORE_CLICK_MS)
    await release(1)
    await hold(AFTER_CLICK_MS)
  }

  async function type(text) {
    let wait = 0
    for (const key of text) {
      await page.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        text: key,
        unmodifiedText: key
      })
      await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key })
      // What a whole number of frames leaves over goes to the next key, to keep the speed.
      wait += KEY_MS.shortest + random() * (KEY_MS.longest - KEY_MS.shortest)
      const count = Math.round(wait / FRAME_MS)
      wait -= count * FRAME_MS
      await hold(count * FRAME_MS)
    }
  }

  /** Presses a key such as "Enter" or "Shift+End". */
  async function key(name) {
    const parts = name.split('+')
    const last = parts.pop()
    if (!KEYS[last]) throw new Error(`"${last}" is not a key that clips can press`)
    const modifiers = parts.reduce((sum, part) => sum + MODIFIERS[part], 0)
    const { text, ...rest } = KEYS[last]
    const event = { key: last, modifiers, ...rest }
    await page.send('Input.dispatchKeyEvent', {
      type: text ? 'keyDown' : 'rawKeyDown',
      text,
      ...event
    })
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
    await hold(KEY_MS.longest)
  }

  /**
   * A target is a place [x, y], or { css, text, index }. The text is what the element says
   * or is called. Without an index there must be exactly one match.
   */
  async function placeOf(target, { at = [0.5, 0.5] } = {}) {
    if (Array.isArray(target)) return { x: target[0], y: target[1] }
    const box = await boxOf(target)
    return { x: box.x + box.width * at[0], y: box.y + box.height * at[1] }
  }

  async function boxOf(target) {
    const boxes = await page.run(findBoxes, target)
    const box = target.index === undefined ? boxes[0] : boxes.at(target.index)
    if (!box || (target.index === undefined && boxes.length > 1)) {
      throw new Error(`${boxes.length} matches for ${JSON.stringify(target)}`)
    }
    if (box.x < 0 || box.y < 0 || box.x + box.width > WIDTH || box.y + box.height > HEIGHT) {
      throw new Error(`${JSON.stringify(target)} is partly outside the window`)
    }
    return box
  }

  /** The mouse has to be on the control itself, not on something that covers it. */
  async function checkHit(target) {
    const isHit = await page.run(
      `(target, x, y) => {
        const hit = document.elementFromPoint(x, y)
        return (${findElements})(target).some((element) => element.contains(hit))
      }`,
      target,
      mouse.x,
      mouse.y
    )
    if (!isHit) throw new Error(`The mouse missed ${JSON.stringify(target)}`)
  }

  return {
    hold,
    moveTo,
    click,
    drag,
    type,
    key,
    boxOf,
    /** The file that the app gets when it asks for one. */
    chooseNext: (path) => {
      page.nextFile = path
    },
    /** Puts the mouse somewhere before the clip starts. */
    async placeMouse(x, y) {
      if (isRecording) throw new Error('The mouse can only jump before the clip starts')
      Object.assign(mouse, { x, y })
      await sendMouse('mouseMoved')
    },
    async start() {
      await sendMouse('mouseMoved')
      await hold(100)
      firstTime = clipTime + FRAME_MS
      isRecording = true
    },
    async finish() {
      await lastWrite
      const messages = await page.run(
        '() => [...document.querySelectorAll("[role=alert]")].map((alert) => alert.textContent)'
      )
      if (messages.length > 0) throw new Error(`The app shows a message: ${messages.join(' ')}`)
      const info = { clip: clipName, fps: FPS, frames: frameCount, clicks }
      if (!isDry) await writeFile(join(frameFolder, 'clip.json'), JSON.stringify(info, null, 2))
      console.log(`${clipName}: ${frameCount} frames, ${(frameCount / FPS).toFixed(2)} s`)
    }
  }
}

/** Runs in the page. */
function findElements({ css, text }) {
  const names = (element) => [element.textContent, element.ariaLabel, element.title]
  return [...document.querySelectorAll(css)].filter(
    (element) =>
      element.checkVisibility() &&
      (text === undefined || names(element).some((name) => name?.trim() === text))
  )
}

const findBoxes = `(target) => (${findElements})(target).map((element) => {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x, y, width, height }
})`

/** The same clip always gets the same small variations. */
function seededRandom(name) {
  let state = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7)
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}
