import assert from 'node:assert/strict'
import test from 'node:test'
import { BLOCK, blockGate, createCue, referenceActivity } from '../scripts/turn-study/cue.mjs'
import { lessonFiles } from '../scripts/lesson-files.mjs'
import timing from '../docs/lesson-timing.json' with { type: 'json' }
import study from '../docs/turn-study.json' with { type: 'json' }
import pocket from '../src/turn-cutoff.json' with { type: 'json' }

test('the cue waits through an early pause and resets on resumed activity', () => {
  const gate = blockGate({ reference: 4, percent: 70, wait: 2 })
  // Three cumulative active windows required. Leading silence never starts a cue.
  const flags = [false, false, true, true, false, false, true, false, true, false, false]
  for (const active of flags.slice(0, -1)) assert.equal(gate(active), null)
  assert.equal(gate(false), 11 * BLOCK)
  assert.equal(gate(true), 11 * BLOCK) // The first cue cannot be taken back.
  assert.throws(() => referenceActivity([]))
  assert.throws(() => createCue({ wait: 2, percent: 70 }))
  assert.throws(() => createCue({ wait: 0 }))
  assert.throws(() => createCue({ wait: 2 })([32768]))
})

const rows = Object.values(study.rows)
const joined = rows.filter(row => row.reply !== null)
const others = rows.filter(row => row.reply === null)
const scripts = { hi: 'Devanagari', mr: 'Devanagari', kn: 'Kannada', ta: 'Tamil', te: 'Telugu',
  ml: 'Malayalam', bn: 'Bengali', gu: 'Gujarati', pa: 'Gurmukhi', od: 'Odia' }

test('every held-out script and scene has the expected reference, deadline and training count', () => {
  assert.equal(study.digest, timing.summary.sortedSha256ListDigest)
  assert.deepEqual(Object.keys(study.rows).sort(), lessonFiles.filter(f => f.endsWith('-line-street.wav')))
  assert.deepEqual([joined.length, others.length, Object.keys(study.folds).length], [60, 30, 27])
  for (const [file, row] of Object.entries(study.rows)) {
    const [, scene = 'chai', lang] = file.match(/^\.\/voices\/(?:(auto|pharmacy)-)?(\w+)-/)
    const script = scripts[lang]
    assert.equal(row.fold, scene + '/' + script)
    assert.ok(lessonFiles.includes(file.replace('-street.', '-clear.')))
    assert.equal(row.reply, Object.hasOwn(pocket, file) ? row.end + 7718 : null)
    const training = joined.filter(r => {
      const [s, family] = r.fold.split('/')
      return s !== scene && family !== script
    })
    assert.equal(study.folds[row.fold].n, training.length)
  }
})

test('the saved cue frames reproduce the counts without downloading audio', () => {
  const expected = {
    zero180: [35, 25, 0, 17], zero350: [24, 0, 36, 10], zeroFit: [37, 13, 10, 16],
    quiet: [34, 26, 0, 16], absolute: [13, 25, 22, 9], matched: [5, 49, 6, 3]
  }
  for (const [name, counts] of Object.entries(expected)) {
    const early = r => r[name] !== null && r[name] < r.end
    const inGap = r => r[name] !== null && r.end <= r[name] && r[name] < r.reply
    const missed = r => r[name] === null || r[name] >= r.reply
    assert.deepEqual([joined.filter(early).length, joined.filter(inGap).length,
      joined.filter(missed).length, others.filter(early).length], counts, name)
  }
  for (const row of joined) {
    const { percent, wait } = study.folds[row.fold].matched
    const needed = Math.ceil(row.clear * percent / 100)
    if (row.matched === null) assert.ok(row.street < needed)
    else {
      assert.ok(row.street >= needed)
      assert.equal(row.matched % BLOCK, 0)
      assert.ok(row.matched >= (needed + wait) * BLOCK)
    }
  }
  const pune = study.rows['./voices/auto-mr-1-line-street.wav']
  assert.deepEqual([pune.zero180, pune.end, pune.matched, pune.reply], [28367, 69173, 73593, 76891])
})
