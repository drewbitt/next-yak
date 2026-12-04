import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rspack } from '@rspack/core';
import { RspackDevServer } from '@rspack/dev-server';

const files = {
  'index.html': `
    <!doctype html>
    <html lang="en">
      <head><title>Lazy CSS repro</title></head>
      <body>
        <button id="load-a">Load A</button>
        <button id="load-b">Load B</button>
        <p id="a" class="base override" hidden>A should stay blue</p>
        <p id="b" class="base" hidden>B should be red</p>
      </body>
    </html>
  `,
  'index.js': `
    document.querySelector('#load-a').onclick = () => import('./a.js');
    document.querySelector('#load-b').onclick = () => import('./b.js');
  `,
  'a.js': `
    import './base.css';
    import './override.css';
    document.querySelector('#a').hidden = false;
  `,
  'b.js': `
    import './base.css';
    document.querySelector('#b').hidden = false;
  `,
  'base.css': '.base { color: red; }',
  'override.css': '.override { color: blue; }',
};

const context = mkdtempSync(join(tmpdir(), 'rspack-lazy-css-'));
for (const [name, source] of Object.entries(files)) {
  writeFileSync(join(context, name), source);
}

const lazy = !process.argv.includes('--no-lazy');
const compiler = rspack({
  context,
  mode: 'development',
  entry: './index.js',
  lazyCompilation: lazy ? { entries: false, imports: true } : false,
  module: { rules: [{ test: /\.css$/, type: 'css/auto' }] },
  plugins: [
    new rspack.HtmlRspackPlugin({ template: './index.html' }),
    new rspack.experiments.CssChunkingPlugin({ strict: true }),
  ],
  stats: 'errors-warnings',
});

const server = new RspackDevServer({
  host: '127.0.0.1',
  port: 0,
  hot: true,
  static: false,
  ...(lazy && {
    setupMiddlewares: (middlewares) => [
      rspack.lazyCompilationMiddleware(compiler),
      ...middlewares,
    ],
  }),
}, compiler);

await server.start();
console.log(`Open http://127.0.0.1:${server.server.address().port}`);
