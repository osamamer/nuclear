import { Dna } from 'lucide-react';
import { FC, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, cn, EmptyState } from '@nuclearplayer/ui';

import type { AccountTaste, TasteChoice } from '../../../apis/syncServerApi';
import {
  artistPreferenceId,
  useAccountStore,
} from '../../../stores/accountStore';
import { useAccountError } from '../useAccountError';
import { useAccountTaste } from '../useAccountQueries';
import { AccountSection } from './AccountSection';

const CHOICES: TasteChoice[] = ['more', 'less', 'never'];
const INITIAL_ARTISTS = 25;

type ArtistRowProps = { artist: AccountTaste['artists'][number] };

const ArtistRow: FC<ArtistRowProps> = ({ artist }) => {
  const { t } = useTranslation('account');
  const preferArtist = useAccountStore((state) => state.preferArtist);
  const selected = useAccountStore(
    (state) => state.preferences[artistPreferenceId(artist.name)]?.preference,
  );

  return (
    <li
      data-testid="taste-artist"
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-1 py-2',
        selected === 'never' && 'opacity-60',
      )}
    >
      <div className="min-w-40 flex-1">
        <p className="truncate text-sm font-semibold">{artist.name}</p>
        <p className="text-foreground/55 text-xs">
          {[
            ...(artist.plays > 0
              ? [t('taste.plays', { count: artist.plays })]
              : []),
            ...artist.sources
              .filter((source) => source !== 'history')
              .map((source) => t(`taste.sources.${source}`)),
          ].join(' · ')}
        </p>
        <div className="bg-foreground/10 mt-1.5 h-1 overflow-hidden rounded-full">
          <div
            className="bg-primary h-full rounded-full"
            style={{ width: `${Math.round(artist.weight * 100)}%` }}
          />
        </div>
      </div>
      <div className="flex gap-1">
        {CHOICES.map((choice) => (
          <Button
            key={choice}
            size="xs"
            variant="text"
            aria-pressed={selected === choice}
            aria-label={t('taste.choiceLabel', {
              choice: t(`taste.${choice}`),
              artist: artist.name,
            })}
            className={cn(
              selected === choice &&
                'bg-foreground text-background hover:bg-foreground/90',
            )}
            onClick={() =>
              void preferArtist(
                artist.name,
                selected === choice ? null : choice,
              )
            }
          >
            {t(`taste.${choice}`)}
          </Button>
        ))}
      </div>
    </li>
  );
};

const RejectedTracks: FC = () => {
  const { t } = useTranslation('account');
  const preferences = useAccountStore((state) => state.preferences);
  const removePreference = useAccountStore((state) => state.removePreference);
  const rejected = Object.entries(preferences).filter(
    ([, preference]) => preference.kind === 'track',
  );

  if (rejected.length === 0) {
    return null;
  }

  return (
    <AccountSection title={t('taste.rejectedTitle')}>
      <ul className="flex flex-col">
        {rejected.map(([id, { artist, title }]) => (
          <li
            key={id}
            data-testid="taste-rejected-track"
            className="flex items-center justify-between gap-3 py-1.5"
          >
            <span className="min-w-0 truncate text-sm">
              <span className="font-semibold">{title}</span>
              <span className="text-foreground/55"> · {artist}</span>
            </span>
            <Button
              size="xs"
              variant="text"
              aria-label={t('taste.undoLabel', { title })}
              onClick={() => void removePreference(id)}
            >
              {t('taste.undo')}
            </Button>
          </li>
        ))}
      </ul>
    </AccountSection>
  );
};

export const TasteEditor: FC = () => {
  const { t } = useTranslation('account');
  const describeError = useAccountError();
  const { data, error } = useAccountTaste();
  const [showsAll, setShowsAll] = useState(false);
  const artists = data?.artists ?? [];
  const visible = artists.filter(
    (artist, index) =>
      showsAll || index < INITIAL_ARTISTS || artist.preference !== null,
  );

  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 pb-10">
      <p className="text-foreground/60 text-sm">{t('taste.description')}</p>
      {error && (
        <p role="alert" className="text-accent-red text-sm">
          {describeError(error)}
        </p>
      )}
      {data && artists.length === 0 && (
        <EmptyState
          icon={<Dna size={40} />}
          title={t('taste.empty')}
          description={t('taste.emptyDescription')}
        />
      )}
      <ul className="flex flex-col" aria-label={t('taste.title')}>
        {visible.map((artist) => (
          <ArtistRow key={artist.key} artist={artist} />
        ))}
      </ul>
      {visible.length < artists.length && (
        <div>
          <Button size="sm" onClick={() => setShowsAll(true)}>
            {t('taste.showAll')}
          </Button>
        </div>
      )}
      <RejectedTracks />
    </div>
  );
};
