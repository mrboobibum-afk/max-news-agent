// ============================================================
// MAX NEWS AGENT — «ГОРОД В КАДРЕ» (v11.1 - NO EMPTY HISTORY + CLEAN TRUNCATE)
// ============================================================

import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";

const MAX_API = "https://platform-api2.max.ru";
const MAX_BOT_TOKEN = Deno.env.get("MAX_BOT_TOKEN") ?? "";
const TARGET_CHAT_ID = Deno.env.get("TARGET_CHAT_ID") ?? "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const ANYMODEL_API_KEY = Deno.env.get("ANYMODEL_API_KEY") ?? "";
const CHEAPDEV_API_KEY = Deno.env.get("CHEAPDEV_API_KEY") ?? "";

const CHEAPDEV_API_URL = "https://cheapdev.ru/v1/chat/completions";

const MAX_RUNTIME_MS = 3.75 * 60 * 60 * 1000;
const LOOP_SLEEP_MIN_MS = 3 * 60 * 1000;
const LOOP_SLEEP_MAX_MS = 5 * 60 * 1000;
const POST_COOLDOWN_MS = 3 * 60 * 1000;

const MAX_POST_AGE_MS = 24 * 60 * 60 * 1000;
const MEDIA_PACKET_MAX = 10;
const MIN_IMPORTANCE = 3;
const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;

const STATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const STATE_MAX_ENTRIES = 300;
const STATE_KEEP_ENTRIES = 50;

const RECENT_HISTORY_LIMIT = 20;
const SIMILARITY_THRESHOLD = 0.25;

const MIN_IMAGE_BYTES = 10 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MIN_VIDEO_BYTES = 50 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const DOWNLOAD_TIMEOUT_MS = 300000;
const LLM_TIMEOUT_MS = 40000;

const NOW = new Date();
const TODAY_STR = NOW.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
const CURRENT_YEAR = NOW.getFullYear();

const USER_AGENT = "CityFrameBot/1.0 (https://github.com/mrboobium-afk/max-news-agent; admin@example.com)";

const MOSCOW_REGEX = /(?:москв|подмосковь|зеленоград|тинао|новая москва|московск(?:ий|ая|ое|ие)|столиц(?:а|ы|е)|мкад|садовое\s+кольцо|ттк|арбат|замоскворечь|хамовник|пресн|таганк|сокольник|измайлов|кунцев|строгин|митин|люблин|перов|бабушкин|медведков|ясенев|черемушк|бирюлев|новогиреев|солнцев|крылатск|раменк|марьин|капотн|печатник|текстильщик|южнопортов|нижегородск|лефортов|басман|красносельск|мещанск|тверск|дорогомилов|филевск|хорошев|войковск|головинск|дегунин|останкин|ростовкин|бутырск|алтуфьев|лианозов|бибирев|северное\s+измайлово|северное\s+тушино|северное\s+медведково|южное\s+тушино|южное\s+бутово|южное\s+медведково|южное\s+чертаново|центральный\s+округ|зао|юзао|сзао|свао|ювао|вао|сао|собянин|реноваци|мцд|мцк|мосметро|мосводоканал|мосгаз|мосэнерго|мосгортранс|московский\s+транспорт|московские\s+школы|московские\s+больницы|московские\s+поликлиники|московские\s+парки|московские\s+улицы|московские\s+дворы|московские\s+тарифы|московские\s+дороги|московские\s+пробки|московская\s+погода|московский\s+регион|московская\s+область)/i;

const CITY_TOPIC_REGEX = /(?:метро|метрополитен|мцд|мцк|транспорт|автобус|трамвай|троллейбус|электричк|дорог|пробк|парковк|благоустройств|ремонт|строительств|жкх|коммунальн|отоплен|водоснабж|тариф|парк|сквер|набережн|мост|вокзал|аэропорт|архитектур|памятник|музей|выставк|театр|фестиваль|концерт|праздник|ярмарк|школ|больниц|поликлиник|детск|роддом|вуз|университет|колледж|реноваци|расселен|переселен|новостройк|жк|квартал|район|округ|двор|подъезд|лифт|крыш|фасад|тротуар|велодорожк|парковк|платн|штраф|эвакуац)/i;

const CHP_REGEX = /(?:пожар|возгорани|огонь|горит|взрыв|взорвал|обрушен|авар|чп|теракт|катастроф|крушен|дтп|столкновен|наезд|сбил|погиб|пострадал|жертв|травм|упал|рухнул|затоп|подтоплен|потоп|прорвало|труб|снегопад|метель|гололед|гололёд|ураган|шторм|гроза|мороз|жара|смог|дым|эвакуац|спасател|мчс|полици|скорая|розыск|пропал|утонул|отравил|укус|напад|стрельб|нож|драк|грабеж|краж|мошеннич|взлом|поджог|поджигател|нарушен|ограничен|перекрыт|закрыт|эвакуирован)/i;

const NEWS_FEEDS = [
    { name: "mos.ru", url: "https://www.mos.ru/rss" },
    { name: "Вечерняя Москва", url: "https://vm.ru/rss/mailru/all.xml" },
    { name: "m24", url: "https://www.m24.ru/yandex.xml" },
    { name: "mskagency", url: "https://www.mskagency.ru/rss/yandex.xml" },
    { name: "360.ru", url: "https://360.ru/rss/" },
    { name: "Российская газета", url: "https://rg.ru/xml/index.xml" },
    { name: "Коммерсантъ", url: "https://www.kommersant.ru/RSS/main.xml" },
    { name: "Ведомости", url: "https://www.vedomosti.ru/rss/news" }
];

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const COMMONS_CATEGORIES = [
    "Parks in Moscow",
    "Bridges in Moscow",
    "Moscow Metro stations",
    "Architecture of Moscow",
    "Streets in Moscow",
    "Embankments in Moscow",
    "Railway stations in Moscow",
    "Monuments and memorials in Moscow",
    "Cultural heritage monuments in Moscow"
];

