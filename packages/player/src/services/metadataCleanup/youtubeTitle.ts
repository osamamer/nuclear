const NOISE_WORDS = [
  'official music video',
  'official lyric video',
  'official video',
  'official audio',
  'official visualizer',
  'official',
  'music video',
  'lyric video',
  'lyrics video',
  'video clip',
  'videoclip',
  'clip officiel',
  'lyrics',
  'lyric',
  'with lyrics',
  'audio',
  'visualizer',
  'video',
  'clip',
  'full song',
  'full album',
  'hd',
  'hq',
  '4k',
  '1080p',
  '720p',
  'mv',
  'm/v',
  'vdownloader',
  'free download',
  'exclusive',
  'new',
  'كليب',
  'فيديو كليب',
  'فيديو',
  'حصريا',
  'حصريًا',
  'اغنية',
  'أغنية',
];

const DERIVATIVE_PATTERN =
  /\b(karaoke|instrumental|cover|8d|slowed|sped ?up|nightcore|reverb|remix|bass boosted)\b/i;

const UPLOADER_NOISE =
  /\s*(?:-\s*topic|vevo|official|music|channel|tv|records?|قناة)\s*$/i;

const BRACKETED = /[([【「][^)\]】」]*[)\]】」]/g;
const SEPARATORS = /\s+[-–—|]\s*|\s*[-–—|]\s+|\s*\/\s+|\s+\/\s*/;
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu;
const TRAILING_YEAR = /\s+(?:19|20)\d{2}\s*$/;

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const NOISE_PATTERN = new RegExp(
  `(?:^|\\s)(?:${NOISE_WORDS.map(escapeRegExp).join('|')})(?=\\s|$)`,
  'giu',
);

const collapseSpaces = (value: string): string =>
  value.replace(/\s+/g, ' ').trim();

const isNoiseOnly = (value: string): boolean =>
  collapseSpaces(value.replace(NOISE_PATTERN, ' ')) === '';

const stripNoiseBrackets = (value: string): string =>
  value.replace(BRACKETED, (bracketed) =>
    isNoiseOnly(bracketed.slice(1, -1)) ? ' ' : bracketed,
  );

const stripTrailingNoise = (value: string): string => {
  let current = value;
  for (;;) {
    const next = collapseSpaces(
      current.replace(NOISE_PATTERN, ' ').replace(TRAILING_YEAR, ''),
    );
    if (next === current) {
      return current;
    }
    current = next;
  }
};

export const cleanVideoTitle = (title: string): string =>
  stripTrailingNoise(
    collapseSpaces(stripNoiseBrackets(title.replace(EMOJI, ' '))),
  );

export const cleanUploader = (uploader: string): string => {
  let current = collapseSpaces(uploader.replace(EMOJI, ' '));
  for (;;) {
    const next = collapseSpaces(current.replace(UPLOADER_NOISE, ''));
    if (next === current || next === '') {
      return current;
    }
    current = next;
  }
};

export const titleParts = (title: string): string[] =>
  cleanVideoTitle(title)
    .split(SEPARATORS)
    .map((part) => collapseSpaces(part.replace(BRACKETED, ' ')))
    .filter((part) => part.length > 0 && !isNoiseOnly(part));

export const isDerivativeUpload = (text: string): boolean =>
  DERIVATIVE_PATTERN.test(text);

export const searchQueriesFor = (title: string, uploader: string): string[] => {
  const parts = titleParts(title);
  const artist = cleanUploader(uploader);
  const cleaned = collapseSpaces(
    cleanVideoTitle(title).replace(BRACKETED, ' '),
  );
  const queries = [
    parts.length >= 2 ? `${parts[0]} ${parts[1]}` : undefined,
    artist ? `${artist} ${parts[0] ?? cleaned}` : undefined,
    parts.length >= 2 ? `${parts[1]} ${parts[0]}` : undefined,
    cleaned,
  ];
  return Array.from(
    new Set(
      queries
        .filter((query): query is string => Boolean(query))
        .map(collapseSpaces)
        .filter((query) => query.length > 1),
    ),
  ).slice(0, 3);
};
