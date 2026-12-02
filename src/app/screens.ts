/**
 * S04 · The screen registry — one entry per page in `prototype/`, plus the dev route.
 *
 * Everything the shell needs to frame a screen (which sidebar entry is current, whether
 * the board layout claims the width, what Sage is allowed to see) is data here rather
 * than a prop threaded through every page, so a feature sprint replaces a placeholder
 * component without touching the shell.
 */

/** Sidebar entries. Several screens share one entry, exactly as in the prototype. */
export type NavId =
  | 'home'
  | 'play'
  | 'puzzles'
  | 'mistakes'
  | 'games'
  | 'analysis'
  | 'openings'
  | 'friends'
  | 'progress'
  | 'settings'

/** Board screens hand their width to the board, so the nav collapses to the rail sooner. */
export type ScreenLayout = 'page' | 'board'

/** Onboarding and the dev routes render without the shell, as they do in the prototype. */
export type ScreenFrame = 'shell' | 'bare'

/** How the Sage panel starts on a screen. `none` means the screen has no panel at all. */
export type ChatAvailability = 'open' | 'closed' | 'none'

export interface ChatScreen {
  /** The line under Sage's name: what this screen is about. */
  readonly ctx?: string
  /** Sage's opening message on this screen. Written for the screen, never for the user's data. */
  readonly intro?: string
  /** A quieter second paragraph under the intro. */
  readonly introNote?: string
  /** "Try asking" questions; one tap sends them. */
  readonly tries: readonly string[]
  readonly initial: ChatAvailability
}

/** The subset the shell frame needs. The 404 and error screens are this and no more. */
export interface ShellScreen {
  readonly id: string
  /** `<h1>` and the document title. */
  readonly title: string
  readonly nav: NavId | null
  readonly layout: ScreenLayout
  readonly chat: ChatScreen
}

export interface Screen extends ShellScreen {
  readonly id: ScreenId
  readonly path: string
  /** One calm sentence: what the screen is for. Used by the placeholder and the palette. */
  readonly description: string
  readonly frame: ScreenFrame
  /** The prototype page this screen is ported from — the visual source of truth. */
  readonly prototype?: string
  /** The sprint that replaces the placeholder with the real screen. */
  readonly sprint?: string
  /** Planned but held back from this release: the route answers with a "coming soon" page. */
  readonly comingSoon?: true
}

export type ScreenId =
  | 'today'
  | 'play-setup'
  | 'play-game'
  | 'puzzles'
  | 'puzzle'
  | 'puzzle-rush'
  | 'session-summary'
  | 'endgames'
  | 'vision'
  | 'calc'
  | 'mistakes'
  | 'games'
  | 'review'
  | 'analysis'
  | 'openings'
  | 'opening-drill'
  | 'friends'
  | 'live'
  | 'share'
  | 'progress'
  | 'settings'
  | 'onboarding'
  | 'kitchen-sink'

