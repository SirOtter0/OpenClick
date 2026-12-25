import { defineConfig } from 'wxt';
import { version } from './package.json';

const icon = Object.fromEntries([16, 24, 32, 48, 64, 96, 128].map((n) => [n, `icons/${n}.png`]));
const candidate = version.match(/^1\.0\.0-rc\.(\d+)$/);

export default defineConfig({
  imports: false,
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    name: 'OpenClick',
    description: '__MSG_description__',
    default_locale: 'en',
    version: candidate ? `0.99.0.${candidate[1]}` : version,
    icons: icon,
    action: { default_title: 'OpenClick', default_icon: icon },
    permissions: ['activeTab', 'scripting', 'storage'],
    commands: {
      toggle: {
        suggested_key: { default: browser === 'firefox' ? 'Alt+Shift+A' : 'Alt+Shift+K' },
        description: '__MSG_toggle__',
      },
      stop: {
        suggested_key: { default: browser === 'firefox' ? 'Ctrl+Shift+8' : 'Alt+Shift+S' },
        description: '__MSG_stop__',
      },
      pick: {
        suggested_key: { default: 'Ctrl+Shift+7' },
        description: '__MSG_pick__',
      },
      _execute_action: { suggested_key: { default: 'Alt+Shift+O' } },
    },
    content_security_policy: {
      extension_pages:
        "default-src 'self'; script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'",
    },
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'openclick@sirotter0.github.io',
              strict_min_version: '142.0',
              data_collection_permissions: { required: ['none'] },
            },
          },
        }
      : { minimum_chrome_version: '120', version_name: version }),
  }),
  vite: () => ({
    define: { __OPENCLICK_VERSION__: JSON.stringify(version), __FASTEST__: '1000' },
    build: {
      modulePreload: false,
      target: ['chrome120', 'firefox142'],
      minify: true,
      assetsInlineLimit: 0,
    },
  }),
});
