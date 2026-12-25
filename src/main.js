import './style.css'
import {makeCard} from './card.js'
import {getLesson,sampleAnswer} from './lesson.js'
import {languages} from './languages.js'
import guides from './guides.json'
import checks from './examples.json'

const $=id=>document.getElementById(id)
const set=(id,value)=>{$(id).textContent=value}
const tag=code=>code==='od'?'or':code
const guided=import.meta.env.MODE==='pages'
const url=new URL(location.href)
const known=key=>Object.hasOwn(languages,url.searchParams.get(key))?url.searchParams.get(key):null
let lang=known('speak')||'hi'
let hints=known('hints')||'en'
let lesson=getLesson(lang)
function paintLanguages(){
  set('languageName',languages[lang][0])
  set('placeLanguage',languages[lang][0])
  $('language').setAttribute('aria-label','Change language, practising '+languages[lang][0])
  $('line').lang=tag(lang)
  $('goal').lang=$('meaning').lang=tag(hints)
  set('goal',guides[hints][step*2])
  set('meaning',guides[hints][step*2+1])
}
for(const [key,[name,native]] of Object.entries(languages)){
  for(const sel of ['practiceLang','hintLang'])$(sel).add(new Option(name+' · '+native,key))
}
$('hintLang').add(new Option('English','en'),0)
$('language').onclick=()=>{
  if(busy)return
  stop()
  $('practiceLang').value=lang
  $('hintLang').value=hints
  $('langDialog').showModal()
}
$('langClose').onclick=()=>$('langDialog').close()
$('applyLang').onclick=()=>{
  const reset=lang!==$('practiceLang').value
  lang=$('practiceLang').value
  hints=$('hintLang').value
  url.searchParams.set('speak',lang)
  url.searchParams.set('hints',hints)
  history.replaceState(null,'',url)
  $('langDialog').close()
  if(reset){
    votes.clear()
    durations.clear()
    comparison=0
    $('comparePhrase').value='0'
    lesson=getLesson(lang)
    $('restart').click()
  }
  paintLanguages()
}
if(guided){
  document.body.classList.add('guided')
  $('action').prepend($('mirror'),$('options'))
  set('howTo','Listen to Mohan. Pick or type a phrase to answer him. To compare voices first, tap Practise out loud and say the line.')
  set('privacy','This free version uses recorded Sarvam voices. Record up to 10 seconds to hear yourself beside the example. Your recording stays on this device. Pick the phrase you meant to continue. Typed replies use a short list of examples.')
}

