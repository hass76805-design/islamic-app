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
    "revision": "0756ca9753aec46f4a906588ea884b54"
  }, {
    "url": "offline-content-manifest.json",
    "revision": "7391ad67b9344bce80f042eca569ac56"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e29331195c6d45afd4e058387bd2b253"
  }, {
    "url": "index.html",
    "revision": "56d6bf5367fa4fc04bf1baa105083f92"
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
    "revision": "d1dc38417ee50a93b5f2db09dd603e16"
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
    "url": "data/tafsir.json",
    "revision": "8159881c6f7b859b1b67fb8ac9a6017f"
  }, {
    "url": "data/tafsir-saadi.json",
    "revision": "2705a08ed372ced5863ab8265a76318d"
  }, {
    "url": "data/quran.json",
    "revision": "2354e4412c469fc591a140c90d29129d"
  }, {
    "url": "data/bukhari.json",
    "revision": "c3469b0ff3cb408b55917da0e87ae18a"
  }, {
    "url": "audio/tawasih-naqshabandi-3.mp3",
    "revision": "19d640a0822b799956a77311b45038fd"
  }, {
    "url": "audio/tawasih-naqshabandi-2.mp3",
    "revision": "c432f2b63b1c28a34a13ac0784879cb7"
  }, {
    "url": "audio/tawasih-naqshabandi-1.mp3",
    "revision": "be127a43ed5f50d54cb85fbd150c77bd"
  }, {
    "url": "audio/splash-alafasy.mp3",
    "revision": "4587124c468a75990f5187f8ff73ea72"
  }, {
    "url": "audio/sheikh-start-reading.mp3",
    "revision": "b65b26948a6530fcfe6853400843eac8"
  }, {
    "url": "audio/salawat-ghamdi.mp3",
    "revision": "5474a3d3ce0de0afa44a673360d25dc7"
  }, {
    "url": "audio/salawat-alafasy.mp3",
    "revision": "b73bdad3ccdfbcb71365f2768792f3b2"
  }, {
    "url": "audio/salawat-abdulbasit.mp3",
    "revision": "03c130b91a0033ee32d455da9dc9a596"
  }, {
    "url": "audio/salawat-3.mp3",
    "revision": "416154823fec48931421c90b2d117609"
  }, {
    "url": "audio/salawat-2.mp3",
    "revision": "4f6ebcd8bfeba245d8e0a390d3720c68"
  }, {
    "url": "audio/salawat-1.mp3",
    "revision": "6a7cd99ce9c8eec6448aa7ec3d855097"
  }, {
    "url": "audio/pre-takbeer.mp3",
    "revision": "0b7b2fa0e92268d42243bdd2e9e5c2ab"
  }, {
    "url": "audio/pre-istighfar.mp3",
    "revision": "0ec92ed5511a239e4acd5699b87bd666"
  }, {
    "url": "audio/pre-chime.mp3",
    "revision": "43b6055412a96ebdf063c84ff587388e"
  }, {
    "url": "audio/pre-beep-soft.mp3",
    "revision": "ae45309313df58e5697f20e38691e55e"
  }, {
    "url": "audio/pre-beep-double.mp3",
    "revision": "53100cee861c9e8461ccd1141187e756"
  }, {
    "url": "audio/pre-adhan-illa-salati.mp3",
    "revision": "8540be3d78b922666df653b7f835a366"
  }, {
    "url": "audio/post-adhan-dua.mp3",
    "revision": "9b5225c00d81ca723582420b82809df3"
  }, {
    "url": "audio/kahf-muaiqly.mp3",
    "revision": "80f2936ebe0a919b70fd3a0a54bf93d4"
  }, {
    "url": "audio/kahf-alafasy.mp3",
    "revision": "c0fc90ee982e51d4b406ef48901b6665"
  }, {
    "url": "audio/kahf-abdulbasit.mp3",
    "revision": "30037257309399127641648c3cdbcd34"
  }, {
    "url": "audio/iqamah-makkah.mp3",
    "revision": "d9cd5e79107d2d20ede2dddb6541f238"
  }, {
    "url": "audio/iqamah-madinah.mp3",
    "revision": "352f77a572a0e0b4d190c8a5ec72368b"
  }, {
    "url": "audio/iqamah-haram.mp3",
    "revision": "802f4b67b790c88f3e2e47bbac996437"
  }, {
    "url": "audio/eid-makkah-2.mp3",
    "revision": "887b415587d3b52ba1d17ff628fd376f"
  }, {
    "url": "audio/eid-makkah-1.mp3",
    "revision": "dedde1fbb147737ca766bef784c98401"
  }, {
    "url": "audio/eid-jamaa.mp3",
    "revision": "c50a1aeee0de8fb1fac448a3ca4a163a"
  }, {
    "url": "audio/azan.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "audio/adhan-makkah.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "audio/adhan-madinah.mp3",
    "revision": "2222505a0e78030a655f66d01259a10c"
  }, {
    "url": "audio/adhan-alafasy.mp3",
    "revision": "bac1b999ef00add2364054e8592046b2"
  }, {
    "url": "audio/pre-adhan/illa-salati.mp3",
    "revision": "2e760769e040332d4ae52c77a5ca3f54"
  }, {
    "url": "audio/pre-adhan/ghamdi-maghrib.mp3",
    "revision": "b91dc7666b45ef0d7dfa69a1c7af0e70"
  }, {
    "url": "audio/pre-adhan/ghamdi-isha.mp3",
    "revision": "519dba2ff3dd435ec88cc4394a0ea1be"
  }, {
    "url": "audio/pre-adhan/ghamdi-general.mp3",
    "revision": "d13f5279111e9ec00eb8000e15a02f43"
  }, {
    "url": "audio/pre-adhan/ghamdi-fajr.mp3",
    "revision": "02a649da6dda27bb0df3584a5b2c387a"
  }, {
    "url": "audio/pre-adhan/ghamdi-dhuhr.mp3",
    "revision": "c6675b4a53185b7d9f36a98d8c00d486"
  }, {
    "url": "audio/pre-adhan/ghamdi-asr.mp3",
    "revision": "d1d5e8ce3d294abe0f71752e38b4c346"
  }, {
    "url": "audio/pre-adhan/alafasy-maghrib.mp3",
    "revision": "55ddca89fa082aa3dd4d51931feae856"
  }, {
    "url": "audio/pre-adhan/alafasy-isha.mp3",
    "revision": "71bfba9d1775c7d1562c710c41d591f3"
  }, {
    "url": "audio/pre-adhan/alafasy-general.mp3",
    "revision": "89107054ec71cbffb33742ed9bae3244"
  }, {
    "url": "audio/pre-adhan/alafasy-fajr.mp3",
    "revision": "e327a3c308edebcfea116aae76baa07a"
  }, {
    "url": "audio/pre-adhan/alafasy-dhuhr.mp3",
    "revision": "296aed10bc7289d0aa057c3d94acbfcd"
  }, {
    "url": "audio/pre-adhan/alafasy-asr.mp3",
    "revision": "51b2d91b2fd2536acc96ccced85f1ee6"
  }, {
    "url": "audio/pre-adhan/abdulbasit-maghrib.mp3",
    "revision": "3737494c70b122609e4604f8902495f4"
  }, {
    "url": "audio/pre-adhan/abdulbasit-isha.mp3",
    "revision": "6cf41d352821391d299ea833ad25c83b"
  }, {
    "url": "audio/pre-adhan/abdulbasit-general.mp3",
    "revision": "728286c98e01b0fc92d8165665d07566"
  }, {
    "url": "audio/pre-adhan/abdulbasit-fajr.mp3",
    "revision": "d0773fcc6266116a78cf7a42f17d6d1f"
  }, {
    "url": "audio/pre-adhan/abdulbasit-dhuhr.mp3",
    "revision": "3676df13f2be53fa179ace976f632712"
  }, {
    "url": "audio/pre-adhan/abdulbasit-asr.mp3",
    "revision": "cac574480a73462606d6aa706c9f1176"
  }, {
    "url": "assets/style-UGXAcyZf.css",
    "revision": null
  }, {
    "url": "assets/index.vite-BcCPQ-ZW.js",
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
    "url": "adhan-sounds/nasser-alqatami.mp3",
    "revision": "61ec31313be708b9680db0fb89f6e2cf"
  }, {
    "url": "adhan-sounds/mishary-alafasy.mp3",
    "revision": "bac1b999ef00add2364054e8592046b2"
  }, {
    "url": "adhan-sounds/minshawi.mp3",
    "revision": "e2eb1ac48eda365a5caf8138ed32331a"
  }, {
    "url": "adhan-sounds/makkah.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "adhan-sounds/khalid-aljalil.mp3",
    "revision": "5902938f3fa04a89cf00e5c21f5e5049"
  }, {
    "url": "adhan-sounds/husary.mp3",
    "revision": "87f58725cd9fbcb7da4189913de875b5"
  }, {
    "url": "adhan-sounds/egyptian.mp3",
    "revision": "19496951716fdb8bd768312c94fdde03"
  }, {
    "url": "adhan-sounds/ahmed-naina.mp3",
    "revision": "c060263585f251660cc31d220e797cc1"
  }, {
    "url": "adhan-sounds/abdulbasit.mp3",
    "revision": "80c8e82137a6ef4ba1b69ab57cf0d8ee"
  }, {
    "url": "adhan-sw.js",
    "revision": "74e08fdf9551eb092ce505044ab1fd8e"
  }, {
    "url": "adhan.js",
    "revision": "fd2aacb959a53777c04236369327926a"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "fb6353fcb2365ebfb77b38621c3e7987"
  }, {
    "url": "icon.svg",
    "revision": "2d30a0f66eead5f6b4d579d97f73b596"
  }, {
    "url": "manifest.webmanifest",
    "revision": "e29331195c6d45afd4e058387bd2b253"
  }, {
    "url": "pwa-1024x1024.png",
    "revision": "2b0f638712b7c6d9a552ecd90c3ce3db"
  }, {
    "url": "pwa-192x192.png",
    "revision": "0eb4f8de66e22d3a4b09428708bd00e6"
  }, {
    "url": "pwa-512x512.png",
    "revision": "abb21f1444da91aca161f287f7739a06"
  }, {
    "url": "adhan-sounds/abdulbasit.mp3",
    "revision": "80c8e82137a6ef4ba1b69ab57cf0d8ee"
  }, {
    "url": "adhan-sounds/ahmed-naina.mp3",
    "revision": "c060263585f251660cc31d220e797cc1"
  }, {
    "url": "adhan-sounds/egyptian.mp3",
    "revision": "19496951716fdb8bd768312c94fdde03"
  }, {
    "url": "adhan-sounds/husary.mp3",
    "revision": "87f58725cd9fbcb7da4189913de875b5"
  }, {
    "url": "adhan-sounds/khalid-aljalil.mp3",
    "revision": "5902938f3fa04a89cf00e5c21f5e5049"
  }, {
    "url": "adhan-sounds/makkah.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "adhan-sounds/minshawi.mp3",
    "revision": "e2eb1ac48eda365a5caf8138ed32331a"
  }, {
    "url": "adhan-sounds/mishary-alafasy.mp3",
    "revision": "bac1b999ef00add2364054e8592046b2"
  }, {
    "url": "adhan-sounds/nasser-alqatami.mp3",
    "revision": "61ec31313be708b9680db0fb89f6e2cf"
  }, {
    "url": "audio/adhan-alafasy.mp3",
    "revision": "bac1b999ef00add2364054e8592046b2"
  }, {
    "url": "audio/adhan-madinah.mp3",
    "revision": "2222505a0e78030a655f66d01259a10c"
  }, {
    "url": "audio/adhan-makkah.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "audio/azan.mp3",
    "revision": "96a615f6423f81d4d665146288819047"
  }, {
    "url": "audio/eid-jamaa.mp3",
    "revision": "c50a1aeee0de8fb1fac448a3ca4a163a"
  }, {
    "url": "audio/eid-makkah-1.mp3",
    "revision": "dedde1fbb147737ca766bef784c98401"
  }, {
    "url": "audio/eid-makkah-2.mp3",
    "revision": "887b415587d3b52ba1d17ff628fd376f"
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
    "url": "audio/kahf-abdulbasit.mp3",
    "revision": "30037257309399127641648c3cdbcd34"
  }, {
    "url": "audio/kahf-alafasy.mp3",
    "revision": "c0fc90ee982e51d4b406ef48901b6665"
  }, {
    "url": "audio/kahf-muaiqly.mp3",
    "revision": "80f2936ebe0a919b70fd3a0a54bf93d4"
  }, {
    "url": "audio/post-adhan-dua.mp3",
    "revision": "9b5225c00d81ca723582420b82809df3"
  }, {
    "url": "audio/pre-adhan-illa-salati.mp3",
    "revision": "8540be3d78b922666df653b7f835a366"
  }, {
    "url": "audio/pre-beep-double.mp3",
    "revision": "53100cee861c9e8461ccd1141187e756"
  }, {
    "url": "audio/pre-beep-soft.mp3",
    "revision": "ae45309313df58e5697f20e38691e55e"
  }, {
    "url": "audio/pre-chime.mp3",
    "revision": "43b6055412a96ebdf063c84ff587388e"
  }, {
    "url": "audio/pre-istighfar.mp3",
    "revision": "0ec92ed5511a239e4acd5699b87bd666"
  }, {
    "url": "audio/pre-takbeer.mp3",
    "revision": "0b7b2fa0e92268d42243bdd2e9e5c2ab"
  }, {
    "url": "audio/salawat-1.mp3",
    "revision": "6a7cd99ce9c8eec6448aa7ec3d855097"
  }, {
    "url": "audio/salawat-2.mp3",
    "revision": "4f6ebcd8bfeba245d8e0a390d3720c68"
  }, {
    "url": "audio/salawat-3.mp3",
    "revision": "416154823fec48931421c90b2d117609"
  }, {
    "url": "audio/salawat-abdulbasit.mp3",
    "revision": "03c130b91a0033ee32d455da9dc9a596"
  }, {
    "url": "audio/salawat-alafasy.mp3",
    "revision": "b73bdad3ccdfbcb71365f2768792f3b2"
  }, {
    "url": "audio/salawat-ghamdi.mp3",
    "revision": "5474a3d3ce0de0afa44a673360d25dc7"
  }, {
    "url": "audio/sheikh-start-reading.mp3",
    "revision": "b65b26948a6530fcfe6853400843eac8"
  }, {
    "url": "audio/splash-alafasy.mp3",
    "revision": "4587124c468a75990f5187f8ff73ea72"
  }, {
    "url": "audio/tawasih-naqshabandi-1.mp3",
    "revision": "be127a43ed5f50d54cb85fbd150c77bd"
  }, {
    "url": "audio/tawasih-naqshabandi-2.mp3",
    "revision": "c432f2b63b1c28a34a13ac0784879cb7"
  }, {
    "url": "audio/tawasih-naqshabandi-3.mp3",
    "revision": "19d640a0822b799956a77311b45038fd"
  }, {
    "url": "data/bukhari.json",
    "revision": "c3469b0ff3cb408b55917da0e87ae18a"
  }, {
    "url": "data/quran.json",
    "revision": "2354e4412c469fc591a140c90d29129d"
  }, {
    "url": "data/tafsir-saadi.json",
    "revision": "2705a08ed372ced5863ab8265a76318d"
  }, {
    "url": "data/tafsir.json",
    "revision": "8159881c6f7b859b1b67fb8ac9a6017f"
  }, {
    "url": "fonts/amiri-400-arabic-0.woff2",
    "revision": "b640f7cc591829e5c15f75cbce147288"
  }, {
    "url": "fonts/amiri-400-latin-2.woff2",
    "revision": "034ef8ba89c4746a0742971fdd8f9a2a"
  }, {
    "url": "fonts/amiri-400-latin-ext-1.woff2",
    "revision": "9e49303c70a55644c2a703d5bc75ef0f"
  }, {
    "url": "fonts/amiri-700-arabic-3.woff2",
    "revision": "bb99562a6788232db3c2b10595a81b9c"
  }, {
    "url": "fonts/amiri-700-latin-5.woff2",
    "revision": "3c577e3e44483c7aa38a883944ff6793"
  }, {
    "url": "fonts/amiri-700-latin-ext-4.woff2",
    "revision": "4c0c89d4620a664ecf7ad7cce9b81f04"
  }, {
    "url": "fonts/cairo-400-arabic-6.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-400-latin-8.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-400-latin-ext-7.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-500-arabic-9.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-500-latin-11.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-500-latin-ext-10.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-600-arabic-12.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-600-latin-14.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-600-latin-ext-13.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/cairo-700-arabic-15.woff2",
    "revision": "4d90a59cb1819bdd41f970549ab90a16"
  }, {
    "url": "fonts/cairo-700-latin-17.woff2",
    "revision": "3c9597566d23234e05dc818314188491"
  }, {
    "url": "fonts/cairo-700-latin-ext-16.woff2",
    "revision": "2ef88f3a969dc5395f2dca66e6259630"
  }, {
    "url": "fonts/fonts.css",
    "revision": "7b936c3efddb95395525d34b06d49975"
  }, {
    "url": "assets/aistudio/IMG-20261120-WA4940_5880b328.jpg",
    "revision": "fc3fe440fe960c1d66db31d015f85b8d"
  }, {
    "url": "assets/aistudio/IMG-20261206-WA1007_f8741ea8.jpg",
    "revision": "ec9ae336ecf24240cee447cb63d73914"
  }, {
    "url": "assets/aistudio/IMG-20261206-WA5347_7ad88323.jpg",
    "revision": "04e5e07259f44d1a033ac605281442e2"
  }, {
    "url": "audio/pre-adhan/abdulbasit-asr.mp3",
    "revision": "cac574480a73462606d6aa706c9f1176"
  }, {
    "url": "audio/pre-adhan/abdulbasit-dhuhr.mp3",
    "revision": "3676df13f2be53fa179ace976f632712"
  }, {
    "url": "audio/pre-adhan/abdulbasit-fajr.mp3",
    "revision": "d0773fcc6266116a78cf7a42f17d6d1f"
  }, {
    "url": "audio/pre-adhan/abdulbasit-general.mp3",
    "revision": "728286c98e01b0fc92d8165665d07566"
  }, {
    "url": "audio/pre-adhan/abdulbasit-isha.mp3",
    "revision": "6cf41d352821391d299ea833ad25c83b"
  }, {
    "url": "audio/pre-adhan/abdulbasit-maghrib.mp3",
    "revision": "3737494c70b122609e4604f8902495f4"
  }, {
    "url": "audio/pre-adhan/alafasy-asr.mp3",
    "revision": "51b2d91b2fd2536acc96ccced85f1ee6"
  }, {
    "url": "audio/pre-adhan/alafasy-dhuhr.mp3",
    "revision": "296aed10bc7289d0aa057c3d94acbfcd"
  }, {
    "url": "audio/pre-adhan/alafasy-fajr.mp3",
    "revision": "e327a3c308edebcfea116aae76baa07a"
  }, {
    "url": "audio/pre-adhan/alafasy-general.mp3",
    "revision": "89107054ec71cbffb33742ed9bae3244"
  }, {
    "url": "audio/pre-adhan/alafasy-isha.mp3",
    "revision": "71bfba9d1775c7d1562c710c41d591f3"
  }, {
    "url": "audio/pre-adhan/alafasy-maghrib.mp3",
    "revision": "55ddca89fa082aa3dd4d51931feae856"
  }, {
    "url": "audio/pre-adhan/ghamdi-asr.mp3",
    "revision": "d1d5e8ce3d294abe0f71752e38b4c346"
  }, {
    "url": "audio/pre-adhan/ghamdi-dhuhr.mp3",
    "revision": "c6675b4a53185b7d9f36a98d8c00d486"
  }, {
    "url": "audio/pre-adhan/ghamdi-fajr.mp3",
    "revision": "02a649da6dda27bb0df3584a5b2c387a"
  }, {
    "url": "audio/pre-adhan/ghamdi-general.mp3",
    "revision": "d13f5279111e9ec00eb8000e15a02f43"
  }, {
    "url": "audio/pre-adhan/ghamdi-isha.mp3",
    "revision": "519dba2ff3dd435ec88cc4394a0ea1be"
  }, {
    "url": "audio/pre-adhan/ghamdi-maghrib.mp3",
    "revision": "b91dc7666b45ef0d7dfa69a1c7af0e70"
  }, {
    "url": "audio/pre-adhan/illa-salati.mp3",
    "revision": "2e760769e040332d4ae52c77a5ca3f54"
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
