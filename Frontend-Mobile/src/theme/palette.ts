// Every colour in the app. The values match the website, so both apps look the same.
// `page` colours a normal screen. `standout` colours the one card on a screen that takes the
// opposite of its ground: navy on the pale theme, white on the dark one.

export type Scheme = 'light' | 'dark'
export type Stop = [color: string, at: number]
export type Backdrop = {
  angle: number
  stops: Stop[]
  glows: { x: number; y: number; rx: number; ry: number; color: string }[]
}
type CardTone = { stops: Stop[]; ink: string; muted: string; chip: string }
export type Hero = {
  backdrop: Backdrop
  solid: string
  ink: string
  muted: string
  chip: string
  line: string
  track: string
  over: string
  room: string
  spend: string[]
  /** Three card colours in turn, then the paused one. */
  bills: CardTone[]
}
export type Tokens = typeof lightPage

const lightPage = {
  // Ground and text
  canvas: '#e9eff6',
  sheet: '#ffffff',
  card: '#ffffff',
  raised: '#f0f4f9',
  raisedMore: '#e2eaf3',
  line: '#dfe6ee',
  ink: '#081730',
  muted: '#51617a',
  edge: '#04285c0d',
  // Actions and states
  accent: '#0b5fb3',
  onAccent: '#ffffff',
  accentText: '#0a56a4',
  accentSoft: '#e3f0fc',
  action: '#04285c',
  onAction: '#ffffff',
  select: '#04285c',
  onSelect: '#ffffff',
  good: '#0a6a54',
  goodSoft: '#dff3ec',
  warn: '#8a5100',
  warnSoft: '#fff1dc',
  danger: '#ae2736',
  dangerSoft: '#fdecee',
  bill: '#0a56a4',
  billSoft: '#e3f0fc',
  navOn: '#ffffff',
  key: '#f0f4f9',
  // Joined button strip and dock
  strip: {
    ground: '#e9eff6',
    button: '#04285c',
    ink: '#ffffff',
    muted: '#cfe3f8',
    on: '#a9d6ff',
    onInk: '#04142e',
  },
  dock: '#ffffff',
  dockLine: '#d5dfea',
  // Charts
  heat: [
    { fill: '#f0f4f9', ink: '#51617a' },
    { fill: '#cfe4f8', ink: '#081730' },
    { fill: '#86bbec', ink: '#081730' },
    { fill: '#4d97de', ink: '#081730' },
    { fill: '#062f69', ink: '#ffffff' },
  ],
  levels: ['#a9cdf0', '#4390db', '#04285c'],
  bar: '#a9cdf0',
  barOver: '#0b4f9c',
  pace: '#0b5fb3',
  paceArea: '#2f8be62e',
  paceDots: '#0b5fb380',
  flow: { spent: '#0b4f9c', invested: '#6fb2ee', repaid: '#c98420', left: '#1a8a6d' },
  blocks: {
    everyday: { fill: '#04285c', ink: '#ffffff' },
    bills: { fill: '#0f66b4', ink: '#ffffff' },
    invested: { fill: '#a8d3f8', ink: '#04285c' },
  },
  // Categories
  tints: {
    dining: { ink: '#9a4300', soft: '#ffeddc' },
    car: { ink: '#1552a0', soft: '#e3eefc' },
    veg: { ink: '#17694a', soft: '#e0f3e9' },
    fruit: { ink: '#ab2350', soft: '#fde9ef' },
    rent: { ink: '#40506a', soft: '#eaeff5' },
    n1: { ink: '#6a34b0', soft: '#f1e8fd' },
    n2: { ink: '#0a6663', soft: '#d9f2ef' },
    n3: { ink: '#7d5200', soft: '#fff0c7' },
    n4: { ink: '#9c2480', soft: '#fce7f6' },
  },
}

