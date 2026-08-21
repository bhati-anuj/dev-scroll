import * as vscode from 'vscode';
import { TechContent } from '../models/content';

interface CachedPage {
  fetchedAt: number;
  items: TechContent[];
}

const FIRST_PAGE_KEY = 'devScroll.cache.firstPage';
const SEEN_KEY = 'devScroll.seenIds';
const SEEN_LIMIT = 800;

/**
 * Persists only what earns its keep: the first page, so opening the panel is
 * instant, and a bounded list of seen ids so long sessions keep finding new material.
 */
export class CacheService {
  private seen: Set<string>;

  constructor(private readonly state: vscode.Memento) {
    this.seen = new Set(this.state.get<string[]>(SEEN_KEY, []));
  }

  getFirstPage(ttlMinutes: number): TechContent[] | undefined {
    const cached = this.state.get<CachedPage>(FIRST_PAGE_KEY);
    if (!cached || !Array.isArray(cached.items) || cached.items.length === 0) {
      return undefined;
    }
    const age = Date.now() - cached.fetchedAt;
    if (age > ttlMinutes * 60 * 1000) {
      return undefined;
    }
    return cached.items;
  }

  /** Ignores the TTL. Used as a fallback when every provider fails. */
  getStaleFirstPage(): TechContent[] | undefined {
    const cached = this.state.get<CachedPage>(FIRST_PAGE_KEY);
    return cached?.items?.length ? cached.items : undefined;
  }

  async setFirstPage(items: TechContent[]): Promise<void> {
    await this.state.update(FIRST_PAGE_KEY, { fetchedAt: Date.now(), items } satisfies CachedPage);
  }

  async clear(): Promise<void> {
    await this.state.update(FIRST_PAGE_KEY, undefined);
  }

  hasSeen(id: string): boolean {
    return this.seen.has(id);
  }

  async markSeen(ids: string[]): Promise<void> {
    for (const id of ids) {
      this.seen.add(id);
    }
    if (this.seen.size > SEEN_LIMIT) {
      this.seen = new Set([...this.seen].slice(-SEEN_LIMIT));
    }
    await this.state.update(SEEN_KEY, [...this.seen]);
  }
}
