---
title: "Neon Survivor Devlog #4: We're on YouTube, With a Trailer Made Entirely in Code 🎬"
description: "Neon Survivor is on YouTube with a 60-second trailer. A bot plays, 4 headless browsers record, the synthwave track is code: no camera, no video editor."
date: 2026-12-16
game: "Neon Survivor"
heroImage: "../../assets/images/neon-devlog04-hero-en.png"
tags: ["neon-survivor", "devlog", "youtube", "trailer", "game-dev"]
seoTitle: "Neon Survivor Devlog #4: Our Trailer on YouTube"
---

Big news first: **Neon Survivor is now on YouTube!** 🎉

From today, trailers, gameplay clips, Shorts and update videos for Neon go up on YouTube. The first one is a 60-second trailer, right here:

<div style="position:relative;aspect-ratio:16/9;margin:1.5rem 0;border-radius:12px;overflow:hidden">
  <iframe src="https://www.youtube-nocookie.com/embed/tSVV6YcUsZY" title="Neon Survivor trailer" style="position:absolute;inset:0;width:100%;height:100%;border:0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
</div>

👉 **[Watch on YouTube](https://www.youtube.com/watch?v=tSVV6YcUsZY)** · **[Subscribe](https://www.youtube.com/@lucasaivibecoding)** · **[Play free at neon.goriant.com](https://neon.goriant.com)**

The second piece of news is the fun part: **not a single shot in this trailer was played by hand, and it never touched a video editor.** The player is a bot, the camera is a headless browser, the music is computed sample by sample, and the edit is a script. Here's how we made it.

## 🤔 Why YouTube?

In [Devlog #3](/en/blog/neon-survivor-devlog-03-taking-the-swarm-to-crazygames/) we took Neon to CrazyGames for one reason: **players have to find the game first.** YouTube is the same idea, except people don't read a description there. They **watch**.

A co-op bullet heaven is hard to sell in words. "Stay close to your teammate to link a laser" sounds dry. Four drones dragging a neon-green net through a swarm makes sense in one second.

The trailer is also embedded on the **[Neon Survivor game page](/en/games/neon-survivor/)**, so anyone landing there can watch before they hit Play.

## 🎮 The star: a bot

Good gameplay footage needs a good player who can replay the same moment again and again. We didn't have time to play the same scene 50 times, so we handed the job to a **bot**.

Neon already had an autoplay bot (`DevAutoplay`) for balance testing: it plays the whole 10-level campaign faster than real time and reports how long each level took and how often the squad went down. It dodges enemies, bullets and boss danger zones, grabs XP gems, dashes when cornered and fires ultimates when the screen gets crowded.

For filming, we made the bot play **in real time** and added a few things:

- **God mode** for the recorded player, so one unlucky hit can't ruin a take.
- **Auto-pick upgrade cards**, so the action never pauses for a menu.
- **Hide the HUD** and **zoom the camera in 12%**, so the frame is all action.
- **Jump straight to the level we need** with dev tools: level 5 for a dense swarm, level 9 for evolved weapons, and spawn a boss on demand.

## 📹 The camera: 4 headless browsers

Each scene is a Node script that opens Microsoft Edge in headless mode. The best part is the **co-op scenes**: the script opens **4 browsers at once and joins them into one real room**, each driven by its own bot. That's real co-op over the real server, not a composite.

One trick: if all four join at the start, level 1 is nearly empty and looks boring. So the host jumps ahead to a later level while still alone, and the other three join the running game.

Recording uses the same technique as Devlog #3: `canvas.captureStream(30)` plus `MediaRecorder`, writing the game canvas straight to a 30 fps WebM file:

```js
const stream = canvas.captureStream(30);
const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 16_000_000 });
```

There are 7 scenes: an early swarm, a big late-campaign fight, two bosses, two 4-player co-op scenes and the final level. Each scene is one line of config:

```js
boss: { players: ['cryo'], wingman: true, seconds: 16, setup: `dev.preset(6); dev.boss('overlord');` },
```

Need a retake? Run one command again.

## 🎵 The music: synthwave written in code

In [Devlog #1](/en/blog/neon-survivor-devlog-01-family-ai-zero-assets/) we explained that Neon has **zero asset files**: even the sound is synthesized in code. The trailer keeps that spirit.

The soundtrack is a script of about 130 lines that computes every audio sample and writes a WAV file. No samples, no music library, so **no licensing worries**:

- **120 BPM**, the classic synthwave Am → F → C → G progression.
- The first 4 seconds are just a pad and a rising sweep, then the beat **drops** at 4 seconds, right as the title card ends.
- An arpeggio comes in at 12 seconds. From 42 seconds it gets busier for the fast-cut montage, then settles for the end card.
- Pad and bass duck on every kick (sidechain), that "breathing" feel of electronic music.

Because the track is written to the trailer's timeline, every cut lands on the beat without lining anything up by hand.

## ✂️ The edit: one ffmpeg script

The edit is a list of shots: which clip, from which second, for how long, and what text. The script reads the list, cuts the clips with ffmpeg, adds glowing captions, lays the music under it and exports a 1080p MP4:

```js
// [clip, start second, length, small line, big line]
['coop2', 10.0, 6, 'CO-OP', 'UP TO 4 PLAYERS PER ROOM'],
['boss', 4.0, 5, 'BOSS FIGHTS', 'TAKE DOWN COLOSSAL BOSSES'],
```

![Four frames from the Neon Survivor trailer: an endless swarm, 4-player co-op, a boss fight and the Laser Tether linking the squad](../../assets/images/neon-devlog04-trailer-frames.jpg)

The 60 seconds break down like this:

1. **0–4 s:** the title on a dark screen while the music builds.
2. **4–42 s:** 8 shots, one feature each: the swarm, co-op, the Laser Tether, elemental reactions, upgrades, bosses, invite links and game modes.
3. **42–52 s:** a fast montage of 1-second cuts, ending on "PC or phone, no download, no sign-up".
4. **52–60 s:** the end card with the game name and goriant.com.

## 🐛 The bad takes

Not every take worked:

- **The first scene was pitch black.** Level 4 has a "dark zone" modifier. The bot played great, but viewers couldn't see a thing. Moving to level 5 fixed it.
- **Co-op on level 1 was a ghost town.** Four drones strolling past a few stray enemies. That's where the "host goes first" trick came from.
- **The Omega boss dragged the bot into a corner** after about 5 seconds, so the trailer only uses the first 4 seconds of that scene.
- **One missing comma** in the config made a batch of background recordings fail silently. The usual lesson: don't hide your error logs.

## 📌 What we learned

1. **A balance-testing bot makes a good actor.** Tools written for testing often double as marketing tools.
2. **Film real co-op with real browsers.** Viewers can tell when four players move like four players.
3. **No assets means no licensing headaches.** Music you wrote in code can go anywhere.
4. **A trailer made in code costs nothing to remake.** New boss in the game? Add one shot to the list and run it again.

## 🚀 Coming next on the channel

- **15–25 second vertical Shorts:** the Laser Tether, Fire + Ice + Volt reactions, giant bosses.
- **A full run**, from level 1 to the final boss.
- **Update clips** whenever Neon gets a new feature.

If you like it, **[subscribe to the channel](https://www.youtube.com/@lucasaivibecoding)** and leave a comment under the trailer. Which scene do you want to see next? We read every comment.

And if the trailer made you want to play:

👉 **[Play Neon Survivor free at neon.goriant.com](https://neon.goriant.com)**. It runs in the browser on desktop and phone, no install needed. Invite friends to a 4-player squad with one link.

Want controls, co-op tips and elemental reactions? Visit the **[Neon Survivor game page](/en/games/neon-survivor/)**.

See you on YouTube! ⚡
