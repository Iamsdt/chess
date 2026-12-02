import type { ComponentType, ReactNode, SVGProps } from 'react'

/** Props every nav icon accepts: the same shape the shell passed to lucide icons. */
export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children' | 'viewBox'>

/** Any component that renders an icon from `IconProps` (a chess icon or a lucide one). */
export type IconComponent = ComponentType<IconProps>

function make(name: string, body: ReactNode): IconComponent {
  function ChessIcon(props: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {body}
      </svg>
    )
  }
  ChessIcon.displayName = name
  return ChessIcon
}

/** Chess-vocabulary icons from `prototype/redesign.html` (the `ICON` map), 24px grid. */
export const PawnIcon = make(
  'PawnIcon',
  <>
    <circle cx="12" cy="6.5" r="2.8" />
    <path d="M9.8 10.6h4.4M10.4 10.8c.2 2.6-2.4 3.6-2.4 7.2h8c0-3.6-2.6-4.6-2.4-7.2M6.5 20.5h11" />
  </>,
)

export const KnightIcon = make(
  'KnightIcon',
  <>
    <path d="M6.5 20.5h11M8 20.5c.2-3.3 1.8-4.8 3.2-6.8-2 .6-3.6 1.8-5 2.3L4.8 13.5 9 7.8l.8-3.3 1.8 1.4c4.7.2 7.2 3.8 7 8.2l-.4 6.4" />
    <circle cx="11.8" cy="9.3" r=".5" />
  </>,
)

export const CrossedSwordsIcon = make(
  'CrossedSwordsIcon',
  <path d="M5 5l9.5 9.5M19 5l-9.5 9.5M3.5 20.5l3.2-3.2M20.5 20.5l-3.2-3.2M7.8 13.3l2.9 2.9M16.2 13.3l-2.9 2.9" />,
)

export const ToppledKingIcon = make(
  'ToppledKingIcon',
  <g transform="rotate(-32 12 12)">
    <path d="M12 3.5v3M10.5 5h3M7 20.5h10M7.5 20.5l-1-8c-.3-2.5 1.5-4.5 3.5-4.5h4c2 0 3.8 2 3.5 4.5l-1 8" />
  </g>,
)

export const ScoresheetIcon = make(
  'ScoresheetIcon',
  <>
    <rect x="5" y="3.5" width="14" height="17" rx="2" />
    <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
  </>,
)

export const BoardLensIcon = make(
  'BoardLensIcon',
  <>
    <rect x="3.5" y="3.5" width="10" height="10" rx="1.5" />
    <path d="M3.5 8.5h5v5M8.5 3.5v5h5" />
    <circle cx="15.5" cy="15.5" r="3.5" />
    <path d="M18 18l2.8 2.8" />
  </>,
)

export const CastleIcon = make(
  'CastleIcon',
  <>
    <path d="M4 7l1.5 1.5H8V4h8v4.5h2.5L20 7v13H4zM9 20v-4h6v4" />
    <path d="M10.5 4v2.5M13.5 4v2.5" />
  </>,
)

export const PeopleIcon = make(
  'PeopleIcon',
  <>
    <circle cx="8" cy="8" r="2.2" />
    <circle cx="16.5" cy="9.5" r="2.2" />
    <path d="M5 18.5c.2-3 1.2-4.2 3-4.2s2.8 1.2 3 4.2zM13.5 18.5c.2-3 1-4.2 3-4.2s2.8 1.2 3 4.2z" />
  </>,
)

export const TrendIcon = make(
  'TrendIcon',
  <>
    <path d="M3.5 17l5-5 3.5 3 8-8.5" />
    <path d="M15 6.5h5v5" />
  </>,
)

export const SettingsIcon = make(
  'SettingsIcon',
  <>
    <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="8" cy="17" r="2" />
  </>,
)

export const MoreIcon = make(
  'MoreIcon',
  <>
    <circle cx="5" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
  </>,
)

export const BulbIcon = make(
  'BulbIcon',
  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />,
)

/** Open book, for Learn (which a later step removes). */
export const BookIcon = make(
  'BookIcon',
  <path d="M12 6.5C10.5 5 8 4.5 4 4.5v13c4 0 6.5.5 8 2 1.5-1.5 4-2 8-2v-13c-4 0-6.5.5-8 2zM12 6.5v13" />,
)
