import { TechContent } from '../models/content';

export interface ProviderContext {
  pageSize: number;
  signal: AbortSignal;
}

export interface ContentProvider {
  readonly id: string;
  /** Whether the provider needs network access. Offline providers stay enabled when networking is off. */
  readonly requiresNetwork: boolean;
  /** Page is zero-based. Returning an empty array signals the provider is exhausted. */
  fetchPage(page: number, context: ProviderContext): Promise<TechContent[]>;
}

const DEFAULT_TIMEOUT_MS = 8000;

export async function fetchWithTimeout(
  url: string,
  signal: AbortSignal,
  accept: string
): Promise<Response> {
  // AbortSignal.any/timeout are Node 20+, and VS Code 1.85 still ships Node 18.
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  signal.addEventListener('abort', onAbort);
  const timer = setTimeout(onAbort, DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept,
        'user-agent': 'dev-pulse-vscode-extension'
      }
    });
    if (!response.ok) {
      throw new Error(`${url} responded ${response.status}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/** Trims prose to a whole number of sentences so cards stay short and never cut mid-word. */
export function clampSentences(text: string, maxSentences: number, maxChars: number): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return '';
  }
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [normalized];
  let result = '';
  for (const sentence of sentences.slice(0, maxSentences)) {
    if (result.length + sentence.length > maxChars) {
      break;
    }
    result += sentence;
  }
  result = result.trim();
  if (!result) {
    result = normalized.slice(0, maxChars).trim();
    const lastSpace = result.lastIndexOf(' ');
    if (lastSpace > maxChars * 0.6) {
      result = result.slice(0, lastSpace);
    }
    result += '...';
  }
  return result;
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'unknown';
  }
}
