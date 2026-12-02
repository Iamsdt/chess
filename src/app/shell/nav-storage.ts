/** The sidebar's full/mini choice. Same `ck-` prefix as the Sage panel's preference. */
const NAV_STORAGE_KEY = 'ck-nav'

export type StoredNavState = 'full' | 'mini'

/** Storage throws in private modes and sandboxed frames, so every access is guarded. */
export function readStoredNavState(): StoredNavState | null {
  try {
    const value = localStorage.getItem(NAV_STORAGE_KEY)
    return value === 'full' || value === 'mini' ? value : null
  } catch {
    return null
  }
}

export function writeStoredNavState(state: StoredNavState): void {
  try {
    localStorage.setItem(NAV_STORAGE_KEY, state)
  } catch {
    // A preference we cannot persist is not worth failing a render over.
  }
}
