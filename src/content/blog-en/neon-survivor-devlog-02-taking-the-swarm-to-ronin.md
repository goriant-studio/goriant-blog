---
title: "Neon Survivor Devlog #2: Taking the Swarm to Ronin 🔗"
description: "Neon Survivor on Ronin: wallet sign-in, soulbound badges and cosmetics paid in RON, already live on the Saigon testnet. How it works and the road to mainnet."
date: 2026-12-14
game: "Neon Survivor"
heroImage: "../../assets/neon-survivor-cover.jpg"
tags: ["neon-survivor", "devlog", "ronin", "web3", "game-dev"]
seoTitle: "Neon Survivor Devlog #2: Taking the Swarm to Ronin"
---

## Why a browser game goes on-chain

Neon Survivor is a free co-op survivor game that runs in your browser. You pilot a neon drone, fight through a 10-level campaign of swarms and bosses, alone or with up to 3 friends.

Clearing Level 10 is hard. When you finally do it, that trophy should belong to you, not just sit as a line in my database.

So we connected the game to **[Ronin](https://roninchain.com)**, the blockchain built for games. As of December 9, 2026, the whole loop runs end to end on Ronin's **Saigon testnet**.

👉 **[Play Neon Survivor at neon.goriant.com](https://neon.goriant.com)** · Guide & co-op tips: **[Neon Survivor, a free co-op bullet heaven browser game](/en/games/neon-survivor/)**

## 🧭 Our rules for web3

Before writing a single line of blockchain code, we wrote down three rules. They still decide every feature:

- **Web3 is optional.** You can play the whole game for free without a wallet. Nothing is locked behind crypto.
- **No pay-to-win.** Nothing you can buy makes you deal more damage, gain more health or move faster. The shop sells looks, not power.
- **The server decides, not the browser.** A browser can be tricked. Every badge and every purchase is checked on our server before anything reaches the chain.

## 🔗 Why Ronin

- **Ronin Waypoint.** A wallet in a few clicks, with no seed phrase to write down. For a casual browser game, this is the only way web3 can work.
- **Gamers are already there.** Ronin's players are strong in Southeast Asia, and Vietnam is our home.
- **Low fees.** Minting a badge uses about 58,000 gas, cheap enough to reward every achievement on-chain.
- **Gas sponsorship.** Waypoint can pay the gas for a purchase, so a player only needs the RON for the item itself.

## 🏅 What's live on Saigon testnet

### Sign in with Ronin

You can sign in with **Ronin Waypoint** or the **Ronin Wallet** browser extension. The wallet links to your Goriant account, so your progress follows you across devices.

### Soulbound achievement badges

Badges are **ERC-1155 tokens that can't be transferred or sold**. They prove that *you* did it. There are 7 so far:

| Badge | How to earn it |
| --- | --- |
| 🩸 First Blood | Destroy 30 enemies in total |
| 🎯 Boss Hunter | Clear Level 2 |
| ♾️ Singularity | Reach Level 5 (unlocks Endless mode) |
| ⚡ Synergy Master | Score 15,000 team points in one run |
| 💀 Mecha Slayer | Destroy 300 enemies in total |
| 🏆 Campaign Conqueror | Beat Level 10 of the campaign |
| 🛰️ Founding Pilot | Link a Ronin wallet during the launch season |

### A cosmetics shop paid in RON

The shop sells drone skins and a new pilot class. Prices are set in USD and converted to RON when you buy. Items are **bound to your account**: no NFTs, no resale and no loot boxes. You pay, you get exactly what you picked.

## ⚙️ How a badge gets from a run to the chain

1. You finish a run. The game sends the result to our server.
2. The server checks it: is the score possible for that run time, those kills and that level? A run that looks impossible earns nothing.
3. If you unlocked a badge, it goes into a mint queue.
4. A worker mints queued badges in batches with `mintBatch`, testing each transaction first so a bad one never gets sent.
5. About **35 seconds** later, the badge is in your Ronin wallet.

The contracts are public on the Saigon explorer: [NeonBadges](https://saigon-explorer.roninchain.com/address/0x781a5cca987978d3c8ada8dd808c34cc81f67999) and [NeonShop](https://saigon-explorer.roninchain.com/address/0x2ff4d7980658d367a96e3ff5fe587c49adc3f969).

## 🛠️ What we learned along the way

- **Never hard-code the chain ID.** When Ronin moved to an Ethereum L2, the Saigon testnet chain ID changed from `2021` to `202601`, but some docs still showed the old number. We now read it from config and check it with `eth_chainId`.
- **Validate on the server, mint on the server.** Players never send a transaction to earn a badge, so they never pay gas or see a wallet pop-up in the middle of a fight.
- **Test transactions before sending them.** Simulating each mint catches errors with a readable reason instead of a failed transaction and wasted gas.
- **Keep the game first.** Web game portals don't allow wallets or outside links, so their builds leave the whole web3 layer out. The game has to be fun without it.

## 🚀 The road to mainnet

Saigon testnet is done. Here is what comes next:

1. **Security review** of both contracts and the signing flow, and verified source code on the explorer.
2. **Separate wallets** for the admin, the minter and the treasury, with a hardware wallet or multisig as admin.
3. **Deploy on Ronin mainnet** and turn on badge minting for everyone.
4. **Open the shop**, with Waypoint gas sponsorship and clear purchase terms.
5. **Bring in new players.** A free solo version of the game is ready for web game portals like CrazyGames and Poki. Players who want co-op, the leaderboard and badges can then come to neon.goriant.com and sign in with Ronin.

## 🤝 Building on Ronin too?

We're a tiny indie studio. If you're on the Ronin team, building a game on Ronin, or want to partner with us, I'd love to hear from you: **[lucas@goriant.com](mailto:lucas@goriant.com)**.

👉 **[Play now at neon.goriant.com](https://neon.goriant.com)**. Runs in your browser on desktop and mobile, nothing to install.

Missed the first devlog? Read **[Neon Survivor Devlog #1: A Family, an AI, and Zero Game Assets](/en/blog/neon-survivor-devlog-01-family-ai-zero-assets/)**, or visit the **[Neon Survivor game page](/en/games/neon-survivor/)**.

See you in the Swarm! ⚡
