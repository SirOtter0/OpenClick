import { browser } from 'wxt/browser';
import { Fault, requireThat } from '../core/model';
import type { Library } from '../core/model';
import { checkLibrary, exact, range, oneOf } from '../core/validate';
import { checkStatus, checkView, unwrap } from './protocol';
import type { Report, Ui, Intent, Transfer } from './protocol';

async function request(
  channel: 'ui' | 'report' | 'transfer',
  body: Ui | Report | Transfer,
): Promise<unknown> {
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
export async function library(requestData: { type: 'load' | 'recover' }) {
  const value = await request('ui', requestData);
  checkLibrary(value);
  return value;
}
// Damaged data must be readable as it is before anyone replaces it.
export async function rawLibrary() {
  return JSON.stringify((await browser.storage.local.get('library')).library);
}
export async function saveEdit(data: Library, id: string, after: string | null) {
  const base = data.revision;
  const revision = await request('ui', { type: 'save', data, id, after });
  range(revision, base + 1, Number.MAX_SAFE_INTEGER - 1, true);
  return revision;
}
export async function openTab() {
  const view = await request('ui', { type: 'open' });
  checkView(view);
  return view;
}
export async function halt() {
  requireThat((await request('ui', { type: 'halt' })) === null);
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

export async function openImporter() {
  const current = await browser.tabs.getCurrent();
  await browser.tabs.create({ url: browser.runtime.getURL('/import.html') });
  // Firefox may keep the action above the newly focused tab.
  if (!current) window.close();
}
export async function closeImporter() {
  const tab = await browser.tabs.getCurrent();
  requireThat(tab?.id !== undefined, 'inactive');
  await browser.tabs.remove(tab.id);
}
export async function importPreferences() {
  const data = await request('transfer', { type: 'preferences' });
  exact(data, 'locale theme revision');
  oneOf(data.locale, ['en', 'es', 'ca'] as const);
  oneOf(data.theme, ['auto', 'light', 'dark'] as const);
  range(data.revision, 0, Number.MAX_SAFE_INTEGER - 1, true);
  return { locale: data.locale, theme: data.theme, revision: data.revision };
}
export async function importProfile(revision: number, text: string) {
  requireThat((await request('transfer', { type: 'import', revision, text })) === null);
}
