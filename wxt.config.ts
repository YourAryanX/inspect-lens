import { defineConfig } from 'wxt';

export default defineConfig({
  outDir: 'dist',
  manifest: ({ browser }) => {
    const isFirefox = browser === 'firefox';
    const permissions: string[] = ['storage', 'clipboardWrite'];
    if (!isFirefox) {
      permissions.push('offscreen');
    }

    return {
      name: 'InspectLens',
      description:
        'Hold Ctrl/Cmd, hover any element, click to copy a compact AI-ready element description. 100% local and privacy-first.',
      icons: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        128: 'icon/128.png',
      },
      permissions,
      host_permissions: ['<all_urls>'],
      ...(isFirefox
        ? {
            browser_specific_settings: {
              gecko: {
                id: 'inspectlens@local.extension',
                strict_min_version: '121.0',
              },
            },
          }
        : {}),
    };
  },
});
