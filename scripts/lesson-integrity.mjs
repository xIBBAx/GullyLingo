// Check the local release by default. Pass --write to regenerate only if the
// complete, ordered inventory still matches the checked-in collection digest.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import timing from '../docs/lesson-timing.json' with { type: 'json' }
import { lessonFiles, voiceDigest } from './lesson-files.mjs'

const destination = new URL('../src/lesson-integrity.json', import.meta.url)
async function run() {
  const { values } = parseArgs({ options: {
    site: { type: 'string', default: 'dist-site' }, write: { type: 'boolean' }
  } })
  const files = new Map()
  for (const path of lessonFiles) files.set(path, await readFile(resolve(values.site, path)))
  if (files.size !== timing.summary.recordings ||
      voiceDigest(files) !== timing.summary.sortedSha256ListDigest) {
    console.error('The lesson recordings differ from the published collection. No manifest written.')
    process.exitCode = 1
    return
  }
  const rows = []
  for (const [path, bytes] of files) {
    const hash = createHash('sha256').update(bytes).digest('base64')
    rows.push('  ' + JSON.stringify(path) + ': ' + JSON.stringify([bytes.length, hash]))
  }
  const json = '{\n' + rows.join(',\n') + '\n}\n'
  if (values.write) await writeFile(destination, json)
  else if ((await readFile(destination, 'utf8')).replaceAll('\r\n', '\n') !== json) {
    console.error('Lesson manifest mismatch. Verify the build before running with --write.')
    process.exitCode = 1
    return
  } else {
    const { matchesLessonClip } = await import('../src/lesson-integrity.js')
    for (const [path, bytes] of files) {
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
      if (!await matchesLessonClip(path, buffer)) throw Error('Client verification failed')
    }
  }
  console.log((values.write ? 'Wrote' : 'Verified') + ' the manifest for ' + files.size + ' lesson recordings.')
}
run().catch(() => {
  console.error('Check the local build and manifest. Use node scripts/lesson-integrity.mjs [--site dist-site] [--write].')
  process.exitCode = 1
})
