/* 接收端离线缓存（可选文件）
 *
 * 部署 receiver.html 时把它一起放到同目录，第一次在线打开后本页即可离线使用
 * —— 这正是「飞行模式下也能扫码」的前提。
 * 单独一个文件是因为浏览器规定 Service Worker 必须是独立脚本，不能内联。
 */
const CACHE = 'qr-receiver-v2';
const CORE = ['./receiver.html', './', './zxing-reader.js', './zxing_reader.wasm'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(CORE.map((u) => c.add(u).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  /* 导航请求走「网络优先」：否则发了新版 receiver.html 之后，
   * 老用户会一直被缓存里的旧版挡住，永远拿不到更新（这是个真事故点）。 */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE).then((c) => c.put('./receiver.html', copy));
        return resp;
      }).catch(() => caches.match('./receiver.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return resp;
      }).catch(() =>
        // 不能直接返回 hit：没命中时它是 undefined，respondWith(undefined) 会抛错
        hit || new Response('offline and not cached', { status: 504, statusText: 'Offline' })
      );
    })
  );
});
