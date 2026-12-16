import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Disc3,
  Link2,
  Play,
  RotateCcw,
  Search,
  Square,
} from 'lucide-react';
import { FC, FormEvent, useState } from 'react';

import { Sound } from '@nuclearplayer/hifi';
import { useTranslation } from '@nuclearplayer/i18n';
import type { StreamCandidate, Track } from '@nuclearplayer/model';
import {
  Button,
  cn,
  Dialog,
  FilterChips,
  formatTimeMillis,
  Input,
  Loader,
  Toggle,
} from '@nuclearplayer/ui';

import { useCoreSetting } from '../hooks/useCoreSetting';
import { useVersionPreview } from '../hooks/useVersionPreview';
import { keyOfTrack } from '../services/discover/trackKeys';
import { providersHost } from '../services/providersHost';
import { getLocalStreamId } from '../services/streamVerification';
import {
  applyVersion,
  extractYoutubeVideoId,
  findVersions,
  findVersionsByQuery,
  resolveDirectVersion,
  VERSION_VARIANTS,
  VersionVariant,
} from '../services/versions/trackVersions';
import { useVersionPickerStore } from '../stores/versionPickerStore';
import { errorMessage } from '../utils/errorMessage';

type VersionPreview = ReturnType<typeof useVersionPreview>;

const compactNumber = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const formatDurationDelta = (
  expectedMs?: number,
  actualMs?: number,
): string | null => {
  if (!expectedMs || !actualMs) {
    return null;
  }
  const diffSeconds = Math.round((actualMs - expectedMs) / 1000);
  if (Math.abs(diffSeconds) < 3) {
    return null;
  }
  return `${diffSeconds > 0 ? '+' : ''}${diffSeconds}s`;
};

const formatCodec = (codec?: string): string | undefined => {
  if (!codec) {
    return undefined;
  }
  if (codec.startsWith('mp4a')) {
    return 'AAC';
  }
  return codec.split('.')[0].toUpperCase();
};

type PreviewButtonProps = {
  candidate: StreamCandidate;
  preview: VersionPreview;
};

const PreviewButton: FC<PreviewButtonProps> = ({ candidate, preview }) => {
  const { t } = useTranslation('track');
  const isActive = preview.candidateId === candidate.id;
  const isLoading = isActive && preview.isLoading;
  const hasFailed = preview.failedIds.includes(candidate.id);
  const label = hasFailed
    ? t('versions.previewFailed')
    : isActive
      ? t('versions.stopPreview')
      : t('versions.preview');

  return (
    <button
      type="button"
      data-testid="version-preview-button"
      aria-label={label}
      title={label}
      aria-pressed={isActive}
      onClick={() => preview.toggle(candidate)}
      className="group/preview bg-muted relative flex size-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg"
    >
      {candidate.thumbnail ? (
        <img
          src={candidate.thumbnail}
          alt=""
          className="size-full object-cover"
        />
      ) : (
        <Disc3 size={20} className="text-foreground/40" />
      )}
      <span
        className={cn(
          'absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition-opacity group-hover/preview:opacity-100',
          (isActive || hasFailed) && 'opacity-100',
          hasFailed && 'bg-accent-red/60',
        )}
      >
        {isLoading ? (
          <Loader size="sm" />
        ) : isActive ? (
          <Square size={16} fill="currentColor" />
        ) : (
          <Play size={18} fill="currentColor" />
        )}
      </span>
    </button>
  );
};

type VersionListProps = {
  data?: StreamCandidate[];
  trackDurationMs?: number;
  preferredId?: string;
  isLoading: boolean;
  isError: boolean;
  selectedId: string | undefined;
  onSelect: (candidate: StreamCandidate) => void;
  preview: VersionPreview;
};

