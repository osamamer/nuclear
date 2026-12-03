# Nuclear for Android

The Android app that goes with the [Nuclear desktop player](..).

## Features

- Account sync with your own [Nuclear sync server](../packages/sync-server), including "Made for you" suggestions. Changes made away from the server are sent when it is reachable again.
- Nuclear Calm, a separate app that only plays the playlists chosen for it in Nuclear
- Wide layout for landscape screens and Android head units, with shortcuts to Search, Library, Offline and Explore
- Online streaming, offline downloads, synced lyrics and Spotify playlist import

## Head units

On a head unit that installs Android apps directly, use the `full` universal APK. Tap a track or the mini player to open Now Playing. The wide layout turns on by itself.

## Spotify sign-in

Add `nuclear://spotify-callback` as a redirect URI in your Spotify developer app.

## Build

Needs JDK 17 and the Android SDK.

```bash
cd android
./gradlew assembleDebug
```

`./scripts/install-apk.sh` builds the apps and puts them on the phone over adb or KDE Connect.

## License

[MIT](LICENSE).
