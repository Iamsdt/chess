/**
 * The widths the shell switches on, mirroring `prototype/redesign.html`. The layout is
 * decided in JavaScript rather than by media queries alone because the sidebar rail
 * depends on the screen's layout as well as on the viewport.
 */
export const SHELL_BREAKPOINTS = {
  /** At or below this the sidebar gives way to the bottom tab bar (prototype: 1023px). */
  tabBar: 1023,
  /** At or below this the Sage panel floats over the page instead of taking a column. */
  overlayChat: 1279,
} as const

/** Grid sizes from the prototype: a 236px sidebar (64px mini rail) and a 380px Sage column. */
export const SHELL_SIZES = {
  sidebar: 236,
  sidebarMini: 64,
  chatPanel: 380,
} as const