const VersionList: FC<VersionListProps> = ({
  data,
  trackDurationMs,
  preferredId,
  isLoading,
  isError,
  selectedId,
  onSelect,
  preview,
}) => {
  const { t } = useTranslation('track');
  if (isLoading) {
    return (
      <div
        data-testid="version-picker-loading"
        className="flex justify-center py-10"
      >
        <Loader />
      </div>
    );
  }

  if (isError || !data || data.length === 0) {
    return (
      <p
        data-testid="version-picker-empty"
        className="text-foreground/60 py-8 text-center text-sm"
      >
        {t('versions.none')}
      </p>
    );
  }

  return (
    <ul
      data-testid="version-picker-list"
      className="flex max-h-[38vh] flex-col gap-1.5 overflow-y-auto pr-1"
    >
      {data.map((candidate) => {
        const resolved = preview.resolvedCandidate(candidate);
        const { stream } = resolved;
        const duration = candidate.durationMs ?? stream?.durationMs;
        const durationDelta = formatDurationDelta(trackDurationMs, duration);
        const codec = formatCodec(stream?.codec);
        const container = stream?.container?.toUpperCase();
        const isInspecting = preview.inspectingIds.includes(candidate.id);
        const metadataParts = [
          candidate.uploader,
          duration !== undefined && formatTimeMillis(duration),
          candidate.viewCount !== undefined &&
            t('versions.views', {
              value: compactNumber.format(candidate.viewCount),
            }),
        ].filter(Boolean);
        const isSelected = candidate.id === selectedId;
        const isPreviewing =
          preview.candidateId === candidate.id && !preview.isLoading;
        const progress =
          isPreviewing && preview.duration > 0
            ? (preview.position / preview.duration) * 100
            : 0;

        return (
          <li
            key={candidate.id}
            className={cn(
              'border-border/60 hover:border-primary/60 hover:bg-primary/5 relative flex shrink-0 items-center gap-3 overflow-hidden rounded-xl border p-2 transition-colors',
              isSelected && 'border-primary bg-primary/10',
            )}
          >
            <PreviewButton candidate={candidate} preview={preview} />
            <button
              type="button"
              data-testid="version-option"
              aria-pressed={isSelected}
              onClick={() => onSelect(candidate)}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 self-stretch text-left"
            >
              <div className="min-w-0 flex-1">
                <span className="text-foreground block truncate text-sm font-semibold">
                  {candidate.title}
                </span>
                <div className="text-foreground/55 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="truncate" title={metadataParts.join(' · ')}>
                    {metadataParts.join(' · ')}
                  </span>
                  {durationDelta && (
                    <span className="bg-muted text-foreground/70 rounded px-1.5 py-0.5 font-mono text-[10px]">
                      {durationDelta}
                    </span>
                  )}
                  {candidate.id === preferredId && (
                    <span
                      data-testid="version-preferred-badge"
                      className="text-primary font-semibold"
                    >
                      {t('versions.yourPick')}
                    </span>
                  )}
                </div>
                {stream && (
                  <div
                    data-testid="version-stream-stats"
                    className="mt-1 flex flex-wrap items-center gap-1.5"
                  >
                    {stream.bitrateKbps && (
                      <span className="bg-primary/15 text-primary rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                        {t('versions.bitrate', { value: stream.bitrateKbps })}
                      </span>
                    )}
                    {codec && (
                      <span className="bg-muted text-foreground/75 rounded px-1.5 py-0.5 font-mono text-[10px]">
                        {codec}
                      </span>
                    )}
                    {container && container !== codec && (
                      <span className="bg-muted text-foreground/65 rounded px-1.5 py-0.5 font-mono text-[10px]">
                        {container}
                      </span>
                    )}
                  </div>
                )}
              </div>
              {isSelected && (
                <Check size={18} className="text-primary mr-1 shrink-0" />
              )}
            </button>
            {!stream && (
              <button
                type="button"
                data-testid="version-inspect-button"
                disabled={isInspecting}
                title={t('versions.checkQuality')}
                aria-label={t('versions.checkQuality')}
                onClick={(event) => {
                  event.stopPropagation();
                  void preview.inspect(candidate);
                }}
                className="text-foreground/50 hover:text-foreground hover:bg-muted flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:opacity-50"
              >
                {isInspecting ? <Loader size="sm" /> : <Activity size={14} />}
              </button>
            )}
            {isPreviewing && (
              <span
                data-testid="version-preview-progress"
                className="bg-primary absolute bottom-0 left-0 h-0.5 transition-[width]"
                style={{ width: `${progress}%` }}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
};

const VersionPickerBody: FC<{
  track: Track;
  playlistId?: string;
  onClose: () => void;
}> = ({ track, playlistId, onClose }) => {
  const { t } = useTranslation('track');
  const [variant, setVariant] = useState<VersionVariant>('original');
  const [choice, setSelected] = useState<StreamCandidate | null>(null);
  const [remember, setRemember] = useState(true);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');
  const [customSearch, setCustomSearch] = useState<{
    query: string;
    rawOrder: boolean;
  } | null>(null);
  const [rawOrder, setRawOrder] = useState(false);
  const [directCandidates, setDirectCandidates] = useState<StreamCandidate[]>(
    [],
  );
  const [directLoading, setDirectLoading] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);
  const [probingTop, setProbingTop] = useState(false);
  const [activeProvider, setActiveProvider] = useState(() =>
    providersHost.getActive('streaming'),
  );
  const preview = useVersionPreview();
  const [volume] = useCoreSetting<number>('playback.volume');
  const artistNames = track.artists.map((artist) => artist.name).join(', ');
  const streamingProviders = providersHost.list('streaming');

  const preferredId = getLocalStreamId(track);
  const {
    data: found,
    isLoading,
    isError,
  } = useQuery({
    queryKey: [
      'track-versions',
      activeProvider,
      keyOfTrack(track),
      track.durationMs,
      customSearch
        ? `custom:${customSearch.query}:${customSearch.rawOrder}`
        : variant,
    ],
    queryFn: () =>
      customSearch
        ? findVersionsByQuery(track, customSearch.query, customSearch.rawOrder)
        : findVersions(track, variant),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });

  const current = track.streamCandidates?.[0];
  const preferred = current?.userSelected ? current.id : preferredId;
  const baseData =
    found &&
    !customSearch &&
    variant === 'original' &&
    activeProvider &&
    preferred &&
    !found.some(({ id }) => id === preferred)
      ? [
          current?.id === preferred
            ? current
            : {
                id: preferred,
                title: track.title,
                failed: false,
                source: { provider: activeProvider, id: preferred },
              },
          ...found,
        ]
      : found;

  const data = baseData
    ? [
        ...directCandidates,
        ...baseData.filter(
          (candidate) =>
            !directCandidates.some((direct) => direct.id === candidate.id),
        ),
      ]
    : directCandidates.length > 0
      ? directCandidates
      : undefined;

  const selected =
    choice ??
    data?.find((candidate) => candidate.id === preferred) ??
    data?.[0];

  const isDirectLink = Boolean(extractYoutubeVideoId(fallbackInput));
  const showFallback =
    fallbackOpen || isError || (!isLoading && (!data || data.length === 0));

  const handleFallbackSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = fallbackInput.trim();
    if (!trimmed) {
      return;
    }
    setDirectError(null);

    if (extractYoutubeVideoId(trimmed)) {
      if (!activeProvider) {
        return;
      }
      setDirectLoading(true);
      try {
        const resolved = await resolveDirectVersion(
          trimmed,
          activeProvider,
          track.title,
        );
        setDirectCandidates((existing) => [
          resolved,
          ...existing.filter((item) => item.id !== resolved.id),
        ]);
        setSelected(resolved);
      } catch (error) {
        setDirectError(errorMessage(error));
      } finally {
        setDirectLoading(false);
      }
      return;
    }

    setCustomSearch({ query: trimmed, rawOrder });
    setSelected(null);
    preview.stop();
  };

  const probeTopQuality = async () => {
    if (!data || probingTop) {
      return;
    }
    setProbingTop(true);
    try {
      const targets = data
        .filter((candidate) => !preview.resolvedCandidate(candidate).stream)
        .slice(0, 3);
      for (const candidate of targets) {
        await preview.inspect(candidate);
      }
    } finally {
      setProbingTop(false);
    }
  };

  const confirm = async () => {
    if (!selected) {
      return;
    }
    preview.keepMainPaused();
    preview.stop();
    onClose();
    await applyVersion(
      track,
      preview.resolvedCandidate(selected),
      remember,
      playlistId,
      preview.positionFor(selected.id),
    );
  };

  const hasUnresolved = Boolean(
    data?.some((candidate) => !preview.resolvedCandidate(candidate).stream),
  );

  return (
    <div data-testid="version-picker" className="flex flex-col gap-3.5">
      <div>
        <Dialog.Title>{t('versions.title')}</Dialog.Title>
        <p className="text-foreground/60 mt-1 truncate text-sm">
          {track.title} · {artistNames}
        </p>
        <p className="text-foreground/45 mt-1 text-xs">{t('versions.hint')}</p>
      </div>
      <FilterChips
        data-testid="version-variants"
        items={VERSION_VARIANTS.map((id) => ({
          id,
          label: t(`versions.variants.${id}`),
        }))}
        selected={customSearch ? '' : variant}
        onChange={(id) => {
          setCustomSearch(null);
          setVariant(id as VersionVariant);
          setSelected(null);
          preview.stop();
        }}
      />
      {data && data.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-foreground/55">
            {t('versions.fetchedSummary', {
              count: data.length,
              provider: activeProvider ?? '',
            })}
          </span>
          {hasUnresolved && (
            <button
              type="button"
              data-testid="version-check-top-quality"
              disabled={probingTop}
              onClick={() => void probeTopQuality()}
              className="text-primary hover:bg-primary/10 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 font-medium transition-colors disabled:opacity-50"
            >
              {probingTop ? <Loader size="sm" /> : <Activity size={13} />}
              {t('versions.checkTopQuality')}
            </button>
          )}
        </div>
      )}
      <VersionList
        data={data}
        trackDurationMs={track.durationMs}
        preferredId={preferredId}
        isLoading={isLoading}
        isError={isError}
        selectedId={selected?.id}
        onSelect={(candidate) => {
          setSelected(candidate);
          void preview.start(candidate);
        }}
        preview={preview}
      />
      <div className="border-border/60 bg-muted/25 rounded-xl border p-2.5">
        <button
          type="button"
          data-testid="version-fallback-toggle"
          onClick={() => setFallbackOpen((open) => !open)}
          className="text-foreground/75 hover:text-foreground flex w-full cursor-pointer items-center justify-between text-xs font-semibold"
        >
          <span>{t('versions.fallbackTitle')}</span>
          {showFallback ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {showFallback && (
          <div className="mt-2.5 flex flex-col gap-2.5">
            <form
              onSubmit={(event) => void handleFallbackSubmit(event)}
              className="flex items-center gap-2"
            >
              <div className="relative flex-1">
                {isDirectLink ? (
                  <Link2
                    size={14}
                    className="text-primary pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
                  />
                ) : (
                  <Search
                    size={14}
                    className="text-foreground/45 pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
                  />
                )}
                <Input
                  data-testid="version-fallback-input"
                  value={fallbackInput}
                  onChange={(event) => {
                    setFallbackInput(event.target.value);
                    setDirectError(null);
                  }}
                  placeholder={t('versions.fallbackPlaceholder')}
                  className="h-8 pl-8 text-xs"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                data-testid="version-fallback-submit"
                disabled={!fallbackInput.trim() || directLoading}
              >
                {directLoading ? (
                  <Loader size="sm" />
                ) : isDirectLink ? (
                  t('versions.loadDirectUrl')
                ) : (
                  t('versions.searchCustom')
                )}
              </Button>
            </form>
            {directError && (
              <p
                data-testid="version-fallback-error"
                className="text-accent-red text-xs"
              >
                {directError}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                data-testid="version-fallback-title-only"
                onClick={() => {
                  setFallbackInput(track.title);
                  setCustomSearch({ query: track.title, rawOrder });
                  setSelected(null);
                  preview.stop();
                }}
                className="border-border/70 bg-background hover:border-primary/60 text-foreground/75 hover:text-foreground cursor-pointer rounded-md border px-2 py-1 transition-colors"
              >
                {t('versions.searchTitleOnly')}
              </button>
              <button
                type="button"
                data-testid="version-fallback-raw-order"
                aria-pressed={rawOrder}
                onClick={() => {
                  const next = !rawOrder;
                  setRawOrder(next);
                  if (customSearch) {
                    setCustomSearch({ ...customSearch, rawOrder: next });
                  } else {
                    setCustomSearch({
                      query: `${artistNames} ${track.title}`.trim(),
                      rawOrder: next,
                    });
                  }
                }}
                className={cn(
                  'border-border/70 bg-background hover:border-primary/60 cursor-pointer rounded-md border px-2 py-1 transition-colors',
                  rawOrder
                    ? 'border-primary bg-primary/15 text-primary font-semibold'
                    : 'text-foreground/75 hover:text-foreground',
                )}
              >
                {t('versions.rawProviderOrder')}
              </button>
              {customSearch && (
                <button
                  type="button"
                  data-testid="version-fallback-reset"
                  onClick={() => {
                    setCustomSearch(null);
                    setRawOrder(false);
                    setSelected(null);
                    preview.stop();
                  }}
                  className="text-foreground/60 hover:text-foreground inline-flex cursor-pointer items-center gap-1 px-1.5 py-1"
                >
                  <RotateCcw size={12} />
                  {t('versions.resetSearch')}
                </button>
              )}
            </div>
            {streamingProviders.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-foreground/55">
                  {t('versions.providerLabel')}:
                </span>
                {streamingProviders.map((providerItem) => (
                  <button
                    key={providerItem.id}
                    type="button"
                    onClick={() => {
                      providersHost.setActive('streaming', providerItem.id);
                      setActiveProvider(providerItem.id);
                      setSelected(null);
                      preview.stop();
                    }}
                    className={cn(
                      'border-border/70 cursor-pointer rounded-md border px-2 py-0.5 transition-colors',
                      activeProvider === providerItem.id
                        ? 'border-primary bg-primary/15 text-primary font-semibold'
                        : 'bg-background text-foreground/70 hover:text-foreground',
                    )}
                  >
                    {providerItem.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      {preview.source && preview.candidateId && (
        <Sound
          key={preview.candidateId}
          src={preview.source}
          status="playing"
          volume={Math.round((volume ?? 1) * 100)}
          onTimeUpdate={(progress) => {
            if (preview.candidateId) {
              preview.updateProgress(preview.candidateId, progress);
            }
          }}
          onEnd={preview.stop}
          onError={preview.failCurrent}
        />
      )}
      <label className="text-foreground/80 flex items-center gap-3 text-sm">
        <Toggle
          data-testid="version-remember-toggle"
          checked={remember}
          onChange={setRemember}
          label={t('versions.remember')}
        />
        {t('versions.remember')}
      </label>
      <Dialog.Actions>
        <Button variant="text" onClick={onClose}>
          {t('versions.cancel')}
        </Button>
        <Button
          data-testid="version-play-button"
          disabled={!selected}
          onClick={confirm}
        >
          {t('versions.play')}
        </Button>
      </Dialog.Actions>
    </div>
  );
};

export const ConnectedVersionPicker: FC = () => {
  const track = useVersionPickerStore((state) => state.track);
  const playlistId = useVersionPickerStore((state) => state.playlistId);
  const close = useVersionPickerStore((state) => state.close);

  return (
    <Dialog.Root isOpen={track !== null} onClose={close} className="max-w-xl">
      {track && (
        <VersionPickerBody
          track={track}
          playlistId={playlistId}
          onClose={close}
        />
      )}
    </Dialog.Root>
  );
};
