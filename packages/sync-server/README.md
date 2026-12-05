# Nuclear sync server

Keeps listening history, playlists, favorites, blacklist rules, chosen versions and taste the same on every device, for Nuclear on the desktop and [Nuclear for Android](https://github.com/osamamer/nuclear). It also builds the suggestions both apps show.

It is one small Node.js process with a SQLite database. You run it yourself, and accounts need an invite code.

## Run it

```bash
cd packages/sync-server
docker compose up -d --build
docker logs nuclear-sync
```

The log shows the invite code for the first account. That account can create more invite codes in Nuclear, under Account. Each code works once, for 7 days. If the first code expired, make a new one:

```bash
docker exec nuclear-sync node src/main.ts invite
```

The server listens on port 4780. Set `PORT` or `HOST` in the environment to change that. Data is in the `nuclear-sync-data` Docker volume.

Without Docker, use Node.js 22.18 or newer: `DATA_DIR=./data pnpm --filter @nuclearplayer/sync-server start`.

## Host it online for free (Google Cloud)

Google Cloud's free tier includes one small server (an `e2-micro`) that never expires. That is plenty for a few accounts, and your devices then sync from anywhere over HTTPS.

1. Sign in at [console.cloud.google.com](https://console.cloud.google.com) and start the free trial. It asks for a card to confirm you are a person. The e2-micro stays free after the trial as long as you keep to the settings below.
2. Open **Compute Engine → VM instances** (enable the API if asked) and click **Create instance**:
   - Region: `us-central1`, `us-west1` or `us-east1`. Only these are free.
   - Machine type: `e2-micro`.
   - Boot disk: Debian 12, **Standard persistent disk**, 30 GB.
   - Firewall: tick **Allow HTTP traffic** and **Allow HTTPS traffic**.
3. When it is running, click **SSH** next to it. In the window that opens, run:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/osamamer/nuclear/master/packages/sync-server/deploy/setup-vm.sh | bash
   ```

   It installs Docker, downloads the server, gets an HTTPS certificate and starts everything. At the end it prints the server address (like `https://34-123-45-67.sslip.io`) and the invite code for your first account.
4. In Nuclear on the desktop and on your phone, enter that address on the account page and sign up with the invite code.

The address uses [sslip.io](https://sslip.io), so you don't need to buy a domain. If you'd rather use your own name, point it at the server's IP and run the script with `DOMAIN=music.example.com` in front of `bash`.

To update the server later, open SSH and run the same command again. Your data stays in the `nuclear-sync-data` volume. The commands under [Back up](#back-up) and [Forgotten password](#forgotten-password) work on the server too, with `sudo` in front of `docker`.

`TRUST_PROXY=1` makes the server read the client address from the `X-Forwarded-For` header. The cloud setup sets it because Caddy sits in front. Don't set it when the server is reachable directly.

## Connect your devices

- On the same computer, use `http://localhost:4780`.
- On your phone, use the address Nuclear shows under Account, like `http://192.168.1.10:4780`. The phone has to be on the same network. Away from home, the phone keeps its changes and sends them later.

If the computer gets a new address, change it on the phone in the account page. A fixed address in your router prevents that.

## Security

- Run directly, connections use plain HTTP, so other people on the same network could read them. Don't forward the port to the internet. To use it from anywhere, use the [cloud setup](#host-it-online-for-free-google-cloud), which adds HTTPS, or put it behind a VPN.
- Passwords are hashed with scrypt, and device tokens are stored hashed. Ten failed sign-ins block further attempts for 15 minutes.
- To find suggestions, the server sends artist names from your taste to Deezer's public API. It sends nothing else.

## Forgotten password

```bash
docker exec -it nuclear-sync node src/main.ts reset-password <username>
```

This also signs out all devices of that account.

## Back up

```bash
docker exec nuclear-sync node -e "new (require('node:sqlite').DatabaseSync)('/data/sync.db').exec(\"VACUUM INTO '/data/backup.db'\")"
docker cp nuclear-sync:/data/backup.db .
docker exec nuclear-sync rm /data/backup.db
```

## How sync works

Every account has a counter (`rev`) that goes up with each change.

- `POST /v1/push` sends changed records, plays and deletions. Each record names the revision it was based on (`baseRev`).
- `GET /v1/changes?since=<rev>` returns what other devices changed.

| Data | When two devices change it at the same time |
| --- | --- |
| Playlists | Three-way merge. Songs added on either device stay, songs removed on either device go |
| Other records | The last one to sync wins. An edit wins over a deletion |
| Plays | Never conflict. A deleted play stays deleted |

A push that would delete at least 10 records and at least half of a collection is refused with `mass_delete` until the user confirms it. The server keeps the last 10 versions of each playlist.

Phones get a smaller view of playlists and favorites. The server keeps the full desktop song data and puts it back when the phone edits a playlist.
