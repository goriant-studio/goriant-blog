---
title: "Neon Survivor Devlog #1: A Family, an AI, and Zero Game Assets ⚡"
description: "How Neon Survivor was built with Gemini and zero art files, with boss designs from Andy and player skills from Louis. Plus the ideas we're cooking up next."
date: 2026-12-08
game: "Neon Survivor"
heroImage: "../../assets/neon-survivor-cover.jpg"
tags: ["neon-survivor", "devlog", "ai", "gemini", "family", "game-dev"]
seoTitle: "Neon Survivor Devlog #1: A Family, an AI, Zero Assets"
---

## The game with no art folder

Most games start with a folder full of sprites, sound effects, tilesets and fonts.

**Neon Survivor** has none of that. Not one PNG. Not one sprite sheet. Not a single downloaded asset.

Every glowing ship, every enemy in the Swarm, every laser, spark and explosion you see on screen is **drawn by code**: lines, circles, polygons, glow and particles, rendered live in Phaser 3. That's where the neon look comes from. It wasn't a style I picked up front. It's what happens when your only paintbrush is math.

And I didn't write that code alone. I built the game together with **Gemini**, Google's AI, as my coding partner.

👉 **[Play Neon Survivor at neon.goriant.com](https://neon.goriant.com)** · Guide & co-op tips: **[Neon Survivor, a free co-op bullet heaven browser game](/en/games/neon-survivor/)**

## 🤖 Building a game with an AI partner

The workflow is simple and a little bit magical:

1. I describe what I want in plain words: *"enemies should circle the player before they charge"*, *"make the laser between two players cut through anything it touches"*.
2. Gemini writes the code.
3. I run it, play it, break it, and come back with *"that's too fast"*, *"the glow is too bright on mobile"*, *"why are the enemies walking through each other?"*
4. Repeat. Many, many times.

The AI is fast. Ridiculously fast. Something that would have taken me a full weekend shows up in a few minutes. But it doesn't know what's **fun**. It can't feel that a dash is a hair too slow, or that a boss fight drags on ten seconds too long. That part is still the human's job.

So my role changed. I spent less time typing code and more time being a **game designer, a playtester and an editor**. And honestly? That's the fun part.

## 🏠 The real dev team: Louis and Andy

Here's the secret: the best ideas in Neon Survivor didn't come from me, and they didn't come from the AI.

They came from my two kids, **Louis** and **Andy**.

### 👹 Andy, Boss Designer

Andy is in charge of **bosses**. Every time a new version is ready, Andy plays it and then starts with *"What if there was a boss that..."*

And the ideas never stop. Bosses that split into smaller bosses. Bosses that hide inside the Swarm. Bosses so big they barely fit on the screen. I write them down, describe them to Gemini, and we try to bring them to life. Some work on the first try. Some turn into gloriously broken chaos that we keep because it's funny.

### ⚡ Louis, Skill Designer

Louis is in charge of **player skills**. If Andy makes the enemies scarier, Louis makes sure you have a fighting chance.

Louis thinks about how a skill **feels**: how big the explosion should be, how the lightning should jump from enemy to enemy, what combo would look the coolest on screen. A lot of the moves you can unlock in the game started as Louis saying *"it would be awesome if..."*

### Why this works

Kids are the perfect game designers. They don't worry about whether something is "technically hard". They just ask for what would be **awesome**. And with an AI that can turn ideas into code in minutes, "awesome" is suddenly within reach.

There's something special about watching your kids play a game where they can point at the screen and say *"I made that boss"* or *"that skill was my idea"*. That moment alone was worth every late night.

## 🛠️ What we learned along the way

- **Describe the feeling, not just the feature.** "Enemies swarm toward the player" gives you something boring. "Enemies should feel like a wave crashing on you" gives you something better.
- **Small steps beat big prompts.** Asking the AI for one mechanic at a time and testing it right away works much better than asking for the whole game at once.
- **Playtest with real players.** Louis and Andy found bugs in five minutes that I had missed for days. Kids press every button.
- **No assets is a superpower.** Without art files, we could change the whole look of an enemy with one line of code. Want it bigger, redder, spikier? Done.
- **The AI makes mistakes.** Sometimes confidently. You still need to read, test and understand what it builds.

## 💡 Ideas we're cooking up next

The idea notebook is overflowing. Some of these will make it into the game, some won't, and some will probably turn into something completely different. Here's what's on the whiteboard right now:

### 👹 Boss ideas (Andy's department)

- **The Hive Mother**: a boss that keeps spawning mini-swarms. Kill the babies fast or get buried.
- **Mirror Core**: copies your skills and fires them back at you.
- **The Splitter**: every hit splits it into two smaller, faster versions.
- **Black Hole Titan**: pulls everything toward its center, enemies included, so you have to fight the gravity while you fight the boss.
- **Glitch King**: teleports, flickers and leaves fake copies of itself. Only one is real.
- **Laser Serpent**: a giant snake of light that coils around the arena and shrinks your safe space.

### ⚡ Skill ideas (Louis's department)

- **Chain Storm**: lightning that bounces between enemies and gets stronger with every jump.
- **Neon Shield Dash**: a dash that leaves a burning neon trail behind you.
- **Time Freeze Pulse**: freeze the whole screen for two seconds. Perfect for escaping a bad spot.
- **Orbital Drones**: little drones that circle you and shoot anything that gets close.
- **Tether Overload**: in co-op, charge up the Laser Tether until it explodes across the screen.
- **Nova Burst**: a last-chance blast when your HP is low that clears everything nearby.

### 🎮 Game ideas

- **Daily Challenge**: the same seed for everyone, one shot a day, and a global leaderboard.
- **New maps**: a neon city, a deep-space station, a corrupted digital world.
- **Unlockable ships** with their own starting skills.
- **4-player co-op**, with laser tethers linking everyone into a net.
- **Boss Rush mode** for players who just want the big fights.
- **Kid-designed content**: a corner of the game where Louis and Andy's ideas get their name on it.

Got an idea of your own? Tell us. If it's awesome, Andy and Louis might vote it in. 😄

## ❤️ Thank you

Building Neon Survivor with AI and with my kids has been one of the most fun projects I've ever worked on. It's not just a game. It's evenings at the computer together, arguments about whether a boss is "too OP", and a lot of laughing at bugs.

I really hope a lot of people get to play it and enjoy it as much as we enjoyed making it.

👉 **[Play now at neon.goriant.com](https://neon.goriant.com)**. Runs in your browser on desktop and mobile, nothing to install.

Want to know more about the game? Read **[How Long Can You Last Against the Swarm?](/en/blog/neon-survivor-ban-tru-duoc-bao-lau/)** or visit the **[Neon Survivor game page](/en/games/neon-survivor/)**.

And follow the **[Goriant Gaming Facebook Page](https://www.facebook.com/goriantgaming)** for the next devlogs, new bosses, and new skills. Leave a comment with your best survival time, or your craziest boss idea for Andy. ⚡

See you in the Swarm!
