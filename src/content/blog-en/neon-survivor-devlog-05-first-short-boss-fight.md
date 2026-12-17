---
title: "Neon Survivor Devlog #5: Our First Short, a Boss Fight in 18 Seconds 👑"
description: "Neon Survivor's first YouTube Short: a boss fight cut from trailer footage by one script, plus the new Squad Bonus that rewards bringing friends into co-op."
date: 2026-12-17
game: "Neon Survivor"
tags: ["neon-survivor", "devlog", "youtube", "shorts", "boss", "game-dev"]
seoTitle: "Neon Survivor Devlog #5: First Short, a Boss Fight"
---

In [Devlog #4](/en/blog/neon-survivor-devlog-04-youtube-channel-trailer/) we promised short vertical videos. The first one is up: **a boss fight in 18 seconds.** 👑

<div style="position:relative;aspect-ratio:9/16;max-width:340px;margin:1.5rem auto;border-radius:12px;overflow:hidden">
  <iframe src="https://www.youtube-nocookie.com/embed/CXAh-ZdVj6M" title="Neon Survivor: Boss Fight" style="position:absolute;inset:0;width:100%;height:100%;border:0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
</div>

👉 **[Watch on YouTube](https://www.youtube.com/shorts/CXAh-ZdVj6M)** · **[Subscribe](https://www.youtube.com/@goriantgaming)** · **[Play free at neon.goriant.com](https://neon.goriant.com)**

This post covers how a 16:9 trailer became a vertical Short without a video editor, what you're actually seeing in those 18 seconds, and a new co-op feature that went live today.

## 🎬 The Short in 4 shots

Each shot has one caption, written to be read in under a second:

1. **"THIS BOSS IS BIGGER THAN YOU."** The Overlord Mainframe fills the frame.
2. **"DON'T GET SURROUNDED."** The level 9 boss arrives with a full swarm around it.
3. **"SLIP THROUGH THE CHAOS."** A Hyper Dash cuts a path through the bullets.
4. **"HOW LONG CAN YOU SURVIVE?"** Endless mode, where the swarm never stops.

Then 2 seconds of end card: **PLAY FREE IN YOUR BROWSER · goriant.com**.

## 👑 Meet the Overlord Mainframe

The big red boss in the first shot is the **Overlord Mainframe**: 4,200 HP and three phases that get harder as its health drops:

- **Dominate (100% HP):** 5-bullet fans and 3 danger zones on the ground. You have time to read every attack.
- **Judgment (below 66%):** a 20-bullet ring, 4 zones and wider fans, and it attacks every 3 seconds.
- **Final Hour (below 33%):** it moves 25% faster and attacks every 2.4 seconds: 4 rushers, 9-bullet fans, a 24-bullet ring and 5 zones.

Every big attack has a **windup** of 0.65 to 1 second, so it never feels unfair. Watch for the warning, then move. In co-op, the Laser Tether between teammates keeps cutting through the rushers it summons while you dodge.

## 📱 From 16:9 to 9:16 with one script

All the footage comes from the trailer recordings in Devlog #4: a bot plays in real time while headless browsers record the canvas. The problem is that those clips are wide (16:10), and a Short is tall (1080×1920).

Cropping the middle of a wide clip loses most of the action. Squeezing it into a tall frame leaves huge black bars. So `build-shorts.mjs` stacks three layers:

- **Background:** the same clip, scaled up to fill the whole frame and blurred, so there are no black bars.
- **Center:** a sharp **4:5 crop** of the gameplay, big enough to read on a phone.
- **Top band:** captions. The bottom of a Short is covered by YouTube's title and buttons, so text there gets hidden.

The camera follows the player, but a boss is often off to one side. So each shot has a **crop center**: 0 is the left edge of the clip, 1 is the right edge:

```js
// [clip, start (s), length (s), kicker, line 1, line 2, crop centre]
['boss', 5.0, 3.5, 'BOSS FIGHT', 'THIS BOSS IS', 'BIGGER THAN YOU', 0.78],
['boss2', 0.0, 4, 'BOSS + SWARM', 'DON’T GET', 'SURROUNDED', 0.25],
```

In the first shot the Overlord sits on the right of the frame, so the crop moves to 0.78. Without that, the boss is half out of the picture.

The music is the same synthwave track from the trailer, generated in code. The Short starts it **1 second before the drop**, so the beat hits right as the first caption appears.

The same script built two more Shorts that are coming next: **Laser Tether** and **elemental reactions** (Fire + Ice + Volt).

## 👥 New today: the Squad Bonus

While working on the Short we also shipped a small feature for co-op: **every extra friend in your room adds +10% team score, up to +30% with a full squad of 4.**

- Only real players count. The AI Wingman doesn't.
- It boosts **score**, not XP. Four players already clear the swarm faster, so extra XP would make the game too easy.
- The server applies the bonus, so it can't be faked from the browser.
- The HUD shows it, for example `ROOM #ABCDE • SQUAD 3 • +20% SCORE`.

So if you want a higher spot on the leaderboard, bring friends. Press **Invite** in the menu to copy a room link.

## 📌 What we learned

1. **Record once, publish many times.** One set of trailer clips became a 60-second trailer and 3 Shorts.
2. **Design for the phone screen.** Keep captions at the top, show one idea per shot, and make each one readable in a second.
3. **Point the crop at the action, not the middle.** One number per shot keeps the boss in frame.

## 🚀 Next

- **The Laser Tether and elemental reaction Shorts.**
- **A full run** from level 1 to the final boss.
- Tell us in the comments which boss you want to see next. We read them all.

👉 **[Play Neon Survivor free at neon.goriant.com](https://neon.goriant.com)**. It runs in the browser on desktop and phone, no install. Bring up to 3 friends for the Squad Bonus.

Controls, co-op tips and elemental reactions are on the **[Neon Survivor game page](/en/games/neon-survivor/)**.

See you on YouTube! ⚡
