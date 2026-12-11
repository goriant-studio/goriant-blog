---
title: "Goriant Devlog: New Posts Now Land in Your Inbox"
description: "How goriant.com tells you about a new devlog: one git push, an in-app notification, and an email from devlog@goriant.com."
date: 2026-12-11
tags: ["goriant", "devlog", "email", "notifications", "behind-the-scenes"]
seoTitle: "Goriant Devlog: New Posts by Email"
embed: false
---

Hey everyone! 👋

If you are reading this in your inbox, the system works. If you are reading it on goriant.com, it works too, just less dramatically. 😄

Until now, the only way to know about a new devlog was to come back to the site and check. Today that changes: **every new devlog is announced to the people who follow it, in the app and by email.**

---

### 🔔 How it works

Writing a devlog here is just adding a Markdown file and pushing to GitHub. The announcement rides on that same push:

1. **I push a new post.** The site deploys to GitHub Pages as usual.
2. **A small script looks at what changed.** It only picks up posts that were *added* in this push (not edited), are not drafts, and are dated within the last 14 days. English and Vietnamese versions of the same post are grouped together, so you never get the same news twice.
3. **The API announces it.** `api.goriant.com` creates an in-app notification for everyone following that game (or following everything), then sends the email.
4. **The email goes out** from `devlog@goriant.com`, in your language when the post has a version for it.

Each post is announced exactly once. If a send fails halfway, I can press **Resend** in the admin page and only the people who did not get it yet are emailed.

---

### 📬 Who gets the email

- **Signed-in players** who follow a game, or all of Goriant, with email turned on.
- **Email-only subscribers**: no account needed, just your address and one confirmation click.
- **Not** wallet-only accounts: they have no real mailbox, so they get the in-app notification only.

Every email has a **one-click unsubscribe** link. One click, done, no "are you sure?" maze.

---

### 🛠️ Behind the scenes

For the curious:

- **Sending:** [Resend](https://resend.com), with goriant.com verified (SPF + DKIM) so the mail does not end up in spam.
- **Replies:** hit reply and it reaches my real inbox. I do read them.
- **No tracking pixels:** Resend's open and click tracking are off. The email is just the post title, a short description and a link.

---

### 🙌 Try it

Want the next devlog in your inbox? Hit **Follow** on a game's page (or follow all of Goriant from the blog page), or drop your email in the subscribe box at the end of any post.

And if this email reached you: it worked. Thanks for being test subject #1. 🧪

See you in the next devlog!
