// Check only the scripted example recordings. Never read a player's microphone.
// Each of the 30 short examples costs at most one transcription and one coach call.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as pause} from 'node:timers/promises'
import {languages} from '../src/languages.js'
import {getLesson} from '../src/lesson.js'
import {listen,judge,ready} from './sarvam.mjs'
if(!ready)throw Error('Configure the local server first.')
const base='.private/example-checks'
fs.mkdirSync(base,{recursive:true})
const report={}
for(const [code,[language]] of Object.entries(languages)){
  report[code]=[]
  for(const [i,row] of getLesson(code).entries()){
    const wav=fs.readFileSync('.private/release-audio/'+code+'-'+i+'-model-clear.wav')
    const hash=createHash('sha256').update(wav).update(code+i+row.model).digest('hex')
    const file=base+'/'+hash+'.json'
    let result
    if(fs.existsSync(file))result=JSON.parse(fs.readFileSync(file,'utf8'))
    else{
      const before=performance.now()
      const {text}=await listen(wav,'audio/wav')
      if(!text||/[<>{}]|https?:|sk_/i.test(text))throw Error('Check transcript')
      const heard=performance.now()
      const {pass,feedback}=await judge(i,text,code)
      result={text,pass,feedback,listenMs:Math.round(heard-before),coachMs:Math.round(performance.now()-heard)}
      fs.writeFileSync(file,JSON.stringify(result),{mode:0o600})
      await pause(480)
    }
    report[code].push(result)
  }
  console.log(language,report[code].filter(v=>v.pass).length,'of 3 examples accepted')
}
// Review locally before copying any observations into a release.
fs.writeFileSync('.private/example-review.json',JSON.stringify(report,null,2)+'\n',{mode:0o600})
