# Kattangal Guesser

A five-round geography game set around Kattangal, Kerala. The current prototype uses map memory challenges with sample coordinates. Photo rounds are planned.

## Play locally

Open index.html in a browser with internet access for Leaflet and OpenStreetMap tiles. Memorize the orange target, hide it, then tap to place or adjust the blue marker. Confirm to reveal the distance and points. Play again for a new selection.

## Design

- app.js handles map events and transitions between study, guess, result and summary. Only confirmation records a score.
- game.js shuffles a copy of the location list with Fisher-Yates and takes five distinct entries. Haversine distance gives the error in metres.
- A perfect guess earns 5,000 points. Each 250 metres halves the unrounded score, keeping short local distances meaningful. Maximum total is 25,000.

## Test

Run `node practice.test.js` with Node.js. The test simulates five rounds and replay with a mock map. Check map loading and touch controls separately in a browser.
The landing page uses an AI-generated Kerala-inspired illustration. Start Game opens play.html. How to Play uses a native HTML dialog.
