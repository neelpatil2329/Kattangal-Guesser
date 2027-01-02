# KattangalGuessr

**How well do you know Kattangal and the NIT Calicut campus?** Find where the photographer stood in five real photos. Look for a familiar shop sign, a bend in the road or a campus landmark, then place your pin on the map.

[**Play the photo game**](https://kattangal-guesser.vercel.app/viewer.html?play) · [Daily challenge](https://kattangal-guesser.vercel.app/daily.html) · [Play with friends](https://kattangal-guesser.vercel.app/battle.html) · [Leaderboard](https://kattangal-guesser.vercel.app/leaderboard.html)

[![KattangalGuessr homepage in the daytime theme with all four game modes](homepage.png)](https://kattangal-guesser.vercel.app/)

Built for the GDSC web development induction project using HTML, CSS, JavaScript and Node.js.

## Try a round

1. Open the [photo game](https://kattangal-guesser.vercel.app/viewer.html?play) and choose **Mixed**. No account is required.
2. Drag to look around. Pinch, scroll or use the zoom buttons to inspect a clue. Reset returns to 1×.
3. Select **Place a pin**. Tap the map to guess where the camera was. You can move the pin until you confirm.
4. Compare your blue pin with the orange camera position. The game shows the distance in metres and your points. After five rounds, the scorecard highlights your best round.

## Game modes

| Mode | How it works |
| --- | --- |
| [Photo game](https://kattangal-guesser.vercel.app/viewer.html?play) | Play five different locations from a collection of 44 original photos. |
| [Daily challenge](https://kattangal-guesser.vercel.app/daily.html) | Sign in for one attempt at the same five photos as everyone else. Resume saved rounds, build a streak and choose whether to appear on the daily board. A new set starts at midnight in India. |
| [Multiplayer](https://kattangal-guesser.vercel.app/battle.html) | Invite 2–6 players with a room code, link or QR code. Everyone sees the same clues and plays against the same clock. |
| [Map practice](https://kattangal-guesser.vercel.app/play.html) | Memorise the orange dot and try to place your pin where it was. Choose Campus, Kattangal or Mixed. |

The live collection has **23 Easy, 18 Medium and 3 Hard** locations. Each difficulty needs five distinct locations for a full game. Hard photos appear in Mixed until two more Hard locations are added.

### Playing with friends

Create a room, share the invitation and wait for guests to mark themselves ready. The host chooses the difficulty and gives players 15, 30, 45 or 60 seconds to guess. Before guessing, you have 10 seconds to look at a photo or remember the orange dot on a map. Confirm your pin before time runs out to earn points.

The server starts the review early when everyone confirms. Refresh the same tab to reclaim a disconnected seat. All players must be connected for a rematch.

### Scoring

Each round is worth up to **5,000 points** for a total of **25,000**. Every extra 250 metres halves the score before rounding.

| Distance from the camera | 0 m | 250 m | 500 m | 1,000 m |
| --- | ---: | ---: | ---: | ---: |
| Points | 5,000 | 2,500 | 1,250 | 313 |

[game.js](game.js) uses the Haversine formula to calculate distance between coordinates and a Fisher–Yates shuffle to select five locations. The scoring formula is `Math.round(5000 * 2 ** (-metres / 250))`.

## Run locally

Use Node.js 24, npm and Git. The game uses plain JavaScript and needs no frontend build step.

```sh
git clone https://github.com/neelpatil2329/Kattangal-Guesser.git
cd Kattangal-Guesser
npm install
npm test
```

Open **play.html** in a browser for map practice. Internet access is needed for the map tiles. To make a personal photo game, open **viewer.html**, select **Photo game**, choose at least five photos and mark each camera position. Pass the device to a friend. Local photos stay in the tab and are discarded on refresh.

### Test multiplayer locally

Run the following without cloud credentials in one terminal.

```sh
node api/rooms.js
```

Open **battle.html** directly from disk in two separate browser sessions. The local WebSocket server listens on `ws://127.0.0.1:8192` and keeps rooms in memory. Mixed uses map clues when the photo library is unavailable.

Run either integration test in a second terminal while the server is running.

```sh
node smoke.rooms.js
node rematch.test.js
```

The smoke test checks two players joining, shared clues, guesses, reactions, reconnection and scoring. The rematch test covers another game and player departure.

## How the project fits together

| Files | Responsibility |
| --- | --- |
| [viewer.js](viewer.js), [viewer.css](viewer.css) | Photo controls, map pins, round progress and the final scorecard |
| [library.js](library.js), [api/photos.js](api/photos.js) | Published photo selection, difficulty filters and image delivery |
| [daily.js](daily.js), [api/daily.js](api/daily.js) | Daily photo set, round order and server scoring |
| [battle.js](battle.js), [rooms.js](rooms.js), [api/rooms.js](api/rooms.js) | WebSocket connections, shared deadlines, scores and reconnects |
| [accounts.js](accounts.js), [achievements.js](achievements.js), [rankings.js](rankings.js) | Profiles, game history, streaks and rankings |
| [theme.js](theme.js), [polish.css](polish.css) | Morning, day, sunset and night themes based on local time in Kattangal or the player's selection |

### Hosted features and privacy

The [live game](https://kattangal-guesser.vercel.app/) runs on Vercel. The hosted photo library, accounts, daily progress and shared rankings use private Vercel Blob storage. The repository excludes the original photo collection, private location catalogue and credentials.

For a separate deployment, connect a private Blob store and make `BLOB_READ_WRITE_TOKEN` available to the server. Register the intended administrator first, then set `KG_ADMIN_NAME` to that account's lowercase username and redeploy. Use **admin.html** to publish at least five different locations from your own collection. Keep credentials out of browser code and Git.

Profiles use salted scrypt password hashes and seven-day HttpOnly session cookies. Daily and multiplayer scores are calculated on the server. Map practice accepts browser-submitted scores, so its leaderboard is intended for casual play. Players choose their pins manually without granting device location access.

## Development challenges

- **Exploring a static photo.** The game uses draggable photographs. A 1× view keeps the original framing for the viewport. Players can zoom in and drag to inspect details. Multiplayer uses separate photo controls so a photo gesture cannot move the map underneath.
- **Slow photo downloads.** A player on a slow connection could lose study time waiting for a photo. The game preloads the next photo when available and reuses recent image downloads. The first photo still depends on network speed.
- **Saving daily guesses.** Some larger profiles returned a weak version tag when compressed. Conditional saves rejected it even when the player had made no other changes. Requesting uncompressed profile reads preserved the version check. A regression test in [accounts.test.js](accounts.test.js) covers the request header.
- **Two players confirming together.** The room server batches simultaneous updates and checks storage versions before writing. The [rematch test](rematch.test.js) checks that every player’s pin survives all five rounds and that scores reset for the next game.

## Credits

- Maps use [Leaflet](vendor/leaflet/LICENSE) and [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
- Room invitations use [qrcode-generator](vendor/qrcode-LICENSE.txt) by Kazuhiko Arase.
- Typefaces are [Outfit](fonts/outfit-LICENSE.txt) and [Space Grotesk](fonts/space-grotesk-LICENSE.txt).
- The game uses original photographs taken around Kattangal and NIT Calicut. The illustrated home screen is AI-generated.