const I_AGENTS_REGEX = /(?:медуза|meduza|deutsche welle|радио\s*свобода|svoboda|можем объяснить|the bell|thebell|insider|инсайдер|новая газета|yurydud|\bsota\b)/i;
const I_AGENT_DISCLAIMER = "⚠️ Упомянутое лицо или организация включены Минюстом России в реестр иностранных агентов.";
const BANNED_ORGS_REGEX = /(?:исламское государство|игил|аль-каида|аль каида|джебхат ан-нусра|хайят тахрир аш-шам|правый сектор|батальон азов|уна-унсо|свобода россии|легион свобода россии|\bрдк\b|русский добровольческий корпус)/i;
const BANNED_ORG_DISCLAIMER = "⚠️ Упомянутая организация признана экстремистской или террористической; её деятельность запрещена на территории РФ.";
const FAKE_NEWS_DISCLAIMER = "⚠️ <b>ВНИМАНИЕ: Данная новость является непроверенным вбросом или фейком!</b>";

const BORING_TOPICS = [
    /(?:прямо\s+сейчас|в\s+эфире|радио|трансляци|стрим|смотрите|включайте)/i,
    /(?:сесси[яи]|форум|круглый\s+стол|конференци[яи]|совещани[ея]|заседани[ея]|брифинг)/i,
    /(?:гороскоп|погода|курс\s+валют|скидк|выходн)/i,
    /подписывайтесь\s+(?:на|по)/i,
    /переходите\s+по\s+ссылк/i,
    /промокод/i,
    /реклама\s*[.:!]/i,
    /(?:розыгрыш|разыгрыва|разыграем|приз[ыа]\b|выиграй|выиграть|конкурс|мерч|участвуй)/i,
    /(?:реквизиты|сбор\s+(?:средств|на)|номер\s+карты|перевод\s+на\s+карту|по\s+сбп|сбербанк|\bсбер\b|альфа-?банк|\bвтб\b|тинькофф)/i,
    /(?:\b\d{16}\b|\b\d{4}\s\d{4}\s\d{4}\s\d{4}\b)/i,
    /(?:связь\s+и\s+отчеты|телеграм[- ]?канале|канале\s+в\s+макс|переходите\s+в|подписывайтесь\s+на\s+канал|t\.me)/i
];

class FileKV {
    private file = ".cityframe-state.json";
    private data: any = null;

    async load() {
        if (this.data) return this.data;
        try { this.data = JSON.parse(await Deno.readTextFile(this.file)); }
        catch { this.data = { version: 1, entries: {} }; }
        return this.data;
    }

    async get(key: any[]) {
        const d = await this.load();
        return { value: d.entries[JSON.stringify(key)]?.value ?? null };
    }

    async set(key: any[], value: any, options: { expireIn?: number } = {}) {
        const d = await this.load();
        d.entries[JSON.stringify(key)] = {
            key, value,
            expiresAt: options?.expireIn ? Date.now() + options.expireIn : null,
        };
        try { await Deno.writeTextFile(this.file, JSON.stringify(d, null, 2) + "\n"); }
        catch (e) { console.error("Ошибка записи state:", e); }
    }

    async cleanup(): Promise<{ kept: number }> {
        try {
            const d = await this.load();
            const now = Date.now();
            const entries = d.entries as Record<string, any>;
            const survivors: Array<{ key: string; entry: any }> = [];
            for (const [k, v] of Object.entries<any>(entries)) {
                if (v?.expiresAt && v.expiresAt < now) continue;
                survivors.push({ key: k, entry: v });
            }
            if (survivors.length > STATE_MAX_ENTRIES) {
                survivors.sort((a, b) => (b.entry?.expiresAt ?? 0) - (a.entry?.expiresAt ?? 0));
                const keep = survivors.slice(0, STATE_KEEP_ENTRIES);
                d.entries = {};
                for (const { key, entry } of keep) d.entries[key] = entry;
            } else {
                d.entries = {};
                for (const { key, entry } of survivors) d.entries[key] = entry;
            }
            await Deno.writeTextFile(this.file, JSON.stringify(d, null, 2) + "\n");
            return { kept: Object.keys(d.entries).length };
        } catch (e) {
            console.error("Cleanup error:", e);
            return { kept: 0 };
        }
    }
}

const kv = new FileKV();

function isGibberish(text: string): boolean {
    if (!text) return true;
    const badChars = (text.match(/�/g) || []).length;
    return badChars > 5 || (badChars > 0 && badChars / text.length > 0.1);
}

function decodeHtmlEntities(str: string): string {
    return str
        .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
        .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#0*39;/g, "'")
        .replace(/&nbsp;/gi, " ").replace(/&mdash;/gi, "—").replace(/&ndash;/gi, "–")
        .replace(/&laquo;/gi, "«").replace(/&raquo;/gi, "»").replace(/&hellip;/gi, "…")
        .replace(/&amp;/gi, "&")
        .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCharCode(parseInt(n, 10)); } catch { return ""; } })
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCharCode(parseInt(h, 16)); } catch { return ""; } });
}