const lightStandout: Tokens = {
  // Ground and text
  canvas: '#052c63',
  sheet: '#052c63',
  card: '#052c63',
  raised: '#ffffff1c',
  raisedMore: '#ffffff30',
  line: '#ffffff2e',
  ink: '#ffffff',
  muted: '#cfe3f8',
  edge: '#ffffff14',
  // Actions and states
  accent: '#8fe0ff',
  onAccent: '#1c0701',
  accentText: '#b5e2ff',
  accentSoft: '#ffffff1f',
  action: '#ffffff',
  onAction: '#04285c',
  select: '#ffffff',
  onSelect: '#04285c',
  good: '#9cf0d2',
  goodSoft: '#ffffff1a',
  warn: '#ffd595',
  warnSoft: '#ffffff1a',
  danger: '#ff9288',
  dangerSoft: '#3c1d1f',
  bill: '#ffd595',
  billSoft: '#ffffff1a',
  navOn: '#ffffff24',
  key: '#f0f4f9',
  // Joined button strip and dock
  strip: {
    ground: '#e9eff6',
    button: '#ffffff',
    ink: '#081730',
    muted: '#51617a',
    on: '#04285c',
    onInk: '#ffffff',
  },
  dock: '#ffffff',
  dockLine: '#d5dfea',
  // Charts
  heat: [
    { fill: '#ffffff17', ink: '#cfe3f8' },
    { fill: '#1f5a9e', ink: '#ffffff' },
    { fill: '#3f86cf', ink: '#04142e' },
    { fill: '#8cc8fa', ink: '#04142e' },
    { fill: '#ffffff', ink: '#04285c' },
  ],
  levels: ['#4a87c6', '#94cbfa', '#ffffff'],
  bar: '#4a83c2',
  barOver: '#d3edff',
  pace: '#a9dcff',
  paceArea: '#8fd0ff3d',
  paceDots: '#d3edffb3',
  flow: { spent: '#8fc8fb', invested: '#4d97de', repaid: '#ffd595', left: '#86e8c6' },
  blocks: {
    everyday: { fill: '#04285c', ink: '#ffffff' },
    bills: { fill: '#0f66b4', ink: '#ffffff' },
    invested: { fill: '#a8d3f8', ink: '#04285c' },
  },
  // Categories
  tints: {
    dining: { ink: '#ffb27a', soft: '#38261b' },
    car: { ink: '#a9b8ff', soft: '#252843' },
    veg: { ink: '#a6e07c', soft: '#22301c' },
    fruit: { ink: '#ff9db0', soft: '#3b1f28' },
    rent: { ink: '#d9cfe0', soft: '#2a2630' },
    n1: { ink: '#d3b5ff', soft: '#31254a' },
    n2: { ink: '#7fe3d2', soft: '#15332f' },
    n3: { ink: '#ffd76a', soft: '#362d13' },
    n4: { ink: '#ff9fe2', soft: '#3d1e36' },
  },
}

const lightHero: Hero = {
  backdrop: {
    angle: 172,
    stops: [
      ['#011647', 0],
      ['#06346f', 0.48],
      ['#0c56a0', 1],
    ],
    glows: [
      { x: 0, y: 0, rx: 0.8, ry: 0.5, color: '#02103a' },
      { x: 0.88, y: 0.66, rx: 0.78, ry: 0.5, color: '#2f97e65c' },
    ],
  },
  solid: '#04285c',
  ink: '#ffffff',
  muted: '#cfe3f8',
  chip: '#ffffff1a',
  line: '#ffffff3d',
  track: '#ffffff33',
  over: '#ffffff',
  room: '#8fe0ff',
  spend: ['#4f8fdc', '#7cbcf5', '#a9dcff'],
  bills: [
    {
      stops: [
        ['#1c74cd', 0],
        ['#0c5bad', 0.48],
        ['#053a80', 1],
      ],
      ink: '#ffffff',
      muted: '#ffffff',
      chip: '#04285c80',
    },
    {
      stops: [
        ['#cbe9ff', 0],
        ['#9bd0fb', 0.46],
        ['#74b9f3', 1],
      ],
      ink: '#04142e',
      muted: '#0a2549',
      chip: '#ffffff8c',
    },
    {
      stops: [
        ['#17866a', 0],
        ['#0d6a53', 0.48],
        ['#054636', 1],
      ],
      ink: '#ffffff',
      muted: '#ffffff',
      chip: '#03302580',
    },
    {
      stops: [
        ['#e9f0f7', 0],
        ['#cddae8', 1],
      ],
      ink: '#081730',
      muted: '#33445f',
      chip: '#ffffff99',
    },
  ],
}

