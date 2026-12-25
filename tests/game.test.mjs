import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {languages} from '../src/languages.js'
import {lesson, getLesson, sampleAnswer, settings, speeds} from '../src/lesson.js'

// The entire test run is local. A developer's paid credentials are never loaded.
process.env.SARVAM_ENV_FILE='tests/absent.test.env'
for(const k of Object.keys(process.env))if(k.startsWith('SARVAM_')&&k!=='SARVAM_ENV_FILE')delete process.env[k]
delete process.env.PUBLIC_ORIGIN
const {createServer, pageWithOrigin}=await import('../server/index.mjs')
const {parseGrade,phrase,judge,ready,listen}=await import('../server/sarvam.mjs')
test('three turns, exactly one correct phrase in each practice-mode pair',()=>{
  assert.equal(lesson.length,3)
  for(const [i,row] of lesson.entries()){
    assert.equal(row.helps.filter(text=>sampleAnswer(i,text)?.pass).length,1)
    assert.equal(sampleAnswer(i,row.model).pass,true)
    assert.equal(sampleAnswer(i,'  '+row.phonetic.toUpperCase()+'  ').pass,true)
    assert.equal(sampleAnswer(i,'something else'),null)
  }
})
test('same words in both deliveries, with distinct pace and pitch',()=>{
  for(const [i,row] of lesson.entries()){
    for(const speed of speeds){
      const [slow,fast]=settings.map(m=>phrase(i,'line',m,speed))
      assert.equal(slow.text,row.line)
      assert.equal(fast.text,slow.text)
      assert.ok(slow.pace<fast.pace)
      assert.notEqual(slow.pitch,fast.pitch)
    }
  }
})
test('a client cannot supply arbitrary speech, models or rates',()=>{
  for(const req of [[3,'line','clear',1],[0,'other','street',1],[0,'line','other',1],[0,'line','clear',99]]){
    assert.throws(()=>phrase(...req),{status:400})
  }
})
test('coach returns only a boolean and clean short coaching',()=>{
  assert.deepEqual(parseGrade(JSON.stringify({pass:false,feedback:'One tea, please.',ignored:true})),{pass:false,feedback:'One tea, please.',style:'live'})
  for(const value of ['wrong',null,'{}','{"pass":"false","feedback":"ok"}','{"pass":true,"feedback":"<b>Hello</b>"}','{"pass":false,"feedback":"https://example.com"}'])assert.throws(()=>parseGrade(value))
})
test('free text stays ungraded when the live coach is missing',async()=>{
  assert.equal(ready,false)
  assert.equal((await judge(0,lesson[0].phonetic)).style,'example')
  await assert.rejects(judge(0,'This is a free reply'),{status:503})
  await assert.rejects(judge(0,'x'.repeat(201)),{status:400})
  await assert.rejects(judge(-1,'hello'),{status:400})
})
test('audio is bounded and a supported nonempty recording is required',async()=>{
  for(const [size,mime] of [[0,'audio/wav'],[95,'text/plain'],[1000001,'audio/webm'],[100,'constructor']])await assert.rejects(listen(Buffer.alloc(size),mime),{status:400})
})
test('a confirmed host sets the canonical URL and absolute share image',()=>{
  const page=readFileSync('index.html','utf8')
  assert.match(page,/Ibrahim Sultan/)
  assert.equal(pageWithOrigin(page),page)
  assert.throws(()=>pageWithOrigin(page,'http://example.org/'))
  const html=pageWithOrigin(page,'https://example.org/')
  assert.ok(html.includes('content="https://example.org/share.png"'))
  assert.ok(html.includes('rel="canonical" href="https://example.org/"'))
})
test('loopback server isolates private files and validates requests',async t=>{
  const server=createServer().listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const post=(route,body,headers={})=>fetch(base+'/api/'+route,{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json','x-gullylingo':'1',...headers}})
  await t.test('status has no configuration values',async()=>{
    assert.deepEqual(await (await fetch(base+'/api/status')).json(),{ready:false})
  })
  await t.test('only application assets are published',async()=>{
    for(const file of ['.private/.env.local','.env','.git/config','server/index.mjs','package.json']){
      assert.equal((await fetch(base+'/'+file)).status,404)
    }
  })
  await t.test('external origins and missing app headers are rejected',async()=>{
    assert.equal((await post('grade',{}, {origin:'https://example.org'})).status,403)
    assert.equal((await post('grade',{}, {'x-gullylingo':''})).status,403)
  })
  await t.test('tap route works with no key, speech stays disabled',async()=>{
    const res=await post('grade',{step:0,text:lesson[0].phonetic})
    assert.ok((await res.json()).pass)
    assert.equal((await post('say',{step:0,part:'line',speed:1,mode:'street'})).status,503)
  })
  await t.test('rejects oversized or unsupported inputs',async()=>{
    assert.equal((await post('grade',{text:'a'.repeat(3100)})).status,413)
    assert.equal((await post('grade',{}, {'content-type':'text/plain'})).status,415)
  })
})
test('the local benchmark distinguishes file length from signal span',async()=>{
  const {duration}=await import('../server/benchmark.mjs')
  const wave=Buffer.alloc(44+1600)
  wave.write('RIFF');wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8)
  wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22)
  wave.writeUInt32LE(8000,24);wave.writeUInt16LE(16,34);wave.write('data',36)
  wave.writeUInt32LE(1600,40)
  for(let n=80;n<640;n++)wave.writeInt16LE(n%2?2000:-2000,44+n*2)
  assert.deepEqual(duration(wave),{rateHz:8000,clipMs:100,spanMs:70})
  assert.throws(()=>duration(wave.subarray(0,100)))
  assert.throws(()=>duration(Buffer.from('not a wave')))
})
const guides=JSON.parse(readFileSync('src/guides.json','utf8'))
test('ten languages, each with three distinct turns and six independent hints',async t=>{
  assert.equal(Object.keys(languages).length,10)
  assert.equal(guides.en.length,6)
  for(const [code,[name]] of Object.entries(languages)){
    await t.test(name,async()=>{
      const rows=getLesson(code)
      assert.equal(rows.length,3)
      assert.equal(new Set(guides[code]).size,6)
      assert.ok(guides[code].every(v=>v.trim() && v.length<=175 && !/[<>]/.test(v)))
      for(const [i,row] of rows.entries()){
        const results=row.helps.map(s=>sampleAnswer(i,s,code)?.pass)
        assert.deepEqual(results,i===1?[false,true]:[true,false])
        assert.equal((await judge(i,row.model,code)).pass,true)
        assert.equal(sampleAnswer(i,row.phonetic.toUpperCase(),code).pass,true)
        assert.equal(sampleAnswer(i,'this is not a phrase',code),null)
        for(const [part,mode] of [['line','clear'],['line','street'],['model','clear'],['response','street']]){
          const body=phrase(i,part,mode,1,code)
          assert.equal(body.language_code,code+'-IN')
          assert.equal(body.text,row[part])
          assert.ok(row[part].trim())
          if(code!=='hi')assert.notEqual(row[part],lesson[i][part])
        }
      }
    })
  }
})
test('invalid lesson selectors never select a different language or reach the provider',async()=>{
  for(const code of ['constructor','toString','en','/','hi-IN','',null,['mr']]){
    assert.throws(()=>phrase(0,'line','clear',1,code),{status:400})
    await assert.rejects(judge(0,'one tea',code),{status:400})
  }
})

test('all precomputed transcriptions are tied to the scripted example and a short cue',()=>{
  const data=JSON.parse(readFileSync('src/examples.json','utf8'))
  assert.deepEqual(Object.keys(data),Object.keys(languages))
  for(const rows of Object.values(data)){
    assert.equal(rows.length,3)
    for(const {heard,cue,accepted} of rows){
      assert.equal(accepted,true)
      assert.ok(heard.trim() && cue.trim())
      assert.doesNotMatch(heard+cue,/[<>]|https?:/i)
    }
  }
})
