import { TechContent, inferCategory } from '../models/content';
import {
  ContentProvider,
  ProviderContext,
  clampSentences,
  fetchWithTimeout,
  hostnameOf
} from './types';

interface AlgoliaHit {
  objectID: string;
  title: string | null;
  url: string | null;
  story_text: string | null;
  points: number | null;
  num_comments: number | null;
  created_at: string | null;
}

interface AlgoliaResponse {
  hits: AlgoliaHit[] | undefined;
}

const MIN_POINTS = 40;

/**
 * Hacker News front-page-quality stories, newest first, paged deeper as the user scrolls.
 * Algolia is the official HN search API and needs no key.
 */
export class HackerNewsProvider implements ContentProvider {
  readonly id = 'hacker-news';
  readonly requiresNetwork = true;

  async fetchPage(page: number, context: ProviderContext): Promise<TechContent[]> {
    const url =
      'https://hn.algolia.com/api/v1/search_by_date?tags=story' +
      `&numericFilters=points>${MIN_POINTS}` +
      `&hitsPerPage=${context.pageSize}` +
      `&page=${page}`;

    const response = await fetchWithTimeout(url, context.signal, 'application/json');
    const payload = (await response.json()) as AlgoliaResponse;
    const hits = Array.isArray(payload.hits) ? payload.hits : [];

    const items: TechContent[] = [];
    for (const hit of hits) {
      const item = this.toContent(hit);
      if (item) {
        items.push(item);
      }
    }
    return items;
  }

  private toContent(hit: AlgoliaHit): TechContent | null {
    const rawTitle = hit.title?.trim();
    const url = hit.url?.trim();
    if (!rawTitle || !url || !url.startsWith('https://')) {
      return null;
    }

    // "Show HN" and "Launch HN" are developers presenting their own work, which is
    // on-topic even when the title itself carries no recognisable technical term.
    const showHn = /^(?:show|launch) hn:\s*/i.test(rawTitle);
    const title = rawTitle.replace(/^(?:show|launch) hn:\s*/i, '');

    const host = hostnameOf(url);
    const category = inferCategory(title, host) ?? (showHn ? 'devtools' : undefined);
    if (!category) {
      // Hacker News ranges far beyond software. Anything we cannot place as
      // developer-relevant is left out rather than padded into a vague bucket.
      return null;
    }

    const discussionUrl = `https://news.ycombinator.com/item?id=${hit.objectID}`;

    // HN gives no article body, so rather than inventing a summary we describe
    // what is verifiably known: the submitted text if any, plus the signal.
    const submittedText = hit.story_text ? stripHtml(hit.story_text) : '';
    const summary = submittedText
      ? clampSentences(submittedText, 3, 320)
      : `Shared on Hacker News from ${host}.`;

    const points = hit.points ?? 0;
    const comments = hit.num_comments ?? 0;

    return {
      id: `hn:${hit.objectID}`,
      type: 'news',
      category,
      title,
      summary,
      needsEnrichment: submittedText.length === 0,
      whyItMatters: `${points} points and ${comments} comments from developers on Hacker News. Discussion: ${discussionUrl}`,
      sourceName: host,
      sourceUrl: url,
      publishedAt: hit.created_at ?? undefined
    };
  }
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}
