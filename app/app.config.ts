/**
 * Nuxt UI theme: the Chronovault colours. Gold as the primary colour (buttons,
 * links, the current track), spectral blue as the secondary one (the played
 * part of the waveform, like the strings of the logo), night blue for the
 * neutrals (backgrounds, borders, text).
 *
 * The three scales are defined in app/assets/css/main.css (`--color-gold-*`,
 * `--color-spectral-*`, `--color-night-*`), which also picks the step of each
 * scale the light and dark themes use.
 */
export default defineAppConfig({
  ui: {
    colors: {
      primary: 'gold',
      secondary: 'spectral',
      neutral: 'night',
    },
    // UMain's own minimum height (a screen less the header, in 100vh) ignores the room the
    // layouts keep at the bottom for the phones' tab bar and the player bar: every page was that
    // room taller than the screen, and pages with little in them scrolled to empty space. The
    // layouts are already a column at least as tall as the screen, whose main part takes the rest
    // (`min-h-dvh`, `flex-1`).
    main: {
      base: 'min-h-auto',
    },
  },
})
