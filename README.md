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

## Private multiplayer

[Play with friends](https://kattangal-guesser.vercel.app/battle.html). Create a room and share the six-character code. Two to six players choose nicknames, avatars and preferred colours. The server assigns a free colour on conflicts. Copy the code or invite link. Guests ready up and the host selects a 15, 30, 45 or 60 second guess window. Only the host can start. Use separate devices or separate browser sessions to test. Refresh the same tab to recover your seat. A disconnected seat remains reserved, including the host seat. If the host leaves before starting, create a new room.

Each game draws five distinct sample targets from the combined area. Every player gets 10 seconds to study, the selected time to lock one pin and 8 seconds to review. The last lock immediately starts review. Unconfirmed guesses get zero. The server computes Haversine distance and points from the pin and the stored target, ignoring client scores. The final ranking allows ties. Select R1 through R5 to inspect the pins. Room results are separate from the solo leaderboard.

### How synchronization works

- battle.js connects to /api/rooms using WebSockets. The client sends create or join with a random session token, then start or guess with the round index and pin coordinates. A join with the same token recovers an existing seat.
- rooms.js derives the phase and round from the server start timestamp and saved early reveal times. The browser countdown is approximate. The server checks the deadline when processing a pin. Other pins are withheld until review. Memory mode must reveal the answer in the study phase, so this is casual play.
- api/rooms.js serializes changes within one process. Conditional Blob writes guard against concurrent changes from different instances. Updates broadcast directly to local sockets. Other instances refresh each active room about once per second, so plan for some latency and storage operations. The final standings keep the socket open so players can vote for a rematch. A unanimous vote restores the lobby with the same seats and timer. The host starts a fresh match.
- Private room records include nicknames, avatar and colour choices, hashed seat tokens and selected pins. No GPS access is requested. Rooms expire after 20 minutes in the lobby or 15 minutes from start. Active expired rooms are removed. Creating a room also checks a page of records for files untouched for over an hour. Cleanup is opportunistic and old records may remain until later games.

### Local multiplayer

Use Node.js 24 and run npm install, then npm test. Run node api/rooms.js without cloud credentials for a loopback WebSocket server with in-memory rooms. Open battle.html directly in two browsers with internet access for Leaflet. For a scripted two-client test run node smoke.rooms.js in a second terminal. This takes about 15 seconds. The optional WebSocket URL argument targets a deployed backend and creates a real temporary room.

The hosted game requires Fluid Compute and a private Vercel Blob store with BLOB_READ_WRITE_TOKEN configured server-side. Include rooms.js, game.js, api/rooms.js, package.json and the client files in deployments. Keep credentials and personal notes out of deployment bundles.
Use the emoji strip during study, guessing and review. Reactions show the sender for up to four seconds. The server limits each player to one reaction every two seconds and keeps only their latest reaction in the temporary room record.
## Panorama preview
Open viewer.html to try a partial panorama using the sample illustration or a local image. Drag, pinch, scroll or use arrow keys and +/- to navigate. Press 0 to reset. Map pins show coordinates without submitting scores. Images are opened through local object URLs. Photo rounds still need real images paired with verified camera positions.

## Player profiles

[Open your profile](https://kattangal-guesser.vercel.app/profile.html) to register, sign in, choose an avatar or delete your account. Guest play works without registration. Pick a public-facing username because it prefills the editable room nickname. Names in rooms are display labels. No public account directory or email recovery is provided.

- Accounts require the HTTPS deployment and a private Blob store. Usernames are unique ignoring case. Node scrypt uses a per-account random salt. A seven-day HttpOnly session cookie holds an opaque token. Only token digests are stored on the server. Sign-out revokes one session. The latest five sessions may be active. Five consecutive wrong passwords pause login for ten minutes.
- GET /api/account returns the signed-in profile or null. Same-origin JSON POST requests support register, login, logout, avatar, solo and delete. Do not send passwords in URLs or commit credentials. For a larger public audience add upstream rate limits, recovery and a transactional account database.
- The profile shows the 30 most recent finished games and lifetime totals. Solo practice trusts reported distances. Multiplayer uses server results tied to a seat when joining a room. Remain connected through the final standings so results can be saved. Ties count as played, not won. Average error excludes missing pins.
- Deletion removes the account including sessions and history. Anonymous leaderboard scores, browser-local bests and temporary room records are separate.
- Run node accounts.test.js for the in-memory account tests. Production deploys also need accounts.js, api/account.js, profile.html, profile.js and profile.css.
Photo game in viewer.html lets one player select at least five local images and mark each camera position, then hand the device to a friend. Five random rounds are scored locally. Refreshing discards the set. These personal games are excluded from online rankings.
Rematch invitations appear on the results screen. Leave room announces departure. A lost connection has a ten-second grace period after detection, then the seat is marked left. All original players must be connected to rematch. Run node rematch.test.js against the local room server for a full two-player rematch and departure test.
Use node rematch.test.js ws://127.0.0.1:8192 6 to check all six seats, including every saved pin, the fifth review, rematch and departure. Room snapshots use compressed binary storage and conditional writes. The server groups concurrent guesses and votes in short batches.

## Photo difficulty and QR invites

Choose Photo game on the home page to see the number of distinct published locations available at each difficulty. On the admin page, assign Easy to familiar landmarks, Medium to less obvious views, and Hard to subtle clues. Each selected level needs five different spots. Mixed combines all published levels. The daily challenge keeps one shared set for everyone.

In a private lobby, only the host can set photo difficulty. When fewer than five locations are published overall, Mixed uses map practice. Select Show QR code to share the room link. Guests scan it with their camera, choose a nickname and tap Join room. The code is generated in the browser with qrcode-generator 1.4.4 by Kazuhiko Arase (MIT, vendored in vendor/qrcode.js). Only share invitations with intended players.