export const SCREENS = {
  today: {
    id: 'today',
    path: '/',
    title: 'Today',
    description: "The day's path: what to practise next and how far along you are.",
    nav: 'home',
    frame: 'shell',
    layout: 'page',
    prototype: 'index.html',
    sprint: 'S24',
    chat: {
      initial: 'open',
      ctx: 'Today · your plan',
      intro: 'Today’s plan is short: a few puzzles, the mistakes that are due, then a game.',
      introNote: 'Tell me if you’d rather spend the time on openings or endgames.',
      tries: ['Plan my week', 'What are my weak spots?', 'What should I work on?'],
    },
  },
  'play-setup': {
    id: 'play-setup',
    path: '/play',
    title: 'New game',
    description: 'Pick a level, a personality and a clock before sparring with Stockfish.',
    nav: 'play',
    frame: 'shell',
    layout: 'page',
    prototype: 'play-setup.html',
    sprint: 'S12',
    chat: {
      initial: 'open',
      ctx: 'Game setup',
      intro: 'Pick a level that beats you about half the time. That’s where you learn the most.',
      tries: ['Which level should I pick?'],
    },
  },
  'play-game': {
    id: 'play-game',
    path: '/play/game',
    title: 'Sparring',
    description: 'A game against the engine, with clocks, takeback and the blunder guard.',
    nav: 'play',
    frame: 'shell',
    layout: 'board',
    prototype: 'play.html',
    sprint: 'S12',
    chat: {
      initial: 'open',
      ctx: 'Game vs Stockfish',
      intro:
        'I stay quiet while you play. On your turn, press Think to try moves on this board without playing them.',
      introNote: 'Checking candidates with the engine marks the game as assisted.',
      tries: ['What is my opponent threatening?', 'Which opening is this?'],
    },
  },
  puzzles: {
    id: 'puzzles',
    path: '/puzzles',
    title: 'Puzzles',
    description: 'Your puzzle rating, theme mastery and the next adaptive session.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'page',
    prototype: 'puzzles.html',
    sprint: 'S14',
    chat: {
      initial: 'open',
      ctx: 'Puzzles',
      intro:
        'Short sets tuned to you. Play the move, don’t just read it. After each one you can Think about the moves you didn’t play.',
      tries: ['Give me fork puzzles', 'What are my weak spots?'],
    },
  },
  puzzle: {
    id: 'puzzle',
    path: '/puzzles/solve',
    title: 'Puzzle',
    description: 'The solver: one position at a time, with a hint ladder that costs rating.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'board',
    prototype: 'puzzle.html',
    sprint: 'S14',
    chat: {
      initial: 'open',
      ctx: 'Puzzle',
      intro:
        'I can nudge you toward the idea without giving the move away. The answer stays hidden from me until you finish.',
      tries: ['Give me a hint, not the answer', 'Which pattern is this?'],
    },
  },
  'puzzle-rush': {
    id: 'puzzle-rush',
    path: '/puzzles/rush',
    title: 'Puzzle Rush',
    description: 'Timed mode: solve as many as you can before the clock or your lives run out.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'board',
    prototype: 'puzzle-rush.html',
    sprint: 'S14',
    chat: {
      initial: 'closed',
      ctx: 'Puzzle rush',
      intro: 'Speed round. I’ll stay out of it until the clock stops.',
      tries: [],
    },
  },
  'session-summary': {
    id: 'session-summary',
    path: '/puzzles/summary',
    title: 'Session complete',
    description: 'What the session moved, what it cost you and what tomorrow should be.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'page',
    prototype: 'session-summary.html',
    sprint: 'S24',
    chat: {
      initial: 'open',
      ctx: 'Session complete',
      intro: 'Ask me what this session showed, or what tomorrow should be.',
      tries: ['What did I get better at?', 'What should tomorrow be?'],
    },
  },
  calc: {
    id: 'calc',
    path: '/drills/calc',
    title: 'Calculation ladder',
    description: 'Hold a line in your head, two moves deeper each rung.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'page',
    chat: {
      initial: 'closed',
      ctx: 'Calculation ladder',
      intro:
        'Each rung shows a position and a line of moves. The board doesn’t move: you play the line in your head, then show the next move.',
      introNote:
        'Rungs get deeper, two moves at a time. Seeing further ahead is what Think is for; this is the practice that makes it work.',
      tries: ['How do strong players visualise?', 'How deep should I be able to see?'],
    },
  },
  endgames: {
    id: 'endgames',
    path: '/drills/endgames',
    title: 'Endgame drills',
    description: 'Technique against an engine that defends properly, scored against par.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'board',
    prototype: 'endgames.html',
    sprint: 'S18',
    chat: {
      initial: 'closed',
      ctx: 'Endgame drills',
      intro:
        'These come up in real games more than any opening trap. Learn them until they are automatic.',
      tries: ['Which endgame should I learn next?', 'Give me a hint, not the answer'],
    },
  },
  vision: {
    id: 'vision',
    path: '/drills/vision',
    title: 'Board vision',
    description: 'Square names, checks and knight routes, against a clock.',
    nav: 'puzzles',
    frame: 'shell',
    layout: 'board',
    prototype: 'vision.html',
    sprint: 'S18',
    chat: {
      initial: 'closed',
      ctx: 'Board vision drill',
      intro:
        'Knights are the piece people miss most. Find every square it attacks without moving it.',
      tries: [],
    },
  },
  mistakes: {
    id: 'mistakes',
    path: '/mistakes',
    title: 'Mistake Bank',
    description: 'The ideas you missed in your own games, scheduled to come back.',
    nav: 'mistakes',
    frame: 'shell',
    layout: 'page',
    prototype: 'mistakes.html',
    sprint: 'S15',
    chat: {
      initial: 'open',
      ctx: 'Mistake bank',
      intro:
        'Each of these is a moment from your games where a better move existed. Fix one and it leaves the bank.',
      tries: ['Which mistakes repeat?'],
    },
  },
  games: {
    id: 'games',
    path: '/games',
    title: 'My games',
    description: 'Every game you have played or imported, filtered and sortable.',
    nav: 'games',
    frame: 'shell',
    layout: 'page',
    prototype: 'games.html',
    sprint: 'S20',
    chat: {
      initial: 'open',
      ctx: 'My games',
      intro:
        'Open a review and I’ll point at the moments worth thinking about, not every inaccuracy.',
      tries: ['Which game should I review first?'],
    },
  },
  review: {
    id: 'review',
    path: '/games/review',
    title: 'Game review',
    description: 'Accuracy, key moments and plain-language explanations for one game.',
    nav: 'games',
    frame: 'shell',
    layout: 'board',
    prototype: 'review.html',
    sprint: 'S13',
    chat: {
      initial: 'open',
      ctx: 'Game review',
      intro:
        'Pick a key moment and press Think: try your own candidates before you see what was played.',
      tries: ['Tell me the story of this game', 'Where did it go wrong?'],
    },
  },
  analysis: {
    id: 'analysis',
    path: '/analysis',
    title: 'Analysis',
    description: 'A free board with engine lines, a variation tree and position setup.',
    nav: 'analysis',
    frame: 'shell',
    layout: 'board',
    prototype: 'analysis.html',
    sprint: 'S19',
    chat: {
      initial: 'open',
      ctx: 'Analysis',
      intro:
        'Explore freely: moves you make here build a line. Press Think at any point to compare candidates from that position.',
      tries: ['What is the plan for both sides?'],
    },
  },
  openings: {
    id: 'openings',
    path: '/openings',
    title: 'Openings',
    description: 'Your repertoire, how you score in each line and where the gaps are.',
    nav: 'openings',
    frame: 'shell',
    layout: 'page',
    prototype: 'openings.html',
    sprint: 'S17',
    chat: {
      initial: 'open',
      ctx: 'Openings',
      intro:
        'A small repertoire you actually know beats a big one you half remember. Drill a line until it plays itself.',
      tries: ['Build me a repertoire for Black'],
    },
  },
  'opening-drill': {
    id: 'opening-drill',
    path: '/openings/drill',
    title: 'Opening drill',
    description: 'Play your repertoire back from memory, scheduled like everything else.',
    nav: 'openings',
    frame: 'shell',
    layout: 'board',
    prototype: 'opening-drill.html',
    sprint: 'S17',
    chat: {
      initial: 'open',
      ctx: 'Opening drill',
      intro: 'Play your repertoire move. If you forget one, I can remind you why it is there.',
      tries: ["What's the plan here?"],
    },
  },
  friends: {
    id: 'friends',
    path: '/friends',
    title: 'Friends',
    description: 'Invites, correspondence games and live rooms, all over share links.',
    nav: 'friends',
    frame: 'shell',
    layout: 'page',
    prototype: 'friends.html',
    sprint: 'S28',
    comingSoon: true,
    chat: {
      initial: 'closed',
      ctx: 'Friends',
      intro:
        'Send a friend a position instead of a game. They solve it, then you compare how you each thought about it.',
      tries: [],
    },
  },
  live: {
    id: 'live',
    path: '/friends/live',
    title: 'Live game',
    description: 'A real-time game through the relay, with clocks and reconnect.',
    nav: 'friends',
    frame: 'shell',
    layout: 'board',
    prototype: 'live.html',
    sprint: 'S28',
    comingSoon: true,
    chat: {
      initial: 'closed',
      ctx: 'Live game',
      intro:
        'I’m paused during live games, for fair play. Open the game in Review afterwards and I’ll go through it with you.',
      tries: [],
    },
  },
  share: {
    id: 'share',
    path: '/share',
    title: 'Shared challenge',
    description: 'A position, game or challenge decoded straight out of the link.',
    nav: 'friends',
    frame: 'shell',
    layout: 'page',
    prototype: 'share.html',
    sprint: 'S27',
    comingSoon: true,
    chat: {
      initial: 'closed',
      ctx: 'Shared challenge',
      intro: 'Solve the position first. Then ask me how you each thought about it.',
      tries: [],
    },
  },
  progress: {
    id: 'progress',
    path: '/progress',
    title: 'Growth',
    description: 'Ratings, skill map and practice log — you against you, never a leaderboard.',
    nav: 'progress',
    frame: 'shell',
    layout: 'page',
    prototype: 'progress.html',
    sprint: 'S22',
    chat: {
      initial: 'open',
      ctx: 'Growth · last 30 days',
      intro:
        'Only you against you. I compare this month with the last, and point at one thing to work on.',
      tries: ['Am I getting better?', 'What are my weak spots?'],
    },
  },
  settings: {
    id: 'settings',
    path: '/settings',
    title: 'Settings',
    description: 'Board, sound, coach key and your data — everything stays in this browser.',
    nav: 'settings',
    frame: 'shell',
    layout: 'page',
    prototype: 'settings.html',
    sprint: 'S23',
    chat: {
      initial: 'open',
      ctx: 'Settings',
      intro:
        'Connect me to a model here: an API key with a hosted provider, or your own server such as Ollama. Everything stays in this browser.',
      tries: [],
    },
  },
  onboarding: {
    id: 'onboarding',
    path: '/onboarding',
    title: 'Welcome',
    description:
      'Four questions: your name, your strength, your goals, and whether to connect Sage now.',
    nav: null,
    frame: 'bare',
    layout: 'page',
    prototype: 'onboarding.html',
    sprint: 'S25',
    chat: { initial: 'none', tries: [] },
  },
  'kitchen-sink': {
    id: 'kitchen-sink',
    path: '/dev/kitchen-sink',
    title: 'Kitchen sink',
    description: 'Every design-system component in both palettes, for side-by-side review.',
    nav: null,
    frame: 'bare',
    layout: 'page',
    sprint: 'S02',
    chat: { initial: 'none', tries: [] },
  },
} as const satisfies Record<ScreenId, Screen>

