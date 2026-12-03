---
description: Keep your history, playlists, favorites and taste the same on every device.
---

# Account and sync

With an account, Nuclear shares your library with Nuclear for Android and with other computers. Your data goes to a sync server you run yourself.

## Set up

1. Start the [sync server](https://github.com/osamamer/nuclear/tree/master/packages/sync-server) and copy the invite code from its log.
2. Open **Account** at the bottom of the sidebar, choose **Create account**, and enter the code.
3. On your phone, open **Settings**, then **Nuclear account**. Enter the address shown under **Connect your phone**, and the same username and password.

## What syncs

* Listening history, including Wrapped and your stats
* Playlists. Folders and the order of your playlists stay on each device. On the phone, playlists of local files are not synced
* Favorite tracks, albums and artists
* Blacklist rules and the versions you chose for songs
* Your taste choices

Light profiles don't use the account.

Nuclear syncs every few minutes and shortly after you change something. Before the first sync it saves a copy of your library in the `backups` folder of its data directory.

### First sync

If your phone and your computer both have a playlist with the same name, the computer's version replaces the phone's. The phone saves a copy of its playlists in Downloads first, which you can import again.

### If sync pauses

When a large part of your library is suddenly missing, Nuclear asks before deleting it from the account. Choose **No, bring them back** if you didn't delete it yourself.

## Taste and suggestions

The server learns your taste from plays, skips, playlists and favorites on all devices. Open **Account**, then **Taste**, and choose **More**, **Less** or **Never** for an artist. To reject a single song, choose **Not interested** in its menu.

Suggestions appear at the top of Discover, and on the phone's home page.
