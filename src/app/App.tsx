import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useState } from 'react'

import { ThemeProvider, Toaster, TooltipProvider } from '@/design'
import { PwaRuntime } from '@/pwa'

import { AppearanceSync } from './appearance-sync'
import { firstRunUndecided, markSetupShownOnLanding } from './first-run-flag'
import { router } from './router'

const BackgroundWork = lazy(async () => ({
  default: (await import('./background-work')).BackgroundWork,
}))

const FirstRunGuard = lazy(async () => ({
  default: (await import('./first-run-guard')).FirstRunGuard,
}))

/** One client for the whole app. Worker calls (engine, import, analysis) are the async
 *  boundary this exists for; feature sprints add the queries. */
const queryClient = new QueryClient({
  defaultOptions: {
    // Local work — IndexedDB and workers — is cheap to repeat but never changes behind
    // our back, so refetching on window focus is pure noise here.
    queries: { refetchOnWindowFocus: false, retry: 1 },
  },
})

/** Never keep the app hidden longer than this, even if the database never answers. */
const REVEAL_FALLBACK_MS = 3000

/**
 * Hides the page while a first visit may still be sent to setup. The class goes on before
 * the first paint (layout effect), and comes off when the guard settles or the fallback fires.
 */
function useHideUntilFirstRunSettled(): () => void {
  const [hidden, setHidden] = useState(() => firstRunUndecided(window.location.pathname))
  useEffect(() => {
    markSetupShownOnLanding(window.location.pathname)
  }, [])
  const reveal = useCallback(() => {
    setHidden(false)
  }, [])

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('ck-first-run-pending', hidden)
    if (!hidden) return
    const timer = window.setTimeout(reveal, REVEAL_FALLBACK_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [hidden, reveal])

  return reveal
}

/** The application root: appearance, async cache, routing and the toast outlet. */
export function App() {
  const reveal = useHideUntilFirstRunSettled()
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={300}>
          <AppearanceSync />
          <Suspense fallback={null}>
            <FirstRunGuard onSettled={reveal} />
            <BackgroundWork />
          </Suspense>
          <RouterProvider router={router} />
        </TooltipProvider>
        <PwaRuntime />
        <Toaster position="bottom-center" />
      </QueryClientProvider>
    </ThemeProvider>
  )
}
