import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { CacheService } from './services/cacheService';
import { FeedService } from './services/feedService';
import { DevScrollViewProvider } from './webview/panel';

export function activate(context: vscode.ExtensionContext): void {
  const cache = new CacheService(context.globalState);
  const feed = new FeedService(context.extensionUri, cache);
  const provider = new DevScrollViewProvider(context.extensionUri, feed);

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(DevScrollViewProvider.viewType, provider),
    { dispose: () => feed.dispose() }
  );

  registerCommands(context, provider);
}

export function deactivate(): void {
  // Nothing to tear down: no timers, no background work.
}
