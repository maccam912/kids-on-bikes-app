# Kids on Bikes — Character Sheets 🚲

A mobile-first, installable PWA for managing **Kids on Bikes** characters at the table.
Roll your real dice and let the app do the bookkeeping — or, when you don't have dice on hand, let the app roll for you.

## Features

- **Multiple characters, easy switching** — the dropdown in the top bar switches instantly, and characters are grouped by game/campaign, so one phone can serve several tables.
- **Adversity tokens that persist** — saved to the device between sessions automatically. Big ＋/− buttons for at-the-table use.
- **Roll helper, or roll on the phone** — tap a stat, roll your physical die, and tap the number you got. No dice handy? Tap **🎲 Roll the die for me** and the app rolls it. Either way, if you hit the die's max, the app flags the 💥 explosion and walks you through rolling again and adding. Then it lets you spend adversity tokens (+1 each) and shows your final total. Failing a check adds a token for you.
- **Character creation in a minute** — assign the standard d4–d20 dice to stats (with swap-to-keep-it-legal enforcement, or turn that off for house rules), tap strength/flaw chips or type your own, plus trope, age, motivation, fear, backstory, and per-character session notes.
- **Backup/restore** — export and import all characters as JSON to move between devices.
- **Offline-capable PWA** — installs to your home screen and works without a connection once loaded.

## Running it

It's a fully static site — no build step. Any static server works:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deployment (GitHub Pages)

Pushes to `main` deploy automatically via `.github/workflows/deploy.yml`.

One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.
After the first deploy the app lives at `https://<user>.github.io/kids-on-bikes-app/` —
open that on your phone and use "Add to Home Screen" to install it.

## Data

Everything is stored in `localStorage` on the device (key `kob.characters.v1`).
Nothing leaves your phone; use Export JSON for backups.
