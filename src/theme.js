// The only place a colour is written down. The build turns these into CSS
// variables for every page, and refuses a raw colour in any stylesheet.
export const theme = {
  paper: '#fdfefe',
  wash: '#e9eefa',
  ink: '#14171a',
  muted: '#4b525c',
  night: '#0c0e10',
  // Everything drawn or written by hand is this blue: the street, the words the
  // learner says and the one button that moves the lesson on.
  pen: '#1d3fc4',
  penOnDark: '#a9bcff',
  // The painted digits on Ravi's meter.
  drum: '#ecdcb4'
}

const names = {
  paper: 'paper', wash: 'paper-subtle', ink: 'ink', muted: 'ink-muted', night: 'night', pen: 'pen', penOnDark: 'pen-on-dark', drum: 'drum'
}
export const themeVariables = Object.entries(names).map(([key, name]) => ['--' + name, theme[key]])
