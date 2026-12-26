# Overhaul: security, bugs, UI/UX, design system

One checkout, disjoint file ownership. No code comments (CI blocks them). Tests, lint and the running app are checked in the WSL mirror `~/the-box-overhaul`.

- [x] A. Classic backend integrity: security 1-4, 8, 13; classic 1, 2, 3, 4, 7, 8 (server), 19 (challenge), 20
- [x] B. Backend periphery: security 5, 6, 7 (limiter), 9-12, 14-20; classic 6, 18, 19 (referral), low items
- [x] C. Geo, GeoGamers, admin, workers: geo report 1-20 and smaller bugs
- [x] D. Classic frontend: #394, #426, classic 5, 8-17, low items; service worker cache
- [x] E. Design system, fonts, SVG and icon assets, a11y: design report F1-F25
- [x] F. Dependencies, Node pin, Docker privileges, compose hardening
- [x] Verify: lint, build, typecheck, unit tests, migrations on Postgres, app driven in a browser (before/after)
- [x] PR, CI, merge

## Decisions

- Classic guests keep seeing their answers at the end of a game: a throwaway account gives the same access, so hiding them would only hurt real guests.
- Scores already rewritten by the nightly job cannot be recomputed (precision and second chance are not stored).
- Admin geo reset returns 409 when GeoGamers history depends on the maps; it never deletes player history.
- The server clock keeps running when the tab is closed: a position left open for more than 45 s is lost.
- better-auth 1.4 to 1.7 goes in its own PR: no known advisory is reachable with the plugins in use.

## Review

- Two migrations. The tier-session merge ran on 160,000 duplicated sessions and 800,000 guesses in 58 s with no loss.
- Umami was loaded for everyone although the privacy policy says it needs consent. It now loads only in production and after consent, and the footer lets players change their choice.
- The 2FA QR code sent the TOTP secret to a public QR service. It is now drawn in the browser.
- Legal pages showed today's date as their last update. They now carry real dates.

## Left for a decision

- Reactivation emails and evening nudges select `user.locale`, a column no migration creates, so they fail. Fixing the query would start emailing real players.
- The recurring geo ingest tick always scans the 25 lowest game ids. Rotating it would spread requests to more third-party pages.
- Prefetched images can be viewed before the clock starts.
