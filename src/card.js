import {lesson as defaultLesson} from './lesson.js'

export function makeCard(scene,lesson=defaultLesson,name="Hindi"){
  const card=document.createElement('canvas')
  card.width=1200
  card.height=630
  const ctx=card.getContext('2d')
  ctx.fillStyle='#fbf4e4'
  ctx.fillRect(0,0,1200,630)
  if(scene)scene.paintCard(ctx)
  else{
    ctx.fillStyle='#123d36'
    ctx.fillRect(0,0,630,630)
    ctx.fillStyle='#fbf4e4'
    ctx.font='700 36px Figtree, sans-serif'
    ctx.fillText('My Mumbai phrasebook',44,110,535)
    lesson.forEach((r,i)=>ctx.fillText(r.model,44,221+i*119,535))
  }
  function write(text,y,size=27,bold=false,accent=false) {
    ctx.fillStyle=accent?'#af3b18':'#123d36'
    ctx.font=(bold?'700 ':'400 ')+size+'px Figtree,"Nirmala UI",sans-serif'
    ctx.fillText(text,676,y,480)
  }
  write('GullyLingo',85,60,true)
  write('Mumbai  /  '+name+' at the chai stall',135,27,true,true)
  for(const [i,row] of lesson.entries()){
    write(row.phonetic,215+i*119,34,true)
    write(['One small tea, please.','A little less sugar, please.','How much do I owe you?'][i],257+i*119)
  }
  write('By Ibrahim Sultan',588,27,true,true)
  return card
}
