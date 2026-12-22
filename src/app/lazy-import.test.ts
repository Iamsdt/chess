import { afterEach, expect, it, vi } from 'vitest'

import { importLazy } from './lazy-import'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('lets module initialization errors reach the error boundary without reloading', async () => {
  const reload = vi.fn(() => {
    throw new Error('Unexpected reload')
  })
  vi.stubGlobal('window', { location: { reload } })
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() })
  const error = new Error('Screen setup failed')

  await expect(importLazy(() => Promise.reject(error))).rejects.toBe(error)
  expect(reload).not.toHaveBeenCalled()
})

it.each([
  'Failed to fetch dynamically imported module: /assets/screen.js',
  'Importing a module script failed.',
  'error loading dynamically imported module: /assets/screen.js',
  'Unable to preload CSS for /assets/screen.css',
])('reloads once for %s', async (message) => {
  const reload = vi.fn()
  const storage = new Map<string, string>()
  vi.stubGlobal('window', { location: { reload } })
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  const error = new TypeError(message)

  void importLazy(() => Promise.reject(error))
  await Promise.resolve()

  expect(reload).toHaveBeenCalledTimes(1)
  await expect(importLazy(() => Promise.reject(error))).rejects.toBe(error)
  expect(reload).toHaveBeenCalledTimes(1)
})
