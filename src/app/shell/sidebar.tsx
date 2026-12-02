import { Link } from '@tanstack/react-router'
import { Crown } from 'lucide-react'
import { lazy, Suspense } from 'react'

import { cn, SimpleTooltip } from '@/design'
import { SettingsIcon } from '@/design/icons/chess-icons'

import { importLazy } from '../lazy-import'
import { NAV_GROUPS, SETTINGS_NAV_ITEM, chordHint, type NavItem } from '../navigation'
import { screenPath } from '../screens'

import type { ShellScreen } from '../screens'

const importSidebarLive = () => importLazy(() => import('./sidebar-live'))

const ProfileLabel = lazy(async () => ({ default: (await importSidebarLive()).ProfileLabel }))

export interface SidebarProps {
  screen: ShellScreen
  /** Icon rail: labels, group headings and badges step aside; tooltips carry the names. */
  mini: boolean
}

const itemClass =
  'relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-border aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2 aria-[current=page]:before:-left-2.5 aria-[current=page]:before:w-[3px] aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary aria-[current=page]:[&_svg]:text-accent-foreground'

function NavBadgeMark({ item, mini }: { item: NavItem; mini: boolean }) {
  if (!item.badge) return null
  if ('dot' in item.badge) {
    return <span className="ml-auto size-2 shrink-0 rounded-full bg-cta" aria-hidden="true" />
  }
  if ('label' in item.badge) {
    return (
      <span className={cn('badge badge-soft ml-auto shrink-0', mini && 'hidden')}>
        {item.badge.label}
      </span>
    )
  }
  return (
    <span
      className={cn(
        'ml-auto rounded-full bg-destructive-soft px-2 font-mono text-[11px] font-medium text-destructive',
        mini && 'absolute top-1.5 right-2 size-2 overflow-hidden p-0 text-[0px]',
      )}
      {...(mini ? { 'aria-hidden': true } : {})}
    >
      {item.badge.count}
    </span>
  )
}

function NavLink({ item, screen, mini }: { item: NavItem; screen: ShellScreen; mini: boolean }) {
  const label = `${item.label} · ${chordHint(item)}`
  const link = (
    <Link
      to={screenPath(item.screen)}
      className={cn(itemClass, mini && 'justify-center px-0')}
      {...(mini ? { 'aria-label': item.label } : {})}
      {...(screen.nav === item.id ? { 'aria-current': 'page' as const } : {})}
    >
      <item.icon className="size-[18px] shrink-0" aria-hidden="true" />
      {mini ? null : <span className="truncate">{item.label}</span>}
      <NavBadgeMark item={item} mini={mini} />
    </Link>
  )
  return mini ? (
    <SimpleTooltip content={label} side="right">
      {link}
    </SimpleTooltip>
  ) : (
    link
  )
}

/** The prototype's left column: brand, grouped navigation, then Settings and the profile.
 *  `aria-current` follows the screen's nav group, so the solver still highlights Puzzles.
 *  It sits on the page background; the frame beside it is the raised panel. */
export function Sidebar({ screen, mini }: SidebarProps) {
  return (
    <aside
      className="flex min-h-0 flex-col overflow-x-hidden overflow-y-auto px-2.5 pt-3.5 pb-3"
      aria-label="Sidebar"
    >
      <Link
        to="/"
        className={cn('flex items-center gap-2.5 pb-[18px]', mini ? 'justify-center' : 'px-1')}
        aria-label="Chess King home"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Crown className="size-[18px]" aria-hidden="true" />
        </span>
        {mini ? null : (
          <span className="text-[15px] font-semibold tracking-tight whitespace-nowrap">
            Chess King
          </span>
        )}
      </Link>

      <nav className="flex flex-col gap-3.5" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label ?? 'primary'} className="flex flex-col gap-0.5">
            {group.label !== undefined && !mini ? (
              <div className="px-2.5 pb-1.5 text-[11.5px] whitespace-nowrap text-faint">
                {group.label}
              </div>
            ) : null}
            {group.label !== undefined && mini ? (
              <div className="mx-2.5 mb-2.5 h-px bg-border" aria-hidden="true" />
            ) : null}
            {group.items.map((item) => (
              <NavLink key={item.id} item={item} screen={screen} mini={mini} />
            ))}
          </div>
        ))}
      </nav>

      <div className="min-h-4 flex-1" />

      <div className="flex flex-col gap-1">
        <SimpleTooltip
          content={mini ? `Settings · ${chordHint(SETTINGS_NAV_ITEM)}` : ''}
          side="right"
        >
          <Link
            to={screenPath(SETTINGS_NAV_ITEM.screen)}
            className={cn(itemClass, mini && 'justify-center px-0')}
            aria-label="Settings"
            {...(screen.nav === SETTINGS_NAV_ITEM.id ? { 'aria-current': 'page' as const } : {})}
          >
            <SettingsIcon className="size-[18px] shrink-0" aria-hidden="true" />
            {mini ? null : <span className="truncate">Settings</span>}
          </Link>
        </SimpleTooltip>
        <Link
          to="/settings"
          className={cn(
            'flex min-w-0 items-center gap-2.5 rounded-lg px-1.5 py-2 hover:bg-secondary',
            mini && 'justify-center',
          )}
          aria-label="Profile and settings"
        >
          <Suspense
            fallback={<span className="avatar size-8 bg-primary text-primary-foreground">·</span>}
          >
            <ProfileLabel compact={mini} />
          </Suspense>
        </Link>
      </div>
    </aside>
  )
}
