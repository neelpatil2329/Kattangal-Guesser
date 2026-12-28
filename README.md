# Kattangal Guesser

[Play map practice](https://kattangal-guesser.vercel.app/)

This practice build uses sample coordinates around Kattangal and NIT Calicut. The location photo viewer is pending original panoramas. The illustrated home screen is AI-generated.

## Play

Choose Start Game. Game modes lets you switch from Kattangal to Campus or Mixed and optionally start a 30-second sprint. Mixed draws three town and two campus positions. Each game has five distinct targets.

Study the orange marker, hide it, then tap to place or move a blue pin. Expand the map for precision. Confirm to reveal both pins and the distance. The sprint clock starts after hiding the marker. At expiry the last pin counts, or zero without a pin. Select any round in the final breakdown to revisit its map.

## Run and test

Open index.html with an internet connection for Leaflet and OpenStreetMap tiles. The local file version saves personal bests in browser storage when available. The shared leaderboard needs the hosted API.

Run `node practice.test.js` and `node scores.test.js` in Node.js 24. These simulate interactions with a mock map and check API validation. For the full backend, install the package dependencies and run Vercel dev with a private Blob store connected to the project. Keep BLOB_READ_WRITE_TOKEN server-side.

## How it works

- game.js shuffles a copy of the location list with Fisher-Yates. Haversine gives the error in metres. Each additional 250 metres halves the score from a maximum of 5,000 before rounding.
- app.js separates study, guess, result and summary. Round records contain the target, guess, distance and score so replaying a result never awards points. A deadline keeps the countdown accurate even if the browser delays a tick.
- GET /api/scores?mode=Campus-30 returns the top five anonymous totals. POST to that route with JSON such as `{"rounds":[500,600,700,800,900]}` submits a completed game. Keys combine Kattangal, Campus or Mixed with free or 30. The server validates five integer scores in the range 0–5000. It receives no player names or guessed coordinates. Scores are client-reported and can be manipulated.
- Private Vercel Blob storage holds one top-five list per mode. Conditional writes retry when concurrent submissions change the same list. Browser personal bests remain separate.
- Production was deployed directly to Vercel. GitHub pushes do not trigger deployments yet.
