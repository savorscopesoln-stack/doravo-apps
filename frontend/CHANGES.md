# Doravo Core landing page: v3 (animated)

Drop these files into your repo at the same paths (they overwrite the old ones):

| File | Status |
|---|---|
| `src/pages/Landing.jsx` | **replaced**: same logic, SEO, menu and a11y; new markup |
| `src/config/landingStyles.js` | **replaced**: new visual system + animations |
| `src/components/LandingFx.jsx` | **new**: icons, hero visual, scroll reveal, particles |
| `public/assets/hero-student-cutout.webp` | **new**: transparent student cut-out (117 KB) |

**Unchanged:** `landingContent.js`, `prerender-landing.mjs`, `index.html`, `robots.txt`,
`sitemap.xml`, `llms.txt`, `package.json`. No new dependencies.

## What's new
- **Hero:** cream background with a maroon wave and gold lines that draw themselves in, a glowing orb with
  spinning rings, the student cut-out (rises in, then "breathes"), gold particles and mouse parallax.
- **Floating product cards:** each one shows a real feature, with no invented stats: a live exam countdown,
  "Token locked: one device per exam", "Answer saved", a marking-progress ring, "Results → report cards"
  bars, and a gold ribbon naming Asumbi, Eregi and Kwale TTC.
- **Gold shimmer** on key phrases; a sheen on the gold CTA buttons.
- **Module ticker:** a maroon band under the hero, scrolling through every module name.
- **Scroll reveals** on every section: cards stagger in, module chips cascade, the facts table slides in,
  the e-assessment step line fills step by step, and the "How it works" connector draws across.
- **Dark maroon sections** (Proof, Security) with gold seals, gold icons and glass cards.
- **Branding demo:** the mock login screen cycles through school colours to show white-labelling.
- **Icons** on modules, roles, trust, steps and how-it-works. They are inline SVG, so no extra library.
- **Polish:** the header tightens and gains a shadow on scroll, nav links get a gold underline, FAQ cards
  animate, the WhatsApp button pulses, and the CTA panel has swooshes and particles.

## Things that did NOT change (on purpose)
- The H1 text ("School management software with online exams built in."), all copy, the `#answer-def`
  speakable block, the JSON-LD and the meta tags are identical, so SEO/AEO are unaffected.
- The prerender still works. All motion starts in effects, and `[data-reveal]` items are only hidden after JS
  adds `.fx-on`, so crawlers and no-JS visitors see the full page.
- No popups or scrims. The full-screen menu and the chat component classes are kept.
- `prefers-reduced-motion` turns every animation off and shows the final state.

## Notes
- Fonts: headings now use **Montserrat** (to match the poster); body text stays Manrope. Both load via the
  existing `@import` in `landingStyles.js`.
- `hero-student.jpg` is no longer used by the landing page. Keep it or delete it.
- Run `npm run check:ui` before deploying. I couldn't run your `scripts/check-ui-rules.mjs` because it
  wasn't included. If it flags anything, send me the output.
