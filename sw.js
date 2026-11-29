/* Farm Plus Agent — service worker, ưu tiên MẠNG cho app shell (học từ KOMATI).
 * Mỗi lần mở app là thử tải bản mới từ máy chủ trước, chỉ dùng bản đã lưu
 * khi mất mạng. QUAN TRỌNG: tăng số phiên bản CACHE sau MỖI lần deploy. */
const CACHE = "farmplus-agent-v5";
const ASSETS = [
  "./manifest.webmanifest",
  "./icons/icon.svg",
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.hostname.includes("firestore.googleapis.com") || url.hostname.includes("firebaseio.com") || url.hostname.includes("googleapis.com") || url.hostname.includes("gstatic.com")) {
    e.respondWith(fetch(e.request));
    return;
  }
  // App shell (HTML/JS/CSS): chỉ lấy từ mạng, KHÔNG lưu cache — tránh
  // trình duyệt kẹt ở bản cũ rồi chạy lộn xộn nửa bản cũ nửa bản mới.
  // Chỉ khi mất mạng mới trả index.html đã lưu (để app còn mở được).
  const isShell = url.pathname === "/" || url.pathname.endsWith(".html") || url.pathname.endsWith(".js") || url.pathname.endsWith(".css");
  if (isShell) {
    e.respondWith(
      fetch(e.request).catch(() => caches.match("./index.html"))
    );
    return;
  }
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((hit) => hit || caches.match("./index.html")))
  );
});
