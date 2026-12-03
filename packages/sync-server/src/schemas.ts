import { z } from 'zod';

const text = z.string().max(2000);
const name = z.string().min(1).max(1000);

export const COLLECTIONS = [
  'playlist',
  'favoriteTrack',
  'favoriteAlbum',
  'favoriteArtist',
  'block',
  'version',
  'taste',
] as const;

export type Collection = (typeof COLLECTIONS)[number];

export type Platform = 'desktop' | 'mobile';

const providerRefSchema = z
  .object({ provider: z.string(), id: z.string() })
  .loose();

const artworkSetSchema = z
  .object({ items: z.array(z.object({ url: z.string() }).loose()) })
  .loose();

export const trackSchema = z
  .object({
    title: text,
    artists: z.array(z.object({ name: text }).loose()),
    album: z.object({ title: text }).loose().optional(),
    durationMs: z.number().optional(),
    artwork: artworkSetSchema.optional(),
    source: providerRefSchema,
  })
  .loose();

export type Track = z.infer<typeof trackSchema>;

const playlistItemSchema = z
  .object({
    id: name,
    addedAtIso: z.string(),
    note: z.string().optional(),
    track: trackSchema,
  })
  .loose();

export const playlistSchema = z
  .object({
    name: z.string().max(1000),
    description: z.string().optional(),
    artwork: artworkSetSchema.optional(),
    origin: providerRefSchema.optional(),
    createdAtIso: z.string(),
    items: z.array(playlistItemSchema).max(50_000),
  })
  .loose();

export type PlaylistItem = z.infer<typeof playlistItemSchema>;
export type Playlist = z.infer<typeof playlistSchema>;

const favoriteSchema = (ref: z.ZodType) =>
  z.object({ ref, addedAtIso: z.string() });

const albumSchema = z
  .object({
    title: text,
    artists: z.array(z.object({ name: text }).loose()).optional(),
    artwork: artworkSetSchema.optional(),
    source: providerRefSchema,
  })
  .loose();

const artistSchema = z
  .object({
    name: text,
    artwork: artworkSetSchema.optional(),
    source: providerRefSchema,
  })
  .loose();

const minute = z.number().int().min(0).max(1439);

export const blockSchema = z.object({
  target: z.enum(['track', 'artist', 'album', 'keyword']),
  value: name,
  artist: text.optional(),
  startMinute: minute.optional(),
  endMinute: minute.optional(),
  trackId: z.string().optional(),
  trackDurationMs: z.number().optional(),
});

export type Block = z.infer<typeof blockSchema>;

const versionSchema = z.object({
  artist: text,
  title: text,
  provider: name,
  streamId: name,
});

export const tasteSchema = z.object({
  kind: z.enum(['artist', 'track']),
  artist: text,
  title: text.optional(),
  preference: z.enum(['more', 'less', 'never']),
});

export type TastePreference = z.infer<typeof tasteSchema>;

export const RECORD_SCHEMAS: Record<Collection, z.ZodType> = {
  playlist: playlistSchema,
  favoriteTrack: favoriteSchema(trackSchema),
  favoriteAlbum: favoriteSchema(albumSchema),
  favoriteArtist: favoriteSchema(artistSchema),
  block: blockSchema,
  version: versionSchema,
  taste: tasteSchema,
};

export const mobileTrackSchema = z.object({
  title: text,
  artists: z.array(text),
  albumTitle: text.nullish(),
  durationMs: z.number().nullish(),
  artworkUrl: text.nullish(),
  provider: z.string().nullish(),
  providerId: z.string().nullish(),
});

export type MobileTrack = z.infer<typeof mobileTrackSchema>;

export const mobilePlaylistSchema = z.object({
  name: z.string().max(1000),
  description: z.string().nullish(),
  artworkUrl: text.nullish(),
  spotifyUrl: text.nullish(),
  createdAtIso: z.string(),
  items: z
    .array(mobileTrackSchema.extend({ id: name, addedAtIso: z.string() }))
    .max(50_000),
});

export type MobilePlaylist = z.infer<typeof mobilePlaylistSchema>;

export const mobileFavoriteSchema = mobileTrackSchema.extend({
  addedAtIso: z.string(),
});

const timestamp = z.number().int().min(0);

export const playSchema = z.object({
  id: name,
  title: text,
  artists: z.array(text),
  albumTitle: text.nullish(),
  durationMs: z.number().nullish(),
  artworkUrl: text.nullish(),
  provider: z.string().nullish(),
  providerId: z.string().nullish(),
  startedAt: timestamp,
  msPlayed: timestamp,
  endReason: z.enum(['finished', 'skipped', 'stopped']).nullish(),
  endPositionMs: z.number().nullish(),
});

export type Play = z.infer<typeof playSchema>;

export const pushSchema = z.object({
  records: z
    .array(
      z.object({
        collection: z.enum(COLLECTIONS),
        id: name,
        baseRev: z.number().int().min(0),
        data: z.unknown(),
      }),
    )
    .max(5000)
    .default([]),
  plays: z.array(playSchema).max(5000).default([]),
  deletedPlayIds: z.array(name).max(20_000).default([]),
  confirmMassDelete: z.boolean().default(false),
});

export type PushRequest = z.infer<typeof pushSchema>;
export type PushRecord = PushRequest['records'][number];

const credentials = {
  username: z
    .string()
    .trim()
    .regex(/^[\p{L}\p{N}._-]{2,40}$/u),
  password: z.string().min(1).max(200),
  deviceName: z.string().trim().min(1).max(100),
  platform: z.enum(['desktop', 'mobile']),
};

const newPassword = z.string().min(8).max(200);

export const loginSchema = z.object(credentials);

export const registerSchema = z.object({
  ...credentials,
  password: newPassword,
  inviteCode: z.string().trim().min(1).max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(200),
  newPassword,
});

export const deleteAccountSchema = z.object({ password: z.string().max(200) });
