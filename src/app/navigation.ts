import {
  BoardLensIcon,
  BookIcon,
  CastleIcon,
  CrossedSwordsIcon,
  KnightIcon,
  PawnIcon,
  PeopleIcon,
  ScoresheetIcon,
  SettingsIcon,
  ToppledKingIcon,
  TrendIcon,
  type IconComponent,
} from '@/design/icons/chess-icons'

import type { NavId, ScreenId } from './screens'

/** A count, a dot or a short tag beside a sidebar entry. Counts are static until S15
 *  supplies real numbers; the tag marks a section held back from this release. */
export type NavBadge =
  { readonly count: number } | { readonly dot: true } | { readonly label: string }

export interface NavItem {
  readonly id: NavId
  readonly label: string
  readonly icon: IconComponent
  readonly screen: ScreenId
  /** The letter that follows `g` in the navigation chord. */
  readonly key: string
  readonly badge?: NavBadge
}

export interface NavGroup {
  /** Small heading above the group; the first group has none, as in the prototype. */
  readonly label?: string
  readonly items: readonly NavItem[]
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    items: [
      { id: 'home', label: 'Today', icon: PawnIcon, screen: 'today', key: 'h' },
      { id: 'play', label: 'Play', icon: KnightIcon, screen: 'play-setup', key: 'p' },
      { id: 'puzzles', label: 'Puzzles', icon: CrossedSwordsIcon, screen: 'puzzles', key: 'z' },
      {
        id: 'learn',
        label: 'Learn',
        icon: BookIcon,
        screen: 'learn',
        key: 'l',
      },
      {
        id: 'mistakes',
        label: 'Mistakes',
        icon: ToppledKingIcon,
        screen: 'mistakes',
        key: 'm',
        badge: { count: 7 },
      },
    ],
  },
  {
    label: 'Library',
    items: [
      { id: 'games', label: 'My games', icon: ScoresheetIcon, screen: 'games', key: 'g' },
      { id: 'analysis', label: 'Analysis', icon: BoardLensIcon, screen: 'analysis', key: 'a' },
      { id: 'openings', label: 'Openings', icon: CastleIcon, screen: 'openings', key: 'o' },
    ],
  },
  {
    label: 'You',
    items: [
      {
        id: 'friends',
        label: 'Friends',
        icon: PeopleIcon,
        screen: 'friends',
        key: 'f',
        badge: { label: 'Soon' },
      },
      { id: 'progress', label: 'Growth', icon: TrendIcon, screen: 'progress', key: 'w' },
    ],
  },
]

/** Settings sits in the sidebar footer rather than the groups, as in the prototype. */
export const SETTINGS_NAV_ITEM: NavItem = {
  id: 'settings',
  label: 'Settings',
  icon: SettingsIcon,
  screen: 'settings',
  key: 's',
}

export const NAV_ITEMS: readonly NavItem[] = [
  ...NAV_GROUPS.flatMap((group) => group.items),
  SETTINGS_NAV_ITEM,
]

/** The four entries the tab bar shows; a fifth, More, opens the command palette. */
export const BOTTOM_NAV_IDS = ['home', 'play', 'puzzles', 'analysis'] as const

export const BOTTOM_NAV_ITEMS: readonly NavItem[] = BOTTOM_NAV_IDS.map((id) => {
  const item = NAV_ITEMS.find((candidate) => candidate.id === id)
  if (!item) throw new Error(`Bottom nav references an unknown sidebar entry: ${id}`)
  return item
})

/** `g` followed by one of these letters jumps to a screen. */
export const NAV_CHORDS: ReadonlyMap<string, ScreenId> = new Map(
  NAV_ITEMS.map((item) => [item.key, item.screen]),
)

/** The hint the palette and tooltips print, e.g. `g h`. */
export function chordHint(item: NavItem): string {
  return `g ${item.key}`
}
