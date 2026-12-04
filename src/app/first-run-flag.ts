/**
 * The synchronous half of the first-run check, kept free of imports so the app shell can
 * read it before first paint without pulling the database into the first download.
 */

/** Set once the person has been shown setup, so skipping it is respected from then on. */
export const SETUP_PROMPTED_KEY = 'ck-setup-prompted'

/** Set once a profile has been seen in this browser: the shell can paint without waiting. */
export const PROFILE_SEEN_KEY = 'ck-profile-seen'

/** Screens that must open as linked, even on a first visit: a shared challenge is the point
 *  of the link, and the dev tools are for developers. */
export const EXEMPT_PREFIXES = ['/onboarding', '/share', '/dev'] as const

export function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    // Storage blocked: treat as unset.
    return false
  }
}

export function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // Storage blocked: the guard still runs once per page load.
  }
}

/**
 * Whether this load may be redirected to setup. While it is, the app stays hidden, so a
 * new visitor does not see the shell paint and then jump to onboarding (a layout shift
 * Lighthouse measured at 0.2). Returning visitors and exempt links paint at once.
 */
export function firstRunUndecided(pathname: string): boolean {
  if (readFlag(SETUP_PROMPTED_KEY) || readFlag(PROFILE_SEEN_KEY)) return false
  return !EXEMPT_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

/**
 * Landing on setup directly (a link, or the reload after "Clear all data") is being shown
 * it, so leaving it must not bounce the person back. Needs no database, so the app calls
 * it at start instead of waiting for the lazy guard.
 */
export function markSetupShownOnLanding(pathname: string): void {
  if (pathname.startsWith('/onboarding')) writeFlag(SETUP_PROMPTED_KEY)
}
