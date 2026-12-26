/* eslint-disable @typescript-eslint/explicit-function-return-type -- plain JavaScript has no types */
// Makes the showcase clips: records their frames, turns them into videos and checks those.
//
//   node tools/showcase/render.mjs                all clips
//   node tools/showcase/render.mjs 02-todo        only this one
//   node tools/showcase/render.mjs 02-todo --encode-only      with the frames of last time
//
// The app has to be built first, with "npm run build". The videos are in showcase-output/.
// Pictures to look at are in showcase-output/checks/: the start, middle, end and clicks.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { OUTPUT, REPO } from './demo-data.mjs'

const WIDTH = 3840
const HEIGHT = 2160
const CRF = 12
const SECONDS = { shortest: 8, longest: 20 }
const CLIPS = join(dirname(fileURLToPath(import.meta.url)), 'clips')

// For the checks, every frame is made this small and grey.
const SMALL = { width: 320, height: 180 }

const options = process.argv.slice(2)
const encodeOnly = options.includes('--encode-only')
const wanted = options.filter((option) => !option.startsWith('--'))
const all = (await readdir(CLIPS)).map((file) => basename(file, '.mjs')).sort()
const unknown = wanted.filter((name) => !all.includes(name))

if (unknown.length > 0) stop(`There is no clip "${unknown[0]}". The clips are: ${all.join(', ')}`)
if (!existsSync(join(REPO, 'out', 'main', 'index.js'))) stop('Run "npm run build" first.')
const ffmpeg = await findTool('ffmpeg')
const ffprobe = await findTool('ffprobe')

let failures = 0
for (const name of wanted.length > 0 ? wanted : all) {
  try {
    await render(name)
  } catch (error) {
    failures += 1
    console.error(`${name}: FAILED. ${error.message}`)
  }
}
process.exitCode = failures > 0 ? 1 : 0

function stop(message) {
  console.error(message)
  process.exit(1)
}

async function render(name) {
  if (!encodeOnly) {
    const electron = createRequire(import.meta.url)('electron')
    const recorder = join(REPO, 'tools', 'showcase', 'recorder.mjs')
    await run(electron, [recorder, join(CLIPS, `${name}.mjs`)])
  }
  const frames = join(OUTPUT, 'frames', name)
  const { fps, frames: count, clicks } = JSON.parse(await readFile(join(frames, 'clip.json')))

  const video = join(OUTPUT, `${name}.mp4`)
  const unfinished = join(OUTPUT, `${name}.unfinished.mp4`)
  await encode(join(frames, '%05d.png'), fps, unfinished)
  const seconds = await checkFormat(unfinished, fps, count)
  await checkPictures(unfinished, count)
  await savePictures(name, unfinished, count, clicks)
  await rm(video, { force: true })
  await rename(unfinished, video)
  console.log(`${name}: ${seconds.toFixed(2)} s, ${WIDTH} x ${HEIGHT}, ${fps} fps, ${video}`)
}

function encode(pictures, fps, video) {
  return run(ffmpeg, [
    ...['-v', 'error', '-y', '-framerate', String(fps), '-i', pictures],
    '-vf',
    [
      'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int',
      'format=yuv420p',
      'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv'
    ].join(),
    ...['-c:v', 'libx264', '-preset', 'slow', '-crf', String(CRF), '-an'],
    ...['-movflags', '+faststart', video]
  ])
}

/** Returns the length in seconds. */
async function checkFormat(video, fps, count) {
  const output = await run(ffprobe, [
    ...['-v', 'error', '-count_packets', '-show_streams', '-of', 'json', video]
  ])
  const { streams } = JSON.parse(output)
  const [stream] = streams
  const expected = {
    codec_name: 'h264',
    width: WIDTH,
    height: HEIGHT,
    pix_fmt: 'yuv420p',
    r_frame_rate: `${fps}/1`,
    avg_frame_rate: `${fps}/1`,
    nb_read_packets: String(count),
    color_space: 'bt709',
    color_primaries: 'bt709',
    color_transfer: 'bt709'
  }
  if (streams.length !== 1) throw new Error('The video should hold only pictures')
  for (const [key, value] of Object.entries(expected)) {
    if (stream[key] !== value) throw new Error(`${key} is ${stream[key]} instead of ${value}`)
  }
  const seconds = count / fps
  if (seconds < SECONDS.shortest || seconds > SECONDS.longest) {
    throw new Error(`It is ${seconds.toFixed(2)} s long`)
  }
  return seconds
}

