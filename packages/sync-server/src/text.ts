const SPACES = /[\s\p{Z}]+/gu;
const DECORATIONS = /\s*[([][^)\]]*[)\]]\s*/g;
const FEATURING = /\s+(feat\.?|ft\.?|featuring)\s+.*$/i;
const ARTIST_SEPARATOR = /\s*[,&]\s*|\s+(?:feat\.?|ft\.?|featuring)\s+/gi;

export const normalizeName = (value: string): string =>
  value.toLowerCase().replace(SPACES, ' ').trim();

export const looseTitle = (value: string): string =>
  normalizeName(value.replace(DECORATIONS, ' ').replace(FEATURING, '')) ||
  normalizeName(value);

export const songKey = (artist: string, title: string): string =>
  `${normalizeName(artist)}::${looseTitle(title)}`;

type Span = { start: number; end: number };

const separatedSpans = (value: string): Span[] => {
  const separators = [...value.matchAll(ARTIST_SEPARATOR)];
  const starts = [
    0,
    ...separators.map((match) => match.index + match[0].length),
  ];
  const ends = [...separators.map((match) => match.index), value.length];
  return starts
    .map((start, index) => ({ start, end: ends[index] }))
    .filter((span) => span.end > span.start);
};

export const splitArtists = (
  artists: string[],
  knownArtists: Set<string>,
): string[] => {
  const cleaned = artists.map((artist) => artist.trim()).filter(Boolean);
  if (cleaned.length !== 1) {
    return cleaned;
  }
  const [credit] = cleaned;
  const spans = separatedSpans(credit);
  const result: string[] = [];
  let first = 0;
  while (first < spans.length) {
    const candidates = spans
      .slice(first)
      .map((span, offset) => ({
        name: credit.slice(spans[first].start, span.end),
        next: first + offset + 1,
      }))
      .reverse();
    const match =
      candidates.find((candidate) =>
        knownArtists.has(normalizeName(candidate.name)),
      ) ?? candidates[candidates.length - 1];
    result.push(match.name);
    first = match.next;
  }
  return result;
};

export const leadArtist = (credit: string): string =>
  credit.split(ARTIST_SEPARATOR)[0] ?? credit;
