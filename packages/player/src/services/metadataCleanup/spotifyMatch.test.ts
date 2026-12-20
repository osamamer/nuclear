import type { Track } from '@nuclearplayer/model';

import { bestSpotifyMatch, keepsOriginalRecording } from './spotifyMatch';

const spotifyTrack = (
  artist: string,
  title: string,
  durationMs?: number,
): Track => ({
  title,
  artists: [{ name: artist, roles: ['main'] }],
  durationMs,
  source: { provider: 'spotify', id: `${artist}-${title}` },
});

describe('bestSpotifyMatch', () => {
  it('matches when the video title holds both artist and title', () => {
    const match = bestSpotifyMatch(
      {
        title: 'Leila Mourad - Otlob Enaya',
        uploader: 'Émile Simon 💖',
        durationMs: 200_000,
      },
      [
        spotifyTrack('Émile Simon', 'Desert', 200_000),
        spotifyTrack('Leila Mourad', 'Otlob Enaya', 195_000),
      ],
    );
    expect(match?.title).toBe('Otlob Enaya');
  });

  it('matches a short artist name inside the uploader', () => {
    const match = bestSpotifyMatch(
      {
        title: 'Lola El Malama',
        uploader: 'Warda El Gazaerya',
        durationMs: 627_000,
      },
      [spotifyTrack('Warda', 'Lola El Malama', 630_000)],
    );
    expect(match?.artists[0].name).toBe('Warda');
  });

  it('accepts spelling variants of the artist', () => {
    const match = bestSpotifyMatch(
      {
        title: 'Lola El Malama',
        uploader: 'Warda El Gazaerya',
        durationMs: 627_000,
      },
      [spotifyTrack('Warda El Gazaerya', 'Lola El Malama', 630_000)],
    );
    expect(match?.artists[0].name).toBe('Warda El Gazaerya');
  });

  it('rejects a result whose length is far off', () => {
    const match = bestSpotifyMatch(
      { title: 'Zay El Asal', uploader: 'Sabah', durationMs: 513_000 },
      [spotifyTrack('Sabah', 'Zay El Asal', 180_000)],
    );
    expect(match).toBeUndefined();
  });

  it('rejects karaoke results for an original upload', () => {
    const match = bestSpotifyMatch(
      { title: 'Under Pressure', uploader: 'Queen', durationMs: 247_000 },
      [spotifyTrack('Queen', 'Under Pressure (Karaoke Version)', 247_000)],
    );
    expect(match).toBeUndefined();
  });

  it('prefers the result closest in length', () => {
    const match = bestSpotifyMatch(
      { title: 'Shakira - Loca', uploader: 'shakiraVEVO', durationMs: 183_000 },
      [
        spotifyTrack('Shakira', 'Loca', 210_000),
        spotifyTrack('Shakira', 'Loca', 184_000),
      ],
    );
    expect(match?.durationMs).toBe(184_000);
  });
});

describe('keepsOriginalRecording', () => {
  it('does not keep a karaoke upload as the recording', () => {
    expect(
      keepsOriginalRecording({
        title: 'Loca',
        uploader: "Shakira Karaoke's Band",
      }),
    ).toBe(false);
  });

  it('keeps a regular upload', () => {
    expect(
      keepsOriginalRecording({ title: 'Ama Barawa', uploader: 'Nagat' }),
    ).toBe(true);
  });
});
