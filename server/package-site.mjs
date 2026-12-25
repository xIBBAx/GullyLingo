import fs from 'node:fs'
import path from 'node:path'
import {languages} from '../src/languages.js'
import {duration} from './benchmark.mjs'

const root='dist-site'
const site=new URL(process.env.PAGES_URL||'https://xibbax.github.io/GullyLingo/')
if(site.protocol!=='https:'||site.href!==site.origin+site.pathname||!site.href.endsWith('/')||!/^[A-Za-z0-9./_-]+$/.test(site.pathname))throw Error('Provide a public HTTPS URL with a trailing slash.')
const out=path.join(root,'voices')
fs.mkdirSync(out,{recursive:true})
let count=0
for(const code of Object.keys(languages)){
  for(let step=0;step<3;step++){
    for(const kind of ['line-clear','line-street','model-clear','response-street']){
      const name=[code,step,kind].join('-')+'.wav'
      const file=path.join('.private/release-audio',name)
      if(!fs.existsSync(file))throw Error('Missing '+name+'. Run npm run voices on the authorized build machine.')
      const wav=fs.readFileSync(file)
      const stats=duration(wav)
      if(stats.clipMs>13000||stats.spanMs<150)throw Error('Check '+name)
      fs.writeFileSync(path.join(out,name),wav)
      count++
    }
  }
}
const index=path.join(root,'index.html')
let html=fs.readFileSync(index,'utf8').replace(/content="(?:\.|)\/share\.png"/,'content="'+site.href+'share.png"')
  .replace('</head>','<link rel="canonical" href="'+site.href+'"><meta property="og:url" content="'+site.href+'"></head>')
  .replace('href="/icon.svg"','href="./icon.svg"')
if(!html.includes(site.href+'share.png'))throw Error('Missing preview')
fs.writeFileSync(index,html)
fs.writeFileSync(path.join(root,'.nojekyll'),'')
fs.mkdirSync(path.join(root,'licenses'),{recursive:true})
for(const f of ['Figtree-OFL.txt','Three-LICENSE.txt'])fs.copyFileSync(path.join('licenses',f),path.join(root,'licenses',f))
console.log('Static release ready with',count,'verified clips.')