const darkPage: Tokens = {
  // Ground and text
  canvas: '#0d0b10',
  sheet: '#17141b',
  card: '#19161e',
  raised: '#25212c',
  raisedMore: '#34303c',
  line: '#2c2834',
  ink: '#f8f4f1',
  muted: '#aea6b2',
  edge: '#ffffff0f',
  // Actions and states
  accent: '#ff6d3f',
  onAccent: '#1c0701',
  accentText: '#ff9470',
  accentSoft: '#3a1d16',
  action: '#ff6d3f',
  onAction: '#1c0701',
  select: '#f8f4f1',
  onSelect: '#17131a',
  good: '#c3ee6d',
  goodSoft: '#26301a',
  warn: '#ffc56e',
  warnSoft: '#35291a',
  danger: '#ff9288',
  dangerSoft: '#3c1d1f',
  bill: '#b3a4ff',
  billSoft: '#29233f',
  navOn: '#3a1d16',
  key: '#1f1c24',
  // Joined button strip and dock
  strip: {
    ground: '#0d0b10',
    button: '#ffffff',
    ink: '#17131a',
    muted: '#665e6c',
    on: '#ff6d3f',
    onInk: '#1c0701',
  },
  dock: '#25212b',
  dockLine: '#ffffff1f',
  // Charts
  heat: [
    { fill: '#25212c', ink: '#aea6b2' },
    { fill: '#45271f', ink: '#f8f4f1' },
    { fill: '#7a3520', ink: '#f8f4f1' },
    { fill: '#b84a26', ink: '#ffffff' },
    { fill: '#ff6d3f', ink: '#1c0701' },
  ],
  levels: ['#584a52', '#b9533a', '#ff8d66'],
  bar: '#5b4f5e',
  barOver: '#ff6d3f',
  pace: '#ff6d3f',
  paceArea: '#ff6d3f38',
  paceDots: '#ff9470b3',
  flow: { spent: '#ff6d3f', invested: '#8f7bff', repaid: '#ffc56e', left: '#b5df62' },
  blocks: {
    everyday: { fill: '#ff6d3f', ink: '#1c0701' },
    bills: { fill: '#c9482a', ink: '#ffffff' },
    invested: { fill: '#6c55e6', ink: '#ffffff' },
  },
  // Categories
  tints: {
    dining: { ink: '#ffb27a', soft: '#38261b' },
    car: { ink: '#a9b8ff', soft: '#252843' },
    veg: { ink: '#a6e07c', soft: '#22301c' },
    fruit: { ink: '#ff9db0', soft: '#3b1f28' },
    rent: { ink: '#d9cfe0', soft: '#2a2630' },
    n1: { ink: '#d3b5ff', soft: '#31254a' },
    n2: { ink: '#7fe3d2', soft: '#15332f' },
    n3: { ink: '#ffd76a', soft: '#362d13' },
    n4: { ink: '#ff9fe2', soft: '#3d1e36' },
  },
}

