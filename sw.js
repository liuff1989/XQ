/* 中国象棋 · 离线缓存（PWA）
 * build.mjs 在生成 dist/ 时会把 9108d322 换成当次 index.html 的指纹，
 * 内容一变版本号就变，旧缓存自动淘汰。
 */
const VERSION = '9108d322';
const CACHE = 'xiangqi-' + VERSION;

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

const OFFLINE_PAGE = '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<body style="font:16px/1.7 -apple-system,BlinkMacSystemFont,\'PingFang SC\',sans-serif;padding:48px 24px;text-align:center;color:#2b2f36">'
  + '<p style="font-size:19px;font-weight:600">暂时打不开</p>'
  + '<p style="color:#6b7280">这台设备还没有缓存过完整版本。<br>联网打开一次之后，就能彻底离线使用了。</p></body>';

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 逐个 add：某个资源缺失不影响其余缓存
    await Promise.all(ASSETS.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.filter(k => k.startsWith('xiangqi-') && k !== CACHE).map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 页面导航：先走网络（拿到最新版），断网了回落到缓存
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        const cache = await caches.open(CACHE);
        cache.put('./index.html', res.clone()).catch(() => {});
        return res;
      } catch (err) {
        const cache = await caches.open(CACHE);
        const hit = (await cache.match('./index.html')) || (await cache.match('./'));
        return hit || new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // 静态资源：缓存优先
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
