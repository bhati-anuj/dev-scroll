import * as vscode from 'vscode';
import { DevPulseViewProvider } from '../webview/panel';

export function registerCommands(
  context: vscode.ExtensionContext,
  provider: DevPulseViewProvider
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('devPulse.open', async () => {
      await vscode.commands.executeCommand(`${DevPulseViewProvider.viewType}.focus`);
    }),
    vscode.commands.registerCommand('devPulse.next', () => provider.move('next')),
    vscode.commands.registerCommand('devPulse.previous', () => provider.move('previous')),
    vscode.commands.registerCommand('devPulse.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('devPulse.openSource', () => provider.openCurrentSource())
  );
}
