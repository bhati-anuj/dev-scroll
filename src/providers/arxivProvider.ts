import { Category, TechContent } from '../models/content';
import { ContentProvider, ProviderContext, clampSentences, fetchWithTimeout } from './types';

/** arXiv sections worth a developer's attention, rotated so the feed does not fixate on one field. */
const SECTIONS: { code: string; category: Category }[] = [
  { code: 'cs.AI', category: 'ai' },
  { code: 'cs.SE', category: 'software-engineering' },
  { code: 'cs.LG', category: 'ai' },
  { code: 'cs.CR', category: 'security' },
  { code: 'cs.PL', category: 'programming' },
  { code: 'cs.DB', category: 'databases' },
  { code: 'cs.DC', category: 'cloud' }
];

/**
 * Recent preprints from arXiv's public Atom API. No key required; arXiv asks for
 * light usage, which the cache and scroll-driven paging already satisfy.
 */
export class ArxivProvider implements ContentProvider {
  readonly id = 'arxiv';
  readonly requiresNetwork = true;

  async fetchPage(page: number, context: ProviderContext): Promise<TechContent[]> {
    // Two sections per page rather than one, so a batch never arrives as a block of
    // papers that all carry the same category badge.
    const sections = [
      SECTIONS[(page * 2) % SECTIONS.length],
      SECTIONS[(page * 2 + 1) % SECTIONS.length]
    ];
    const perSection = Math.max(3, Math.round(context.pageSize / 6));
    const start = Math.floor((page * 2) / SECTIONS.length) * perSection;

    const batches = await Promise.all(
      sections.map((section) => this.fetchSection(section, start, perSection, context))
    );
    return batches.flat();
  }

  private async fetchSection(
    section: { code: string; category: Category },
    start: number,
    perSection: number,
    context: ProviderContext
  ): Promise<TechContent[]> {
    const url =
      'https://export.arxiv.org/api/query' +
      `?search_query=cat:${section.code}` +
      '&sortBy=submittedDate&sortOrder=descending' +
      `&start=${start}&max_results=${perSection}`;

    const response = await fetchWithTimeout(url, context.signal, 'application/atom+xml');
    const xml = await response.text();

    const items: TechContent[] = [];
    for (const entry of extractBlocks(xml, 'entry')) {
      const item = this.toContent(entry, section.category);
      if (item) {
        items.push(item);
      }
    }
    return items;
  }

  private toContent(entry: string, category: Category): TechContent | null {
    const absoluteId = extractTag(entry, 'id');
    const title = extractTag(entry, 'title');
    const abstract = extractTag(entry, 'summary');
    if (!absoluteId || !title || !abstract) {
      return null;
    }

    const link = absoluteId.replace('http://', 'https://');
    const authors = extractBlocks(entry, 'author')
      .map((author) => extractTag(author, 'name'))
      .filter((name): name is string => Boolean(name));

    const authorLine =
      authors.length === 0
        ? 'arXiv preprint.'
        : authors.length > 2
          ? `Preprint by ${authors[0]} and ${authors.length - 1} co-authors.`
          : `Preprint by ${authors.join(' and ')}.`;

    return {
      id: `arxiv:${absoluteId}`,
      type: 'research',
      category,
      title,
      summary: clampSentences(abstract, 3, 380),
      whyItMatters: `${authorLine} Not yet peer reviewed.`,
      sourceName: 'arXiv',
      sourceUrl: link,
      publishedAt: extractTag(entry, 'published') ?? undefined
    };
  }
}

/** Minimal Atom reader: enough for arXiv's flat, predictable output, without an XML dependency. */
function extractBlocks(xml: string, tag: string): string[] {
  const blocks: string[] = [];
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    blocks.push(match[1]);
  }
  return blocks;
}

function extractTag(xml: string, tag: string): string | null {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml);
  if (!match) {
    return null;
  }
  return decodeEntities(match[1]).replace(/\s+/g, ' ').trim() || null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');
}