function icon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  const paths={
    sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
    mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
    pin:'M12 22S4 15 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
    mic:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z M5 10v1a7 7 0 0 0 14 0v-1 M12 18v4 M9 22h6',
    play:'M7 4l12 8-12 8z',stop:'M6 6h12v12H6z'
  }
  const path=document.createElementNS(svg.namespaceURI,'path')
  for(const [k,v] of Object.entries({d:paths[name],fill:['play','stop'].includes(name)?'currentColor':'none',stroke:'currentColor','stroke-width':'1.9','stroke-linecap':'round','stroke-linejoin':'round'}))path.setAttribute(k,v)
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  svg.append(path)
  return svg
}
let step=0,mode='street',speed=1,muted=false,busy=false,recording,localReply,scene,ready
const clips=new Map()
const player=new Audio()
let sequence=0,active
const status=message=>set($('finish').hidden?'notice':'copyStatus',message)
function sound(){
  $('sound').setAttribute('aria-pressed',String(!muted))
  $('sound').setAttribute('aria-label',muted?'Turn sound on':'Turn sound off')
  $('sound').replaceChildren(icon(muted?'mute':'sound'))
}
function stop(){
  ++sequence
  player.onended=player.onerror=null
  player.pause()
  scene?.speak(false)
  active=null
  $('play').replaceChildren(icon('play'))
  $('play').setAttribute('aria-label','Listen to Mohan')
}
function lock(value){
  busy=value
  $('language').disabled=value
  for(const el of document.querySelectorAll('#action button,#action input')) el.disabled=value
}
async function post(path,data){
  if(guided){
    if(path==='grade')return sampleAnswer(data.step,data.text,lang)
    if(path!=='say')throw new Error('Local replay only')
    const file=[lang,data.step,data.part,data.mode].join('-')+'.wav'
    const response=await fetch('./voices/'+file)
    if(!response.ok)throw new Error('Clip missing')
    return response.blob()
  }
  const audio=data instanceof Blob
  const res=await fetch('/api/'+path,{method:'POST',headers:{'x-gullylingo':'1','Content-Type':audio?data.type:'application/json'},
    body:audio?data:JSON.stringify({...data,lang}),signal:AbortSignal.timeout(path==='say'?90000:25000)})
  if(!res.ok)throw new Error(String(res.status))
  return path==='say'?res.blob():res.json()
}
function forgetRecording(){
  if(localReply)URL.revokeObjectURL(localReply)
  localReply=null
  $('replayMe').hidden=true
}
async function play(part,index=step,style=mode,rate=speed,auto=false,after){
  if(recording||busy||(auto&&muted))return
  const id=[lang,index,part,style].join('/')
  if(active===id&&player.playbackRate===rate){stop();status('');return}
  stop()
  if(muted){muted=false;sound()}
  const ticket=sequence
  active=id
  status('')
  if(part==='line'){
    $('play').replaceChildren(icon('stop'))
    $('play').setAttribute('aria-label','Stop listening')
  }
  try{
    let url=part==='mine'?localReply:clips.get(id)
    if(!url){
      status('Getting the voice ready…')
      const data=await post('say',{step:index,part,mode:style,speed:1})
      if(ticket!==sequence)return
      url=URL.createObjectURL(data)
      clips.set(id,url)
    }
    if(ticket!==sequence||!url)return
    player.src=url
    player.playbackRate=part==='mine'?1:rate
    player.onended=()=>{
      if(ticket!==sequence)return
      if(part==='line'&&Number.isFinite(player.duration)){
        durations.set(index+'/'+style,Math.round(player.duration*1000))
        if(!$('reviewLab').hidden)updateReview()
      }
      stop()
      after?.()
    }
    player.onerror=()=>{if(ticket===sequence){stop();status('Couldn’t play that clip. You can still read the words.')}}
    await player.play()
    if(ticket!==sequence)return
    scene?.speak(part!=='mine')
    status('')
  }catch(e){
    if(ticket!==sequence)return
    stop()
    status(e.name==='NotAllowedError'?'Tap play to hear it.':e.message==='429'?'Voice limit reached. Keep playing with text.':'Voice unavailable. Keep playing with text.')
  }
}
function showInput(text){
  $('options').hidden=true
  $('answer').hidden=false
  if(text!==undefined)$('input').value=text
  $('input').focus()
}
function micLabel(live){
  $('mic').dataset.live=String(live)
  $('mic').replaceChildren(icon(live?'stop':'mic'),live?'Stop recording':guided?'Practise out loud':'Speak your reply')
}
function stopMic(cancel=false){
  if(recording&&cancel)recording.cancelled=true
  if(recording?.state==='recording')recording.stop()
}
async function speak(){
  if(recording){stopMic();return}
  if(busy)return
  stop()
  if(ready===false||!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){
    status('Microphone unavailable. Try a phrase or type instead.')
    return
  }
  let stream,timeout
  try{
    lock(true)
    status(guided?'Allow your microphone for local replay.':'Allow the microphone to speak. Sarvam transcribes up to 10 seconds.')
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    const mimeType=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t))
    if(!mimeType)throw new Error()
    const rec=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:48000})
    recording=rec
    const parts=[]
    rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
    rec.onstop=async()=>{
      clearTimeout(timeout)
      stream.getTracks().forEach(t=>t.stop())
      recording=null
      micLabel(false)
      if(rec.cancelled){lock(false);status('Recording cancelled.');return}
      lock(true)
      try{
        const audio=new Blob(parts,{type:mimeType.split(';')[0]})
        if(!audio.size)throw new Error()
        forgetRecording()
        localReply=URL.createObjectURL(audio)
        $('replayMe').hidden=false
        if(guided){
          lock(false)
          $('answer').hidden=true
          $('mirror').hidden=false
          $('options').hidden=false
          set('mirrorLine',lesson[step].model+'  '+lesson[step].phonetic)
          $('mirror').scrollIntoView({block:'nearest'})
          status('')
          play('mine',step,mode,speed,false,()=>play('model',step,'clear',1))
          return
        }
        status('Listening to your reply…')
        const {text}=await post('listen',audio)
        lock(false)
        showInput(text)
        status('Check the words, then tap Send.')
      }catch{
        status('Couldn’t hear that clearly. Try again or type your reply.')
      }finally{lock(false)}
    }
    if(document.hidden||$('dialog').open)throw new Error()
    rec.start()
    micLabel(true)
    status('Listening for up to 10 seconds. Tap stop when you’re done.')
    $('mic').disabled=false
    timeout=setTimeout(stopMic,10000)
  }catch{
    stream?.getTracks().forEach(t=>t.stop())
    lock(false)
    micLabel(false)
    recording=null
    status('Can’t access your microphone. Type or pick a phrase instead.')
  }
}
function paint(){
  stop()
  forgetRecording()
  const row=lesson[step]
  for(const k of ['title','goal','line','latin','meaning'])set(k,row[k])
  $('round').hidden=false
  $('action').hidden=false
  set('type','Type a reply')
  for(const k of ['options','answer','result','finish'])$(k).hidden=true
  $('options').hidden=!guided
  $('mirror').hidden=true
  paintLanguages()
  set('count','Step '+(step+1)+' of 3')
  document.querySelectorAll('.track i').forEach((el,i)=>el.classList.toggle('lit',i<=step))
  $('input').placeholder=row.phonetic
  $('input').value=''
  $('options').replaceChildren(...row.helps.map(text=>{
    const btn=document.createElement('button')
    btn.textContent=text
    btn.onclick=()=>submit(text)
    return btn
  }))
  status(ready===false?'Practice mode. Pick a phrase to play without audio.':'')
  scene?.setStep(step)
}
async function submit(value){
  if(busy)return
  const text=value.trim()
  if(!text){status('Add a reply first.');return}
  stop()
  lock(true)
  status('Checking your reply…')
  let verdict
  try{verdict=await post('grade',{step,text})}
  catch{verdict=sampleAnswer(step,text,lang)}
  finally{lock(false)}
  if(!verdict){
    $('options').hidden=false
    $('answer').hidden=true
    status(guided?'Try one of these phrases.':'The coach is offline. Pick a phrase to finish this turn.')
    return
  }
  status('')
  const row=lesson[step]
  const {pass,feedback}=verdict
  $('action').hidden=true
  $('result').hidden=false
  set('outcome',pass?row.english:'Try it another way')
  const example=checks[lang][step]
  set('feedback',verdict.style==='example'&&pass?example.cue:feedback)
  $('check').open=false
  $('exampleTranscript').lang=lang==='gu'&&step===0?'hi':tag(lang)
  set('exampleTranscript',example.heard)
  const explanation=lang==='gu'&&step===0?' The script changed and the last word ran into the word for tea. Use the Gujarati example above.':''
  set('exampleNote','I ran the recorded example through Saaras. Sarvam 105B understood the request.'+explanation+' This check uses the example audio only.')
  set('coach',row.model+'  '+row.phonetic)
  $('shadow').hidden=!localReply
  $('next').hidden=!pass
  set('next',step===2?'Get my chai':'Next step')
  $('outcome').focus({preventScroll:true})
  $('result').scrollIntoView({block:'nearest'})
  if(pass){
    scene?.setStep(step+1)
    if(ready!==false)play('response',step,'street',1,true)
  }
}
function finish(){
  stop()
  forgetRecording()
  $('round').hidden=true
  $('finish').hidden=false
  set('count','3 of 3 complete')
  set('copyStatus','')
  $('book').replaceChildren(...lesson.map((row,i)=>{
    const button=document.createElement('button')
    const label=document.createElement('span')
    const detail=document.createElement('span')
    label.textContent=row.phonetic
    detail.textContent=row.model
    detail.lang=tag(lang)
    label.append(detail)
    button.append(icon('play'),label)
    button.onclick=()=>play('model',i,'clear',1)
    return button
  }))
  $('won').focus()
}
let comparison=0
const durations=new Map(), votes=new Map()
function updateReview(){
  const row=lesson[comparison]
  set('compareLine',row.latin+' · '+row.meaning)
  const available=['clear','street'].map(v=>durations.get(comparison+'/'+v))
  const done=available.every(Number.isFinite)
  set('lengths',done?'At 1×, Textbook lasts '+available[0]+' ms and Street lasts '+available[1]+' ms.':'Play both clips through to compare their lengths.')
  $('voteRow').hidden=!done
  $('notes').hidden=!votes.size
  for(const b of document.querySelectorAll('[data-vote]')){
    b.setAttribute('aria-pressed',String(b.dataset.vote===votes.get(comparison)))
  }
}
function compare(){
  stop()
  $('reviewLab').hidden=!$('reviewLab').hidden
  $('review').setAttribute('aria-expanded',String(!$('reviewLab').hidden))
  status('')
  if(!$('reviewLab').hidden){
    updateReview()
    $('reviewLab').scrollIntoView({block:'nearest'})
  }
}
$('review').onclick=compare
$('comparePhrase').onchange=()=>{
  stop()
  comparison=Number($('comparePhrase').value)
  status('')
  updateReview()
}
for(const button of document.querySelectorAll('[data-compare]')){
  button.onclick=()=>play('line',comparison,button.dataset.compare,1)
}
for(const button of document.querySelectorAll('[data-vote]')){
  button.onclick=()=>{
    votes.set(comparison,button.dataset.vote)
    if(button.dataset.vote!=='same'){
      mode=button.dataset.vote
      markMode()
    }
    updateReview()
    status('Saved in this tab. Choose another phrase to compare.')
  }
}
$('notes').onclick=async()=>{
  const result=Array.from(votes,([i,choice])=>lesson[i].latin+' | Textbook '+durations.get(i+'/clear')+' ms | Street '+durations.get(i+'/street')+' ms | Easier to follow? '+({clear:'Textbook',street:'Street',same:'No difference'}[choice])).join('\n')
  try{
    await navigator.clipboard.writeText('GullyLingo · Mumbai '+languages[lang][0]+' · 1× playback\n'+result)
    status('Copied only the lesson prompts, timings and your choices.')
  }catch{status(result)}
}
$('copy').onclick=async()=>{
  const result='I ordered a cutting chai in '+languages[lang][0]+'! 3/3 in GullyLingo by Ibrahim Sultan.'+(guided?' '+url.href:'')
  try{
    await navigator.clipboard.writeText(result)
    status('Copied your result.')
  }catch{status(result)}
}
function markMode(){
  document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)))
}
for(const button of document.querySelectorAll('[data-mode]')){
  button.onclick=()=>{
    if(busy)return
    mode=button.dataset.mode
    markMode()
    play('line')
  }
}
$('speed').onclick=()=>{
  if(busy)return
  speed=speed===1 ? .85 : speed===.85 ? 1.15 : 1
  stop()
  set('speed',speed+'×')
  $('speed').setAttribute('aria-label','Change voice speed, currently '+speed+' times')
  play('line')
}
$('play').onclick=()=>play('line')
$('sound').onclick=()=>{muted=!muted;sound();stop();if(!busy)status('')}
$('mic').onclick=speak
$('replayMe').onclick=()=>play('mine')
$('type').onclick=()=>{
  if($('answer').hidden){
    showInput()
    $('mirror').hidden=true
    if(guided)set('type','Pick a phrase')
  }else{
    $('answer').hidden=true
    $('options').hidden=!guided
    set('type','Type a reply')
  }
}
$('hearBack').onclick=()=>play('mine')
$('hearModel').onclick=()=>play('model',step,'clear',1)
$('suggest').onclick=()=>{
  $('answer').hidden=true
  $('options').hidden=!$('options').hidden
  if(!$('options').hidden)$('options').scrollIntoView({block:'nearest'})
}
$('answer').onsubmit=e=>{e.preventDefault();submit($('input').value)}
$('shadow').onclick=()=>play('mine',step,mode,speed,false,()=>play('model',step,'clear',1))
$('example').onclick=()=>play('model',step,'clear',1)
$('retry').onclick=()=>{paint();$('mic').focus()}
$('next').onclick=()=>{
  if(step===2){finish();return}
  step++
  paint()
  $('title').focus()
  if(ready!==false)play('line',step,mode,speed,true)
}
$('restart').onclick=()=>{
  step=0
  $('review').setAttribute('aria-expanded','false')
  $('reviewLab').hidden=true
  paint()
  $('title').focus({preventScroll:true})
  window.scrollTo(0,0)
}
$('help').onclick=()=>{stopMic(true);stop();$('dialog').showModal()}
$('close').onclick=$('gotit').onclick=()=>$('dialog').close()
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();stopMic(true)}})
$('pin').append(icon('pin'))
micLabel(false)
sound()
paint()
if(guided)ready=true
else fetch('/api/status').then(r=>r.json()).then(data=>{
  ready=data.ready
  if(!ready&&!busy)status('Practice mode. Pick a phrase to play without audio.')
}).catch(()=>{ready=false;if(!busy)status('Practice mode. Pick a phrase to play without audio.')})
Promise.all([import('./street.js'),document.fonts.ready]).then(([mod])=>{
  scene=mod.street($('world'))
  scene.setStep(step)
}).catch(()=>{$('world').classList.add('still')})
// Share only the authored phrases. Never include the listener's recording or text.
$('card').onclick=()=>{
  stop()
  const a=document.createElement('a')
  a.download='GullyLingo-Mumbai-'+languages[lang][0]+'.png'
  const card=makeCard(scene,lesson,languages[lang][0])
  card.toBlob(blob=>{
    if(!blob){status('Couldn’t create the card. Try again.');return}
    const url=URL.createObjectURL(blob)
    a.href=url
    a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    status('Your three phrases are ready to keep.')
  },'image/png')
}
