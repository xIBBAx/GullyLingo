// Notes down how long every film is. The edge does not say so when a Worker asks for one.
import { readdirSync, statSync, writeFileSync } from 'node:fs'
const root = new URL('../dist-site/', import.meta.url).pathname
const sizes = Object.fromEntries(readdirSync(root, { recursive: true }).filter(file => file.endsWith('.mp4')).sort()
  .map(file => ['/' + file, statSync(root + file).size]))
writeFileSync(new URL('./film-sizes.json', import.meta.url), JSON.stringify(sizes, null, 1) + '\n')
console.log(Object.keys(sizes).length, 'films')
