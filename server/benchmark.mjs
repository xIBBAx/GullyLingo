// Local-only inspection. Never generates audio, prints provider config or reads recordings.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import path from 'node:path'
import {lesson,settings} from '../src/lesson.js'

export function duration(wav){
  if(wav.toString('ascii',0,4)!=='RIFF'||wav.toString('ascii',8,12)!=='WAVE')throw Error('Expected WAV')
  let rate,pcm
  for(let i=12;i+8<=wav.length;){
    const tag=wav.toString('ascii',i,i+4)
    const size=wav.readUInt32LE(i+4)
    i+=8
    if(i+size>wav.length)throw Error('Truncated WAV')
    if(tag==='fmt '&&size>=16){
      if(wav.readUInt16LE(i)!==1||wav.readUInt16LE(i+2)!==1||wav.readUInt16LE(i+14)!==16)throw Error('Expected mono 16-bit PCM')
      rate=wav.readUInt32LE(i+4)
    }
    if(tag==='data')pcm=wav.subarray(i,i+size)
    i+=size+(size%2)
  }
  if(!rate||!pcm?.length||pcm.length%2)throw Error('Missing PCM data')
  const count=pcm.length/2
  const block=Math.max(1,Math.round(rate/100))
  let first=count,last=0
  for(let i=0;i<count;i+=block){
    const end=Math.min(i+block,count)
    let sum=0
    for(let j=i;j<end;j++)sum+=pcm.readInt16LE(2*j)**2
    if(Math.sqrt(sum/(end-i))>=327.68){first=Math.min(first,i);last=end}
  }
  const ms=samples=>Math.round(samples*1000/rate)
  return {rateHz:rate,clipMs:ms(count),spanMs:ms(Math.max(0,last-first))}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const { phrase } = await import('./sarvam.mjs')
  const rows=[]
  for(const [step,row] of lesson.entries())for(const mode of settings){
    const data=phrase(step,'line',mode,1)
    const id=createHash('sha256').update(JSON.stringify(data)).digest('hex')
    const file=path.join('.private','audio',id+'.wav')
    const result=fs.existsSync(file)?duration(fs.readFileSync(file)):{clipMs:'Play this prompt first'}
    rows.push({prompt:row.latin,preset:mode==='clear'?'Textbook':'Street',...result})
  }
  console.table(rows)
}
