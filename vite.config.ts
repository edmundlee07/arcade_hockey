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

/** Takes the comments and spacing out of the shaders, which are text to the rest of the build. */
function shortShaders(): Plugin {
  return {
    name: 'short-shaders',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('stage.ts')) return null;
      const short = (text: string) => text.replace(/\/\/.*/g, '').replace(/^\s+|[ \t]+$/gm, '').replace(/ *([*/=<>,;{}()?:]) */g, '$1');
      // The first line has to stay as it is.
      return { code: code.replace(/`(#version[^\n]*\n|\n)([^`]*)`/g, (_, first: string, rest: string) => `\`${first}${short(rest)}\``), map: null };
    },
  };
}

export default defineConfig(({ isSsrBuild }) => ({
  base: './',
  plugins: isSsrBuild ? [] : [shortShaders(), singleFile()],
  build: { target: 'es2022', modulePreload: false },
}));
