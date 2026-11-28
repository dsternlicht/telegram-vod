# PokeTV ⚡

A kid-friendly, Netflix-style player for a video series posted in a Telegram channel. I built it so my
kids could watch Pokémon (Hebrew dub) on an iPad and a Windows PC, with big buttons, their place
saved, and nothing stored on disk.

![Home screen: continue watching, with episode previews](docs/home.jpg)

| Pick a season and an episode | Poké Ball loader while the episode starts |
|---|---|
| ![Season bubbles and episode grid, with watched marks and progress](docs/seasons.jpg) | ![Loading screen with a wobbling Poké Ball](docs/loader.jpg) |

- **Browse by season.** Big, colorful season bubbles and episode cards, with preview frames taken
  from each episode.
- **Watch right away.** An episode starts playing about a second after it's tapped, while the rest
  downloads in the background. Skipping ahead jumps the download to that spot.
- **Nothing kept.** Episodes are downloaded to a temp folder and deleted when they end, when the
  player closes, or when another episode starts. Only the episode list and small preview images
  are kept.
- **Picks up where you left off.** Season, episode and position are saved automatically in the
  browser (no database). "Continue watching" brings you back to the exact spot. ✕ on a card
  clears its progress.
- **Plays the next episode** after a short countdown, and gets it ready in the background.
- **Hebrew, right-to-left interface,** built for kids: a Poké Ball loading animation, touch
  friendly on tablets, full screen.

It runs on your own computer and is opened from any device on your home Wi-Fi.

> Only use it with channels and content you have the right to watch.

## Requirements

- **Node.js 18+**
- **A Telegram account** that has joined the channel.
- **ffmpeg** (optional) for episode previews: `brew install ffmpeg` (macOS), `winget install ffmpeg`
  (Windows), or `apt install ffmpeg` (Linux). Without it, the cards show colored episode numbers.
- **macOS** for the background service and the `poketv.local` address. On Windows or Linux,
  `npm start` works, and the other devices use the computer's IP address.

## Setup

```bash
git clone https://github.com/dsternlicht/poketv.git
cd poketv
npm install
cp .env.example .env
```

### 1. Telegram API keys

Telegram requires every app that reads channels to have its own keys:

1. Go to https://my.telegram.org and log in with your phone number. The code arrives in your
   Telegram app.
2. Open **API development tools** and create an app. Any name works, and the other fields can be
   anything.
3. Copy `api_id` and `api_hash` into `TG_API_ID` and `TG_API_HASH` in `.env`.

### 2. Choose a channel

Set `TG_CHANNEL_ID` in `.env` to the channel with the episodes. Your account has to have joined it.

- **Public channel:** its username, e.g. `@somechannel` or `https://t.me/somechannel`.
- **Any channel:** its numeric id. Open the channel in [Telegram Web](https://web.telegram.org/a/).
  The address ends with `#-100…`, and that number (including the `-100`) is the id.

PokeTV finds the season and episode in each video's file name or caption, for example:

| File name                     | Season | Episode |
|-------------------------------|--------|---------|
| `My Show ע21 פ1.mp4`          | 21     | 1       |
| `My Show עונה 3 פרק 12.mp4`   | 3      | 12      |
| `My.Show.S01E05.mp4`          | 1      | 5       |

Videos it can't number show up under "סרטים ועוד" ("movies and more").

### 3. Log in to Telegram

```bash
npm run login
```

A QR code appears in the terminal. On your phone, open Telegram → **Settings → Devices → Link
Desktop Device** and scan it. If you use two-step verification, the terminal then asks for that
password. Or run `npm run login -- --phone` to log in with a code instead.

The login is saved to `.session`. **Keep it private:** it gives full access to your Telegram
account. It's in `.gitignore`. To revoke it, end the session in Telegram → Settings → Devices.

### 4. Run it

```bash
npm start
```

```
Ready!
  this computer:      http://localhost:8888
  iPad / other PCs:   http://poketv.local:8888
```

The first start reads the whole channel, which takes about a minute for around 800 videos. After
that, new posts are picked up on every start or with the ↻ button.

### 5. Keep it running (macOS)

```bash
npm run service:install     # starts now, at every login, and restarts itself if it crashes
npm run service:status
npm run service:logs
npm run service:uninstall   # stop it and remove it
```

The computer has to be awake while the kids watch.

## On the kids' devices

- **iPad:** open `http://poketv.local:8888` in Safari, then Share → **Add to Home Screen**. It gets
  its own icon and opens full screen like an app.
- **Windows / Mac:** open the address in Chrome or Edge, then drag it to the desktop for a
  shortcut. Esc closes the player.

Progress is saved separately in each browser, so every device keeps its own place.

## Settings (`.env`)

| Setting         | Default    | What it does                                                             |
|-----------------|------------|--------------------------------------------------------------------------|
| `TG_API_ID`     |            | Telegram API id                                                          |
| `TG_API_HASH`   |            | Telegram API hash                                                        |
| `TG_CHANNEL_ID` |            | The channel to watch                                                     |
| `PORT`          | `8888`     | Web app port                                                             |
| `HOST`          | `0.0.0.0`  | `0.0.0.0` = any device on your Wi-Fi, `127.0.0.1` = this computer only  |
| `LOCAL_NAME`    | `poketv`   | macOS: the `<name>.local` address to announce (empty = off)              |

## How it works

- **Catalog.** The server logs in as you through Telegram's API (with [GramJS](https://gram.js.org)),
  reads the channel's messages, and saves the list of videos to `data/catalog.json`.
- **Playback.** When an episode starts, the server pulls the file from Telegram in 512 KB pieces,
  4 at a time, into a temp file. It streams to the browser with HTTP range support, so playback
  starts as soon as the first pieces arrive. Seeking to a part that isn't downloaded yet moves the
  download there.
- **Cleanup.** Files are deleted when an episode ends, when the player closes, when another episode
  starts, after 30 minutes without playback, and whenever the server starts or stops. At most two
  episodes are on disk at once (the current one and the next).
- **Previews.** ffmpeg grabs a frame from the middle of each episode through a local endpoint that
  fetches only the bytes it needs, a few MB rather than the whole file. The frames are cached as
  small JPEGs in `data/thumbs`.
- **Progress.** Saved in the browser's `localStorage`. There's no database and no accounts.

## License

MIT
