# Pippo Poppi MX Online

Online motocross races for up to 6 friends: https://pippopoppi.github.io/pippo-poppi-mx-online/

One rider makes a race and sends the link or the 4-letter code. The first rider picks the game, the track and the laps, then starts.

**Watching:** choose Watch in the lobby. Up to 6 people can watch, and the one who made the race can too. The arrows pick a rider or everybody; Camera changes the view. Friends who arrive during a race watch it until the next one.

## The two games

| | Game | Repo |
| --- | --- | --- |
| MX 1 | Filippo's version | `Pippo_Poppi_Mx_FILLO` |
| MX 2 | Lollo's version | `pippo-poppi-mx2` |

**No game code is copied or changed here.** This page opens the published game in a frame, adds the other riders while it runs, and counts laps. Whatever is published in those two repos appears online at once, including new tracks, bikes and riders in MX 2.

If you work on one of the games, keep these so that online races go on working:

- the repo name, and `window.PippoMX` / `window.PippoMX2`
- in `Game`: `draw`, `line`, `toStart`, `menu`, `select`, `place`, `state`, `lastLap`, `lastS`, `track`, `world.view`, `bikeModel`, `rider`, `blob`, `rig`
- `update(s)` in the bike model, `pose(s, bike)` and `ragdoll(s)` in the rider model
- for MX 2 also `loadBike`, `loadRider`, `loadTheme`, `BIKES`, `RIDERS` and `CIRCUITS`

All of it is used in `js/versions.js` and `js/riders.js`. A new MX 1 track must be added to the list in `js/versions.js`.

## How it works

- `js/net.js`: connection, reconnection and shared clock
- `js/versions.js`: runs a game in the frame and listens to it
- `js/riders.js`: the other riders, smoothed from 12 updates a second
- `js/watch.js`: cameras for watching
- `js/app.js`: lobby, start lights, positions and results
- `server/`: the race server, a Cloudflare Worker with one Durable Object per race. It stores no accounts; a race is deleted a minute after the last rider leaves.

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

Names are shown to the riders in the same race and are not kept. The page loads a GoatCounter visit counter (no cookies).

## Licence

MIT, Pippo Poppi Games.
