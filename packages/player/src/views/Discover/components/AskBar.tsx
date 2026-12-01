import { ArrowRight, MessageSquareText, RefreshCw, X } from 'lucide-react';
import { FC, FormEvent, useEffect, useState } from 'react';

import { useTranslation } from '@nuclearplayer/i18n';
import { Button, Loader } from '@nuclearplayer/ui';

import {
  buildPromptSuggestions,
  PromptSuggestion,
} from '../../../services/discover/promptSuggestions';
import type { TasteProfile } from '../../../services/discover/tasteProfile';
import { useDiscoverStore } from '../../../stores/discoverStore';
import { useSettingsModalStore } from '../../../stores/settingsModalStore';
import { useAiBackend, useAiCurator } from '../hooks/useDiscover';
import { TrackDeck } from './TrackDeck';

const useSuggestionText = () => {
  const { t } = useTranslation('discovery');
  return (suggestion: PromptSuggestion, part: 'label' | 'prompt') => {
    const params = { ...suggestion.params };
    if (params.region) {
      params.region = t(`ai.regions.${params.region}`);
    }
    return t(`ai.suggestions.${suggestion.key}.${part}`, params);
  };
};

export const AskBar: FC<{ profile: TasteProfile | undefined }> = ({
  profile,
}) => {
  const { t } = useTranslation('discovery');
  const suggestionText = useSuggestionText();
  const request = useDiscoverStore((state) => state.aiRequest);
  const setRequest = useDiscoverStore((state) => state.setAiRequest);
  const result = useDiscoverStore((state) => state.aiResult);
  const setResult = useDiscoverStore((state) => state.setAiResult);
  const { data: backend, isLoading: isDetecting } = useAiBackend();
  const curator = useAiCurator(profile);
  const isAvailable = Boolean(backend);
  const [suggestionState, setSuggestionState] = useState(() => ({
    profile,
    suggestions: buildPromptSuggestions({ profile }),
  }));
  if (suggestionState.profile !== profile) {
    setSuggestionState({
      profile,
      suggestions: buildPromptSuggestions({ profile }),
    });
  }
  const { suggestions } = suggestionState;
  const refreshSuggestions = () =>
    setSuggestionState({
      profile,
      suggestions: buildPromptSuggestions({ profile }),
    });

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !isAvailable || curator.isPending) {
      return;
    }
    setRequest(trimmed);
    curator.mutate(trimmed);
  };

  const pendingAiRequest = useDiscoverStore((state) => state.pendingAiRequest);
  useEffect(() => {
    if (!backend || !pendingAiRequest) {
      return;
    }
    const pending = useDiscoverStore.getState().takePendingAiRequest();
    if (pending) {
      curator.mutate(pending);
    }
  }, [backend, pendingAiRequest, curator]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    ask(request);
  };

  return (
    <>
      <section
        data-testid="discover-ai"
        className="border-border/60 bg-background mb-6 w-full shrink-0 rounded-xl border p-3"
      >
        <form onSubmit={onSubmit} className="flex items-center gap-2">
          <MessageSquareText
            size={17}
            className="text-foreground/50 ml-1 hidden shrink-0 sm:block"
          />
          <input
            data-testid="discover-ai-input"
            aria-label={t('ai.title')}
            value={request}
            onChange={(event) => setRequest(event.target.value)}
            disabled={!isAvailable}
            placeholder={t('ai.title')}
            className="text-foreground placeholder:text-foreground/50 h-9 min-w-0 flex-1 bg-transparent px-2 text-sm outline-none disabled:opacity-60"
          />
          <Button
            type="submit"
            size="sm"
            data-testid="discover-ai-submit"
            aria-label={t('ai.title')}
            disabled={!isAvailable || curator.isPending || !request.trim()}
          >
            {curator.isPending ? (
              <Loader size="sm" />
            ) : (
              <ArrowRight size={16} />
            )}
          </Button>
        </form>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {suggestions.map((suggestion) => (
            <button
              key={`${suggestion.key}-${JSON.stringify(suggestion.params ?? {})}`}
              type="button"
              data-testid="discover-suggestion"
              disabled={!isAvailable || curator.isPending}
              onClick={() => ask(suggestionText(suggestion, 'prompt'))}
              className="bg-foreground/5 text-foreground/80 hover:bg-foreground/10 hover:text-foreground cursor-pointer rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
            >
              {suggestionText(suggestion, 'label')}
            </button>
          ))}
          <Button
            size="xs"
            variant="text"
            data-testid="discover-suggestions-refresh"
            onClick={refreshSuggestions}
          >
            <RefreshCw size={13} className="mr-1" />
            {t('ai.refreshSuggestions')}
          </Button>
        </div>
        {!isAvailable && !isDetecting && (
          <div
            data-testid="discover-ai-setup"
            className="text-foreground/70 mt-3 flex flex-wrap items-center gap-3 text-sm"
          >
            {t('ai.setupHint')}
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                useSettingsModalStore.getState().open('integrations')
              }
            >
              {t('ai.setupAction')}
            </Button>
          </div>
        )}
        {curator.isPending && (
          <p
            data-testid="discover-ai-thinking"
            className="text-foreground/70 mt-3 text-sm"
          >
            {t('ai.thinking')}
          </p>
        )}
        {curator.isError && (
          <p
            data-testid="discover-ai-error"
            className="text-accent-red mt-3 text-sm"
          >
            {t('ai.error', { message: curator.error.message })}
          </p>
        )}
      </section>
      {result && (
        <TrackDeck
          data-testid="discover-ai-results"
          subtitle={t('ai.resultsEyebrow')}
          title={result.headline}
          entries={result.tracks.map((entry, index) => ({
            id: `ai-${index}-${entry.track.source.id}`,
            track: entry.track,
            note: entry.reason,
          }))}
          actions={
            <Button
              size="sm"
              variant="text"
              data-testid="discover-ai-clear"
              onClick={() => setResult(null)}
            >
              <X size={16} className="mr-1" />
              {t('ai.clear')}
            </Button>
          }
        />
      )}
    </>
  );
};
