import { clampSentences } from '../providers/types';

/**
 * Aggregator APIs give us a headline and a link but no prose, which makes for a
 * thin card. Rather than crawling every result up front, we read the page's own
 * description tag for the single card the reader is actually looking at.
 *
 * Only the head of the document is downloaded, and results are memoised for the session.
 */
const MAX_BYTES = 96 * 1024;
const TIMEOUT_MS = 6000;
const CACHE_LIMIT = 300;

const cache = new Map<string, string | null>();

export async function fetchDescription(url: string): Promise<string | undefined> {
  const cached = cache.get(url);
  if (cached !== undefined) {
    return cached ?? undefined;
  }

  let description: string | null = null;
  try {
    description = await read(url);
  } catch (error) {
    console.warn(`Dev Scroll: could not enrich ${url}`, error);
  }

  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next();
    if (!oldest.done) {
      cache.delete(oldest.value);
    }
  }
  cache.set(url, description);
  return description ?? undefined;
}

async function read(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        accept: 'text/html',
        'user-agent': 'devscroll-vscode-extension'
      }
    });

    if (!response.ok) {
      return null;
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html')) {
      return null;
    }

    const html = await readCapped(response);
    return extractDescription(html);
  } finally {
    clearTimeout(timer);
  }
}

/** Stops reading once we have the head, so a huge page never becomes a huge download. */
async function readCapped(response: Response): Promise<string> {
  const body = response.body;
  if (!body) {
    return '';
  }

  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      text += decoder.decode(value, { stream: true });
      if (text.length >= MAX_BYTES || /<\/head>/i.test(text)) {
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return text;
}

const META_PATTERNS = [
  /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i,
  /<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i
];

function extractDescription(html: string): string | null {
  for (const pattern of META_PATTERNS) {
    const match = pattern.exec(html);
    if (match?.[1]) {
      const text = clampSentences(decodeEntities(match[1]), 4, 340);
      // Very short descriptions are usually site taglines, not article summaries.
      if (text.length >= 60) {
        return text;
      }
    }
  }
  return null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&mdash;/g, '\u2014')
    .replace(/&ndash;/g, '\u2013')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