function cleanText(val: any): string {
    let t = String(val ?? "");
    t = t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1");
    t = t.replace(/<br\s*\/?>/gi, "\n");
    t = decodeHtmlEntities(t); t = decodeHtmlEntities(t);
    t = t.replace(/<[^>]+>/g, " ");
    t = t.replace(/[ \t]+/g, " ");
    t = t.replace(/\n\s+/g, "\n");
    t = t.replace(/\s+\n/g, "\n");
    t = t.replace(/\n{3,}/g, "\n\n");
    return t.trim();
}

function escapeHtml(val: any): string {
    return String(val ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function simpleHash(str: string): string {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
}

async function getContentHash(text: string): Promise<string> {
    const clean = text.toLowerCase().replace(/[^a-zа-я0-9]/gi, "").slice(0, 300);
    if (!clean) return "";
    const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean));
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function getTextHash(text: string): Promise<string> {
    const normalized = text.toLowerCase().replace(/[^a-zа-я0-9]/gi, "").trim();
    const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function isMoscowNews(title: string, desc: string): boolean {
    const text = `${title || ""} ${desc || ""}`;
    if (MOSCOW_REGEX.test(text)) return true;
    if (CITY_TOPIC_REGEX.test(text)) return true;
    if (CHP_REGEX.test(text)) return true;
    return false;
}

// v11.1: ФИЛЬТР ТЕХНИЧЕСКИХ ИМЁН ФАЙЛОВ (architecture. geometry, IMG_, DSC_, panoramio, L178..., цифры в конце)
function isTechnicalFilename(name: string): boolean {
    const low = name.toLowerCase();
    if (/(?:^|[\s._-])(?:img|dsc|pano|panoramio|photo|pic|image|file|unnamed|архив)(?:[\s._-]|$)/i.test(low)) return true;
    if (/(?:architecture|geometry|building|house|street|bridge|park|metro|station)[\s._-]+/i.test(low)) return true;
    if (/\b[Ll]\d{5,}\b/.test(name)) return true;
    if (/\d{6,}/.test(name)) return true;
    if (/^\d+\s/.test(name)) return true;
    return false;
}

function extractImgFromHtml(html: string): string[] {
    const urls: string[] = [];
    const matches = html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi);
    for (const m of matches) {
        if (m[1] && !isTrashUrl(m[1])) urls.push(m[1]);
    }
    return [...new Set(urls)];
}

async function fetchOgImage(pageUrl: string): Promise<string[]> {
    if (!pageUrl) return [];
    try {
        const res = await fetch(pageUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) return [];
        const html = await res.text();
        const imgs: string[] = [];
        const ogMatches = html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi);
        for (const m of ogMatches) {
            if (m[1] && !isTrashUrl(m[1])) imgs.push(m[1]);
        }
        const twMatches = html.matchAll(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi);
        for (const m of twMatches) {
            if (m[1] && !isTrashUrl(m[1])) imgs.push(m[1]);
        }
        return [...new Set(imgs)].slice(0, 3);
    } catch (e) {
        return [];
    }
}

