import { useEffect } from 'react'

import { useHasProfile } from '@/data'

import {
  EXEMPT_PREFIXES,
  PROFILE_SEEN_KEY,
  readFlag,
  SETUP_PROMPTED_KEY,
  writeFlag,
} from './first-run-flag'
import { router as appRouter } from './router'

export { SETUP_PROMPTED_KEY } from './first-run-flag'

interface FirstRunGuardProps {
  readonly router?: typeof appRouter
  /** Called once the guard knows where this load ends up, so the app can be shown. */
  readonly onSettled?: () => void
}

/**
 * Sends a brand-new browser to first-run setup, once.
 *
 * "New" means there is no profile row. Once is a promise to the user: if they leave setup
 * without finishing, the app opens normally from then on and Settings can replay it.
 * Loaded on demand, because it reads the database and the first download should not.
 */
export function FirstRunGuard({ router = appRouter, onSettled }: FirstRunGuardProps) {
  const hasProfile = useHasProfile()

  useEffect(() => {
    if (hasProfile === undefined) return
    if (hasProfile) {
      writeFlag(PROFILE_SEEN_KEY)
      onSettled?.()
      return
    }
    const path = router.state.location.pathname
    if (readFlag(SETUP_PROMPTED_KEY) || EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))) {
      onSettled?.()
      return
    }
    writeFlag(SETUP_PROMPTED_KEY)
    void router.navigate({ to: '/onboarding', replace: true }).finally(() => onSettled?.())
  }, [hasProfile, router, onSettled])

  return null
}
