import * as vscode from 'vscode';
import { Category, TechContent, isCategory } from '../models/content';
import { ArxivProvider } from '../providers/arxivProvider';
import { FactsProvider, MemeProvider } from '../providers/bundledProvider';
import { GitHubProvider } from '../providers/githubProvider';
import { HackerNewsProvider } from '../providers/hackerNewsProvider';
import { ContentProvider } from '../providers/types';
import { CacheService } from './cacheService';
import { rankAndInterleave } from './rankingService';
import { isSafeSourceUrl } from './sourceService';

export interface FeedBatch {
  items: TechContent[];
  /** True when at least one network provider failed but others succeeded. */
  degraded: boolean;
  /** True when nothing came from the network, so the batch is bundled content only. */
  offline: boolean;
  hasMore: boolean;
}

/** How many empty pages to skip before declaring the feed exhausted. */
const MAX_EMPTY_ADVANCES = 3;

export class FeedService {
  private readonly networkProviders: ContentProvider[];
  private readonly offlineProviders: ContentProvider[];
  private readonly sessionIds = new Set<string>();
  private readonly sessionUrls = new Set<string>();
  private cursor = 0;
  private controller: AbortController | undefined;

  constructor(
    extensionUri: vscode.Uri,
    private readonly cache: CacheService
  ) {
    this.networkProviders = [
      new HackerNewsProvider(),
      new ArxivProvider(),
      new GitHubProvider()
    ];
    this.offlineProviders = [new FactsProvider(extensionUri), new MemeProvider(extensionUri)];
  }

  /** Starts the feed over. Any in-flight request is abandoned. */
  reset(): void {
    this.controller?.abort();
    this.controller = undefined;
    this.cursor = 0;
    this.sessionIds.clear();
    this.sessionUrls.clear();
  }

  dispose(): void {
    this.controller?.abort();
  }

  async nextBatch(): Promise<FeedBatch> {
    let degraded = false;
    let offline = false;

    for (let attempt = 0; attempt < MAX_EMPTY_ADVANCES; attempt++) {
      const page = this.cursor;
      this.cursor += 1;

      const result = await this.loadPage(page);
      degraded = result.degraded;
      offline = result.offline;

      const items = this.dedupe(result.items);
      if (items.length > 0) {
        void this.cache.markSeen(items.map((item) => item.id));
        return { items, degraded, offline, hasMore: true };
      }
    }

    return { items: [], degraded, offline, hasMore: false };
  }

  private async loadPage(page: number): Promise<{
    items: TechContent[];
    degraded: boolean;
    offline: boolean;
  }> {
    const settings = readSettings();

    if (page === 0) {
      const cached = this.cache.getFirstPage(settings.cacheTtlMinutes);
      if (cached) {
        return { items: cached, degraded: false, offline: !settings.enableNetwork };
      }
    }

    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;

    const providers = settings.enableNetwork
      ? [...this.networkProviders, ...this.offlineProviders]
      : this.offlineProviders;

    const results = await Promise.allSettled(
      providers.map((provider) =>
        provider.fetchPage(page, { pageSize: settings.pageSize, signal: controller.signal })
      )
    );

    const collected: TechContent[] = [];
    let networkFailures = 0;
    let networkItems = 0;

    results.forEach((result, index) => {
      const provider = providers[index];
      if (result.status === 'rejected') {
        if (provider.requiresNetwork) {
          networkFailures += 1;
        }
        console.warn(`Dev Scroll: ${provider.id} page ${page} failed`, result.reason);
        return;
      }
      const valid = result.value.filter(isRenderable);
      if (provider.requiresNetwork) {
        networkItems += valid.length;
      }
      collected.push(...valid);
    });

    const ranked = rankAndInterleave(collected, {
      categories: settings.categories,
      includeMemes: settings.includeMemes,
      isSeen: (id) => this.cache.hasSeen(id)
    });

    const networkEnabled = settings.enableNetwork;
    const allNetworkFailed = networkEnabled && networkItems === 0;

    if (allNetworkFailed && ranked.length === 0 && page === 0) {
      const stale = this.cache.getStaleFirstPage();
      if (stale) {
        return { items: stale, degraded: true, offline: false };
      }
    }

    if (page === 0 && ranked.length > 0 && networkItems > 0) {
      void this.cache.setFirstPage(ranked);
    }

    return {
      items: ranked,
      degraded: networkEnabled && networkFailures > 0 && networkItems > 0,
      offline: !networkEnabled || allNetworkFailed
    };
  }

  private dedupe(items: TechContent[]): TechContent[] {
    const unique: TechContent[] = [];
    for (const item of items) {
      const urlKey = item.sourceUrl ? normalizeUrl(item.sourceUrl) : '';
      if (this.sessionIds.has(item.id) || (urlKey && this.sessionUrls.has(urlKey))) {
        continue;
      }
      this.sessionIds.add(item.id);
      if (urlKey) {
        this.sessionUrls.add(urlKey);
      }
      unique.push(item);
    }
    return unique;
  }
}

interface Settings {
  enableNetwork: boolean;
  categories: Category[];
  includeMemes: boolean;
  cacheTtlMinutes: number;
  pageSize: number;
}

function readSettings(): Settings {
  const config = vscode.workspace.getConfiguration('devScroll');
  return {
    enableNetwork: config.get<boolean>('enableNetwork', true),
    categories: config.get<string[]>('categories', []).filter(isCategory),
    includeMemes: config.get<boolean>('includeMemes', true),
    cacheTtlMinutes: Math.max(5, config.get<number>('cacheTtlMinutes', 360)),
    pageSize: Math.min(50, Math.max(5, config.get<number>('pageSize', 20)))
  };
}

/** Memes are original and carry no link; everything else must have a real https source. */
function isRenderable(item: TechContent): boolean {
  if (!item.title?.trim() || !item.summary?.trim()) {
    return false;
  }
  if (item.type === 'meme') {
    return true;
  }
  return isSafeSourceUrl(item.sourceUrl);
}

function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, '')}${parsed.pathname.replace(/\/$/, '')}`;
  } catch {
    return url;
  }
}