async function fetchRssNews(): Promise<any[]> {
    const items: any[] = [];
    const now = Date.now();

    await Promise.all(NEWS_FEEDS.map(async (feed) => {
        try {
            const res = await fetch(feed.url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
            if (!res.ok) return;
            const xml = await res.text();

            for (const raw of (xml.match(/<item[\s\S]*?<\/item>/gi) ?? []).slice(0, 15)) {
                const pubDateMatch = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
                if (!pubDateMatch) continue;
                const pubDate = Date.parse(pubDateMatch[1]);
                if (isNaN(pubDate) || (now - pubDate) > MAX_POST_AGE_MS) continue;

                const title = cleanText(raw.match(/<title[\s\S]*?>([\s\S]*?)<\/title>/i)?.[1] ?? "");
                const descHtml = raw.match(/<description[\s\S]*?>([\s\S]*?)<\/description>/i)?.[1] ?? "";
                const desc = cleanText(descHtml);
                const link = cleanText(raw.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "");

                if (isGibberish(title) || isGibberish(desc)) continue;
                if (BORING_TOPICS.some(r => r.test(`${title} ${desc}`))) continue;
                if (!title || desc.length < 30) continue;

                if (!isMoscowNews(title, desc)) continue;

                const postKey = `news_${feed.name}_${simpleHash(title + link)}`;

                const enclosureAttrs = raw.match(/<enclosure\b([^>]*)\/?\s*>/i)?.[1] || "";
                const enclosureUrl = enclosureAttrs.match(/url=["']([^"']+)["']/i)?.[1] || "";
                const enclosureType = enclosureAttrs.match(/type=["']([^"']+)["']/i)?.[1] || "";
                const mediaContents = [...raw.matchAll(/<media:content\b([^>]*)\/?\s*>/gi)];
                const parsedMediaContents = mediaContents.map(m => ({
                    url: m[1].match(/url=["']([^"']+)["']/i)?.[1] || "",
                    type: m[1].match(/type=["']([^"']+)["']/i)?.[1] || ""
                })).filter(x => x.url && !isTrashUrl(x.url));

                const mediaImages = parsedMediaContents
                    .filter(x => x.type.startsWith("image/") || /\.(jpe?g|png|webp|gif)(?:[?#]|$)/i.test(x.url)).map(x => x.url);
                const mediaVideos = parsedMediaContents
                    .filter(x => x.type.startsWith("video/") || /\.(mp4|m3u8|mov)(?:[?#]|$)/i.test(x.url)).map(x => x.url);

                const enclosureImg = enclosureType.startsWith("image/") ? enclosureUrl : null;
                const enclosureVideo = enclosureType.startsWith("video/") ? enclosureUrl : null;
                const mediaThumbnail = raw.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1];

                const htmlImgs = extractImgFromHtml(descHtml);

                let uniqueImages = [...new Set([enclosureImg, ...mediaImages, mediaThumbnail, ...htmlImgs].filter(Boolean).filter(u => !isTrashUrl(u)))];
                let uniqueVideos = [...new Set([enclosureVideo, ...mediaVideos].filter(Boolean).filter(u => !isTrashUrl(u)))];

                if (uniqueImages.length === 0 && uniqueVideos.length === 0 && link) {
                    const ogImgs = await fetchOgImage(link);
                    uniqueImages = [...new Set([...uniqueImages, ...ogImgs].filter(Boolean).filter(u => !isTrashUrl(u)))];
                }

                const mediaUrls: any[] = [];
                uniqueVideos.forEach(v => mediaUrls.push({ mediaUrl: v, mediaType: "video", sourceName: feed.name, sourceType: "rss", postKey }));
                uniqueImages.forEach(i => mediaUrls.push({ mediaUrl: i, mediaType: "image", sourceName: feed.name, sourceType: "rss", postKey }));

                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        items.push({
                            title: title.slice(0, 100),
                            desc,
                            mediaUrl: media.mediaUrl,
                            mediaType: media.mediaType,
                            sourceName: feed.name,
                            sourceType: "rss",
                            postKey,
                            postDate: pubDate
                        });
                    });
                } else {
                    console.log(`  ⚠️ Нет медиа для: ${title.slice(0, 50)}... (источник: ${feed.name})`);
                    items.push({
                        title: title.slice(0, 100),
                        desc,
                        mediaUrl: null,
                        mediaType: "none",
                        sourceName: feed.name,
                        sourceType: "rss",
                        postKey,
                        postDate: pubDate
                    });
                }
            }
        } catch (e) { }
    }));

    return items;
}

async function fetchWikipediaSummary(query: string): Promise<string> {
    if (!query || query.length < 3) return "";
    try {
        const url = `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`;
        const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) return "";
        const data = await res.json();
        const first = data?.query?.search?.[0];
        if (!first?.title) return "";

        const summaryUrl = `https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(first.title)}&format=json&origin=*`;
        const sRes = await fetch(summaryUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
        if (!sRes.ok) return "";
        const sData = await sRes.json();
        const pages = sData?.query?.pages || {};
        const page = Object.values<any>(pages)[0];
        return cleanText(page?.extract || "").slice(0, 500);
    } catch (e) {
        return "";
    }
}

async function fetchWikimediaItems(): Promise<any[]> {
    const items: any[] = [];
    const seen = new Set<string>();

    for (const category of COMMONS_CATEGORIES) {
        try {
            const listUrl = `${COMMONS_API}?action=query&list=categorymembers&cmtitle=Category:${encodeURIComponent(category)}&cmtype=file&cmlimit=5&format=json&origin=*`;
            const listRes = await fetch(listUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15000) });
            if (!listRes.ok) continue;
            const listData = await listRes.json();
            const members = listData?.query?.categorymembers || [];
            if (members.length === 0) continue;

            const titles = members.map((m: any) => m.title).join("|");
            const infoUrl = `${COMMONS_API}?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1200&format=json&origin=*`;
            const infoRes = await fetch(infoUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15000) });
            if (!infoRes.ok) continue;
            const infoData = await infoRes.json();
            const pages = infoData?.query?.pages || {};

            for (const page of Object.values<any>(pages)) {
                const imageinfo = page?.imageinfo?.[0];
                if (!imageinfo?.url) continue;

                const thumbUrl = imageinfo.thumburl || imageinfo.url;
                const extmeta = imageinfo.extmetadata || {};

                const rawTitle = cleanText(page.title?.replace(/^File:/, "").replace(/\.[a-z]+$/i, "") || category);

                // v11.1: ПРОПУСКАЕМ ТЕХНИЧЕСКИЕ ИМЕНА
                if (isTechnicalFilename(rawTitle)) {
                    console.log(`  ⏭️ Техническое имя файла, пропуск: ${rawTitle.slice(0, 50)}`);
                    continue;
                }

                const description = cleanText(extmeta.ImageDescription?.value || "");
                const artist = cleanText(extmeta.Artist?.value || "Wikimedia Commons");
                const license = cleanText(extmeta.LicenseShortName?.value || "CC");

                if (isGibberish(rawTitle) || !imageinfo.url) continue;

                const postKey = `commons_${category}_${simpleHash(imageinfo.url)}`;
                if (seen.has(postKey)) continue;
                seen.add(postKey);

                let wikiSummary = "";
                const cleanQuery = rawTitle.replace(/[_-]/g, " ").replace(/\s+\d+$/, "").slice(0, 60);
                if (cleanQuery.length > 4) wikiSummary = await fetchWikipediaSummary(cleanQuery);

                items.push({
                    title: rawTitle.slice(0, 80),
                    desc: description || rawTitle,
                    wikiSummary,
                    mediaUrl: thumbUrl,
                    mediaType: "image",
                    sourceName: "Wikimedia Commons",
                    sourceType: "commons",
                    category,
                    postKey,
                    postDate: Date.now() - items.length * 3600000,
                    credit: `Фото: Wikimedia Commons / ${artist} (${license})`
                });
            }
        } catch (e) { }
    }

    return items;
}

