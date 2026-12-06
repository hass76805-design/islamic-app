/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-b1bafff1'], (function (workbox) { 'use strict';

  importScripts("/adhan-sw-ext.js", "/adhan-sw.js");
  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "80055813db45db9af5ab4bf49088a295"
  }, {
    "url": "pwa-512x512.png",
    "revision": "abb21f1444da91aca161f287f7739a06"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0eb4f8de66e22d3a4b09428708bd00e6"
  }, {
    "url": "pwa-1024x1024.png",
    "revision": "2b0f638712b7c6d9a552ecd90c3ce3db"
  }, {
    "url": "offline.html",
    "revision": "a7cf3e2c7fe6d27ab2236ada42e3e8ec"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e29331195c6d45afd4e058387bd2b253"
  }, {
    "url": "index.html",
    "revision": "4810a8e87a9b22cd7832fb9e4178e6e7"
  }, {
    "url": "icon.svg",
    "revision": "2d30a0f66eead5f6b4d579d97f73b596"
  }, {
    "url": "icon-maskable.svg",
    "revision": "8f77ae88d95c33c69b7998bfd9ab713d"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "fb6353fcb2365ebfb77b38621c3e7987"
  }, {
    "url": "adhan.js",
    "revision": "fd2aacb959a53777c04236369327926a"
  }, {
    "url": "adhan-sw.js",
    "revision": "74e08fdf9551eb092ce505044ab1fd8e"
  }, {
    "url": "adhan-sw-ext.js",
    "revision": "c6963643059ce3447f6f6a3949a39998"
  }, {
    "url": "sheikhs/thubayti.jpg",
    "revision": "8a96f145af2e811a148ff9c3acd75385"
  }, {
    "url": "sheikhs/suwaidan.jpg",
    "revision": "516ff194caa820118244a99e1f881eec"
  }, {
    "url": "sheikhs/suwaid.jpg",
    "revision": "42dafad69e980fc1e22aa3a48d2d27b5"
  }, {
    "url": "sheikhs/sudais.jpg",
    "revision": "99e75185dff24db74b5a18070edec333"
  }, {
    "url": "sheikhs/shuraim.png",
    "revision": "fd5e1864b49447cdaa1cad2e7d85b369"
  }, {
    "url": "sheikhs/shaarawy.jpg",
    "revision": "41fc609cfad6a97fb755e0a18a242704"
  }, {
    "url": "sheikhs/qatami.jpg",
    "revision": "26c7a932ca5cc378393a4296e436b49b"
  }, {
    "url": "sheikhs/qasim.jpg",
    "revision": "3355ccd73a0aa7e91e01d9257b5ac796"
  }, {
    "url": "sheikhs/naqshabandi.jpg",
    "revision": "efaddb3754e6cdf970f468e08b9a529a"
  }, {
    "url": "sheikhs/naina.jpg",
    "revision": "364ee9d6fdba05794c549b163df38833"
  }, {
    "url": "sheikhs/mustafa_ismail.jpg",
    "revision": "91e8c71d010e07feb18c63c69c2b65bb"
  }, {
    "url": "sheikhs/mulla.jpg",
    "revision": "f9c8145478e2ba98746c9da00d26f3bb"
  }, {
    "url": "sheikhs/muaiqly.png",
    "revision": "dd9411731636544e90a1fbc2b463702b"
  }, {
    "url": "sheikhs/minshawi.jpg",
    "revision": "0987ff6c78642dd34127ac9f63c20076"
  }, {
    "url": "sheikhs/matroud.jpg",
    "revision": "24565ec855c72a6b8c5caf7a68a03c04"
  }, {
    "url": "sheikhs/kouchi.jpg",
    "revision": "3abcff98c09ec511771ae21d8d24e0aa"
  }, {
    "url": "sheikhs/kalbani.jpg",
    "revision": "e1c0fd16a4976ea93714f1744629208e"
  }, {
    "url": "sheikhs/juhany.png",
    "revision": "77ee5e932fbd6f017c26a5bd77bba63e"
  }, {
    "url": "sheikhs/husary.jpg",
    "revision": "a2666c5c6c48d596f1dd798dc7eea714"
  }, {
    "url": "sheikhs/hudhaify.jpg",
    "revision": "448bb2eda58293f1c35f705d921838c1"
  }, {
    "url": "sheikhs/ghamdi.jpg",
    "revision": "058e653f101f6dd5bb845f5c341ec4d3"
  }, {
    "url": "sheikhs/dosari.jpg",
    "revision": "1f6b28a744a32a02294c56179bc8f98b"
  }, {
    "url": "sheikhs/budair.jpg",
    "revision": "22b79ab076222879f055e47d0154ae77"
  }, {
    "url": "sheikhs/amrkhaled.jpg",
    "revision": "a238bc75272f506912382799bb6385f7"
  }, {
    "url": "sheikhs/alijaber.jpg",
    "revision": "751cb4fde6aae74ff71aa09ab1bd4ea9"
  }, {
    "url": "sheikhs/alawadi.jpg",
    "revision": "49af4578202bd37e7f6fa226181d53c0"
  }, {
    "url": "sheikhs/alafasy.jpg",
    "revision": "4505cb91923a74e6dad1cbde8bf63a30"
  }, {
    "url": "sheikhs/ajamy.png",
    "revision": "ec8b955ba004be89621fb0e766d463bb"
  }, {
    "url": "sheikhs/abdulbasit.jpg",
    "revision": "32c40152af526ec409a190caaa9103cc"
  }, {
    "url": "runners/background.js",
    "revision": "dfb54f276fccc0078e89336ccaa2e841"
  }, {
    "url": "fonts/fonts.css",
    "revision": "7b936c3efddb95395525d34b06d49975"
  }, {
    "url": "fonts/cairo-700-latin-ext-16.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-700-latin-17.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-700-arabic-15.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-600-latin-ext-13.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-600-latin-14.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-600-arabic-12.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-500-latin-ext-10.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-500-latin-11.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-500-arabic-9.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-400-latin-ext-7.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-400-latin-8.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-400-arabic-6.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/amiri-700-latin-ext-4.woff2",
    "revision": "4c0c89d4620a664ecf7ad7cce9b81f04"
  }, {
    "url": "fonts/amiri-700-latin-5.woff2",
    "revision": "3c577e3e44483c7aa38a883944ff6793"
  }, {
    "url": "fonts/amiri-700-arabic-3.woff2",
    "revision": "bb99562a6788232db3c2b10595a81b9c"
  }, {
    "url": "fonts/amiri-400-latin-ext-1.woff2",
    "revision": "9e49303c70a55644c2a703d5bc75ef0f"
  }, {
    "url": "fonts/amiri-400-latin-2.woff2",
    "revision": "034ef8ba89c4746a0742971fdd8f9a2a"
  }, {
    "url": "fonts/amiri-400-arabic-0.woff2",
    "revision": "b640f7cc591829e5c15f75cbce147288"
  }, {
    "url": "assets/wudu_hands_ablution_1795292480717-LlRSgiLq.jpg",
    "revision": null
  }, {
    "url": "assets/wudu_feet_ablution_1795292481051-pJqAwQL6.jpg",
    "revision": null
  }, {
    "url": "assets/web-DY3NG5oS.js",
    "revision": null
  }, {
    "url": "assets/web-CfSh7T2i.js",
    "revision": null
  }, {
    "url": "assets/web-CLkmALb2.js",
    "revision": null
  }, {
    "url": "assets/prayer_sujood_prostration_1795292481771-CATlmHpK.jpg",
    "revision": null
  }, {
    "url": "assets/prayer_ruku_bowing_1795292480196-BNYEfsdO.jpg",
    "revision": null
  }, {
    "url": "assets/prayer_qiyam_takbir_1795292481704-Ba2qCpgO.jpg",
    "revision": null
  }, {
    "url": "assets/nabawi_green_dome_1795340358652-DgBB-KCS.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_gold_mihrab_1795340358298-CXGtuBLd.jpg",
    "revision": null
  }, {
    "url": "assets/mosque_courtyard_arch_1795340357980-5QCRN6ff.jpg",
    "revision": null
  }, {
    "url": "assets/makkah_kaaba_night_1795340358494-DmgbYXFG.jpg",
    "revision": null
  }, {
    "url": "assets/islamic_lectures_stage_1795364723996-B9_tTei4.jpg",
    "revision": null
  }, {
    "url": "assets/index-DgTlqo_3.js",
    "revision": null
  }, {
    "url": "assets/index-B9zguOc2.css",
    "revision": null
  }, {
    "url": "assets/imam_tashahhud_sit_1795907620279-BcoEe36l.jpg",
    "revision": null
  }, {
    "url": "assets/imam_sujood_rug_1795907620123-DrGytz0N.jpg",
    "revision": null
  }, {
    "url": "assets/imam_ruku_bow_1795907618531-CZfckf2u.jpg",
    "revision": null
  }, {
    "url": "assets/imam_qiyam_standing_1795907618903-BHVT8cLt.jpg",
    "revision": null
  }, {
    "url": "assets/imam_minbar_khutbah_1795907621205-BM_Zmhlt.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261206-WA5347_7ad88323.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261206-WA1007_f8741ea8.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG-20261120-WA4940_5880b328.jpg",
    "revision": null
  }, {
    "url": "adhan-sw.js",
    "revision": "74e08fdf9551eb092ce505044ab1fd8e"
  }, {
    "url": "adhan.js",
    "revision": "fd2aacb959a53777c04236369327926a"
  }, {
    "url": "pwa-1024x1024.png",
    "revision": "2b0f638712b7c6d9a552ecd90c3ce3db"
  }, {
    "url": "adhan-sounds/ahmed-naina.mp3",
    "revision": "c060263585f251660cc31d220e797cc1"
  }, {
    "url": "adhan-sounds/egyptian.mp3",
    "revision": "19496951716fdb8bd768312c94fdde03"
  }, {
    "url": "adhan-sounds/khalid-aljalil.mp3",
    "revision": "b65f320a53a77664e3edb7a1a0c8c138"
  }, {
    "url": "adhan-sounds/makkah.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "adhan-sounds/mishary-alafasy.mp3",
    "revision": "bac1b999ef00add2364054e8592046b2"
  }, {
    "url": "audio/azan.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "audio/iqamah-haram.mp3",
    "revision": "802f4b67b790c88f3e2e47bbac996437"
  }, {
    "url": "audio/iqamah-madinah.mp3",
    "revision": "352f77a572a0e0b4d190c8a5ec72368b"
  }, {
    "url": "audio/iqamah-makkah.mp3",
    "revision": "d9cd5e79107d2d20ede2dddb6541f238"
  }, {
    "url": "audio/post-adhan-dua.mp3",
    "revision": "9b5225c00d81ca723582420b82809df3"
  }, {
    "url": "audio/splash-alafasy.mp3",
    "revision": "4587124c468a75990f5187f8ff73ea72"
  }, {
    "url": "audio/pre-adhan/abdulbasit-general.mp3",
    "revision": "728286c98e01b0fc92d8165665d07566"
  }, {
    "url": "audio/pre-adhan/alafasy-general.mp3",
    "revision": "89107054ec71cbffb33742ed9bae3244"
  }, {
    "url": "audio/pre-adhan/ghamdi-general.mp3",
    "revision": "d13f5279111e9ec00eb8000e15a02f43"
  }, {
    "url": "audio/pre-adhan/illa-salati.mp3",
    "revision": "9bf4dc7cfd5b7ad0e2917f31163443ca"
  }], {
    "ignoreURLParametersMatching": [/^utm_/, /^fbclid$/, /^tab$/, /^openMuezzin$/, /^playAlert$/, /^alertType$/, /^prayer$/, /^voiceId$/]
  });
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/assets\//, /\.(?:js|mjs|css|map|json|png|jpe?g|svg|webp|ico|woff2?|ttf|otf|mp3|wav|ogg)$/i]
  }));
  workbox.registerRoute(({
    url
  }) => url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com" || url.pathname.startsWith("/fonts/") || /\.(?:woff|woff2|ttf|otf)$/i.test(url.pathname), new workbox.CacheFirst({
    "cacheName": "alzahabi-fonts-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 120,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(({
    request,
    url
  }) => request.destination === "image" || /\.(?:png|jpe?g|svg|webp|ico|gif)$/i.test(url.pathname), new workbox.CacheFirst({
    "cacheName": "alzahabi-offline-images-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 500,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(({
    sameOrigin,
    url
  }) => sameOrigin && url.pathname.startsWith("/data/"), new workbox.CacheFirst({
    "cacheName": "alzahabi-core-data-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(({
    sameOrigin,
    url
  }) => sameOrigin && (url.pathname.startsWith("/audio/") || url.pathname.startsWith("/adhan-sounds/")), new workbox.CacheFirst({
    "cacheName": "audio-cache-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 500,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(({
    request,
    sameOrigin,
    url
  }) => sameOrigin && request.mode !== "navigate" && !url.pathname.startsWith("/api/") && !url.pathname.startsWith("/assets/") && !url.pathname.startsWith("/data/") && !url.pathname.startsWith("/audio/") && !url.pathname.startsWith("/adhan-sounds/") && !url.pathname.startsWith("/fonts/"), new workbox.StaleWhileRevalidate({
    "cacheName": "alzahabi-app-shell-v2",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 500,
      maxAgeSeconds: 2592000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    }), {
      cacheWillUpdate: async ({
        request,
        response
      }) => {
        if (!response) return null;
        const contentType = response.headers.get("content-type") || "";
        const pathname = new URL(request.url).pathname;
        if (/\.(?:js|mjs|css|json|mp3|wav|ogg|png|svg|woff2?)$/i.test(pathname) && contentType.includes("text/html")) return null;
        return response;
      }
    }]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/(everyayah\.com|server\d+\.mp3quran\.net|cdn\.mp3quran\.net|cdn\.islamic\.network|www\.hisnmuslim\.com|www\.islamcan\.com|archive\.org|cdn\.aladhan\.com)\/.*/i, new workbox.CacheFirst({
    "cacheName": "audio-cache-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 3000,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com)\/.*/i, new workbox.CacheFirst({
    "cacheName": "alzahabi-offline-images-v1",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 400,
      maxAgeSeconds: 15552000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