/** Looks for blank frames, and for frames that differ from both the one before and after. */
async function checkPictures(video, count) {
  const { width, height } = SMALL
  const pixels = await run(
    ffmpeg,
    [
      ...['-v', 'error', '-i', video, '-vf', `scale=${width}:${height}:flags=area,format=gray`],
      ...['-f', 'rawvideo', '-']
    ],
    { asBytes: true }
  )
  const size = width * height
  if (pixels.length !== size * count) throw new Error('Some frames could not be read')
  const frame = (index) => pixels.subarray(index * size, (index + 1) * size)
  for (let i = 0; i < count; i += 1) {
    const current = frame(i)
    if (current.every((value) => Math.abs(value - current[0]) < 8)) {
      throw new Error(`Frame ${i + 1} is blank`)
    }
    if (i === 0 || i === count - 1) continue
    const jump = changed(frame(i - 1), current)
    if (jump > 0.02 && changed(frame(i - 1), frame(i + 1)) < jump / 4) {
      throw new Error(`Frame ${i + 1} flickers`)
    }
  }
}

/** The part of the picture that is clearly different, from 0 to 1. */
function changed(one, other) {
  let count = 0
  for (let i = 0; i < one.length; i += 1) if (Math.abs(one[i] - other[i]) > 16) count += 1
  return count / one.length
}

/** Taken from the finished video, to see what viewers see. */
async function savePictures(name, video, count, clicks) {
  const folder = join(OUTPUT, 'checks', name)
  await rm(folder, { recursive: true, force: true })
  await mkdir(folder, { recursive: true })
  // A little after each click, when its effect shows.
  const afterClicks = clicks.map(({ frame }) => Math.min(count, frame + 8))
  const numbers = [...new Set([1, Math.ceil(count / 2), count, ...afterClicks])]
  await run(ffmpeg, [
    ...['-v', 'error', '-i', video],
    ...['-vf', `select='${numbers.map((number) => `eq(n,${number - 1})`).join('+')}'`],
    ...['-fps_mode', 'passthrough', join(folder, '%02d.png')]
  ])
}

/** Finds FFmpeg also in a terminal that was opened before it was installed. */
async function findTool(name) {
  const isOnPath = await run(name, ['-version']).then(
    () => true,
    () => false
  )
  if (isOnPath) return name
  const packages = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WinGet', 'Packages')
  const folders = await readdir(packages).catch(() => [])
  for (const folder of folders.filter((entry) => entry.startsWith('Gyan.FFmpeg'))) {
    for (const version of await readdir(join(packages, folder))) {
      const file = join(packages, folder, version, 'bin', `${name}.exe`)
      if (existsSync(file)) return file
    }
  }
  return stop(`${name} was not found. Install it with "winget install Gyan.FFmpeg".`)
}

/** Runs a program and returns what it prints. */
function run(program, args, { asBytes = false } = {}) {
  return new Promise((done, failed) => {
    const env = { ...process.env }
    // Set in some editors' terminals, where it keeps Electron from opening windows.
    delete env.ELECTRON_RUN_AS_NODE
    const child = spawn(program, args, { env, windowsHide: true })
    const output = []
    const errors = []
    child.stdout.on('data', (data) => output.push(data))
    child.stderr.on('data', (data) => errors.push(data))
    child.on('error', failed)
    child.on('close', (code) => {
      const bytes = Buffer.concat(output)
      if (code === 0) done(asBytes ? bytes : bytes.toString('utf8'))
      else failed(new Error(Buffer.concat(errors).toString('utf8').trim() || `Stopped: ${code}`))
    })
  })
}
