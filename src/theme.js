// The only place a colour is written down. The build turns these into CSS
// variables for every page, and refuses a raw colour in any stylesheet.
export const theme = {
  paper: '#f4f5f5',
  wash: '#e5e8ea',
  ink: '#14171a',
  muted: '#50565d',
  night: '#0c0e10',
  // Blue means words the learner says. Nothing else may use it.
  pen: '#1d3fc4',
  penOnDark: '#a9bcff',
  // The painted digits on Ravi's meter.
  drum: '#ecdcb4'
}

const names = {
  paper: 'paper', wash: 'paper-subtle', ink: 'ink', muted: 'ink-muted', night: 'night', pen: 'pen', penOnDark: 'pen-on-dark', drum: 'drum'
}
export const themeVariables = Object.entries(names).map(([key, name]) => ['--' + name, theme[key]])
