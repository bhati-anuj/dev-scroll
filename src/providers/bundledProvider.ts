import * as vscode from 'vscode';
import { Category, TechContent, isCategory } from '../models/content';
import { ContentProvider, ProviderContext } from './types';

interface RawFact {
  id: string;
  category: string;
  title: string;
  summary: string;
  whyItMatters?: string;
  sourceName: string;
  sourceUrl: string;
}

interface RawMeme {
  id: string;
  title: string;
  summary: string;
}

/**
 * Reads JSON shipped with the extension. Loaded once and kept in memory, so the
 * feed always has something to show even with no network at all.
 */
abstract class BundledProvider implements ContentProvider {
  abstract readonly id: string;
  readonly requiresNetwork = false;

  private cache: TechContent[] | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly fileName: string
  ) {}

  protected abstract parse(raw: unknown): TechContent[];

  async load(): Promise<TechContent[]> {
    if (this.cache) {
      return this.cache;
    }
    try {
      const uri = vscode.Uri.joinPath(this.extensionUri, 'data', this.fileName);
      const bytes = await vscode.workspace.fs.readFile(uri);
      const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
      this.cache = this.parse(raw);
    } catch (error) {
      console.error(`Dev Scroll: could not load ${this.fileName}`, error);
      this.cache = [];
    }
    return this.cache;
  }

  async fetchPage(page: number, context: ProviderContext): Promise<TechContent[]> {
    const all = await this.load();
    const perPage = this.perPage(context.pageSize);
    const start = page * perPage;
    // Bundled content is finite. Returning an empty slice signals exhaustion so the
    // feed does not loop the same facts back around.
    return all.slice(start, start + perPage);
  }

  protected abstract perPage(pageSize: number): number;
}

export class FactsProvider extends BundledProvider {
  readonly id = 'facts';

  constructor(extensionUri: vscode.Uri) {
    super(extensionUri, 'facts.json');
  }

  protected perPage(pageSize: number): number {
    return Math.max(3, Math.ceil(pageSize / 4));
  }

  protected parse(raw: unknown): TechContent[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const items: TechContent[] = [];
    for (const entry of raw as RawFact[]) {
      if (!entry?.id || !entry.title || !entry.summary || !entry.sourceUrl) {
        continue;
      }
      const category: Category = isCategory(entry.category) ? entry.category : 'computer-science';
      items.push({
        id: entry.id,
        type: 'fact',
        category,
        title: entry.title,
        summary: entry.summary,
        whyItMatters: entry.whyItMatters,
        sourceName: entry.sourceName,
        sourceUrl: entry.sourceUrl
      });
    }
    return shuffle(items);
  }
}

export class MemeProvider extends BundledProvider {
  readonly id = 'memes';

  constructor(extensionUri: vscode.Uri) {
    super(extensionUri, 'memes.json');
  }

  protected perPage(): number {
    return 2;
  }

  protected parse(raw: unknown): TechContent[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    const items: TechContent[] = [];
    for (const entry of raw as RawMeme[]) {
      if (!entry?.id || !entry.title || !entry.summary) {
        continue;
      }
      items.push({
        id: entry.id,
        type: 'meme',
        category: 'fun',
        title: entry.title,
        summary: entry.summary,
        sourceName: 'Dev Scroll',
        // Memes are original, so there is no external source to link to.
        sourceUrl: ''
      });
    }
    return shuffle(items);
  }
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
