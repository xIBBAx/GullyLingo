import {lesson} from './lesson.js'

export function makeCard(scene){
  const card=document.createElement('canvas')
  card.width=1200
  card.height=630
  const ctx=card.getContext('2d')
  ctx.fillStyle='#fbf4e4'
  ctx.fillRect(0,0,1200,630)
  scene.paintCard(ctx)
  function write(text,y,size=27,bold=false,accent=false) {
    ctx.fillStyle=accent?'#af3b18':'#123d36'
    ctx.font=(bold?'700 ':'400 ')+size+'px Figtree,"Nirmala UI",sans-serif'
    ctx.fillText(text,676,y,480)
  }
  write('GullyLingo',85,60,true)
  write('Mumbai  /  Hindi at the chai stall',135,27,true,true)
  for(const [i,row] of lesson.entries()){
    write(row.phonetic,215+i*119,34,true)
    write(['One small tea, please.','A little less sugar, please.','How much do I owe you?'][i],257+i*119)
  }
  write('By Ibrahim Sultan',588,27,true,true)
  return card
}
