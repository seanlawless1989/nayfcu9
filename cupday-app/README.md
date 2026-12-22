# Cupday (iPhone app)

A free football tournament manager: set up groups, build a timed schedule across pitches, type scores in on the day,
and the group tables and knockout bracket fill in by themselves. It has a spectator view, a big-screen view for a TV,
a "running late" button and a switch that hides scores for FA mini-soccer (U7 to U11).

- Everything is in `www/index.html` (one page, no build step). Fonts are bundled in `www/fonts/` so it works with no signal.
- Data is saved only on the phone (localStorage). No accounts, no server, nothing collected.
- Bundle ID `club.touchlinetales.cupday`, iPhone only, published under the same Apple developer account as Touchline Tales.
- Icon and splash sources are in `assets/`; `npm run assets` remakes every size.

## Building a release

Actions > "Build the Cupday iPhone app" > Run workflow, with a build number one higher than last time. It uses the same
App Store Connect secrets as the Touchline Tales app (`APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8_B64`).
The build shows in App Store Connect > Cupday > TestFlight after Apple's processing.

To try it in a browser, open `www/index.html`.