function isTrashUrl(url: string): boolean {
    const low = url.toLowerCase();
    if (/(?:meme|funny|joke|humor|прикол|смешн|anekdot|анекдот)/i.test(low)) return true;
    if (
        low.includes("gerb") || low.includes("coat_of_arms") || low.includes("coat-of-arms") ||
        low.includes("vks") || low.includes("minoborony") || low.includes("emblem") ||
        low.includes("default") || low.includes("og_image") || low.includes("og-image") ||
        low.includes("share_image") || low.includes("share-image") || low.includes("placeholder") ||
        low.includes("watermark") || low.includes("водян")
    ) {
        return true;
    }
    if (
        low.includes("yandex") || low.includes("yadro") || low.includes("google-analytics") ||
        low.includes("mc.yandex") || low.includes("counter") || low.includes("pixel") ||
        low.includes("/static/") || low.includes("/assets/") || low.includes("/img/logo") ||
        low.includes("avatar") || low.includes("userpic") || low.includes("stub") || low.includes("1x1") || low.endsWith(".svg") ||
        low.includes("google.com") || low.includes("data:image") || low.includes("base64,") ||
        low.includes("mockup")
    ) {
        return true;
    }
    return false;
}

async function downloadBuffer(url: string, isVideo = false): Promise<Uint8Array | null> {
    if (!url || isTrashUrl(url)) {
        if (url && isTrashUrl(url)) console.log(`      ⛔ URL отрезан фильтром: ${url.slice(0, 80)}`);
        return null;
    }
    let referer = "https://www.mos.ru/";
    try { referer = new URL(url).origin; } catch(e) {}

    const urlsToTry = isVideo
        ? [url, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`]
        : [url, `https://wsrv.nl/?url=${encodeURIComponent(url)}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`];

    const timeout = isVideo ? 300000 : DOWNLOAD_TIMEOUT_MS;

    for (const candidateUrl of urlsToTry) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeout);
            const response = await fetch(candidateUrl, {
                method: "GET",
                headers: {
                    "User-Agent": USER_AGENT,
                    "Referer": referer,
                    "Accept": isVideo ? "video/mp4,video/*;q=0.9,*/*;q=0.8" : "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                },
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (!response.ok) continue;
            const contentType = (response.headers.get("content-type") || "").toLowerCase();
            if (contentType.includes("text/html") || contentType.includes("application/json")) continue;
            const buf = new Uint8Array(await response.arrayBuffer());
            const head = new Uint8Array(buf.subarray(0, 4));
            const isJpeg = head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF;
            const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47;
            const isWebp = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;
            if (!isVideo && !isJpeg && !isPng && !isWebp) continue;
            const min = isVideo ? MIN_VIDEO_BYTES : MIN_IMAGE_BYTES;
            const max = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
            if (buf.byteLength < min || buf.byteLength > max) continue;
            console.log(`      ✅ Скачано: ${Math.round(buf.byteLength / 1024)} КБ`);
            return buf;
        } catch (e: any) { continue; }
    }
    return null;
}

async function resizeImageIfNeeded(bytes: Uint8Array): Promise<Uint8Array> {
    try {
        const img = await Image.decode(bytes);
        const maxW = 1200;
        if (img.width <= maxW) return bytes;
        const scale = maxW / img.width;
        const newH = Math.round(img.height * scale);
        img.resize(maxW, newH);
        const out = await img.encode();
        console.log(`      📐 Ресайз: ${img.width}x${img.height} → ${maxW}x${newH}`);
        return out;
    } catch (e) {
        console.log("⚠️ Ресайз не удался, отправляем как есть.");
        return bytes;
    }
}

function getMediaPacket(item: any, candidates: any[]): any[] {
    const packet: any[] = [];
    const seen = new Set<string>();
    if (!item.postKey) return [];
    const samePost = candidates.filter(c => c.postKey === item.postKey);

    const videos = samePost.filter(c => c.mediaType === "video");
    const imgs = samePost.filter(c => c.mediaType === "image");
    const ordered = [...videos, ...imgs];

    for (const c of ordered) {
        if (!c.mediaUrl || isTrashUrl(c.mediaUrl)) continue;
        if (seen.has(c.mediaUrl)) continue;
        seen.add(c.mediaUrl);
        packet.push(c);
        if (packet.length >= MEDIA_PACKET_MAX) break;
    }
    return packet;
}

function truncateBySentence(text: string, maxWords: number): string {
    const words = text.split(/\s+/);
    if (words.length <= maxWords) return text;
    const sliced = words.slice(0, maxWords).join(" ");
    const lastPunct = Math.max(sliced.lastIndexOf("."), sliced.lastIndexOf("!"), sliced.lastIndexOf("?"));
    if (lastPunct > 20) return sliced.slice(0, lastPunct + 1).trim();
    return sliced.trim() + "…";
}

async function formatNewsPost(title: string, desc: string): Promise<{ headline: string, body: string, importance: number, hashtag: string }> {
    try {
        const prompt = `Ты — редактор канала «ГОРОД В КАДРЕ» о жизни Москвы. Пиши как друг, который рассказывает новость: коротко, живо, без канцелярита. ВАЖНО: пиши ТОЛЬКО о Москве и городской жизни. Если новость не про Москву — не пиши.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.

ИСХОДНАЯ НОВОСТЬ:
${title}
${desc}

ПРАВИЛА:
1. headline — до 7 слов. Можно один эмодзи в начале. Без канцелярита.
2. body — МАКСИМУМ 2 коротких абзаца, всего до 55 слов. Первый абзац начинай с одного уместного эмодзи (📍, 🏙️, 🚇, 🏛️, ⚡️, 🚨). Второй — короткий факт или деталь.
3. НИКАКИХ фраз: «свидетельствует о», «важны для истории», «стоит отметить», «таким образом», «в современном мире».
4. Один факт — одна мысль. Если деталей мало — просто опиши суть.
5. importance — от 1 до 10. Городские новости — 4-6. Крупные — 7-8. ЧП — 8-9.
6. hashtag — один тег: #Москва, #Транспорт, #Город, #Культура, #Происшествия, #Общество.

Верни ТОЛЬКО JSON:
{"headline":"...","body":"📍 ...","importance":5,"hashtag":"#Москва"}`;

        const aiProviders = [
            { name: "CheapDev (DeepSeek V4.1 Flash)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4.1-flash", type: "openai" },
            { name: "CheapDev (DeepSeek V4 Pro)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4-pro", type: "openai" },
            { name: "AnyModel (Nemotron)", url: `https://anymodel.org/v1/chat/completions`, key: ANYMODEL_API_KEY, model: "am/nemotron-3.5-lightning-30b-a3b", type: "openai" },
            { name: "Официальный Gemini", url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`, type: "google" }
        ];

        let llmResult: any = null;
        for (const provider of aiProviders) {
            if (!provider.key || provider.key === "") continue;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    let bodyPayload: any;
                    let headers: any = { "Content-Type": "application/json" };
                    if (provider.type === "google") {
                        bodyPayload = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1500 } };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        bodyPayload = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.3, max_tokens: 1500, stream: false };
                    }
                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });
                    if (r.ok) {
                        const j = await r.json();
                        let text = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        text = text.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = text.match(/\{[\s\S]*\}/);
                        if (match) { llmResult = JSON.parse(match[0]); console.log(`✅ Ответ от: ${provider.name}`); break; }
                    }
                } catch (e) { }
            }
            if (llmResult) break;
        }

        if (llmResult) {
            let bodyStr = String(llmResult.body || "");
            bodyStr = truncateBySentence(bodyStr, 60);
            return {
                headline: String(llmResult.headline || title.slice(0, 60)),
                body: bodyStr || `📍 ${desc}`,
                importance: Math.max(2, Math.min(10, Number(llmResult.importance) || 5)),
                hashtag: String(llmResult.hashtag || "#Москва")
            };
        }
        return { headline: title.slice(0, 60), body: `📍 ${desc}`, importance: 5, hashtag: "#Москва" };
    } catch (e) {
        return { headline: title.slice(0, 60), body: `📍 ${desc}`, importance: 5, hashtag: "#Москва" };
    }
}

async function formatHistoryPost(title: string, desc: string, wikiSummary: string, category: string): Promise<{ headline: string, body: string, importance: number, hashtag: string }> {
    try {
        const prompt = `Ты — редактор канала «ГОРОД В КАДРЕ» о жизни Москвы. Пиши как друг, который рассказывает о месте: коротко, живо, без канцелярита и без общих рассуждений. ЭТО ИСТОРИЧЕСКАЯ СПРАВКА, А НЕ СВЕЖАЯ НОВОСТЬ — начни с метки 📜 и укажи, что это история места.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.

ИНФОРМАЦИЯ О МЕСТЕ:
Название файла: ${title}
Описание: ${desc}
Из Википедии: ${wikiSummary || "нет данных"}
Категория: ${category}

ПРАВИЛА:
1. headline — до 7 слов. Можно один эмодзи в начале. Без канцелярита.
2. body — МАКСИМУМ 2 коротких абзаца, всего до 65 слов. Первый абзац начинай с 📜 и пиши в стиле «История места: ...». Второй абзац — короткий факт или совет.
3. НИКАКИХ фраз: «свидетельствует о», «важны для истории», «складывается из», «стоит отметить», «таким образом», «подобные материалы», «городская инфраструктура прошлого».
4. Один факт — одна мысль. Если фактов мало — просто опиши, что на фото, и добавь «стоит увидеть».
5. importance — от 1 до 10. Обычные места — 4-5. Известные — 6-7.
6. hashtag — один тег: #Парки, #Мосты, #Метро, #Архитектура, #Улицы, #Набережные, #Вокзалы, #Памятники, #Москва.

Верни ТОЛЬКО JSON:
{"headline":"...","body":"📜 ...","importance":5,"hashtag":"#Москва"}`;

        const aiProviders = [
            { name: "CheapDev (DeepSeek V4.1 Flash)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4.1-flash", type: "openai" },
            { name: "CheapDev (DeepSeek V4 Pro)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4-pro", type: "openai" },
            { name: "AnyModel (Nemotron)", url: `https://anymodel.org/v1/chat/completions`, key: ANYMODEL_API_KEY, model: "am/nemotron-3.5-lightning-30b-a3b", type: "openai" },
            { name: "Официальный Gemini", url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`, type: "google" }
        ];

        let llmResult: any = null;
        for (const provider of aiProviders) {
            if (!provider.key || provider.key === "") continue;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    let bodyPayload: any;
                    let headers: any = { "Content-Type": "application/json" };
                    if (provider.type === "google") {
                        bodyPayload = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1500 } };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        bodyPayload = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.3, max_tokens: 1500, stream: false };
                    }
                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });
                    if (r.ok) {
                        const j = await r.json();
                        let text = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        text = text.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = text.match(/\{[\s\S]*\}/);
                        if (match) { llmResult = JSON.parse(match[0]); console.log(`✅ Ответ от: ${provider.name}`); break; }
                    }
                } catch (e) { }
            }
            if (llmResult) break;
        }

        if (llmResult) {
            let bodyStr = String(llmResult.body || "");
            bodyStr = truncateBySentence(bodyStr, 70);
            if (!bodyStr.startsWith("📜")) bodyStr = "📜 " + bodyStr;
            return {
                headline: String(llmResult.headline || title.slice(0, 60)),
                body: bodyStr || `📜 ${desc}`,
                importance: Math.max(2, Math.min(10, Number(llmResult.importance) || 5)),
                hashtag: String(llmResult.hashtag || "#Москва")
            };
        }
        return { headline: title.slice(0, 60), body: `📜 ${desc}`, importance: 5, hashtag: "#Москва" };
    } catch (e) {
        return { headline: title.slice(0, 60), body: `📜 ${desc}`, importance: 5, hashtag: "#Москва" };
    }
}

async function uploadToMax(bytes: Uint8Array, type: "image" | "video"): Promise<string> {
    const upInit = await fetch(`${MAX_API}/uploads?type=${type}`, { method: "POST", headers: { "Authorization": MAX_BOT_TOKEN, "Accept": "application/json" } });
    const initData = await upInit.json();
    if (!initData.url) throw new Error("Upload URL error");
    const form = new FormData();
    form.append("data", new Blob([bytes], { type: type === "video" ? "video/mp4" : "image/jpeg" }), `file.${type === "video" ? "mp4" : "jpg"}`);
    const res = await fetch(initData.url, { method: "POST", body: form, signal: AbortSignal.timeout(120000) });
    const text = await res.text();
    let json: any = {};
    try { json = JSON.parse(text); } catch {}
    return initData.token || json?.token || json?.photos?.[0]?.token || json?.videos?.[0]?.token;
}

async function sendPostToMax(text: string, media: Array<{ token: string, type: "image" | "video" }>) {
    const body: any = { text, format: "html", notify: true, disable_link_preview: true, attachments: media.map(item => ({ type: item.type, payload: { token: item.token } })) };
    const hasVideo = media.some(item => item.type === "video");
    const retryDelays = [2000, 4000, 8000, 12000, 16000];
    if (hasVideo) await new Promise(resolve => setTimeout(resolve, 2000));

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
            const res = await fetch(MAX_API + "/messages?chat_id=" + encodeURIComponent(TARGET_CHAT_ID), { method: "POST", headers: { "Authorization": MAX_BOT_TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(body) });
            if (res.ok) return true;
            const errText = await res.text();
            let errorCode = "";
            try {
                const errorBody = JSON.parse(errText);
                errorCode = String(errorBody?.code ?? "");
                if (!errorCode && String(errorBody?.message ?? "").includes("errors.process.attachment.file.not.processed")) errorCode = "attachment.not.ready";
            } catch {}
            if (errorCode === "attachment.not.ready" && attempt < retryDelays.length) {
                const delay = retryDelays[attempt];
                console.warn(`⏳ MAX обрабатывает видео. Повтор ${attempt + 1}/${retryDelays.length} через ${delay / 1000} сек.`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            console.error(`🚨 ОШИБКА ОТПРАВКИ В MAX: ${errText.slice(0, 200)}`);
            return false;
        } catch (e: any) {
            console.error(`🚨 СЕТЕВАЯ ОШИБКА: ${e.message}`);
            return false;
        }
    }
    return false;
}

async function commitStateToGit() {
    try {
        const runGit = async (args: string[]) => { const p = new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }); return await p.output(); };
        await runGit(["add", ".cityframe-state.json"]);
        const diff = await runGit(["diff", "--cached", "--quiet"]);
        if (diff.success) return;
        await runGit(["config", "user.name", "github-actions[bot]"]);
        await runGit(["config", "user.email", "github-actions[bot]@users.noreply.github.com"]);
        await runGit(["commit", "-m", "Update state [skip ci]", "--no-verify"]);
        const pull = await runGit(["pull", "--rebase", "origin", "main"]);
        if (!pull.success) console.error("Git pull failed:", new TextDecoder().decode(pull.stderr));
        const push = await runGit(["push", "origin", "main"]);
        if (!push.success) console.error("Git push failed:", new TextDecoder().decode(push.stderr));
        else console.log("💾 Прогресс сохранен в GitHub");
    } catch (e) { console.error("Ошибка коммита:", e); }
}

async function run(): Promise<boolean> {
    console.log("=== ГОРОД В КАДРЕ v11.1: Запуск (No Empty History + Clean Truncate) ===");

    let lastPostTime = (await kv.get(["cityframe", "last_post_time"])).value || 0;
    let timeSinceLastPost = Date.now() - lastPostTime;
    let isCooldownActive = timeSinceLastPost < POST_COOLDOWN_MS;

    if (isCooldownActive) {
        const waitMs = POST_COOLDOWN_MS - timeSinceLastPost;
        if (waitMs < 120000) {
            console.log(`⏳ Кулдаун почти прошёл. Ждем ${Math.round(waitMs / 1000)} сек...`);
            await new Promise(r => setTimeout(r, waitMs));
            isCooldownActive = false;
        } else {
            const waitMin = Math.round(waitMs / 60000);
            console.log(`⏳ Замок активен. Ждем ${waitMin} мин.`);
        }
    }

    try { const stat = await kv.cleanup(); console.log(`Очистка state: оставлено ${stat.kept}`); } catch (e) { }

    const postCounter: number = (await kv.get(["cityframe", "post_counter"])).value || 0;
    const nextIsHistory = postCounter > 0 && postCounter % 3 === 0;

    let candidates: any[] = [];
    let isHistoryPost = false;

    if (nextIsHistory) {
        console.log("📸 Режим: ИСТОРИЧЕСКАЯ ВКЛАДКА (Викисклад)");
        candidates = await fetchWikimediaItems();
        isHistoryPost = true;
    } else {
        console.log("📰 Режим: НОВОСТЬ (Москва + ЧП, с медиа)");
        candidates = await fetchRssNews();
        isHistoryPost = false;
    }

    console.log(`Кандидатов: ${candidates.length}`);

    if (candidates.length === 0) {
        console.log("💤 Кандидатов нет. Ожидание.");
        return false;
    }

    candidates.sort((a, b) => b.postDate - a.postDate);

    let published = 0;
    const processedKeys = new Set<string>();

    for (const item of candidates.slice(0, 15)) {
        try {
            if (processedKeys.has(item.postKey)) continue;
            processedKeys.add(item.postKey);

            const hash = await getTextHash(item.title + (item.mediaUrl || ""));
            if ((await kv.get(["cityframe", "pub", hash])).value) continue;

            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["cityframe", "content", contentHash])).value) continue;

            if (item.mediaUrl) {
                const mediaHash = await getTextHash(item.mediaUrl);
                if ((await kv.get(["cityframe", "media", mediaHash])).value) continue;
            }

            console.log(`\nОбработка: ${item.title.slice(0, 60)}...`);

            const post = isHistoryPost
                ? await formatHistoryPost(item.title, item.desc, item.wikiSummary, item.category)
                : await formatNewsPost(item.title, item.desc);

            if (!post.headline || !post.body || post.body.length < 20) {
                console.log("❌ Слишком короткий пост.");
                continue;
            }

            // v11.1: ДЛЯ ИСТОРИИ — НЕ ДОПУСКАЕМ ТЕХНИЧЕСКИЙ ЗАГОЛОВОК
            if (isHistoryPost && (isTechnicalFilename(post.headline) || post.headline === item.title.slice(0, 60))) {
                console.log("❌ История с техническим/пустым заголовком — пропускаем.");
                continue;
            }

            if (post.importance < MIN_IMPORTANCE) {
                console.log(`❌ Важность ${post.importance} < ${MIN_IMPORTANCE}.`);
                continue;
            }

            if (isCooldownActive) {
                console.log("⏳ Кулдаун активен.");
                continue;
            }

            const mediaPacket = isHistoryPost ? [] : getMediaPacket(item, candidates);
            const uploaded: Array<{ token: string, type: "image" | "video" }> = [];

            if (isHistoryPost) {
                if (!item.mediaUrl) {
                    console.log("❌ История без фото — пропускаем.");
                    continue;
                }
                console.log(`  📥 Скачиваем изображение...`);
                let mediaBytes = await downloadBuffer(item.mediaUrl);
                if (!mediaBytes) {
                    console.log("❌ Фото не скачалось — пропускаем историю.");
                    continue;
                }
                mediaBytes = await resizeImageIfNeeded(mediaBytes);
                const token = await uploadToMax(mediaBytes, "image");
                if (!token) {
                    console.log("❌ Не удалось загрузить в MAX — пропускаем.");
                    continue;
                }
                uploaded.push({ token, type: "image" });
            } else if (mediaPacket.length > 0) {
                for (const media of mediaPacket) {
                    console.log(`  📥 Скачиваем ${media.mediaType}...`);
                    let mediaBytes = await downloadBuffer(media.mediaUrl, media.mediaType === "video");
                    if (!mediaBytes) continue;
                    if (media.mediaType === "image") mediaBytes = await resizeImageIfNeeded(mediaBytes);
                    try {
                        const token = await uploadToMax(mediaBytes, media.mediaType);
                        if (token) uploaded.push({ token, type: media.mediaType });
                    } catch (e) { }
                    if (uploaded.length >= MEDIA_PACKET_MAX) break;
                }
            } else {
                console.log("  ⚠️ Медиа-пакет пуст, пост уйдёт без медиа.");
            }

            let postHtml = `<b>${escapeHtml(post.headline)}</b>\n\n${post.body}\n\n`;
            postHtml += `⚡️ <b>ГОРОД В КАДРЕ</b> | ${post.hashtag}`;
            if (isHistoryPost && item.credit) {
                postHtml += `\n📷 ${escapeHtml(item.credit)}`;
            }

            const sent = await sendPostToMax(postHtml, uploaded);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.headline);
                published++;

                await kv.set(["cityframe", "last_post_time"], Date.now());
                await kv.set(["cityframe", "post_counter"], postCounter + 1);
                await kv.set(["cityframe", "pub", hash], true, { expireIn: HISTORY_TTL_MS });
                if (item.mediaUrl) {
                    const mediaHash = await getTextHash(item.mediaUrl);
                    await kv.set(["cityframe", "media", mediaHash], true, { expireIn: HISTORY_TTL_MS });
                }
                if (contentHash) await kv.set(["cityframe", "content", contentHash], true, { expireIn: HISTORY_TTL_MS });

                await commitStateToGit();
                return true;
            } else {
                console.log("❌ Не удалось отправить.");
            }
        } catch (e) { console.error("Ошибка:", e); }
    }

    console.log(`\nИтого: опубликовано ${published}`);
    return false;
}

const startTime = Date.now();
while (Date.now() - startTime < MAX_RUNTIME_MS) {
    let posted = false;
    try { posted = await run(); } catch (globalError) { console.error("🚨 ГЛОБАЛЬНАЯ ОШИБКА:", globalError); }
    if (posted) {
        console.log(`\n😴 Ждем 3 минуты...`);
        await new Promise(r => setTimeout(r, LOOP_SLEEP_MIN_MS));
    } else {
        const sleepMs = LOOP_SLEEP_MIN_MS + Math.random() * (LOOP_SLEEP_MAX_MS - LOOP_SLEEP_MIN_MS);
        console.log(`\n💤 Ожидание ${Math.round(sleepMs / 60000)} мин...`);
        await new Promise(r => setTimeout(r, sleepMs));
    }
}
await commitStateToGit();
console.log("=== Время истекло. ===");
Deno.exit(0);
