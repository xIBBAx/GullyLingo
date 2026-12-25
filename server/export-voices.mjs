// Explicit, bounded publisher task. No live credentials are shipped to players.
// Outputs contain just the scripted synthesized WAVs and numerical reports.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {phrase,ready} from './sarvam.mjs'
import {languages} from '../src/languages.js'
import {getLesson} from '../src/lesson.js'
import {duration} from './benchmark.mjs'
const selected=process.argv.slice(2)
if(!ready)throw Error('Configure an authorized server first.')
const codes=selected.length?Array.from(new Set(selected)):Object.keys(languages)
if(codes.some(c=>!Object.hasOwn(languages,c)))throw Error('Unsupported language')
const out=path.resolve('.private/release-audio')
fs.mkdirSync(out,{recursive:true})
const cache=path.resolve('.private/audio')
fs.mkdirSync(cache,{recursive:true})
let calls=0,failed=0
for(const code of codes){
  const rows=getLesson(code)
  let done=0
  for(const i of rows.keys()){
    for(const [part,mode] of [['line','clear'],['line','street'],['model','clear'],['response','street']]){
      const data=phrase(i,part,mode,1,code)
      const id=createHash('sha256').update(JSON.stringify(data)).digest('hex')
      const file=path.join(cache,id+'.wav')
      if(!fs.existsSync(file)){
        if(++calls>120)throw Error('Batch limit')
        const res=await fetch('https://api.sarvam.ai/text-to-speech',{
          method:'POST',headers:{'api-subscription-key':process.env.SARVAM_API_KEY,'content-type':'application/json'},
          body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(90000)
        })
        if(!res.ok){
          console.warn(code,i,part,mode,'HTTP',res.status)
          if([401,402,403,429].includes(res.status)||++failed>2)process.exit(1)
          continue
        }
        const wav=Buffer.from((await res.json()).audios?.[0]||'','base64')
        const stats=duration(wav)
        if(stats.clipMs>13000||stats.spanMs<150)throw Error('Unexpected duration. Review before export.')
        fs.writeFileSync(file,wav,{mode:0o600})
        await pause(680)
      }
      const bytes=fs.readFileSync(file)
      const {clipMs,spanMs}=duration(bytes)
      if(spanMs<150||clipMs>13000)throw Error('Audio check failed')
      fs.writeFileSync(path.join(out,[code,i,part,mode].join('-')+'.wav'),bytes)
      done++
    }
  }
  console.log(languages[code][0],done,'verified clips')
}
console.log(calls,'remote requests.',failed,'failed.')
if(failed)process.exitCode=1
