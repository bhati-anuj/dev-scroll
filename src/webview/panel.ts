import * as vscode from 'vscode';
import { CATEGORY_LABELS, TechContent } from '../models/content';
import { fetchDescription } from '../services/enrichmentService';
import { FeedService } from '../services/feedService';
import { isSafeSourceUrl, openSource } from '../services/sourceService';

interface WebviewCard {
  id: string;
  type: TechContent['type'];
  categoryLabel: string;
  title: string;
  summary: string;
  whyItMatters?: string;
  sourceName: string;
  sourceUrl: string;
  hasSource: boolean;
  needsEnrichment: boolean;
  age?: string;
}

type InboundMessage =
  | { type: 'ready' }
  | { type: 'loadMore' }
  | { type: 'refresh' }
  | { type: 'openSource'; url: string }
  | { type: 'activeItem'; url: string }
  | { type: 'enrich'; id: string; url: string };

export class DevScrollViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'devScroll.feed';

  private view: vscode.WebviewView | undefined;
  private activeSourceUrl = '';
  private loading = false;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly feed: FeedService
  ) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;

    view.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
    };
    view.webview.html = this.render(view.webview);

    view.webview.onDidReceiveMessage((message: InboundMessage) => {
      switch (message.type) {
        case 'ready':
          this.feed.reset();
          void this.sendBatch(true);
          break;
        case 'loadMore':
          void this.sendBatch(false);
          break;
        case 'refresh':
          this.refresh();
          break;
        case 'openSource':
          void openSource(message.url);
          break;
        case 'activeItem':
          this.activeSourceUrl = message.url;
          break;
        case 'enrich':
          void this.enrich(message.id, message.url);
          break;
      }
    });

    view.onDidDispose(() => {
      this.view = undefined;
    });
  }

  refresh(): void {
    this.feed.reset();
    this.activeSourceUrl = '';
    void this.post({ type: 'reset' });
    void this.sendBatch(true);
  }

  move(direction: 'next' | 'previous'): void {
    void this.post({ type: 'move', direction });
  }

  openCurrentSource(): void {
    if (!isSafeSourceUrl(this.activeSourceUrl)) {
      void vscode.window.showInformationMessage('Dev Scroll: the current item has no linkable source.');
      return;
    }
    void openSource(this.activeSourceUrl);
  }

  private async enrich(id: string, url: string): Promise<void> {
    if (!isSafeSourceUrl(url)) {
      return;
    }
    const summary = await fetchDescription(url);
    if (summary) {
      await this.post({ type: 'summary', id, summary });
    }
  }

  private async sendBatch(isFirst: boolean): Promise<void> {
    if (this.loading) {
      return;
    }
    this.loading = true;
    void this.post({ type: 'loading', isFirst });

    try {
      const batch = await this.feed.nextBatch();
      await this.post({
        type: 'batch',
        cards: batch.items.map(toCard),
        hasMore: batch.hasMore,
        degraded: batch.degraded,
        offline: batch.offline,
        replace: isFirst
      });
    } catch (error) {
      console.error('Dev Scroll: failed to build a batch', error);
      await this.post({
        type: 'error',
        message: 'Could not load content. Check your connection, then refresh.'
      });
    } finally {
      this.loading = false;
    }
  }

  private post(message: unknown): Thenable<boolean> {
    return this.view?.webview.postMessage(message) ?? Promise.resolve(false);
  }

  private render(webview: vscode.Webview): string {
    const nonce = createNonce();
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'style.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'main.js')
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; font-src ${webview.cspSource};">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link href="${styleUri}" rel="stylesheet">
<title>Dev Scroll</title>
</head>
<body>
<header class="bar">
  <span class="wordmark">DEV SCROLL</span>
  <span class="bar-status" id="status"></span>
</header>
<main id="feed" class="feed" tabindex="0"></main>
<script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function toCard(item: TechContent): WebviewCard {
  return {
    id: item.id,
    type: item.type,
    categoryLabel: CATEGORY_LABELS[item.category] ?? item.category,
    title: item.title,
    summary: item.summary,
    whyItMatters: item.whyItMatters,
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    hasSource: isSafeSourceUrl(item.sourceUrl),
    needsEnrichment: item.needsEnrichment === true && isSafeSourceUrl(item.sourceUrl),
    age: item.publishedAt ? relativeAge(item.publishedAt) : undefined
  };
}

function relativeAge(iso: string): string | undefined {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) {
    return undefined;
  }
  const minutes = Math.floor((Date.now() - then) / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 30) {
    return `${days}d ago`;
  }
  const months = Math.floor(days / 30);
  return months < 12 ? `${months}mo ago` : `${Math.floor(months / 12)}y ago`;
}

function createNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let i = 0; i < 32; i++) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
