// Scans public/scenes/<sceneId>/ for dropped Kling 4.5 video plates (.webm / .mp4),
// optionally transcodes raw .mp4 clips into muted fast-start H.264 MP4 + VP9 WebM (--encode),
// and regenerates src/media/video-plates.json so Mode A activates automatically with zero code changes.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const SCENES = ['chai', 'auto', 'pharmacy', 'lab', 'pocket']
const STATES = ['idle', 'listening', 'speaking', 'success', 'wrong']
const FORMS = ['desktop', 'mobile']
const SCENES_DIR = path.resolve('public/scenes')
const OUT_JSON = path.resolve('src/media/video-plates.json')
const encode = process.argv.includes('--encode')

function probeVideo(filePath) {
  try {
    const out = execFileSync('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,duration',
      '-of', 'json',
      filePath
    ], { encoding: 'utf8' })
    const parsed = JSON.parse(out)
    const s = parsed.streams?.[0]
    return {
      width: Number(s?.width) || 1344,
      height: Number(s?.height) || 756,
      durationSec: s?.duration ? Number(Number(s.duration).toFixed(2)) : undefined
    }
  } catch {
    return { width: 1344, height: 756 }
  }
}

function transcodeMissing(sceneDir, stem, form) {
  const mp4 = path.join(sceneDir, `${stem}.mp4`)
  const webm = path.join(sceneDir, `${stem}.webm`)
  const rawMp4 = path.join(sceneDir, 'raw', `${stem}.mp4`)
  const src = fs.existsSync(rawMp4) ? rawMp4 : (fs.existsSync(mp4) ? mp4 : null)
  if (!src) return
  const scale = form === 'mobile' ? 'scale=780:-2:flags=lanczos' : 'scale=1344:-2:flags=lanczos'
  if (!fs.existsSync(mp4) || src === rawMp4) {
    console.log(`Encoding H.264 MP4: ${stem}.mp4`)
    execFileSync('ffmpeg', [
      '-y', '-i', src, '-an', '-vf', scale,
      '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
      '-crf', '24', '-preset', 'medium', '-movflags', '+faststart', mp4
    ], { stdio: 'inherit' })
  }
  if (!fs.existsSync(webm)) {
    console.log(`Encoding VP9 WebM: ${stem}.webm`)
    execFileSync('ffmpeg', [
      '-y', '-i', src, '-an', '-vf', scale,
      '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '33', '-row-mt', '1',
      '-pix_fmt', 'yuv420p', webm
    ], { stdio: 'inherit' })
  }
}

const manifest = { chai: {}, auto: {}, pharmacy: {}, lab: {}, pocket: {} }
let totalPlates = 0

for (const sceneId of SCENES) {
  const dir = path.join(SCENES_DIR, sceneId)
  if (!fs.existsSync(dir)) continue
  for (const state of STATES) {
    for (const form of FORMS) {
      const stem = `${state}-${form}`
      if (encode) transcodeMissing(dir, stem, form)
      const webmFile = path.join(dir, `${stem}.webm`)
      const mp4File = path.join(dir, `${stem}.mp4`)
      const hasWebm = fs.existsSync(webmFile)
      const hasMp4 = fs.existsSync(mp4File)
      if (!hasWebm && !hasMp4) continue
      const meta = probeVideo(hasMp4 ? mp4File : webmFile)
      manifest[sceneId][state] ||= {}
      manifest[sceneId][state][form] = {
        ...(hasWebm ? { webm: `./scenes/${sceneId}/${stem}.webm` } : {}),
        ...(hasMp4 ? { mp4: `./scenes/${sceneId}/${stem}.mp4` } : {}),
        // An upscaled copy of the same frames for large, dense screens.
        ...(fs.existsSync(path.join(dir, `${stem}-1440.mp4`)) ? { hd: `./scenes/${sceneId}/${stem}-1440.mp4` } : {}),
        width: meta.width,
        height: meta.height,
        loop: state === 'idle' || state === 'listening' || state === 'speaking',
        ...(meta.durationSec ? { durationSec: meta.durationSec } : {})
      }
      totalPlates++
    }
  }
}

fs.writeFileSync(OUT_JSON, JSON.stringify(manifest, null, 2) + '\n')
console.log(`Synced ${totalPlates} video plate(s) -> src/media/video-plates.json`)