const darkStandout: Tokens = {
  // Ground and text
  canvas: '#ffffff',
  sheet: '#ffffff',
  card: '#ffffff',
  raised: '#f4f1f5',
  raisedMore: '#e8e3ea',
  line: '#ebe6ed',
  ink: '#17131a',
  muted: '#665e6c',
  edge: '#ffffff',
  // Actions and states
  accent: '#ff5a2b',
  onAccent: '#ffffff',
  accentText: '#bf3a0e',
  accentSoft: '#ffece4',
  action: '#17131a',
  onAction: '#ffffff',
  select: '#17131a',
  onSelect: '#ffffff',
  good: '#3d6900',
  goodSoft: '#eaf7cf',
  warn: '#8a5100',
  warnSoft: '#fff1dc',
  danger: '#ae2736',
  dangerSoft: '#fdecee',
  bill: '#4b35c9',
  billSoft: '#ece8ff',
  navOn: '#ffece4',
  key: '#1f1c24',
  // Joined button strip and dock
  strip: {
    ground: '#0d0b10',
    button: '#ffffff',
    ink: '#17131a',
    muted: '#665e6c',
    on: '#ff6d3f',
    onInk: '#1c0701',
  },
  dock: '#25212b',
  dockLine: '#ffffff1f',
  // Charts
  heat: [
    { fill: '#f4f1f5', ink: '#665e6c' },
    { fill: '#ffe3d8', ink: '#17131a' },
    { fill: '#ffbda3', ink: '#17131a' },
    { fill: '#ff8f66', ink: '#17131a' },
    { fill: '#c4380a', ink: '#ffffff' },
  ],
  levels: ['#d3cad9', '#ff9d7c', '#d8430f'],
  bar: '#d9d2de',
  barOver: '#f2511d',
  pace: '#f2511d',
  paceArea: '#ff5a2b2b',
  paceDots: '#f2511d80',
  flow: { spent: '#f2511d', invested: '#6a55e0', repaid: '#d18a1e', left: '#78ab2a' },
  blocks: {
    everyday: { fill: '#ff6d3f', ink: '#1c0701' },
    bills: { fill: '#c9482a', ink: '#ffffff' },
    invested: { fill: '#6c55e6', ink: '#ffffff' },
  },
  // Categories
  tints: {
    dining: { ink: '#9a4300', soft: '#ffeddc' },
    car: { ink: '#1552a0', soft: '#e3eefc' },
    veg: { ink: '#17694a', soft: '#e0f3e9' },
    fruit: { ink: '#ab2350', soft: '#fde9ef' },
    rent: { ink: '#40506a', soft: '#eaeff5' },
    n1: { ink: '#6a34b0', soft: '#f1e8fd' },
    n2: { ink: '#0a6663', soft: '#d9f2ef' },
    n3: { ink: '#7d5200', soft: '#fff0c7' },
    n4: { ink: '#9c2480', soft: '#fce7f6' },
  },
}

const darkHero: Hero = {
  backdrop: {
    angle: 180,
    stops: [
      ['#0a080d', 0],
      ['#0d0b10', 1],
    ],
    glows: [
      { x: 0.04, y: 0.46, rx: 0.74, ry: 0.5, color: '#6a4dff52' },
      { x: 0.84, y: 0.56, rx: 0.7, ry: 0.46, color: '#ff5a2b52' },
    ],
  },
  solid: '#0f0b12',
  ink: '#fbf7f4',
  muted: '#bdb4bd',
  chip: '#ffffff17',
  line: '#ffffff2b',
  track: '#ffffff26',
  over: '#ffd9c7',
  room: '#c3ee6d',
  spend: ['#7560ff', '#c44fb6', '#ff6236'],
  bills: [
    {
      stops: [
        ['#ff7a45', 0],
        ['#ff5427', 0.46],
        ['#e8441f', 1],
      ],
      ink: '#1c0701',
      muted: '#2b0a02',
      chip: '#ffffff40',
    },
    {
      stops: [
        ['#7d68f7', 0],
        ['#6249e2', 0.46],
        ['#432cb8', 1],
      ],
      ink: '#ffffff',
      muted: '#ffffff',
      chip: '#1a0c5c80',
    },
    {
      stops: [
        ['#dbf691', 0],
        ['#bce665', 0.46],
        ['#97c83e', 1],
      ],
      ink: '#162104',
      muted: '#27380a',
      chip: '#ffffff59',
    },
    {
      stops: [
        ['#443e4e', 0],
        ['#322d3b', 1],
      ],
      ink: '#f8f4f1',
      muted: '#d3cbd7',
      chip: '#ffffff1f',
    },
  ],
}
// Behind the navy standout card in the light theme. The white one in the dark theme is plain.
const navyCard: Backdrop = {
  angle: 168,
  stops: [
    ['#021850', 0],
    ['#073a7c', 1],
  ],
  glows: [{ x: 0.96, y: 1, rx: 0.9, ry: 0.9, color: '#2f97e658' }],
}

