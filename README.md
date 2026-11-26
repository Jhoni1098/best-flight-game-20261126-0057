# best-flight-game-20261126-0057

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Jhoni1098/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Jhoni1098/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Ridgeline Courier** — fly the Kestrel bush plane down a river valley, through six glowing rings, and put her down on the Pinefield dirt strip. Throttle, pitch and bank are yours: climb too steep and she stalls, run dry and you glide, come in too hot and the strip bends the airframe. Fuel, score, rings and the clock all sit on the lit instrument panel, with altitude, speed and heading across the top.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files, every sound synthesized live with WebAudio. Screenshots are deterministic scenes from `?shot=start|play|approach|end&seed=1` (see `shots.json`).

## Controls

- Arrows / WASD — pitch and bank
- W / S (or Shift / Ctrl) — throttle
- Drag the mouse — steer
- Space — start / restart, P — pause, M — mute

Built for the [make.fun competition](https://make.fun/bounty/best-flight-game-20261126-0057) of the same name.
