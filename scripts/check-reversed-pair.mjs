// A two-file control for the Pocket mixer. No service, browser, or app required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const { values: opts } = parseArgs({ options: {
  site: { type: 'string', default: 'dist-site' }, expect: { type: 'string' },
  save: { type: 'string' }, render: { type: 'string' }, mixer: { type: 'string' }
} })
const rate = 22050, block = 221, threshold = -40
// 7,717.5 frames rounds upward. Multiplying by 0.35 first can lose a frame.
const target = Math.floor((350 * rate + 500) / 1000)
assert.equal(target, 7718)
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const ms = frames => Number((1000 * frames / rate).toFixed(3))
const wavInfo = wav => ({ bytes: wav.length, frames: (wav.length - 44) / 2,
  durationMs: ms((wav.length - 44) / 2), sha256: hash(wav) })
const sources = {
  pa: ['Punjabi', 'ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ।', '4fd825f13750bcf095919cd01024ac63840bdb4a348c394269a02dcd4beddec4'],
  od: ['Odia', 'ଗୋଟେ ଛୋଟ ଚା ଦିଅନ୍ତୁ।', '2fb3ff5fef61e5020d09861443269d51378111c5229c7e42b82c183e2bedb229']
}
const report = { rateHz: rate, blockFrames: block, rmsDbFS: threshold,
  requestedMs: 350, targetFrames: target, sources: {}, directions: {} }
const clips = {}, renders = new Map()

// Fixed, non-overlapping RMS blocks restart at frame zero in each original clip.
// End is exclusive. Quiet moments between the endpoints stay inside the span.
function span(wav, db) {
  const n = (wav.length - 44) / 2
  const cutoff = 32768 ** 2 * 10 ** (db / 10)
  let first, end
  for (let i = 0; i < n; i += block) {
    let energy = 0
    const j = Math.min(i + block, n)
    for (let at = i; at < j; at++) energy += wav.readInt16LE(44 + 2 * at) ** 2
    if (energy >= (j - i) * cutoff) {
      first ??= i
      end = j
    }
  }
  assert.ok(end > first, 'No active span')
  return { first, end, tail: n - end }
}

for (const [code, [language, text, expected]] of Object.entries(sources)) {
  const file = 'voices/' + code + '-0-model-clear.wav'
  const wav = await readFile(join(opts.site, file))
  const info = wavInfo(wav)
  assert.equal(info.sha256, expected, 'Different recording at ' + file)
  assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ')
  assert.deepEqual([20,22,34].map(at => wav.readUInt16LE(at)), [1,1,16])
  assert.equal(wav.readUInt32LE(24), rate)
  assert.equal(wav.readUInt32LE(40), wav.length - 44)
  clips[code] = wav
  const { first, end } = span(wav, threshold)
  report.sources[code] = { language, text, file, ...info, activeStartFrame: first, activeEndFrame: end }
}

// For this specific fixture, only the first file's tail ever needs cutting.
// Require exact zeros here, which is stricter than the app's general peak guard.
function render(name, a, b, end, first, edit) {
  const left = a.subarray(44, a.length + Math.min(0, edit) * 2)
  const right = b.subarray(44)
  const zeroes = Buffer.alloc(Math.max(0, edit) * 2)
  const wav = Buffer.concat([a.subarray(0,44), left, zeroes, right])
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.writeUInt32LE(wav.length - 44, 40)
  const second = (left.length + zeroes.length) / 2 + first
  renders.set(name, wav)
  return { file: name, ...wavInfo(wav), firstEndFrame: end, firstEndMs: ms(end),
    secondStartFrame: second, secondStartMs: ms(second), gapFrames: second-end, gapMs: ms(second-end) }
}

for (const [from, to] of [['pa','od'], ['od','pa']]) {
  const a = clips[from], b = clips[to], id = from + '-' + to
  const { end, tail } = span(a, threshold)
  const { first } = span(b, threshold)
  const edit = target - tail - first
  const cut = Math.max(0,-edit), added = Math.max(0,edit)
  if (cut) {
    assert.ok(tail >= rate / 4 && tail - cut >= 0.12 * rate)
    assert.ok(a.subarray(a.length - 2*cut).every(byte => byte === 0))
  }
  const raw = render(id + '-raw.wav', a, b, end, first, 0)
  const aligned = render(id + '-350.wav', a, b, end, first, edit)
  assert.equal(aligned.gapFrames, target)
  assert.equal(raw.gapFrames, from === 'pa' ? 26632 : 3317)
  // Recover the exact original PCM by undoing the one zero-only edit.
  const pcm = renders.get(aligned.file).subarray(44)
  const split = (a.length - 44) - 2*cut
  assert.ok(pcm.subarray(split,split+2*added).every(byte => byte === 0))
  const restored = Buffer.concat([pcm.subarray(0,split), Buffer.alloc(2*cut), pcm.subarray(split+2*added)])
  assert.ok(restored.equals(renders.get(raw.file).subarray(44)))
  const sensitivity = [-44, -40, -36].map(rmsDbFS => {
    const gap = span(a,rmsDbFS).tail + span(b,rmsDbFS).first
    assert.equal(gap > target, raw.gapFrames > target)
    return { rmsDbFS, rawGapFrames: gap, rawGapMs: ms(gap),
      fixedEditGapFrames: gap + edit, fixedEditGapMs: ms(gap + edit) }
  })
  report.directions[id] = { raw, aligned, removedZeroFrames: cut, insertedZeroFrames: added, sensitivity }
}

// Optional cross-check only after the independent measurements are complete.
if (opts.mixer) {
  const { practiceExchange } = await import(pathToFileURL(resolve(opts.mixer)).href)
  const { reverseVoices } = await import('../src/reverse-voices.js')
  const pa = Uint8Array.from(clips.pa).buffer
  const od = Uint8Array.from(clips.od).buffer
  const playable = await reverseVoices(pa, od)
  await assert.rejects(() => reverseVoices(od, pa))
  const changed = pa.slice(0)
  new Uint8Array(changed)[60] ^= 1
  await assert.rejects(() => reverseVoices(changed, od))
  for (const [id,{ raw, aligned }] of Object.entries(report.directions)) {
    assert.ok(Buffer.from(playable[id].raw).equals(renders.get(raw.file)), 'Original mismatch ' + id)
    assert.ok(Buffer.from(playable[id].aligned).equals(renders.get(aligned.file)), 'Practice mismatch ' + id)
    const [a,b] = id.split('-').map(code => Uint8Array.from(clips[code]).buffer)
    const mix = practiceExchange(a,b,350)
    assert.ok(Buffer.from(mix.audio).equals(renders.get(aligned.file)), 'PCM/header mismatch ' + id)
    assert.equal(Math.round(mix.questionEnd*rate), aligned.firstEndFrame)
    assert.equal(Math.round(mix.replyAt*rate), aligned.secondStartFrame)
  }
}
if (opts.expect) assert.deepEqual(report, JSON.parse(await readFile(opts.expect,'utf8')))
const json = JSON.stringify(report,null,2) + '\n'
if (opts.render) {
  await mkdir(opts.render)
  for (const [name,bytes] of renders) await writeFile(join(opts.render,name),bytes,{ flag: 'wx' })
}
if (opts.save) await writeFile(opts.save,json,{ flag: 'wx' })
if (!opts.save && !opts.expect) process.stdout.write(json)
else console.log('Verified both directions at 7,718 frames.' +
  (opts.mixer ? ' Both WAVs and cue times match the selected mixer.' : ''))