/** The colours of one theme. */
export type Palette = { page: Tokens; standout: Tokens; hero: Hero; standoutBackdrop: Backdrop | null }

export const palette: Record<Scheme, Palette> = {
  light: { page: lightPage, standout: lightStandout, hero: lightHero, standoutBackdrop: navyCard },
  dark: { page: darkPage, standout: darkStandout, hero: darkHero, standoutBackdrop: null },
}

// ---- The super admin page. It is slate grey in both themes, so that nobody mixes it up with their own money, which is
// blue or orange. Everything that is not here is the same as above.

const slateLight: Tokens = {
  ...lightPage,
  canvas: '#e7eaef',
  raised: '#f1f3f6',
  raisedMore: '#e1e5eb',
  line: '#dde1e7',
  ink: '#171d26',
  muted: '#555f6e',
  edge: '#1c25330d',
  accent: '#46566e',
  accentText: '#3d4c62',
  accentSoft: '#e6eaf0',
  action: '#2b3442',
  select: '#2b3442',
  bill: '#3d4c62',
  billSoft: '#e6eaf0',
  bar: '#6f8cb3',
  barOver: '#2b3442',
  key: '#f1f3f6',
  strip: { ground: '#e7eaef', button: '#2b3442', ink: '#ffffff', muted: '#ccd4df', on: '#dfe5ee', onInk: '#171d26' },
  dockLine: '#d3d9e1',
}
const slateDark: Tokens = {
  ...darkPage,
  canvas: '#10141a',
  sheet: '#1a2029',
  card: '#1c222c',
  raised: '#272f3b',
  raisedMore: '#36404e',
  line: '#2b3340',
  ink: '#f1f4f8',
  muted: '#a5b0be',
  accent: '#b9c6d8',
  onAccent: '#10141a',
  accentText: '#c3cfdf',
  accentSoft: '#2b3646',
  action: '#dfe5ee',
  onAction: '#171d26',
  select: '#f1f4f8',
  onSelect: '#171d26',
  bill: '#c3cfdf',
  billSoft: '#2b3646',
  bar: '#8aa4c8',
  barOver: '#f1f4f8',
  navOn: '#2b3646',
  key: '#1f2630',
  strip: { ground: '#10141a', button: '#ffffff', ink: '#171d26', muted: '#555f6e', on: '#b9c6d8', onInk: '#10141a' },
  dock: '#232b36',
}
/** Cards on paper are white in the dark as well. */
const slatePaper: Tokens = {
  ...darkStandout,
  raised: '#f1f3f6',
  raisedMore: '#e1e5eb',
  line: '#dde1e7',
  ink: '#171d26',
  muted: '#555f6e',
  accent: '#46566e',
  accentText: '#3d4c62',
  accentSoft: '#e6eaf0',
  action: '#2b3442',
  select: '#2b3442',
  bill: '#3d4c62',
  billSoft: '#e6eaf0',
  bar: '#6f8cb3',
  barOver: '#2b3442',
  strip: slateDark.strip,
}
const slateHero = (hero: Hero, from: string, to: string): Hero => ({
  ...hero,
  backdrop: {
    angle: 172,
    stops: [
      [from, 0],
      ['#2b3442', 0.6],
      [to, 1],
    ],
    glows: [{ x: 0.92, y: 0.8, rx: 0.78, ry: 0.9, color: '#8fa3bf3d' }],
  },
  solid: '#2b3442',
  ink: '#f1f4f8',
  muted: '#ccd4df',
  spend: ['#8796ab', '#b4c0cf', '#dfe5ee'],
})
export const slate: Record<Scheme, Palette> = {
  light: {
    page: slateLight,
    standout: slatePaper,
    hero: slateHero(lightHero, '#1b222c', '#42516a'),
    standoutBackdrop: null,
  },
  dark: {
    page: slateDark,
    standout: slatePaper,
    hero: slateHero(darkHero, '#1f2733', '#364153'),
    standoutBackdrop: null,
  },
}
/** `control` is for the super admin page. */
export const paletteFor = (scheme: Scheme, control: boolean) => (control ? slate : palette)[scheme]
