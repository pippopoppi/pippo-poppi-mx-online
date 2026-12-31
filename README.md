# Pippo Poppi MX Online

Online motocross races for up to 6 friends: https://pippopoppi.github.io/pippo-poppi-mx-online/

One rider makes a race and sends the link or the 4-letter code. The first rider picks the game, the track and the laps, then starts.

**Rockets:** a second mode for both games. Fire straight ahead with the FIRE button, the F key or RB on a controller; the next rocket is ready after 2.6 seconds. Rockets do not steer, sink a little and explode on the ground, on trees or on a rider, who is thrown off. After a hit you cannot be hit again for 5.5 seconds. The result is still decided by the race; hits are counted beside it.

**Watching:** choose Watch in the lobby. Up to 6 people can watch, and the one who made the race can too. The arrows pick a rider or everybody; Camera changes the view. Friends who arrive during a race watch it until the next one.

**Replays:** every race that somebody finishes is saved by the race server. Watch or share it from the results, or later under "Your replays" on the first page (this browser's last 20). Any camera, any moment, slow motion. A replay is deleted when nobody has watched it for 90 days. It shows the riders on the track as it is today; if the track has changed since, the page says so.

## The two games

| | Game | Repo |
| --- | --- | --- |
| MX 1 | Filippo's version | `Pippo_Poppi_Mx_FILLO` |
| MX 2 | Lollo's version | `pippo-poppi-mx2` |

**No game code is copied or changed here.** This page opens the published game in a frame, adds the other riders while it runs, and counts laps. Whatever is published in those two repos appears online at once, including new tracks, bikes and riders in MX 2.

If you work on one of the games, keep these so that online races go on working:

- the repo name, and `window.PippoMX` / `window.PippoMX2`
- in `Game`: `draw`, `line`, `toStart`, `menu`, `select`, `place`, `state`, `lastLap`, `lastS`, `track`, `world.view`, `bikeModel`, `rider`, `blob`, `rig`, `env.update`, `audio`; for rockets also `world.crash` (MX 1), `world.sim.crash` (MX 2) and the element `#controls`
- `update(s)` in the bike model, `pose(s, bike)` and `ragdoll(s)` in the rider model
- for MX 2 also `loadBike`, `loadRider`, `loadTheme`, `BIKES`, `RIDERS` and `CIRCUITS`

All of it is used in `js/versions.js` and `js/riders.js`. A new MX 1 track must be added to the list in `js/versions.js`.

## How it works

- `js/net.js`: connection, reconnection and shared clock
- `js/versions.js`: runs a game in the frame and listens to it
- `js/riders.js`: the other riders, smoothed from 12 updates a second
- `js/watch.js`: cameras for watching
- `js/tape.js`: how a race is written down, for page and server
- `js/replay.js`: loads and plays a saved race
- `js/rockets.js`: rockets mode: firing, paths, hits (speeds and distances at the top)
- `js/engines.js`: the motors when watching or in a replay: the games' own engine sound, worked out from each rider's movements
- `js/blast.js`: fire, smoke, sparks, the rocket and their sound
- `js/app.js`: lobby, start lights, positions and results
- `server/`: the race server, a Cloudflare Worker with one Durable Object per race. It stores no accounts; a room is deleted a minute after the last rider leaves. Each replay is a Durable Object of its own, about 1 KB per rider and second.

Riders pass through each other. Each browser rides its own bike and reports its own time, so this is for friends, not for prizes.

## Run and test

Put this repo beside the two games, then:

```
(cd server && npx wrangler@3 dev)     # race server on :8787
python3 -m http.server 8000           # in the parent folder; open /pippo-poppi-mx-online/
npm i --no-save ws && node tests/server.mjs
```

`server/deploy.sh` deploys the server, `tools/publish.sh "message"` the page.

## Privacy

Names are shown to the people in the same race, and are saved in its replay with the riders' movements and times. There is no public list: a replay can only be found with its link, and anyone who has the link can watch it. The list of your own replays stays in your browser. The page loads a GoatCounter visit counter (no cookies).

## Licence

MIT, Pippo Poppi Games.
