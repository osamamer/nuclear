# Nuclear

My music player for Linux and Android. Both apps live in this repository and stay in sync through a server I run myself.

| Folder | What it is |
| --- | --- |
| [`packages/player`](packages/player) | Desktop app (Tauri, Rust and React) |
| [`android`](android) | Android app (Kotlin and Jetpack Compose) |
| [`packages/sync-server`](packages/sync-server) | Account and sync server (Node.js and SQLite) |

## What this version adds

- Accounts that sync listening history, playlists, favorites, blacklist rules, chosen versions and taste between devices
- "Made for you" suggestions and Explore
- Wrapped, song pages, and redesigned artist and album pages
- Spotify stream counts
- Adding songs to several playlists at once
- Nuclear Calm on Android, a separate app that only plays the playlists chosen for it

## Download

Get the `.deb` for Linux and the APKs for Android from [Releases](https://github.com/osamamer/nuclear/releases). Use the `full` APKs for Nuclear and the `calm` APKs for Nuclear Calm.

## Development

Desktop needs Node.js 22 or newer, pnpm, Rust, and the [Tauri system packages](https://v2.tauri.app/start/prerequisites/).

```bash
git clone https://github.com/osamamer/nuclear.git
cd nuclear
pnpm install
pnpm dev
```

```bash
pnpm test           # Run all tests
pnpm lint           # Lint all packages
pnpm type-check     # TypeScript checks
```

To build and install the desktop package, run `./scripts/build-install-deb.sh`. For Android, see [`android/README.md`](android/README.md).

## License

The desktop app is a modified version of [nukeop/nuclear](https://github.com/nukeop/nuclear), changed since November 2026, under [AGPL-3.0](LICENSE). The Android app is under [MIT](android/LICENSE).
