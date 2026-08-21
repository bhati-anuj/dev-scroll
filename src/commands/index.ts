import * as vscode from 'vscode';
import { DevScrollViewProvider } from '../webview/panel';

export function registerCommands(
  context: vscode.ExtensionContext,
  provider: DevScrollViewProvider
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('devScroll.open', async () => {
      await vscode.commands.executeCommand(`${DevScrollViewProvider.viewType}.focus`);
    }),
    vscode.commands.registerCommand('devScroll.next', () => provider.move('next')),
    vscode.commands.registerCommand('devScroll.previous', () => provider.move('previous')),
    vscode.commands.registerCommand('devScroll.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('devScroll.openSource', () => provider.openCurrentSource())
  );
}
