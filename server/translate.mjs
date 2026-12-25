// Generate a learner's independent home-language guide using Sarvam Translate.
// One line at a time so a missing delimiter cannot shift a hint into the wrong turn.
import fs from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import {createHash} from 'node:crypto'
import {languages} from '../src/languages.js'
import './sarvam.mjs'
const key=process.env.SARVAM_API_KEY
if(!key)throw Error('Set the server credential before translating.')
const prompts=[
 'Ask for one small cup of tea.', 'What would you like?',
 'Ask for a little less sugar.', 'How much sugar should I add?',
 'Ask how much you have to pay.', 'Here is your tea.'
]
const guides={en:prompts}
fs.mkdirSync('.private/guides',{recursive:true})
let count=0
for(const lang of Object.keys(languages)){
  const lines=[]
  for(const input of prompts){
    const request={input,source_language_code:'en-IN',target_language_code:lang+'-IN',model:'mayura:v1',mode:'formal'}
    const file='.private/guides/'+createHash('sha256').update(JSON.stringify(request)).digest('hex')+'.txt'
    if(!fs.existsSync(file)){
      const res=await fetch('https://api.sarvam.ai/translate',{method:'POST',
        headers:{'content-type':'application/json','api-subscription-key':key},
        body:JSON.stringify(request),redirect:'error',signal:AbortSignal.timeout(20000)})
      if(!res.ok){console.warn(lang,'translation HTTP',res.status);process.exit(1)}
      const text=(await res.json()).translated_text?.trim()
      if(!text||text.length>175||/[<>]|https?:|sk_/i.test(text))throw Error('Invalid translation')
      fs.writeFileSync(file,text,{mode:0o600})
      count++
      await pause(700)
    }
    lines.push(fs.readFileSync(file,'utf8'))
  }
  guides[lang]=lines
  console.log(languages[lang][0],lines.length,'hints')
}
// Retain the raw translations locally. Apply reviewed wording consistently on regeneration.
fs.writeFileSync('.private/generated-guides.json',JSON.stringify(guides,null,2)+'\n')
const changes=JSON.parse(fs.readFileSync('server/guide-review.json','utf8'))
for(const [code,values] of Object.entries(changes))Object.assign(guides[code],values)
fs.writeFileSync('src/guides.json',JSON.stringify(guides,null,2)+'\n')
console.log(count,'new translations. Review before publishing.')
