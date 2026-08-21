import * as vscode from 'vscode';

/** Only https links are ever handed to the browser; anything else is treated as unsourced. */
export function isSafeSourceUrl(url: string): boolean {
  if (!url) {
    return false;
  }
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function openSource(url: string): Promise<void> {
  if (!isSafeSourceUrl(url)) {
    void vscode.window.showWarningMessage('Dev Scroll: this item has no linkable source.');
    return;
  }
  await vscode.env.openExternal(vscode.Uri.parse(url));
}
