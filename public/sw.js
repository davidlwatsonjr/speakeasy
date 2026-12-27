/* A new, complete cache is populated before the updated service worker activates.
   These two declarations are replaced with the build's complete local file list. */
const CACHE_REVISION = 'DEV';
const PRECACHE_URLS = [];
const APP_RELEASE = null;
const CACHE_PREFIX = 'speakeasy-offline-';
const CACHE_NAME = CACHE_PREFIX + CACHE_REVISION;
const FALLBACK_PAGE = '/index.html';
const SHARE_CACHE = 'speakeasy-share-inbox-v1';
const SHARE_TTL = 5 * 60 * 1000;
const SHARE_PATH = '/share-inbox/';
async function cleanShares(cache){
  for(const key of await cache.keys()){
    const item=await cache.match(key);
    if(!item||Number(item.headers.get('X-Share-Expiry'))<=Date.now())await cache.delete(key);
  }
}
async function acceptShare(request){
  try{
    const form=await request.formData();
    // Text is used first; title and URL are fallbacks for apps that share only those fields.
    const text=['text','title','url'].map(key=>form.get(key)).find(value=>typeof value==='string'&&value.trim());
    if(!text)return Response.redirect(new URL('/?mode=type&shareError=1',self.location.origin),303);
    const cache=await caches.open(SHARE_CACHE);
    await cleanShares(cache);
    // Bound abandoned shares as well as their lifetimes. The payload is never sent to a server.
    const keys=await cache.keys();
    for(const key of keys.slice(0,Math.max(0,keys.length-4)))await cache.delete(key);
    const token=crypto.randomUUID();
    const key=new URL(SHARE_PATH+token,self.location.origin);
    await cache.put(key.href,new Response(text.slice(0,120),{headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store','X-Share-Expiry':String(Date.now()+SHARE_TTL)}}));
    return Response.redirect(new URL('/?mode=type&share='+token,self.location.origin),303);
  }catch{
    return Response.redirect(new URL('/?mode=type&shareError=1',self.location.origin),303);
  }
}
async function takeShare(path){
  const cache=await caches.open(SHARE_CACHE);
  await cleanShares(cache);
  const key=new URL(path,self.location.origin).href;
  const response=await cache.match(key);
  if(!response)return new Response('',{status:404,headers:{'Cache-Control':'no-store'}});
  // Delete before returning; only one consumer can claim the cached response.
  if(!await cache.delete(key))return new Response('',{status:404,headers:{'Cache-Control':'no-store'}});
  return response;
}


self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // If even one required file is missing, installation fails and the previous
    // working service worker remains in control instead of leaving a partial app.
    // Fetch this revision's HTML and assets past the browser HTTP cache.
    const requests = PRECACHE_URLS.map(path => new Request(new URL(path, self.location.origin), {cache: 'reload'}));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => (name.startsWith(CACHE_PREFIX) || name.startsWith('speakeasy-app-')) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    if(names.includes(SHARE_CACHE))await cleanShares(await caches.open(SHARE_CACHE)).catch(()=>{});
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'APP_RELEASE') event.ports[0]?.postMessage(APP_RELEASE);
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if(request.method==='POST'&&url.pathname==='/share'){
    event.respondWith(acceptShare(request));return;
  }
  if(request.method==='POST'&&/^\/share-inbox\/[a-f0-9-]{36}$/.test(url.pathname)){
    event.respondWith(takeShare(url.pathname));return;
  }
  if (request.method !== 'GET') return;
  if (new URL(request.url).pathname === '/version.json') return;

  if (request.mode === 'navigate') {
    // Expire abandoned share payloads on the next app visit.
    event.waitUntil(caches.keys().then(names=>names.includes(SHARE_CACHE)?caches.open(SHARE_CACHE).then(cleanShares):undefined).catch(()=>{}));
    // Each published HTML page has its own cache entry. Never overwrite the
    // app shell with a guide or a newer build's HTML; the service worker
    // update installs a coherent revision of the entire site.
    const path = new URL(request.url).pathname;
    const key = path === '/' ? FALLBACK_PAGE : path === '/privacy/' ? '/privacy/index.html' : path;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(key);
      if (cached) return cached;
      try { return await fetch(request); }
      catch { return new Response('This page is not available offline.', {status: 503}); }
    })());
    return;
  }

  // All Vite bundles, local fonts, manifest, icons and ASL diagrams are precached.
  // Same-origin assets loaded later are cached after the first successful fetch.
  event.respondWith((async () => {
    // Vary: Origin can differ between the install fetch and a module/style request.
    // Only fixed, published precache assets can safely ignore that variation.
    const fixed = PRECACHE_URLS.includes(url.pathname)&&!url.search;
    const cached = fixed
      ? await (await caches.open(CACHE_NAME)).match(url.pathname,{ignoreVary:true})
      : await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME)
          .then(cache => cache.put(request, copy)).catch(() => {}));
      }
      return response;
    } catch {
      return Response.error();
    }
  })());
});
