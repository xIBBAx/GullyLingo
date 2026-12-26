// Exercise the real collection code with an isolated temporary directory.
// All HTTP calls are replaced in the child before the script is imported.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const entry = new URL('../server/run-field-study.mjs', import.meta.url).href
const audio = new URL('../public/practice/study/hi-p100-t65.wav', import.meta.url).href

function run(t, mode) {
  const cwd = mkdtempSync(join(tmpdir(), 'gullylingo-study-test-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, 'src'))
  const existing = join(cwd, 'src/field-study.json')
  writeFileSync(existing, 'unchanged')
  const child = `
    import { readFileSync } from 'node:fs'
    const wav = readFileSync(new URL(${JSON.stringify(audio)})).toString('base64')
    globalThis.fetch = async address => {
      const path = new URL(address).pathname
      const responses = {
        '/text-to-speech': { audios: [wav] },
        '/speech-to-text': { transcript: 'test' },
        '/v2/dictate': { text: 'test' },
        '/text-lid': { language_code: 'hi', script_code: 'Deva' },
        '/v2/systemone': process.env.STUDY_CASE === 'missing' ? {} :
          { answers: { intent: { choice: 'test', confidence: 0.55 }, understood: { noul: 0.65 } } },
        '/translate': { translated_text: 'test translation' }
      }
      if (!(path in responses)) throw Error('Unexpected service')
      return Response.json(responses[path])
    }
    await import(${JSON.stringify(entry)})
  `
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(?:PATH|PATHEXT|TEMP|TMP|TMPDIR|SYSTEMROOT|WINDIR)$/i.test(key)))
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', child], {
    cwd, encoding: 'utf8', timeout: 30000,
    env: { ...env, STUDY_CASE: mode, SARVAM_ENV_FILE: 'empty.env', SARVAM_API_KEY: 'test-token-only',
      SARVAM_TTS_MODEL: 'test-model-only', SARVAM_TTS_SPEAKER: 'test-speaker-only' }
  })
  assert.ifError(result.error)
  assert.equal(readFileSync(existing, 'utf8'), 'unchanged')
  const base = join(cwd, '.private/study-runs')
  const folder = join(base, readdirSync(base)[0])
  return { result, folder }
}

test('new collection writes separate observations without copying previously found issues', t => {
  const { result, folder } = run(t, 'complete')
  assert.equal(result.status, 0, result.stderr)
  const text = readFileSync(join(folder, 'field-study.json'), 'utf8')
  assert.doesNotMatch(text, /test-(token|speaker|model)-only/)
  const report = JSON.parse(text)
  assert.equal(report.summary.totalClipsEvaluated, 44)
  assert.equal(report.apiCallCounts.tts, 44)
  assert.deepEqual(report.observations.dictateOdiaStatus, { 'od-IN': 200, 'or-IN': 200 })
  assert.equal(report.reproducibleIssues, undefined)
  assert.equal(report.observations.translationReview.length, 10)
  assert.equal(readdirSync(join(folder, 'audio')).filter(s => s.endsWith('.wav')).length, 44)
})

test('a missing model output stops a new run instead of counting it as a zero score', t => {
  const { result, folder } = run(t, 'missing')
  assert.equal(result.status, 1)
  assert.equal(readdirSync(folder).includes('field-study.json'), false)
})
