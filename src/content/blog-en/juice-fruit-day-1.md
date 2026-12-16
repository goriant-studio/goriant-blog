---
title: "Devlog #01 – Juice Fruit: A Memory Matching Game in Phaser 3"
seoTitle: "Juice Fruit Devlog #1: A Memory Game in Phaser 3"
description: "Juice Fruit devlog #1: a card-flip memory game built with Phaser 3. A 4×4 grid, 8 pairs, a timer that gets shorter every level and a fish card set from level 5."
date: 2025-12-15
updatedDate: 2026-12-16
game: "Juice Fruit"
tags: ["phaser", "memory-game", "devlog"]
heroImage: "../../assets/juice-fruit-game.jpg"
---

## 🍉 A small game for a one-minute break

Not every game needs a story or a giant boss. Sometimes you just want something quick while the kettle boils: flip two cards, remember where they were, match the pair.

That's **Juice Fruit**, a memory matching game that runs right in your browser.

## 🃏 The rules

- The board is a **4×4** grid: 16 face-down cards, which makes **8 pairs**.
- Flip 2 cards per turn. If they match, the pair stays open; if not, both turn back over.
- Open all 8 pairs before the time runs out to clear the level.

## ⏱️ The timer is what makes it tense

A memory game with no time limit is a game everyone wins. So every level has a countdown, and it **gets shorter**:

| Level | Time |
| --- | --- |
| 1 | 45 seconds |
| 2 | 42 seconds |
| 3 | 39 seconds |
| … | 3 seconds less each level |
| Minimum | 15 seconds |

In the **last 10 seconds** the timer turns red, a warning beep plays and the screen shakes a little. Small effects, but players' hands really do start to shake 😄

## 🐟 Fruit first, then fish

Each level draws 8 random pictures from a set of 20, so no two levels look the same. From **level 5**, the fruit set switches to a **fish set**: new pictures, harder to remember, right when the timer has already become much shorter.

## 🛠️ What it's made with

- **Phaser 3** for the whole game: the scene, the card-flip effects, the timer and the sound.
- Separate sounds for picking a card, matching a pair and the time warning, plus background music.
- If you're signed in to Goriant, the highest level you reach goes to the leaderboard.

It runs on desktop, tablet and phone: tap a card to flip it.

## 🚀 What's next

- New card sets after fruit and fish.
- Rebalance the time at high levels, so 15 seconds is still winnable if you stay focused.

---

▶ **[Play Juice Fruit, a free memory matching game in your browser](/en/games/juice-fruit/)** · Every part of the series: [Juice Fruit devlog](/en/games/juice-fruit/devlog/)
