const CACHE_NAME = "anjwa-career-shell-v2.19.00";
const DATA_CACHE_NAME = "anjwa-career-data-v1";
const OFFLINE_URL = "./index.html";
const APP_SHELL = [
  "./student-session.css",
  "./student-session.js",
  "./subject-overview.js",
  "./subject-overview-applied-data.js",
  "./subject-overview-science-society-data.js",
  "./subject-overview-core-data.js",
  "./topic-data-loader.js",
  "./topic-arts-language-data.js",
  "./topic-stem-society-data.js",
  "./subject-experience.js",
  "./curriculum-experience.css",
  "./",
  "./index.html",
  "./styles.css",
  "./theme.js",
  "./theme.css",
  "./layout-refinement.css",
  "./literary.css",
  "./literary-interior.css",
  "./pocket-note.css",
  "./assets/literary/after-school-day.jpg",
  "./assets/literary/after-school-night.jpg",
  "./ui-v2.css",
  "./home-design.css",
  "./department.css",
  "./military-guide.css",
  "./military-guide.js",
  "./military-calendar-data.js",
  "./military-calendar.js",
  "./motion.css",
  "./motion.js",
  "./assets/home-design/home-glass-background.webp",
  "./assets/home-design/home-reference-details.webp",
  "./assets/home-design/home-heading-serif.woff2",
  "./assets/home-design/home-title-serif.woff2",
  "./app.js",
  "./campus-questions.js",
  "./campus-assistant.js",
  "./campus-assistant.css",
  "./assets/campus-assistant/yeongi-blink.webp",
  "./assets/campus-assistant/yeongi-idle.webp",
  "./assets/campus-assistant/yeongi-ready.webp",
  "./assets/campus-assistant/yeongi-talk.webp",
  "./assets/campus-assistant/yeongi-wave.webp",
  "./subject-detail-data.js",
  "./subject-supplement-data.js",
  "./subject-profile.js",
  "./subject-classroom-data.js",
  "./subject-library.html",
  "./subject-library.js",
  "./subject-library.css",
  "./button-effects.js",
  "./curriculum-data.js",
  "./student-data-model.js",
  "./planner-validation.js",
  "./graduation.js",
  "./graduation.css",
  "./course-demand.html",
  "./teacher-dashboard.html",
  "./demand.css",
  "./demand-core.js",
  "./demand-files.js",
  "./demand-ui.js",
  "./demand-gate.js",
  "./vendor/xlsx.full.min.js",
  "./subject-guide-data.js",
  "./recommendation-data.js",
  "./university-recommendation-data.js",
  "./course-designer-data.js",
  "./topic-data.js",
  "./admission-pages.js",
  "./holistic-university-data.js",
  "./holistic-university-lookup.js",
  "./holistic-university-lookup.css",
  "./learning-data/ai-confidence-synthetic.csv",
  "./learning-data/feedback-synthetic.csv",
  "./learning-data/medical-access-observation-template.csv",
  "./learning-data/corrosion-observation-template.csv",
  "./learning-data/local-history-source-template.csv",

  "./site-meta.js",
  "./assets/share/anjwa-career-qr.png",
  "./pwa-install.css",
  "./pwa-install.js",
  "./manifest.webmanifest",
  "./icons/app-icon-192.png",
  "./icons/app-icon-512.png",
  "./icons/app-icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith("anjwa-career-") && ![CACHE_NAME, DATA_CACHE_NAME].includes(key))
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function putIfUsable(cacheName, request, response) {
  if (!response || !response.ok) return;
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  } catch (error) {
    console.warn("캐시 저장 생략", error);
  }
}

async function networkFirst(request, cacheName, fallbackUrl) {
  try {
    const response = await fetch(request, { cache: "no-cache" });
    await putIfUsable(cacheName, request, response);
    return response;
  } catch (error) {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackUrl) {
      const fallback = await cache.match(fallbackUrl, { ignoreSearch: true });
      if (fallback) return fallback;
    }
    throw error;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: true });
  const update = fetch(request)
    .then(async (response) => {
      await putIfUsable(CACHE_NAME, request, response);
      return response;
    })
    .catch(() => null);
  const response = cached || await update;
  return response || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, CACHE_NAME, OFFLINE_URL));
    return;
  }

  if (url.pathname.includes("/admission-data/")) {
    event.respondWith(networkFirst(request, DATA_CACHE_NAME));
    return;
  }

  if (["/student-session.js", "/student-session.css", "/admission-search.js", "/consultation-card-store.js", "/consultation-card.js", "/campus-questions.js","/campus-assistant.js","/campus-assistant.css", "/holistic-university-data.js", "/holistic-university-lookup.js", "/holistic-university-lookup.css", "/subject-overview-core-data.js","/subject-overview-science-society-data.js","/subject-overview-applied-data.js","/subject-overview.js","/topic-stem-society-data.js", "/topic-arts-language-data.js", "/topic-data-loader.js", "/subject-experience.js", "/curriculum-experience.css", "/subject-classroom-data.js", "/pocket-note.css", "/subject-profile.js", "/subject-supplement-data.js", "/subject-library.js", "/subject-library.css", "/subject-detail-data.js", "/literary-interior.css", "/literary.css", "/theme.js", "/theme.css", "/layout-refinement.css", "/military-calendar-data.js", "/military-calendar.js", "/military-guide.js", "/military-guide.css", "/planner-validation.js", "/graduation.js", "/graduation.css", "/department.css", "/home-design.css", "/motion.css", "/motion.js", "/demand-core.js", "/demand-files.js", "/demand-ui.js", "/demand.css", "/ui-v2.css", "/styles.css", "/app.js", "/curriculum-data.js", "/student-data-model.js", "/site-meta.js", "/subject-guide-data.js", "/admission-pages.js", "/recommendation-data.js", "/university-recommendation-data.js", "/course-designer-data.js", "/topic-data.js"].some((path) => url.pathname.endsWith(path))) {
    event.respondWith(networkFirst(request, CACHE_NAME));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
