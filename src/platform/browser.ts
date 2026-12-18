import { browser } from 'wxt/browser';
import { Fault, requireThat } from '../core/model';
import type { Library } from '../core/model';
import { checkLibrary } from '../core/validate';
import { checkStatus, checkView, unwrap } from './protocol';
import type { Report, Ui, Intent } from './protocol';

async function request(channel: 'ui' | 'report', body: Ui | Report): Promise<unknown> {
  let raw: unknown;
  try {
    raw = await browser.runtime.sendMessage({ channel, body });
  } catch {
    throw new Fault('disconnected');
  }
  return unwrap(raw);
}
export async function report(body: Report) {
  requireThat((await request('report', body)) === null);
}
export async function library(
  requestData: { type: 'load' | 'recover' } | { type: 'save'; data: Library },
) {
  const value = await request('ui', requestData);
  checkLibrary(value);
  return value;
}
export async function openTab() {
  const view = await request('ui', { type: 'open' });
  checkView(view);
  return view;
}
export async function control(tabId: number, documentId: string, revision: number, intent: Intent) {
  const status = await request('ui', { type: 'control', tabId, documentId, revision, intent });
  checkStatus(status);
  return status;
}
export async function shortcuts() {
  return (await browser.commands.getAll()).map((c) => ({
    name: c.name ?? '',
    shortcut: c.shortcut ?? '',
  }));
}
export async function openShortcuts() {
  const api = browser.commands as typeof browser.commands & {
    openShortcutSettings?: () => Promise<void>;
  };
  if (api.openShortcutSettings) await api.openShortcutSettings();
  else await browser.tabs.create({ url: 'chrome://extensions/shortcuts' });
}
