import type { Track } from '@nuclearplayer/model';

import { bareTrack } from '../../../services/discover/trackKeys';
import type { TopTrack } from '../../../services/tauri/bindings';

export const topTrackToTrack = (track: TopTrack): Track => ({
  ...bareTrack(track.artists[0] ?? '', track.title, track.artworkUrl),
  artists: track.artists.map((name) => ({ name, roles: [] })),
});
