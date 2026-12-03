import type { ArtistCredit, Track } from '@nuclearplayer/model';
import { ArtistLinks } from '@nuclearplayer/ui';
import type { TopListEntry } from '@nuclearplayer/ui';

import type {
  TopAlbum,
  TopArtist,
  TopTrack,
} from '../../../services/tauri/bindings';
import { topTrackToTrack } from './topTrackToTrack';

type OpenArtist = (artist: ArtistCredit) => void;

type TrackEntryActions = {
  openArtist: OpenArtist;
  openSong: (track: Track) => void;
  playNow: (track: Track) => void;
};

export const artistEntries = (
  artists: TopArtist[],
  openArtist: OpenArtist,
): TopListEntry[] =>
  artists.map((artist) => ({
    id: artist.name,
    label: artist.name,
    imageUrl: artist.artworkUrl,
    value: artist.msPlayed,
    onLabelClick: () => openArtist({ name: artist.name, roles: [] }),
  }));

export const albumEntries = (
  albums: TopAlbum[],
  openArtist: OpenArtist,
): TopListEntry[] =>
  albums.map((album) => ({
    id: `${album.artist} - ${album.title}`,
    label: album.title,
    sublabel: (
      <ArtistLinks
        artists={[{ name: album.artist, roles: [] }]}
        onArtistClick={openArtist}
      />
    ),
    imageUrl: album.artworkUrl,
    value: album.msPlayed,
  }));

export const trackEntries = (
  topTracks: TopTrack[],
  { openArtist, openSong, playNow }: TrackEntryActions,
): TopListEntry[] =>
  topTracks.map((topTrack) => {
    const track = topTrackToTrack(topTrack);
    return {
      id: `${topTrack.artists.join(', ')} - ${topTrack.title}`,
      label: topTrack.title,
      sublabel: (
        <ArtistLinks artists={track.artists} onArtistClick={openArtist} />
      ),
      imageUrl: topTrack.artworkUrl,
      value: topTrack.msPlayed,
      onClick: () => playNow(track),
      onLabelClick: () => openSong(track),
    };
  });
