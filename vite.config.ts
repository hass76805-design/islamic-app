import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({command}) => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(command === 'build'
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              manifest: false,
        includeAssets: [
          'pwa-1024x1024.png',
          'audio/splash-alafasy.mp3',
          'audio/azan.mp3',
          'audio/pre-adhan/illa-salati.mp3',
          'audio/pre-adhan/alafasy-general.mp3',
          'audio/pre-adhan/ghamdi-general.mp3',
          'audio/pre-adhan/abdulbasit-general.mp3',
          'audio/post-adhan-dua.mp3',
          'audio/salawat-alafasy.mp3',
          'audio/salawat-ghamdi.mp3',
          'audio/salawat-abdulbasit.mp3',
          'audio/iqamah-makkah.mp3',
          'audio/iqamah-madinah.mp3',
          'audio/iqamah-haram.mp3',
          'adhan.js',
          'adhan-sw.js',
          'adhan-sounds/makkah.mp3',
          'adhan-sounds/ahmed-naina.mp3',
          'adhan-sounds/khalid-aljalil.mp3',
          'adhan-sounds/mishary-alafasy.mp3',
          'adhan-sounds/egyptian.mp3',
        ],
        workbox: {
          maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/assets\//,
            /\.(?:js|mjs|css|map|json|png|jpe?g|svg|webp|ico|woff2?|ttf|otf|mp3|wav|ogg)$/i,
          ],
          ignoreURLParametersMatching: [
            /^utm_/,
            /^fbclid$/,
            /^tab$/,
            /^openMuezzin$/,
            /^playAlert$/,
            /^alertType$/,
            /^prayer$/,
            /^voiceId$/,
          ],
          globPatterns: [
            '**/*.{js,css,html,ico,png,jpg,svg,woff,woff2,webmanifest}',
          ],
          globIgnores: [
            '**/sw.js',
            '**/workbox-*.js',
            'src/assets/**',
            'audio/**',
            'data/**',
          ],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          importScripts: ['/adhan-sw-ext.js', '/adhan-sw.js'],
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                url.origin === 'https://fonts.googleapis.com' ||
                url.origin === 'https://fonts.gstatic.com' ||
                url.pathname.startsWith('/fonts/') ||
                /\.(?:woff|woff2|ttf|otf)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'alzahabi-fonts-v1',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({request, url}) =>
                request.destination === 'image' ||
                /\.(?:png|jpe?g|svg|webp|ico|gif)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'alzahabi-offline-images-v1',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin && url.pathname.startsWith('/data/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'alzahabi-core-data-v1',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({sameOrigin, url}) =>
                sameOrigin &&
                (url.pathname.startsWith('/audio/') ||
                  url.pathname.startsWith('/adhan-sounds/')),
              handler: 'CacheFirst',
              options: {
                cacheName: 'audio-cache-v1',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({request, sameOrigin, url}) =>
                sameOrigin &&
                request.mode !== 'navigate' &&
                !url.pathname.startsWith('/api/') &&
                !url.pathname.startsWith('/assets/') &&
                !url.pathname.startsWith('/data/') &&
                !url.pathname.startsWith('/audio/') &&
                !url.pathname.startsWith('/adhan-sounds/') &&
                !url.pathname.startsWith('/fonts/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'alzahabi-app-shell-v2',
                expiration: {
                  maxEntries: 500,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
                plugins: [
                  {
                    cacheWillUpdate: async ({request, response}) => {
                      if (!response) return null;
                      const contentType =
                        response.headers.get('content-type') || '';
                      const pathname = new URL(request.url).pathname;
                      if (
                        /\.(?:js|mjs|css|json|mp3|wav|ogg|png|svg|woff2?)$/i.test(
                          pathname,
                        ) &&
                        contentType.includes('text/html')
                      ) {
                        return null;
                      }
                      return response;
                    },
                  },
                ],
              },
            },
            {
              urlPattern:
                /^https:\/\/(everyayah\.com|server\d+\.mp3quran\.net|cdn\.mp3quran\.net|cdn\.islamic\.network|www\.hisnmuslim\.com|www\.islamcan\.com|archive\.org|cdn\.aladhan\.com)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'audio-cache-v1',
                expiration: {
                  maxEntries: 3000,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'alzahabi-offline-images-v1',
                expiration: {
                  maxEntries: 400,
                  maxAgeSeconds: 60 * 60 * 24 * 180,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
              devOptions: {
                enabled: false,
              },
            }),
          ]
        : [
            {
              name: 'dev-pwa-register-stub',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') {
                  return '\0virtual:pwa-register';
                }
                return null;
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
                return null;
              },
            },
          ]),
      {
        name: 'rename-vite-entry-html',
        apply: 'build' as const,
        generateBundle(
          _options: unknown,
          bundle: Record<string, {fileName: string}>,
        ) {
          const viteEntry = bundle['index.vite.html'];
          if (viteEntry) {
            viteEntry.fileName = 'index.html';
            bundle['index.html'] = viteEntry;
            delete bundle['index.vite.html'];
          }
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Ensure dist/index.html exists cleanly if bundler wrote dist/index.vite.html
          const distViteHtml = path.join(distDir, 'index.vite.html');
          const distIndexHtml = path.join(distDir, 'index.html');
          if (fs.existsSync(distViteHtml) && !fs.existsSync(distIndexHtml)) {
            fs.renameSync(distViteHtml, distIndexHtml);
          }

          // Build standalone single-file /index.html in repo root for GitHub Pages
          if (!fs.existsSync(distIndexHtml)) {
            return;
          }
          const assetsDir = path.join(distDir, 'assets');
          const assetFiles = fs.existsSync(assetsDir)
            ? fs.readdirSync(assetsDir)
            : [];
          const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
          const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));

          let singleHtml = fs.readFileSync(distIndexHtml, 'utf-8');

          // 1. Inline bundled CSS
          const bundledCss = cssFiles
            .map((f) =>
              fs
                .readFileSync(path.join(assetsDir, f), 'utf-8')
                .replace(/<\/style/gi, '<\\/style'),
            )
            .join('\n');
          singleHtml = singleHtml.replace(
            /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'][^"']*\/assets\/[^"']+\.css["'][^>]*>\s*/gi,
            '',
          );
          if (bundledCss) {
            singleHtml = singleHtml.replace('</head>', () => `<style data-app-styles>\n${bundledCss}\n</style>\n</head>`);
          }

          // 2. Inline local fonts.css with dual ./public/fonts & ./fonts fallback URLs
          const fontsCssPath = path.resolve(__dirname, 'public/fonts/fonts.css');
          if (fs.existsSync(fontsCssPath)) {
            const rawFontsCss = fs.readFileSync(fontsCssPath, 'utf-8');
            const rewrittenFontsCss = rawFontsCss.replace(
              /url\(\s*['"]?\/fonts\/([^)'"]+)['"]?\s*\)\s*format\((['"][^'"]+['"])\)/gi,
              (_m, fontFile: string, fmt: string) =>
                `url(./public/fonts/${fontFile}) format(${fmt}), url(./fonts/${fontFile}) format(${fmt})`,
            );
            singleHtml = singleHtml.replace(
              /<link\b[^>]*href=["']\/fonts\/fonts\.css["'][^>]*>\s*/gi,
              () => `<style data-local-fonts>\n${rewrittenFontsCss}\n</style>\n`,
            );
          }

          // 3. Inline adhan.js engine
          const adhanJsPath = path.resolve(__dirname, 'public/adhan.js');
          if (fs.existsSync(adhanJsPath)) {
            const adhanJsCode = fs
              .readFileSync(adhanJsPath, 'utf-8')
              .replace(/<\/script/gi, '<\\/script');
            singleHtml = singleHtml.replace(
              /<script\b[^>]*src=["']\/adhan\.js["'][^>]*><\/script>/gi,
              () => `<script data-adhan-engine>\n${adhanJsCode}\n</script>`,
            );
          }

          // 4. Remove modulepreload / external bundled script tags and inline bundled JS
          singleHtml = singleHtml.replace(
            /<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi,
            '',
          );
          singleHtml = singleHtml.replace(
            /<script\b[^>]*type=["']module["'][^>]*src=["'][^"']*\/assets\/[^"']+\.js["'][^>]*><\/script>\s*/gi,
            '',
          );

          const bundledJs = jsFiles
            .map((f) =>
              fs
                .readFileSync(path.join(assetsDir, f), 'utf-8')
                .replace(/<\/script/gi, '<\\/script'),
            )
            .join('\n');

          if (bundledJs) {
            singleHtml = singleHtml.replace(
              '</body>',
              () => `<script type="module">\n${bundledJs}\n</script>\n</body>`,
            );
          }

          // 5. Make root head icon/manifest/meta links relative to ./public/ for GitHub Pages root hosting
          singleHtml = singleHtml
            .replace(/content="\/pwa-512x512\.png"/g, 'content="./public/pwa-512x512.png"')
            .replace(/href="\/manifest\.webmanifest"/g, 'href="./public/manifest.webmanifest"')
            .replace(/href="\/apple-touch-icon\.png"/g, 'href="./public/apple-touch-icon.png"')
            .replace(/href="\/icon\.svg"/g, 'href="./public/icon.svg"')
            .replace(/href="\/pwa-192x192\.png"/g, 'href="./public/pwa-192x192.png"')
            .replace(/href="\/pwa-512x512\.png"/g, 'href="./public/pwa-512x512.png"');

          // 6. Inject GitHub Pages root-asset path shim for runtime /data, /audio, /sheikhs, /adhan-sounds, /pwa-* calls
          const ghPagesShim = `<script data-gh-pages-shim>
(function () {
  window.__ALZAHABI_SINGLEFILE__ = true;
  var PUBLIC_RE = /^\\/(?:data|audio|adhan-sounds|sheikhs|fonts|runners|assets\\/aistudio|pwa-|icon|apple-touch-icon|manifest\\.webmanifest|offline)/;
  function rewritePublicUrl(u) {
    if (typeof u !== 'string') return u;
    if (PUBLIC_RE.test(u)) return './public' + u;
    return u;
  }
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      if (typeof input === 'string' && PUBLIC_RE.test(input)) {
        var primaryUrl = './public' + input;
        return origFetch(primaryUrl, init).then(function (res) {
          if (res && res.status === 404) {
            return origFetch('.' + input, init).catch(function () { return res; });
          }
          return res;
        }).catch(function () {
          return origFetch('.' + input, init);
        });
      }
      if (typeof Request !== 'undefined' && input instanceof Request) {
        try {
          var parsed = new URL(input.url, window.location.href);
          if (parsed.origin === window.location.origin && PUBLIC_RE.test(parsed.pathname)) {
            var nextReq = new Request('./public' + parsed.pathname + parsed.search, input);
            return origFetch(nextReq, init);
          }
        } catch (e) {}
      }
      return origFetch(input, init);
    };
  }
  if (typeof window.Audio === 'function') {
    var OrigAudio = window.Audio;
    var PatchedAudio = function (src) {
      return new OrigAudio(src ? rewritePublicUrl(src) : src);
    };
    PatchedAudio.prototype = OrigAudio.prototype;
    window.Audio = PatchedAudio;
  }
  function patchSrcProp(proto) {
    if (!proto) return;
    var desc = Object.getOwnPropertyDescriptor(proto, 'src');
    if (desc && desc.set && desc.get) {
      Object.defineProperty(proto, 'src', {
        configurable: true,
        enumerable: desc.enumerable,
        get: function () { return desc.get.call(this); },
        set: function (val) { return desc.set.call(this, rewritePublicUrl(val)); }
      });
    }
  }
  patchSrcProp(typeof HTMLImageElement !== 'undefined' && HTMLImageElement.prototype);
  patchSrcProp(typeof HTMLMediaElement !== 'undefined' && HTMLMediaElement.prototype);
  patchSrcProp(typeof HTMLSourceElement !== 'undefined' && HTMLSourceElement.prototype);
  if (typeof Element !== 'undefined' && Element.prototype && Element.prototype.setAttribute) {
    var origSetAttr = Element.prototype.setAttribute;
    Element.prototype.setAttribute = function (name, value) {
      if ((name === 'src' || name === 'href') && typeof value === 'string') {
        value = rewritePublicUrl(value);
      }
      return origSetAttr.call(this, name, value);
    };
  }
  if (typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.register === 'function') {
    var origReg = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = function (scriptURL, options) {
      if (typeof scriptURL === 'string' && /^\\/?(?:sw\\.js|adhan-sw)/.test(scriptURL)) {
        return Promise.reject(new Error('Service worker skipped in single-file mode'));
      }
      return origReg(scriptURL, options);
    };
  }
})();
</script>`;
          singleHtml = singleHtml.replace(
            '<meta charset="UTF-8" />',
            () => `<meta charset="UTF-8" />\n    ${ghPagesShim}`,
          );

          fs.writeFileSync(path.resolve(__dirname, 'index.html'), singleHtml, 'utf-8');
        },
      },
      {
        name: 'disable-hmr-websocket-connect',
        apply: 'serve' as const,
        enforce: 'post' as const,
        transform(code: string, id: string) {
          if (
            id.includes('vite/dist/client/client.mjs') &&
            code.includes('transport.connect(createHMRHandler(handleMessage))')
          ) {
            return {
              code: code.replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket disabled */',
              ),
              map: null,
            };
          }
          return null;
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    esbuild: {
      drop: ['debugger' as const],
    },
    build: {
      sourcemap: false,
      cssCodeSplit: false,
      assetsInlineLimit: 100 * 1024 * 1024,
      rolldownOptions: {
        input: path.resolve(__dirname, 'index.vite.html'),
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      hmr: false as const,
      ws: false as const,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
