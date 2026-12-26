/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Types a journal entry, makes a part of it bold and italic, and adds a photo with /img.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { OUTPUT } from '../demo-data.mjs'

const TITLE = { css: 'textarea[aria-label="Title"]' }
const TEXT = { css: '.ProseMirror > p' }
const TOOLBAR = '[role="toolbar"] button'

const ENTRY = 'Finished the lab report early, so I walked home by the lake.'
// Where "walked home by the lake" starts and ends, as a part of the width of the page.
const PHRASE = { from: 0.3235, to: 0.5672 }

export default {
  async prepare(stage) {
    const photo = join(OUTPUT, 'demo', 'lake.png')
    await mkdir(join(OUTPUT, 'demo'), { recursive: true })
    await writeFile(photo, drawLake(1712, 720))
    stage.chooseNext(photo)

    await stage.click({ css: 'nav[aria-label="Sidebar"] button', text: 'Journal your day' })
    await stage.click(TITLE, { times: 3 })
    await stage.type('Lake walk')
    await stage.key('Enter')
    await stage.type('Saturday')
    // Long enough for the app to save the title and show it in the sidebar and the tab.
    await stage.hold(1000)
    await stage.placeMouse(1180, 620)
  },

  async play(stage) {
    await stage.hold(1000)
    await stage.click(TEXT, { at: [0.75, 0.5] })
    await stage.type(ENTRY)
    await stage.hold(250)

    await stage.drag(TEXT, TEXT, {
      fromOptions: { at: [PHRASE.from, 0.5] },
      toOptions: { at: [PHRASE.to, 0.5] }
    })
    await stage.click({ css: TOOLBAR, text: 'Bold' })
    await stage.click({ css: TOOLBAR, text: 'Italic' })
    await stage.hold(300)

    await stage.click(TEXT, { at: [0.75, 0.5] })
    await stage.key('Enter')
    await stage.hold(200)
    await stage.type('/img')
    await stage.hold(2000)
  }
}

/** Draws a sunset over a lake, so that no real photo is needed. Returns a PNG file. */
function drawLake(width, height) {
  const shore = height * 0.62
  const sun = { x: width * 0.3, y: height * 0.42, radius: height * 0.075 }
  const sky = [
    [0, [58, 78, 132]],
    [0.45, [176, 124, 158]],
    [0.75, [244, 162, 122]],
    [1, [255, 208, 142]]
  ]
  const ridges = [
    { color: [142, 104, 138], top: 0.44, waves: [0.05, 2.1, 0.4, 0.018, 6.3, 1.9] },
    { color: [92, 74, 112], top: 0.52, waves: [0.045, 3.2, 2.6, 0.012, 9.1, 0.7] },
    { color: [48, 46, 76], top: 0.585, waves: [0.025, 4.4, 5.1, 0.006, 17, 3.3] }
  ]

  /** What is above the water line at a place, without the water. */
  function landscape(x, y) {
    let color = blend(sky, y / shore)
    const away = Math.hypot(x - sun.x, y - sun.y)
    color = mix(color, [255, 226, 168], 0.55 * Math.exp(-away / (height * 0.2)))
    color = mix(color, [255, 244, 214], cover(sun.radius - away))
    for (const { color: ridge, top, waves } of ridges) {
      const [size, speed, shift, size2, speed2, shift2] = waves
      const along = (x / width) * Math.PI
      const edge =
        top + size * Math.sin(along * speed + shift) + size2 * Math.sin(along * speed2 + shift2)
      color = mix(color, ridge, cover(y - Math.min(edge * height, shore)))
    }
    return color
  }

  function pixel(x, y) {
    if (y < shore) return landscape(x, y)
    // The water shows the landscape upside down, moved sideways by small waves.
    const depth = (y - shore) / (height - shore)
    const ripple = Math.sin((y - shore) ** 0.8 * 1.1 + Math.sin(x / 90) * 1.5)
    const mirrored = Math.max(0, shore - (y - shore) * 1.5 + ripple * 5 * depth)
    const color = landscape(x + ripple * 22 * depth, mirrored)
    return mix(color, [38, 48, 84], 0.18 + 0.4 * depth + 0.05 * ripple)
  }

  const rows = Buffer.alloc((width * 3 + 1) * height)
  let place = 0
  for (let y = 0; y < height; y += 1) {
    place += 1
    for (let x = 0; x < width; x += 1) {
      for (const part of pixel(x + 0.5, y + 0.5)) rows[place++] = Math.round(part)
    }
  }
  return png(width, height, rows)
}

/** How much of a pixel is covered by something whose edge is this far away. */
function cover(distance) {
  return Math.min(1, Math.max(0, distance + 0.5))
}

function mix(one, other, amount) {
  return one.map((part, index) => part + (other[index] - part) * amount)
}

function blend(stops, position) {
  const next = Math.max(
    1,
    stops.findIndex(([at]) => at >= position)
  )
  const [[from, one], [to, other]] = [stops[next - 1], stops[next]]
  return mix(one, other, Math.min(1, Math.max(0, (position - from) / (to - from))))
}

function png(width, height, rows) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  // 8 bits for each of red, green and blue.
  header.set([8, 2, 0, 0, 0], 8)
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const check = Buffer.alloc(4)
  check.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, check])
}
