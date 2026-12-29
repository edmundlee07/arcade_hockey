import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Puts the script inside index.html, so the whole game is one request. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    enforce: 'post',
    apply: 'build',
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let page = String(html.source);
      for (const [name, file] of Object.entries(bundle)) {
        if (file.type !== 'chunk') continue;
        const tag = new RegExp(`<script[^>]*src="[^"]*${file.fileName}"[^>]*></script>`);
        const code = file.code.replaceAll('</script', '<\\/script');
        page = page.replace(tag, '');
        page = page.replace('</body>', () => `<script type="module">${code}</script>\n</body>`);
        delete bundle[name];
      }
      html.source = page;
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  plugins: isSsrBuild ? [] : [singleFile()],
  build: { target: 'es2022', modulePreload: false },
}));