/** Every path the router serves. Literal, so `<Link to={…}>` stays type-checked. */
export type ScreenPath = (typeof SCREENS)[ScreenId]['path']

export const SCREEN_IDS = Object.keys(SCREENS) as readonly ScreenId[]

export const SCREEN_LIST: readonly Screen[] = SCREEN_IDS.map((id) => SCREENS[id])

/** Path lookup for code that only has an id — the command palette and the `g` chords. */
export function screenPath<Id extends ScreenId>(id: Id): (typeof SCREENS)[Id]['path'] {
  return SCREENS[id].path
}

const SCREEN_BY_PATH: ReadonlyMap<string, Screen> = new Map(
  SCREEN_LIST.map((screen) => [screen.path, screen]),
)

/** Resolves a location back to its screen. The shell needs this rather than route static
 *  data so the 404 page — which matches no route — can still be framed like a screen. */
export function screenByPath(pathname: string): Screen | undefined {
  const trimmed = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  return SCREEN_BY_PATH.get(trimmed === '' ? '/' : trimmed)
}

/** The shell configuration for a URL that matches nothing. Not a route, so it is not in
 *  `SCREENS`, but the frame still needs a nav state and a Sage panel to render. */
export const NOT_FOUND_SCREEN: ShellScreen = {
  id: 'not-found',
  title: 'Page not found',
  nav: null,
  layout: 'page',
  chat: { initial: 'closed', tries: [] },
}
