import { TechContent, inferCategory } from '../models/content';
import {
  ContentProvider,
  ProviderContext,
  clampSentences,
  fetchWithTimeout
} from './types';

interface GitHubRepo {
  id: number;
  full_name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stargazers_count: number;
  created_at: string;
  pushed_at: string;
}

interface GitHubSearchResponse {
  items: GitHubRepo[] | undefined;
}

const LOOKBACK_DAYS = 45;
const MIN_STARS = 150;
const MIN_DESCRIPTION_CHARS = 40;

/**
 * Recently created repositories that have already gained traction. Unauthenticated
 * search allows 10 requests/minute, which one request per scrolled page stays well under.
 */
export class GitHubProvider implements ContentProvider {
  readonly id = 'github';
  readonly requiresNetwork = true;

  async fetchPage(page: number, context: ProviderContext): Promise<TechContent[]> {
    // The search API refuses page*per_page > 1000, so stop paging before that.
    const perPage = Math.max(4, Math.ceil(context.pageSize / 4));
    if ((page + 1) * perPage > 1000) {
      return [];
    }

    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const url =
      'https://api.github.com/search/repositories' +
      `?q=${encodeURIComponent(`created:>${since} stars:>${MIN_STARS}`)}` +
      '&sort=stars&order=desc' +
      `&per_page=${perPage}&page=${page + 1}`;

    const response = await fetchWithTimeout(url, context.signal, 'application/vnd.github+json');
    const payload = (await response.json()) as GitHubSearchResponse;
    const repos = Array.isArray(payload.items) ? payload.items : [];

    const items: TechContent[] = [];
    for (const repo of repos) {
      const item = this.toContent(repo);
      if (item) {
        items.push(item);
      }
    }
    return items;
  }

  private toContent(repo: GitHubRepo): TechContent | null {
    const description = repo.description?.trim();
    if (!description || !repo.html_url.startsWith('https://')) {
      return null;
    }
    // A bare name with a one-word description says nothing on a card, and link
    // collections are not themselves interesting reading.
    if (description.length < MIN_DESCRIPTION_CHARS || /(?:^|\/)awesome[-/]/i.test(repo.full_name)) {
      return null;
    }

    const language = repo.language ? `Written in ${repo.language}. ` : '';
    const stars = repo.stargazers_count.toLocaleString('en-US');

    return {
      id: `gh:${repo.id}`,
      type: 'news',
      category:
        inferCategory(`${repo.full_name} ${description} ${repo.language ?? ''}`, '') ??
        'open-source',
      title: repo.full_name,
      summary: clampSentences(description, 3, 280),
      whyItMatters: `${language}${stars} stars since it was created on ${formatDate(repo.created_at)}.`,
      sourceName: 'GitHub',
      sourceUrl: repo.html_url,
      publishedAt: repo.created_at
    };
  }
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'an unknown date';
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
