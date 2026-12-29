import path from 'node:path'
import { themeVariables } from '../src/theme.js'

// Lazy screens load their CSS whenever they open, so source order can't decide
// which rule wins. Every stylesheet belongs to one layer and the layers have a
// fixed order. A new stylesheet has to be given a layer before it will build.
export const LAYERS = ['app', 'round', 'frame', 'voice']
const LAYER_OF = {
  'frame.css': 'frame', 'voice.css': 'voice', 'bill.css': 'round', 'voice-line.css': 'round', 'choose.css': 'round', 'walk.css': 'round', 'signs.css': 'round', 'quiet.css': 'round', 'pocket.css': 'round', 'scanner.css': 'round', 'chemist.css': 'round',
  'cinema-editorial.css': 'app', 'conversation.css': 'app', 'opening.css': 'app', 'order.css': 'app', 'pairs.css': 'app',
  'pause.css': 'app', 'practice.css': 'app', 'recall.css': 'app', 'study.css': 'app', 'turn.css': 'app',
  'diagnostics-evidence.css': 'app',
  // Standalone pages outside the app bundle.
  'watch.css': 'app', 'listen.css': 'app', 'pune.css': 'app', 'sheet.css': 'app', 'first-look.css': 'app'
}
const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch|lab)a?\(\s*[\d.]/i
const OUTSIDE = new Set(['charset', 'import', 'font-face', 'layer'])

export function streetStyles() {
  return {
    postcssPlugin: 'street-styles',
    Once(root, { AtRule, Declaration, Rule }) {
      const file = root.source?.input.file
      if (!file || file.includes('node_modules')) return
      const name = path.basename(file)
      if (name === 'fonts.css') return
      const layer = LAYER_OF[name]
      if (!layer) throw root.error(`${name} has no layer. Add it to LAYER_OF in build/styles.mjs.`)
      root.walkDecls(decl => {
        if (RAW_COLOUR.test(decl.value)) throw decl.error(`Write "${decl.value}" as a colour from src/theme.js.`)
      })
      root.walkDecls(/^text-decoration/, decl => {
        if (/underline/.test(decl.value)) throw decl.error('Gully Lingo does not underline. Use weight or the pen colour.')
      })
      // "@theme;" expands to the shared variables, once per page. It also takes away
      // the two marks a browser paints by itself: the blue flash on a tap and the
      // blue block behind selected text.
      root.walkAtRules('theme', rule => rule.replaceWith(
        new Rule({ selector: ':root', nodes: [...themeVariables, ['-webkit-tap-highlight-color', 'transparent']].map(([prop, value]) => new Declaration({ prop, value })) }),
        new Rule({ selector: '::selection', nodes: [new Declaration({ prop: 'background', value: 'color-mix(in srgb, currentColor 16%, transparent)' })] })
      ))
      const inside = root.nodes.filter(node => node.type !== 'comment' && !(node.type === 'atrule' && OUTSIDE.has(node.name)))
      const wrapper = new AtRule({ name: 'layer', params: layer, nodes: [] })
      wrapper.append(inside)
      const lastImport = root.nodes.findLast(node => node.type === 'atrule' && ['import', 'charset'].includes(node.name))
      const order = new AtRule({ name: 'layer', params: LAYERS.join(', ') })
      if (lastImport) lastImport.after(order)
      else root.prepend(order)
      root.append(wrapper)
    }
  }
}
streetStyles.postcss = true
