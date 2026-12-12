// ============================================================
// MAX NEWS AGENT — «ФАКТОР» (Internal Loop v220 - Direct Style)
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
const POST_COOLDOWN_MS = 7 * 60 * 1000; 

const MAX_POST_AGE_MS = 12 * 60 * 60 * 1000; 
const MEDIA_PACKET_MAX = 10; 
const MIN_IMPORTANCE = 2; 
const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;

const STATE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const STATE_MAX_ENTRIES = 300;
const STATE_KEEP_ENTRIES = 50; 

const RECENT_HISTORY_LIMIT = 20; 
const SIMILARITY_THRESHOLD = 0.25;

const MIN_IMAGE_BYTES = 10 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MIN_VIDEO_BYTES = 50 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; 

const DOWNLOAD_TIMEOUT_MS = 300000; 
const LLM_TIMEOUT_MS = 60000; 

const NOW = new Date();
const TODAY_STR = NOW.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
const CURRENT_YEAR = NOW.getFullYear();

// 🛡 Локальный список известных статусов (резервная проверка, НЕ полная синхронизация реестра).
// Официальные источники для последующего автоматического обновления:
// Минюст — иноагенты: https://minjust.gov.ru/ru/pages/reestr-inostryannykh-agentov/
// Минюст — экстремистские организации: https://minjust.gov.ru/ru/pages/perechen-organizacij-priznannyh-v-sootvetstvii-s-zakonodatelstvom-rossijskoj-federacii-ekstremistskimi/
// ФСБ — террористические организации: http://www.fsb.ru/fsb/npd/terror.htm
const I_AGENTS_REGEX = /(?:медуза|meduza|deutsche welle|радио\s*свобода|svoboda|можем объяснить|the bell|thebell|insider|инсайдер|новая газета|yurydud|\bsota\b)/i;
const I_AGENT_DISCLAIMER = "⚠️ Упомянутое лицо или организация включены Минюстом России в реестр иностранных агентов.";

// 🛡 РЕЕСТР ЗАПРЕЩЕННЫХ ОРГАНИЗАЦИЙ
const BANNED_ORGS_REGEX = /(?:исламское государство|игил|аль-каида|аль каида|джебхат ан-нусра|хайят тахрир аш-шам|правый сектор|батальон азов|уна-унсо|свобода россии|легион свобода россии|\bрдк\b|русский добровольческий корпус)/i;
const BANNED_ORG_DISCLAIMER = "⚠️ Упомянутая организация признана экстремистской или террористической; её деятельность запрещена на территории РФ.";

const FAKE_NEWS_DISCLAIMER = "⚠️ <b>ВНИМАНИЕ: Данная новость является непроверенным вбросом или фейком!</b>";

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const TG_LIVE_CHANNELS = [
    "government_rus", "news_kremlin", "kremlinpress",
    "mod_russia", "mchs_official", "mediamvd", "MID_Russia", "sledcom_press",
    "genprocru", "rosgvardofficial",
    "duma_gov_ru", "sovfedofficial", "centralbank_russia", "minfin", "minec_russia",
    "mintsifry", "minenergo_official", "minpromtorg_ru", "mcx_ru", "mintrudrf",
    "minstroyrf", "minzdrav_ru", "minobrnaukiofficial", "minsport_russia",
    "mincultrussia", "mintransrussia", "prirodovedenie_rus", "minvostok",
    "rostecnews", "rosatominfo", "rzdtg", "GazpromNews", "rosneftinfo",
    "rian_ru", "tass_agency", "rbc_news", "vesti_news", "rt_russian",
    "1tv_news", "ntvru", "izvestya", "rgru_news",
    "readovkanews", "shot_shot", "mash", "bezobrazie", "truexanews",
    "realnuy_kiev", "ukraina_ru", "voenkor_kotenok", "rybar", "dva_majors",
    "boris_rozhin", "wargonzo", "ukrainian_news"
];

const NEWS_FEEDS = [
    { name: "ТАСС", url: "https://tass.ru/rss/v2.xml" },
    { name: "РИА Новости", url: "https://ria.ru/export/rss2/archive/index.xml" },
    { name: "Интерфакс", url: "https://www.interfax.ru/rss.asp" },
    { name: "РБК", url: "https://rssexport.rbc.ru/rbcnews/news/30/full.rss" },
    { name: "Российская газета", url: "https://rg.ru/xml/index.xml" },
    { name: "АиФ", url: "https://aif.ru/rss/news.php" },
    { name: "Коммерсантъ", url: "https://www.kommersant.ru/RSS/main.xml" },
    { name: "Ведомости", url: "https://www.vedomosti.ru/rss/news" },
    { name: "Известия", url: "https://iz.ru/xml/rss/all.xml" },
    { name: "RT на русском", url: "https://russian.rt.com/rss" },
    { name: "Газета.Ru", url: "https://www.gazeta.ru/export/rss/lenta.xml" },
    { name: "Взгляд", url: "https://vz.ru/rss.xml" },
    { name: "Вести", url: "https://www.vesti.ru/vesti.rss" },
    { name: "НТВ", url: "https://www.ntv.ru/novosti/rss/" },
    { name: "Первый канал", url: "https://www.1tv.ru/rss/news" },
    { name: "Life.ru", url: "https://life.ru/s/rss/news" },
    { name: "КП", url: "https://www.kp.ru/rss/allsections.xml" },
    { name: "News.ru", url: "https://news.ru/rss/" },
    { name: "360tv", url: "https://360tv.ru/rss/" },
    { name: "РЕН ТВ", url: "https://ren.tv/rss" },
    { name: "БФМ", url: "https://www.bfm.ru/rss.xml" },
    { name: "URA.ру", url: "https://ura.news/rss" },
    { name: "Правда.ру", url: "https://www.pravda.ru/export.xml" },
    { name: "N+1", url: "https://nplus1.ru/rss" },
    { name: "TechInsider", url: "https://techinsider.ru/rss/" },
    { name: "Лайфхакер", url: "https://lifehacker.ru/feed/" },
    { name: "Мотор", url: "https://motor.ru/rss/news" },
    { name: "РБК Стиль", url: "https://style.rbc.ru/rss" }
];

const BORING_TOPICS = [
    /(?:прямо\s+сейчас|в\s+эфире|радио|трансляци|стрим|смотрите|включайте)/i,
    /(?:сесси[яи]|форум|круглый\s+стол|конференци[яи]|совещани[ея]|заседани[ея]|брифинг)/i,
    /(?:рэц|экспортер|клиентск|госуслуг|росреестр)/i, 
    /(?:гороскоп|погода|курс\s+валют|скидк|выходн)/i,
    /(?:запускаем|представляем)\s+(?:карту|сервис|бот|приложение|проект)/i,
    /(?:наш|этот)\s+(?:телеграм[- ]?канал|канал|проект)\s+(?:представля|запуска|открыва)/i,
    /мини[- ]?приложени/i,
    /подписывайтесь\s+(?:на|по)/i,
    /переходите\s+по\s+ссылк/i,
    /промокод/i,
    /спецпредложени/i,
    /реклама\s*[.:!]/i,
    /партнёрск(?:ий|ого)\s+материал/i,
    /(?:розыгрыш|разыгрыва|разыграем|приз[ыа]\b|выиграй|выиграть|конкурс|мерч|участвуй|призы\s+ждут|что\s+разыгрываем)/i,
    /^(?:новые|последние|свежие)\s+данные/i,
    /(?:по\s+ситуации|текущие\s+события|актуальные\s+события|по\s+последним\s+данным)/i,
    /(?:исторический\s+лот|на\s+аукционе\s+за\s+рекордную|аукционный\s+дом\s+опубликовал)/i,
    /(?:теперь\s+доступен\s+в\s+новом|расширяет\s+присутствие|платформа\s+становится\s+каналом|запускает\s+официальное\s+вещание)/i,
    /(?:продолжение\s+следует|читать\s+далее|часть\s+\d|подробности\s+на\s+сайте|источник\s+сообщает)/i,
    /^(?:друзья|ребята|дорогие\s+подписчики|всем\s+привет|увидела\s+интересное|увидел\s+интересное|нашел\s+интересное)/i,
    /(?:хачатурян|сестры\s+хачатурян)/i,
    /(?:дело\s+сестер|убийство\s+отца)/i,
    /(?:реквизиты|сбор\s+(?:средств|на)|номер\s+карты|перевод\s+на\s+карту|по\s+сбп|сбербанк|\bсбер\b|альфа-?банк|\bвтб\b|тинькофф)/i,
    /(?:\b\d{16}\b|\b\d{4}\s\d{4}\s\d{4}\s\d{4}\b|\(сбер|\(альфа|\(втб)/i,
    /(?:связь\s+и\s+отчеты|телеграм[- ]?канале|канале\s+в\s+макс|переходите\s+в|подписывайтесь\s+на\s+канал|t\.me)/i,
    /(?:сбор\s+на\s+пикапы|сбор\s+на\s+технику|автоколонна|тулели|помощь\s+подразделениям)/i,
    /(?:запустился\s+в|запуск\s+в|вышло\s+в\s+экосистему|новая\s+площадка|крупнейшее\s+деловое\s+медиа|адаптирован\s+под\s+формат|пуш-уведомления|эксклюзивные\s+разборы|читай\s+в\s+чатах)/i,
    /(?:запуск\s+(?:бота|канала|сервиса|приложения)|представляем\s+вашему\s+вниманию|пресс-релиз)/i,
    /(?:спортплатформа|в\s+один\s+клик|найти\s+команду|записаться\s+на\s+тренировку|протестировано\s+российскими\s+спортсменами)/i,
    /(?:информация\s+подтверждена\s+официальным\s+пресс-сообщением|подтверждает\s+оперативность)/i
];

class FileKV {
    private file = ".factor-state.json";
    private data: any = null;

    async load() {
        if (this.data) return this.data;
        try {
            this.data = JSON.parse(await Deno.readTextFile(this.file));
        } catch {
            this.data = { version: 1, entries: {} };
        }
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
        try {
            await Deno.writeTextFile(this.file, JSON.stringify(d, null, 2) + "\n");
        } catch (e) { console.error("Ошибка записи state:", e); }
    }

    async getAllTopics() {
        const d = await this.load();
        const now = Date.now();
        const res: any[] = [];
        for (const [k, v] of Object.entries<any>(d.entries)) {
            if (k.startsWith('["factor","topic",') && v?.value) {
                if (!v.expiresAt || v.expiresAt > now) res.push(v.value);
            }
        }
        return res;
    }

    async cleanup(): Promise<{ removedExpired: number; removedOld: number; removedOverflow: number; kept: number }> {
        try {
            const d = await this.load();
            const now = Date.now();
            const entries = d.entries as Record<string, any>;
            let removedExpired = 0, removedOld = 0;
            const survivors: Array<{ key: string; entry: any }> = [];

            for (const [k, v] of Object.entries<any>(entries)) {
                if (v?.expiresAt && v.expiresAt < now) { removedExpired++; continue; }
                const ts = v?.expiresAt ? v.expiresAt - HISTORY_TTL_MS : null;
                if (ts && (now - ts) > STATE_MAX_AGE_MS) { removedOld++; continue; }
                survivors.push({ key: k, entry: v });
            }

            let removedOverflow = 0;
            if (survivors.length > STATE_MAX_ENTRIES) {
                survivors.sort((a, b) => (b.entry?.expiresAt ?? 0) - (a.entry?.expiresAt ?? 0));
                removedOverflow = survivors.slice(STATE_KEEP_ENTRIES).length;
                const keep = survivors.slice(0, STATE_KEEP_ENTRIES);
                d.entries = {};
                for (const { key, entry } of keep) d.entries[key] = entry;
            } else {
                d.entries = {};
                for (const { key, entry } of survivors) d.entries[key] = entry;
            }

            await Deno.writeTextFile(this.file, JSON.stringify(d, null, 2) + "\n");
            return { removedExpired, removedOld, removedOverflow, kept: Object.keys(d.entries).length };
        } catch (e) {
            console.error("Cleanup error:", e);
            return { removedExpired: 0, removedOld: 0, removedOverflow: 0, kept: 0 };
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
    
    t = t.replace(/([а-яё])([А-ЯЁ])/g, "$1 $2");
    t = t.replace(/\s+([ВвКкСсУуОоАаИи])\s+(?=[А-ЯЁ])/g, (match, p1) => " " + p1.toLowerCase() + " ");
    
    t = t.replace(/([a-zA-Z])\s+_([a-zA-Z])/g, "$1 $2");
    t = t.replace(/([a-zA-Z])_([a-zA-Z])/g, "$1 $2");
    return t.trim();
}

function escapeHtml(val: any): string {
    return String(val ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getRoots(str: string): string[] {
    const stops = new Set(["россия", "москва", "сегодня", "вчера", "сообщили", "после", "видео", "новости", "словам", "данный", "момент", "стало", "известно", "заявил", "сообщил", "рассказал"]);
    return cleanText(str).toLowerCase().replace(/[^a-zа-я0-9]+/gi, " ").split(" ")
        .filter(w => w.length >= 5 && !stops.has(w))
        .map(w => w.slice(0, 6));
}

function getWordSet(text: string): Set<string> {
    const words = text.toLowerCase().replace(/[^a-zа-я0-9]/gi, " ").split(" ").filter(w => w.length >= 4);
    return new Set(words);
}

function isSimilar(text1: string, text2: string): boolean {
    const set1 = getWordSet(text1);
    const set2 = getWordSet(text2);
    if (set1.size === 0 || set2.size === 0) return false;
    
    let intersectionSize = 0;
    for (const w of set1) {
        if (set2.has(w)) intersectionSize++;
    }
    const similarity = intersectionSize / Math.min(set1.size, set2.size);
    return similarity > SIMILARITY_THRESHOLD;
}

async function isDuplicate(title: string, desc?: string): Promise<boolean> {
    const titleRoots = getRoots(title);
    const allRoots = [...new Set([...titleRoots, ...(desc ? getRoots(desc) : [])])];
    if (!allRoots.length) return false;
    const past = await kv.getAllTopics();
    for (const item of past) {
        const set = new Set(item.roots || []);
        let tm = 0;
        for (const r of titleRoots) if (set.has(r)) tm++;
        if (tm >= 2) return true;
        let fm = 0;
        for (const r of allRoots) if (set.has(r)) fm++;
        if (fm >= 3 && titleRoots.length > 0) return true; 
    }
    return false;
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

function isTrashUrl(url: string): boolean {
    const low = url.toLowerCase();
    if (low.includes("telegram-cdn.org") || low.includes("telesco.pe")) return false;

    if (
        low.includes("gerb") || low.includes("coat_of_arms") || low.includes("coat-of-arms") ||
        low.includes("vks") || low.includes("minoborony") || low.includes("emblem") ||
        (low.includes("b37mrtl.ru") && (
            low.includes("logo") || low.includes("default") || low.includes("static") || 
            low.includes("og") || low.includes("share") || low.includes("promo") || low.includes("banner")
        )) ||
        low.includes("default") || low.includes("og_image") || low.includes("og-image") || 
        low.includes("share_image") || low.includes("share-image") || low.includes("placeholder")
    ) {
        return true;
    }

    if (
        low.includes("yandex") || low.includes("yadro") || low.includes("google-analytics") || 
        low.includes("mc.yandex") || low.includes("counter") || low.includes("pixel") || 
        low.includes("banner") || low.includes("/card") || low.includes("textcard") || 
        low.includes("share") || low.includes("logo") || low.includes("avatar") || 
        low.includes("userpic") || low.includes("stub") || low.includes("1x1") || low.endsWith(".svg") ||
        low.includes("google.com") || low.includes("interfax.ru/ftproot") ||
        low.includes("data:image") || low.includes("base64,") ||
        /\b(?:rt\.com|tass\.ru|ria\.ru)\b/.test(low) ||
        low.includes("brand") || low.includes("icon") || low.includes("mockup")
    ) {
        return true;
    }
    return false;
}

async function downloadBuffer(url: string, isVideo = false): Promise<Uint8Array | null> {
    if (!url || isTrashUrl(url)) return null;

    let referer = "https://t.me/";
    try { referer = new URL(url).origin; } catch(e) {}

    const urlsToTry = isVideo 
        ? [url, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, `https://corsproxy.io/?${encodeURIComponent(url)}`]
        : [url, `https://wsrv.nl/?url=${encodeURIComponent(url)}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, `https://corsproxy.io/?${encodeURIComponent(url)}`];

    const timeout = isVideo ? 300000 : DOWNLOAD_TIMEOUT_MS; 

    for (let i = 0; i < urlsToTry.length; i++) {
        const candidateUrl = urlsToTry[i];
        const methodName = i === 0 ? "Прямой" : (isVideo ? `Прокси ${i}` : (i === 1 ? "WSrv.nl" : `Прокси ${i-1}`));
        
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), timeout);

            const response = await fetch(candidateUrl, {
                method: "GET",
                headers: {
                    "User-Agent": USER_AGENT,
                    "Referer": referer,
                    "Accept": isVideo ? "video/mp4,video/*;q=0.9,*/*;q=0.8" : "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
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

            console.log(`      ✅ Скачано (${methodName}): ${Math.round(buf.byteLength / 1024)} КБ`);
            return buf;
        } catch (e: any) {
            continue; 
        }
    }
    return null;
}

function validateHeadline(llmHead: string, fallbackHead: string): string {
    let h = (llmHead || "").trim();
    h = h.replace(/\.+$/, "").replace(/…$/, "");
    if (h.length < 10 || h.length > 100 || h.endsWith("-") || h.endsWith(",") || h.endsWith("о том") || h.endsWith("что")) {
        return "";
    }
    const words = h.split(/\s+/).filter(w => w.length > 2);
    if (words.length < 3 || words.length > 12) return "";
    const vaguePhrases = ["работа сделана", "дело тонкое", "к ответу", "на частоте", "всем известно", "без комментариев", "шокирующая", "свершилось", "новые данные", "по ситуации"];
    if (vaguePhrases.some(p => h.toLowerCase().includes(p))) return "";
    if (!/[a-zA-Zа-яА-Я0-9]/.test(h)) return "";
    return h.charAt(0).toUpperCase() + h.slice(1);
}

function sanitizeRawText(raw: string): string {
    let t = cleanText(raw);
    t = t.replace(/(?:Как выяснил|Как выяснила|Как узнал|Как узнала|Как рассказал|Как рассказали|По данным|Об этом сообщает|Об этом сообщило|Об этом пишет)\s*[«"']?(?:SHOT|Mash|База|Баз[ыуе]|Readovka|ТАСС|РИА Новости|Интерфакс|Минобороны России)[»"']?/gi, "");
    t = t.replace(/[«"']?(?:SHOT|Mash|База|Баз[ыуе]|Readovka)[»"']?/gi, "");
    t = t.replace(/#[a-zA-Zа-яА-Я0-9_]+/g, "");
    t = t.replace(/Новость дополняется/gi, "");
    t = t.replace(/Об этом сообщил[а-я]*/gi, "");
    t = t.replace(/Об этом заявил[а-я]*/gi, "");
    t = t.replace(/Смотреть на RuTube/gi, "");
    t = t.replace(/Смотреть в YouTube/gi, "");
    t = t.replace(/https?:\/\/[^\s]+/g, "");
    
    t = t.replace(/^(?:Новые|Последние|Свежие)\s+данные\s+(?:от\s+[А-Яа-яA-Za-z\s]+)?(?:по\s+ситуации)?[.:]?\s*/i, "");
    t = t.replace(/(?:Агентство\s+[А-Яа-яA-Za-z\s]+\s+опубликовало\s+информацию\s+со\s+ссылкой\s+на\s+собственные\s+источники)[.:]?\s*/gi, "");

    const markers = [
        "Подписаться", "Подпишись", "Подписывайтесь", "Мы в Максе", 'Мы в "Максе"', "Мы в «Максе»", 
        "Наш канал в Максе", "Читайте нас в Максе", "Читайте в Максе", "Канал Минобороны", 
        "Канал в МАКС", "Больше новостей", "Читайте также", "только для своих", 
        "Источник:", "Фото:", "Видео:", "Прислать новость", "Предложить новость", "Присылайте"
    ];
    
    for (const m of markers) {
        const idx = t.toLowerCase().indexOf(m.toLowerCase());
        if (idx > 10) { 
            let cutIdx = idx;
            const sub = t.slice(0, idx);
            const lastPunct = Math.max(sub.lastIndexOf('.'), sub.lastIndexOf('!'), sub.lastIndexOf('?'));
            if (lastPunct > 0) cutIdx = lastPunct + 1;
            t = t.slice(0, cutIdx);
            break; 
        }
    }

    t = t.replace(/📢\s*Прямой Эфир/gi, "");
    t = t.replace(/⚡\s*ФАКТОР/gi, "");
    t = t.replace(/[\s◆♦●○■▪▫▶➡⬛⬜«»"'.,;:!?/\-–—]+$/g, "");

    return t.trim();
}

async function applyBrandOverlay(bytes: Uint8Array): Promise<Uint8Array> {
    try {
        const img = await Image.decode(bytes);
        const logo = await Image.decode(await Deno.readFile("./logo.png"));
        
        const logoW = Math.floor(img.width * 0.35); 
        const logoH = Math.floor(logo.height * (logoW / logo.width));
        
        const x = img.width - logoW - 10;
        const y = 10;

        const bgWidth = logoW + 20;
        const bgHeight = logoH + 20;
        const bg = new Image(bgWidth, bgHeight);
        bg.fill(0x000000FF); 
        bg.opacity = 0.8;

        img.composite(bg, x - 10, y - 10);
        img.composite(logo.resize(logoW, logoH), x, y);

        return await img.encode();
    } catch {
        return bytes;
    }
}

function extractPostDate(postHtml: string): number | null {
    const m = postHtml.match(/<time[^>]+datetime=["']([^"']+)["']/i);
    if (!m) return null;
    const t = Date.parse(m[1]);
    return isNaN(t) ? null : t;
}

function simpleHash(str: string): string {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
}

async function extractMediaFromUrl(url: string): Promise<{ video: string[], image: string[] }> {
    const res = { video: [] as string[], image: [] as string[] };
    if (!url) return res;
    
    const proxies = [
        `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
        `https://corsproxy.io/?${encodeURIComponent(url)}`,
        url 
    ];

    for (const fetchUrl of proxies) {
        try {
            const r = await fetch(fetchUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15000) });
            if (!r.ok) continue;
            const html = await r.text();

            const vMatches = [
                ...html.matchAll(/<video[^>]+src=["']([^"']+)["']/gi),
                ...html.matchAll(/<source[^>]+src=["']([^"']+)["']/gi)
            ].map(m => m[1]);
            
            res.video = [...new Set(vMatches)].filter(u => !isTrashUrl(u));

            const iframeMatches = [...html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)].map(m => m[1]);
            for (const iframeSrc of iframeMatches) {
                try {
                    const iframeUrl = iframeSrc.startsWith("//") ? `https:${iframeSrc}` : iframeSrc;
                    const ir = await fetch(iframeUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
                    if (ir.ok) {
                        const iframeHtml = await ir.text();
                        const iframeVideos = [
                            ...iframeHtml.matchAll(/<video[^>]+src=["']([^"']+)["']/gi),
                            ...iframeHtml.matchAll(/<source[^>]+src=["']([^"']+)["']/gi)
                        ].map(m => m[1]);
                        res.video.push(...iframeVideos.filter(u => !isTrashUrl(u)));
                    }
                } catch (e) { }
            }

            const mainImgMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi);
            if (mainImgMatch) {
                const imgs = mainImgMatch.map(m => {
                    const match = m.match(/content=["']([^"']+)["']/i);
                    return match ? match[1] : "";
                }).filter(Boolean).filter(u => !isTrashUrl(u));
                res.image = [...new Set(imgs)];
            }

            if (res.video.length > 0 || res.image.length > 0) {
                break;
            }
        } catch (e) { }
    }
    return res;
}

async function fetchTelegramLiveFeed(): Promise<any[]> {
    const liveItems: any[] = [];
    const now = Date.now();
    for (const ch of TG_LIVE_CHANNELS) {
        try {
            const res = await fetch(`https://t.me/s/${ch}`, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
            if (!res.ok) continue;
            const html = await res.text();
            const posts = html.match(/<div class="tgme_widget_message_wrap[\s\S]*?(?=<div class="tgme_widget_message_wrap|$)/gi) ?? [];
            
            for (const post of posts.slice(-15).reverse()) {
                const postDate = extractPostDate(post);
                if (!postDate || (now - postDate) > MAX_POST_AGE_MS) continue;

                const textRaw = cleanText(post.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/i)?.[1]);
                if (!textRaw || textRaw.length < 50 || textRaw.length > 2000) continue;
                if (isGibberish(textRaw)) continue;
                if (BORING_TOPICS.some(r => r.test(textRaw))) continue;
                
                if (/(?:продолжение\s+следует|читать\s+далее|часть\s+\d)/i.test(textRaw)) continue;

                const sanitized = sanitizeRawText(textRaw);
                if (sanitized.length < 50) continue;
                
                const firstSentence = sanitized.split(/[.!?]\s/)[0] || sanitized;
                let truncatedTitle = firstSentence;
                
                if (truncatedTitle.trim().length < 15) {
                    truncatedTitle = sanitized;
                }

                const postIdMatch = post.match(/data-post=["']([^"']+)["']/i);
                const postKey = postIdMatch ? postIdMatch[1] : "tg_" + simpleHash(sanitized);

                const images = [
                    ...post.matchAll(/<a[^>]+class="tgme_widget_message_photo_wrap[^"]*"[^>]+style="[^"]*background-image:url\('([^']+)'\)/gi),
                    ...post.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)
                ].map(m => m[1]).filter(u => !isTrashUrl(u) && !u.includes("avatar") && !u.includes("userpic"));

                // Видео из Telegram-каналов не скачиваем: права на чужие ролики и отсутствие чужих логотипов не подтверждены.
                let videos: string[] = [];


                if (videos.length > 0) {
                    console.log(`  🎬 Найдено видео в посте: ${videos.length} шт.`);
                }

                const mediaUrls: any[] = [];
                const uniqueImages = [...new Set(images)];

                videos.forEach(url => mediaUrls.push({ mediaUrl: url, mediaType: "video" }));
                uniqueImages.forEach(url => mediaUrls.push({ mediaUrl: url, mediaType: "image" }));

                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        liveItems.push({ title: truncatedTitle, desc: sanitized, mediaUrl: media.mediaUrl, mediaType: media.mediaType, sourceName: ch, sourceType: "tg", postKey, postDate: postDate || 0 });
                    });
                } else {
                    liveItems.push({ title: truncatedTitle, desc: sanitized, mediaUrl: null, mediaType: "none", sourceName: ch, sourceType: "tg", postKey, postDate: postDate || 0 });
                }
            }
        } catch (e) { }
    }
    return liveItems;
}

async function fetchRssFeeds(): Promise<any[]> {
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

                const title = sanitizeRawText(raw.match(/<title[\s\S]*?>([\s\S]*?)<\/title>/i)?.[1] ?? "");
                const descHtml = raw.match(/<description[\s\S]*?>([\s\S]*?)<\/description>/i)?.[1] ?? "";
                const desc = sanitizeRawText(descHtml);
                const link = cleanText(raw.match(/<link>([\s\S]*?)<\/link>/i)?.[1]);
                
                if (isGibberish(title) || isGibberish(desc)) continue;
                if (BORING_TOPICS.some(r => r.test(`${title} ${desc}`))) continue;
                if (!title || desc.endsWith("...") || desc.endsWith("…") || desc.length < 150) continue;
                if (desc.length < 80) continue;
                
                const truncatedTitle = title;
                const postKey = `${feed.name.toLowerCase()}_${simpleHash(title + (link || ""))}`;
                
                const enclosureImg = raw.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image/i)?.[1];
                const mediaContent = raw.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1];
                const mediaThumbnail = raw.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1];
                
                let uniqueImages = [...new Set([enclosureImg, mediaContent, mediaThumbnail].filter(Boolean).filter(u => !isTrashUrl(u)))];
                let uniqueVideos: string[] = [];

                if (link && uniqueImages.length === 0) {
                    const deepMedia = await extractMediaFromUrl(link);
                    // Видео с сайтов СМИ не переиспользуем; для видеоряда используем лицензированный Pexels API.
                    if (deepMedia.image.length > 0) uniqueImages = deepMedia.image;
                }

                const mediaUrls: any[] = [];
                uniqueVideos.forEach(v => mediaUrls.push({ mediaUrl: v, mediaType: "video" }));
                uniqueImages.forEach(i => mediaUrls.push({ mediaUrl: i, mediaType: "image" }));

                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        items.push({ title: truncatedTitle, desc, mediaUrl: media.mediaUrl, mediaType: media.mediaType, sourceName: feed.name, sourceType: "rss", postKey, postDate: pubDate });
                    });
                } else {
                    items.push({ title: truncatedTitle, desc, mediaUrl: null, mediaType: "none", sourceName: feed.name, sourceType: "rss", postKey, postDate: pubDate });
                }
            }
        } catch (e) { }
    }));
    return items;
}

async function formatNewsPost(title: string, desc: string, lastTag: string): Promise<{ headline: string, body: string, insight: string, importance: number, is_ad: boolean, hashtag: string, disclaimer: string, is_fake: boolean }> {
    try {
        let cleanDesc = sanitizeRawText(desc);
        const fallbackHeadline = sanitizeRawText(title).replace(/\s+[-—]\s+.*$/, ""); 
        
        if (cleanDesc.toLowerCase().startsWith(fallbackHeadline.toLowerCase())) {
            cleanDesc = cleanDesc.slice(fallbackHeadline.length).trim();
            cleanDesc = cleanDesc.replace(/^[-—:.\s]+/, ''); 
        }

        if (cleanDesc.length < 20) {
            cleanDesc = sanitizeRawText(title);
        }

        if (cleanDesc.length < 10) {
            return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
        }

        const prompt = `Ты — главный редактор новостного Telegram-канала «ФАКТОР». Создавай живую новостную ленту: быстрое чтение, высокая плотность фактов, ясная подача и аккуратная редактура. Публикации бывают короткими, средними и расширенными в зависимости от события. Не превращай каждую новость в одинаковую статью.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}. ТЕКУЩИЙ ГОД: ${CURRENT_YEAR}.

ИСХОДНЫЙ ТЕКСТ:
${cleanDesc}

ПРАВИЛА РЕДАКТИРОВАНИЯ:

1. is_absurd — true, если исходник является бессмысленным набором символов, сбором денег/реквизитами, рекламой или самопродвижением приложения, сервиса, СМИ, блогера, Telegram/MAX/YouTube-канала либо другого сообщества; описывает взрыв/обстрел/теракт/гибель людей без указания города и страны; либо сообщает об эвакуации без указания места и причины. В частности, ВСЕГДА отклоняй публикации о запуске, появлении, доступности или приглашении подписаться на чужой канал/сообщество на любой платформе, а также сообщения с призывами читать, смотреть, вступать или переходить на чужой ресурс. Это реклама, даже если написана нейтральным новостным тоном. Не отклоняй обычные независимые новости о деятельности СМИ или платформ, если они не продвигают конкретный чужой канал/ресурс. Во всех остальных случаях false. Не отклоняй новость только из-за краткости или низкой значимости.

2. is_fake — true только при конкретных признаках недостоверности или опровержения. Не объявляй новость фейком лишь потому, что исходный текст не содержит подтверждения. Не изображай проверку, которую фактически не проводил.

3. headline — точный заголовок до 9 слов, допускается один уместный эмодзи из набора ⚡️ 📍 📊 💰 🌍 ⚠️ 🚨. Без многоточий, кликбейта и эмоциональных преувеличений. Не дублируй им дословно body.

4. body — короткая новостная публикация, а не мини-статья. САМОСТОЯТЕЛЬНО ВЫБИРАЙ ФОРМАТ ПО СОДЕРЖАНИЮ:
   • КОРОТКИЙ — простое событие: ориентир 80–160 знаков, максимум 2 смысловых пункта.
   • СРЕДНИЙ — нужны обстоятельства или важная конкретика: ориентир 160–300 знаков, максимум 3 пункта.
   • БОЛЬШОЙ — действительно крупное или сложное событие: ориентир 300–500 знаков, максимум 4 пункта.
   Указанные объёмы — верхние ориентиры, а не цель. Не растягивай текст до диапазона, если факт можно изложить короче. Не добавляй фон, общие рассуждения и пояснения, которые читатель может пропустить без потери сути. Если исходник содержит мало фактов, публикуй коротко; не выдумывай недостающие детали.

5. Каждый пункт начинай с одного уместного маркера: 📍, 📊, 💰, ⚡️, 🛡, 💊 или 🌍. Не создавай пункты ради соблюдения количества: короткой новости достаточно одного-двух, средней — максимум трёх, большой — максимум четырёх. Один пункт — один новый факт. Не повторяй информацию другими словами.

6. СТРУКТУРА: первая строка сразу сообщает, что произошло; затем — ключевая конкретика (кто, где, когда, сколько, какое решение или что изменилось); при необходимости — подтверждённые последствия и контекст. Не добавляй вступление, историю вопроса или вывод ради заполнения места. Не повторяй заголовок дословно.

6а. ОБЯЗАТЕЛЬНАЯ СОДЕРЖАТЕЛЬНОСТЬ — перед публикацией проверь, что читатель узнает конкретное событие, а не только факт чьего-то заявления:
   • Если написано «выступил с инициативой», обязательно назови, В ЧЁМ именно инициатива и что предлагается сделать. Если этого нет в исходнике — не додумывай и не публикуй.
   • Если сообщается о решении, назови, какое именно решение принято, кем и кого/чего оно касается. Формулировки «поблагодарил за решение» без сути решения недостаточно.
   • Для действий указывай доступные исходнику обстоятельства: где, когда, в отношении кого или чего, что меняется. Не оставляй фразы-заглушки вроде «заявил о важности», «выступил с инициативой», «сделал заявление», если содержание заявления не раскрыто.
   • Заголовок и body не должны сообщать один и тот же единственный факт разными словами. Body обязан добавлять новую конкретную информацию.
   • Если после проверки в исходнике нет конкретного содержания, верни пустые headline и body, importance: 0. Не создавай публикацию ради количества. Это не повод выдумывать детали.
   • Короткая новость допустима, но она должна отвечать на вопрос «что именно произошло?».


7. ФАКТЫ И ИСТОЧНИКИ:
   • Используй сведения из исходного текста и факты, которые действительно удалось проверить доступным инструментом.
   • Не выдумывай цифры, цитаты, должности, причины, мотивы, сроки, последствия и детали.
   • Не приписывай информацию каналу «ФАКТОР»: запрещены формулировки «ФАКТОР выяснил», «по нашей информации» и любые намёки на собственное расследование.
   • Не подменяй происхождение сведений. Не начинай каждый пост с «По данным ТАСС/SHOT/Mash/Baza» и не перечисляй источник механически, если это не добавляет ценности. Но для обвинений, спорных утверждений, непроверенных сведений и прямых цитат обязательно сохраняй ясную атрибуцию («по версии следствия», «заявил представитель…», «по сообщению ведомства»). Никогда не заменяй её на «по нашей информации» и не создавай впечатление собственного расследования.
   • Предварительные и противоречивые сведения обозначай нейтрально: «по предварительным данным», «сообщается», «официального подтверждения пока нет».

8. ЯЗЫК И ТОН: только русский. Нейтрально, конкретно, без канцелярита, пафоса и эмоциональной накрутки. Не используй «шокирующая новость», «все в ужасе», «сенсация», «это конец», «власти скрывают» без прямого фактического основания. Избегай пустых вводных фраз «как известно», «стоит отметить», «напомним». Эмодзи — маркеры пунктов и максимум один уместный знак в заголовке.

9. insight — заполняй ТОЛЬКО если из новости следует конкретное и полезное практическое последствие для читателя. В таком случае — одно короткое предложение без повторения body. Если прямого практического последствия нет, верни пустую строку. Не добавляй общие рассуждения о значении события для отрасли, не строй предположений и прогнозов. Запрещены шаблонные выводы вроде «это сигнал рынку», «это показывает важность» и заголовок «Что это значит для вас».

10. importance — целое от 1 до 10 по реальной значимости: 9–10 — чрезвычайные события с крупными последствиями; 7–8 — важные политические, геополитические и экономические решения; 5–6 — заметные новости технологий, науки, бизнеса и общества; 3–4 — локальные или узкоспециальные события; 1–2 — малозначимые сообщения. Не завышай оценку ради внимания.

11. is_ad — true для любой рекламы, нативной рекламы, спонсорского материала, саморекламы или продвижения ЧУЖОГО канала, СМИ, блогера, сообщества, приложения, сервиса или сайта на ЛЮБОЙ платформе. Сюда относятся новости о создании/запуске чужого канала, его появлении в MAX/Telegram/YouTube и приглашения подписаться, читать, смотреть или перейти. Если публикация по сути привлекает аудиторию на чужой ресурс — это реклама, верни true, даже если нет явного рекламного призыва.
12. hashtag — один подходящий тег: #Политика, #Экономика, #Мир, #Происшествия, #Технологии, #Наука, #Общество или #Россия.
13. disclaimer — оставь пустым, если в исходнике нет прямого указания на специальный правовой статус. Не определяй статус по политическим взглядам, гражданству, месту работы, критике властей или собственным догадкам. Не называй человека иноагентом только потому, что он упоминает организацию-иноагента. Не называй СМИ, журналиста иноагентом автоматически из-за цитирования/упоминания. Юридическую маркировку добавляет отдельная детерминированная проверка по именованному списку в коде; не выдумывай её сам.

Верни ТОЛЬКО корректный JSON без Markdown и пояснений:
{"is_absurd":false,"is_fake":false,"headline":"...","body":"📍 ...\\n\\n📊 ...","insight":"...","importance":6,"is_ad":false,"hashtag":"#Технологии","disclaimer":""}`;

        console.log(`🔑 Проверка ключей: Gemini=${GEMINI_API_KEY ? "Есть" : "Нет"}, AnyModel=${ANYMODEL_API_KEY ? "Есть" : "Нет"}, CheapDev=${CHEAPDEV_API_KEY ? "Есть" : "Нет"}`);

        const aiProviders = [
            { 
                name: "CheapDev (DeepSeek V4.1 Flash)", 
                url: CHEAPDEV_API_URL, 
                key: CHEAPDEV_API_KEY, 
                model: "deepseek-v4.1-flash", 
                type: "openai" 
            },
            { 
                name: "CheapDev (DeepSeek V4 Pro)", 
                url: CHEAPDEV_API_URL, 
                key: CHEAPDEV_API_KEY, 
                model: "deepseek-v4-pro", 
                type: "openai" 
            },
            { 
                name: "Официальный Gemini", 
                url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`, 
                type: "google",
                tools: [{ googleSearch: {} }]
            },
            { 
                name: "AnyModel (Nemotron)", 
                url: `https://anymodel.org/v1/chat/completions`, 
                key: ANYMODEL_API_KEY, 
                model: "am/nemotron-3.5-lightning-30b-a3b", 
                type: "openai" 
            }
        ];

        let llmResult: any = null;

        for (const provider of aiProviders) {
            if (!provider.url || (provider.type === "google" && !GEMINI_API_KEY) || (provider.type === "openai" && (!provider.key || provider.key === ""))) {
                if (provider.type === "openai" && (!provider.key || provider.key === "")) {
                     console.log(`⚠️ Пропуск провайдера ${provider.name}: Ключ не задан в переменных окружения.`);
                }
                continue;
            }

            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    let bodyPayload: any;
                    let headers: any = { "Content-Type": "application/json" };

                    if (provider.type === "google") {
                        bodyPayload = { 
                            contents: [{ parts: [{ text: prompt }] }], 
                            generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4000 },
                            tools: provider.tools 
                        };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        headers["Idempotency-Key"] = crypto.randomUUID();
                        
                        bodyPayload = { 
                            model: provider.model, 
                            messages: [{ role: "user", content: prompt }], 
                            temperature: 0.1, 
                            max_tokens: 4000,
                            stream: false
                        };
                    }

                    const r = await fetch(provider.url, { method: "POST", headers: headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });

                    if (r.ok) {
                        const j = await r.json();
                        let text = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        text = text.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = text.match(/\{[\s\S]*\}/);
                        if (match) {
                            const parsed = JSON.parse(match[0]);
                            if (parsed.is_absurd) {
                                console.log(`❌ ИИ отклонил новость (старье/бред/реклама/пустое ЧП).`);
                                return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
                            }
                            llmResult = parsed;
                            console.log(`✅ Успешный ответ от: ${provider.name} (Попытка ${attempt})`);
                            break; 
                        } else {
                            console.log(`⚠️ Не удалось распарсить JSON от ${provider.name}. Ответ: ${text.slice(0, 100)}...`);
                        }
                    } else {
                        const errText = await r.text();
                        console.log(`⚠️ Ошибка API ${provider.name} (Попытка ${attempt}): ${r.status}. Текст: ${errText.slice(0, 150)}`);
                        if (r.status === 429 || r.status === 503) {
                            await new Promise(res => setTimeout(res, 3000)); 
                            continue;
                        }
                    }
                } catch (e: any) { 
                    console.log(`⚠️ Ошибка запроса к ${provider.name} (Попытка ${attempt}):`, e.message); 
                }
            }
            if (llmResult) break;
        }

        if (llmResult) {
            let headlineStr = String(llmResult.headline || "").trim();
            let bodyStr = llmResult.body;
            let isFake = !!llmResult.is_fake;
            
            if (Array.isArray(bodyStr)) {
                bodyStr = bodyStr.map((b: any) => String(b).replace(/^[-*▪️■⬛\s]+/, "").trim()).join("\n\n");
            } else {
                bodyStr = String(bodyStr || "").replace(/^[-*▪️■⬛\s]+/gm, "").trim();
                if (!bodyStr.includes("\n\n") && bodyStr.includes("\n")) {
                    bodyStr = bodyStr.replace(/\n/g, "\n\n");
                }
            }

            bodyStr = bodyStr.replace(/(?:📍\s*)?Место не уточняется[.,]?\s*(—|и|но)?/gi, "").trim();
            if (bodyStr.startsWith('—') || bodyStr.startsWith('-')) {
                bodyStr = bodyStr.slice(1).trim();
            }
            bodyStr = bodyStr.replace(/\n\n+/g, "\n\n").trim();

            // Не подменяем атрибуцию источника на «по нашей информации».
                        const insightStr = String(llmResult.insight || "")
                .replace(/<[^>]*>/g, "")
                .replace(/💡\s*Что это значит для вас:?\s*/gi, "")
                .replace(/Что это значит для вас:?\s*/gi, "")
                .trim();
                
            let disclaimerStr = String(llmResult.disclaimer || "").trim();
            
            let hashtagStr = String(llmResult.hashtag || "").trim();
            if (!hashtagStr || hashtagStr === "#Новости") {
                hashtagStr = "#Актуально";
            }

            const metaPhrases = ["новость не подтверждена", "публикация невозможна", "отсутствуют детали", "нет фактов", "без первоисточника", "детали неизвестны", "подробности не раскрываются", "не установлен", "уточняются", "информация подтверждена официальным пресс-сообщением", "подтверждает оперативность"];
            if (metaPhrases.some(p => bodyStr.toLowerCase().includes(p))) {
                console.log(`❌ Бот сгенерировал мета-комментарий (пустышку). Пропускаем.`);
                return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
            }

            // Короткие публикации могут содержать один пункт, а insight — быть пустым.
            // Проверка фактического наличия текста выполняется ниже при обработке публикации.

            const validatedHeadline = validateHeadline(headlineStr, fallbackHeadline);
            if (!validatedHeadline) {
                console.log(`❌ Пропуск: заголовок не прошел валидацию (слишком длинный или обрывок).`);
                return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
            }

            if (bodyStr) {
                const isEnglish = (bodyStr.match(/[a-zA-Z]/g) || []).length > (bodyStr.match(/[а-яА-Я]/g) || []).length;
                if (!isEnglish) {
                    return {
                        headline: validatedHeadline,
                        body: bodyStr,
                        insight: insightStr,
                        disclaimer: disclaimerStr,
                        importance: Number(llmResult.importance) || 5,
                        is_ad: !!llmResult.is_ad,
                        hashtag: hashtagStr,
                        is_fake: isFake
                    };
                }
            }
        }

        return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
    } catch (e) {
        console.error("Ошибка в formatNewsPost:", e);
        return { headline: "", body: "", insight: "", disclaimer: "", importance: 0, is_ad: false, hashtag: "", is_fake: false };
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

    // MAX может вернуть token до завершения серверной обработки видео.
    // Небольшая начальная пауза снижает вероятность attachment.not.ready.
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
                if (!errorCode && String(errorBody?.message ?? "").includes("errors.process.attachment.file.not.processed")) {
                    errorCode = "attachment.not.ready";
                }
            } catch {}

            if (errorCode === "attachment.not.ready" && attempt < retryDelays.length) {
                const delay = retryDelays[attempt];
                console.warn(`⏳ MAX ещё обрабатывает видео (attachment.not.ready). Повтор ${attempt + 1}/${retryDelays.length} через ${delay / 1000} сек.`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }

            console.error(`🚨 ОШИБКА ОТПРАВКИ В MAX (Код ${res.status}): ${errText.slice(0, 200)}`);
            return false;
        } catch (e: any) {
            console.error(`🚨 СЕТЕВАЯ ОШИБКА ПРИ ОТПРАВКЕ В MAX: ${e.message}`);
            return false;
        }
    }

    return false;
}

// Лицензированный видеоряд: Pexels API. Запрос не использует LLM и не расходует токены модели.
function buildStockVideoQuery(text: string): string {
    const rules: Array<[RegExp, string]> = [
        [/пожар|возгоран|дым|взрыв|авари|спасател/, "firefighters emergency response"],
        [/завод|фабрик|производств|промышлен|станок/, "industrial factory manufacturing"],
        [/робот|искусственн.*интеллект|ии\b|нейросет|компьютер|чип|микросхем/, "technology robotics computer chip"],
        [/самолет|авиац|аэропорт|вертолет/, "airplane airport aviation"],
        [/поезд|железн.*дорог|метро|транспорт|автомобил|дорог/, "public transport city traffic"],
        [/строитель|здан|недвижим|инфраструктур/, "construction city infrastructure"],
        [/экономик|бизнес|компан|рынок|банк|финанс|торговл/, "business finance stock market"],
        [/врач|больниц|медицин|здоров|лекарств/, "hospital medical healthcare"],
        [/спорт|футбол|баскетбол|теннис|соревнован/, "sports stadium competition"],
        [/космос|спутник|ракета|астроном/, "space satellite rocket"],
        [/наводнен|шторм|ураган|погод|снегопад/, "storm flood extreme weather"],
        [/лес|эколог|природ|животн|океан|море/, "nature wildlife ocean"],
        [/выбор|парламент|правительств|министр|дипломат|саммит|президент/, "government parliament diplomacy"],
        [/полици|суд|следств|задержан|преступлен/, "police courthouse investigation"]
    ];
    for (const [pattern, query] of rules) if (pattern.test(text)) return query;
    return "";
}

async function fetchPexelsVideo(item: any, title: string): Promise<any | null> {
    const apiKey = Deno.env.get("PEXELS_API_KEY");
    if (!apiKey) return null;
    const query = buildStockVideoQuery(title);
    if (!query) return null;
    try {
        const url = `https://api.pexels.com/v1/videos/search?query=${encodeURIComponent(query)}&per_page=8&orientation=landscape`;
        const response = await fetch(url, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(12000) });
        if (!response.ok) {
            console.log(`  ⚠️ Pexels API: HTTP ${response.status}`);
            return null;
        }
        const data = await response.json();
        const videos = Array.isArray(data.videos) ? data.videos : [];
        const candidates = videos.flatMap((video: any) => (video.video_files || [])
            .filter((file: any) => file.link && file.file_type?.includes("mp4") && file.width >= 1280 && file.width <= 1920)
            .map((file: any) => ({ file, page: video.url, photographer: video.user?.name || "" })));
        candidates.sort((a: any, b: any) => (b.file.width || 0) - (a.file.width || 0));
        const chosen = candidates[0];
        if (!chosen) return null;
        console.log("  🎞️ Найден лицензионный тематический видеоряд Pexels.");
        return { mediaUrl: chosen.file.link, mediaType: "video", sourceName: "Pexels", sourceType: "stock", sourcePage: chosen.page, photographer: chosen.photographer, postKey: item.postKey, postDate: item.postDate };
    } catch (error: any) {
        console.log(`  ⚠️ Поиск видео Pexels недоступен: ${error.message}`);
        return null;
    }
}

function getMediaPacket(item: any, candidates: any[]): any[] {
    const packet: any[] = [];
    const seen = new Set<string>();
    if (!item.postKey) return [];
    const samePost = candidates.filter(c => c.postKey === item.postKey);
    
    const vids = samePost.filter(c => c.mediaType === "video");
    const imgs = samePost.filter(c => c.mediaType === "image");
    const ordered = [...vids, ...imgs];

    for (const c of ordered) {
        if (!c.mediaUrl || isTrashUrl(c.mediaUrl)) continue;
        if (seen.has(c.mediaUrl)) continue;
        seen.add(c.mediaUrl);
        packet.push(c);
        if (packet.length >= MEDIA_PACKET_MAX) break;
    }
    return packet;
}

async function commitStateToGit() {
    try {
        const runGit = async (args: string[]) => { const p = new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }); return await p.output(); };
        await runGit(["add", ".factor-state.json"]);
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
    console.log("=== ФАКТОР v220: Запуск (Direct Style) ===");
    
    const lastPostTime = (await kv.get(["factor", "last_post_time"])).value || 0;
    const timeSinceLastPost = Date.now() - lastPostTime;
    const isCooldownActive = timeSinceLastPost < POST_COOLDOWN_MS;

    if (isCooldownActive) {
        const waitMin = Math.round((POST_COOLDOWN_MS - timeSinceLastPost) / 60000);
        console.log(`⏳ Замок активен. Ждем ${waitMin} мин. Но ищем экстренные новости...`);
    }

    try {
        const stat = await kv.cleanup();
        console.log(`Очистка state: оставлено ${stat.kept}`);
    } catch (e) { }

    const tgCandidates = await fetchTelegramLiveFeed();
    const rssCandidates = await fetchRssFeeds();
    console.log(`Кандидатов: TG ${tgCandidates.length}, RSS ${rssCandidates.length}`);

    tgCandidates.sort((a, b) => b.postDate - a.postDate);
    rssCandidates.sort((a, b) => b.postDate - a.postDate);
    
    const mixedCandidates: any[] = [];
    const maxLen = Math.max(tgCandidates.length, rssCandidates.length);
    for (let i = 0; i < maxLen; i++) {
        if (i < tgCandidates.length) mixedCandidates.push(tgCandidates[i]);
        if (i < rssCandidates.length) mixedCandidates.push(rssCandidates[i]);
    }

    const seenPostKeys = new Set<string>();
    const uniqueCandidates: any[] = [];
    for (const c of mixedCandidates) {
        const key = c.postKey || c.title;
        if (seenPostKeys.has(key)) continue;
        seenPostKeys.add(key);
        uniqueCandidates.push(c);
    }

    uniqueCandidates.sort((a, b) => {
        const aMediaScore = a.mediaType === "video" ? 2 : (a.mediaType === "image" ? 1 : 0);
        const bMediaScore = b.mediaType === "video" ? 2 : (b.mediaType === "image" ? 1 : 0);
        const aScore = aMediaScore + (a.sourceType === "tg" ? 1 : 0); 
        const bScore = bMediaScore + (b.sourceType === "tg" ? 1 : 0);
        
        if (aScore !== bScore) return bScore - aScore;
        return b.postDate - a.postDate;
    });

    const topCandidates = uniqueCandidates.slice(0, 25);
    let skippedDup = 0, skippedImportance = 0, skippedNoMedia = 0, published = 0;
    const recentDescs: string[] = (await kv.get(["factor", "recent_descs"])).value || [];
    const recentTitles: string[] = (await kv.get(["factor", "recent_titles"])).value || [];
    const lastPublishedTag: string = (await kv.get(["factor", "last_tag"])).value || "";

    const processedInThisCycle = new Set<string>();

    for (const item of topCandidates) {
        try {
            if (processedInThisCycle.has(item.postKey)) { skippedDup++; continue; }
            processedInThisCycle.add(item.postKey);

            if (isGibberish(item.title) || isGibberish(item.desc)) { skippedDup++; continue; }
            const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(item.title)))).map(b => b.toString(16).padStart(2, "0")).join("");
            if ((await kv.get(["factor", "pub", hash])).value) { skippedDup++; continue; }
            if (await isDuplicate(item.title, item.desc)) { skippedDup++; continue; }
            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["factor", "content", contentHash])).value) { skippedDup++; continue; }

            let isSimilarFound = false;
            for (const pastDesc of recentDescs) { if (isSimilar(item.desc, pastDesc)) { isSimilarFound = true; break; } }
            if (isSimilarFound) { skippedDup++; continue; }

            const isBreaking = /(?:бунт|восстание|переворот|концлагерь|массов.*беспорядк|бомбят|бомбежка|прилет|пво|сбили.*над москвой|атака.*на москву|теракт|подстанц|удар|обстрел|поражен|погиб|разрушен|всу|вс\s+рф|минобороны|фронт|сожгли|пожар|чп|убийство|убит|суд|уголовное|путин|кремль|взорвался|взорвалась|погибли|выросло)/i.test(item.desc);
            
            if (!isBreaking && isCooldownActive) {
                console.log(`❌ Пропуск (кулдаун): ${item.title.slice(0, 50)}...`);
                skippedImportance++;
                continue;
            }

            console.log("\nОбработка: " + item.title);

            let mediaPacket = getMediaPacket(item, mixedCandidates);
            const post = await formatNewsPost(item.title, item.desc, lastPublishedTag);

            if (!post.headline || !post.body || post.body.length < 30) { 
                console.log(`❌ Пропуск: пустой или слишком короткий пост.`);
                skippedNoMedia++; 
                continue; 
            }
            if (post.is_ad) { skippedImportance++; continue; }

            let finalImportance = post.importance;
            if (isBreaking) {
                finalImportance = 10;
                console.log("🔥 ЭПИЧЕСКАЯ НОВОСТЬ (Важность 10). Игнорируем задержки!");
            }

            if (mediaPacket.length === 0 && finalImportance < 6) {
                console.log(`❌ Пропуск: нет медиа, важность ${finalImportance} < 6.`);
                skippedNoMedia++;
                continue;
            }

            if (finalImportance < MIN_IMPORTANCE) { 
                console.log(`❌ Пропуск: важность ${finalImportance} < ${MIN_IMPORTANCE}.`);
                skippedImportance++; 
                continue; 
            }

            // Pexels вызывается только после редакторской, рекламной и пороговой фильтрации.
            if (!mediaPacket.some((media: any) => media.mediaType === "video")) {
                const stockVideo = await fetchPexelsVideo(item, post.headline || item.title);
                if (stockVideo) mediaPacket = [stockVideo, ...mediaPacket].slice(0, MEDIA_PACKET_MAX);
            }

            let isTitleSimilar = false;
            for (const pastTitle of recentTitles) { if (isSimilar(post.headline, pastTitle)) { isTitleSimilar = true; break; } }
            if (isTitleSimilar) { skippedDup++; continue; }

            const textHash = await getTextHash(post.body);
            if ((await kv.get(["factor", "texthash", textHash])).value) { skippedDup++; continue; }

            // Проверяем исходник и готовый текст: ИИ мог сократить упоминание лица/организации.
            // Юридическую маркировку определяет детерминированный список, не ответ модели.
            const legalCheckText = (item.title + " " + item.desc + " " + post.headline + " " + post.body + " " + post.insight).toLowerCase();
            let finalDisclaimer = "";

            if (BANNED_ORGS_REGEX.test(legalCheckText)) {
                finalDisclaimer = BANNED_ORG_DISCLAIMER;
            }
            if (I_AGENTS_REGEX.test(legalCheckText)) {
                finalDisclaimer = finalDisclaimer ? `${finalDisclaimer}\n${I_AGENT_DISCLAIMER}` : I_AGENT_DISCLAIMER;
            }
            if (post.is_fake) {
                finalDisclaimer = finalDisclaimer ? `${finalDisclaimer}\n${FAKE_NEWS_DISCLAIMER}` : FAKE_NEWS_DISCLAIMER;
            }

            post.disclaimer = finalDisclaimer;

            const uploaded: Array<{ token: string; type: "image" | "video" }> = [];
            for (const media of mediaPacket) {
                console.log(`  📥 Скачиваем ${media.mediaType}...`);
                let mediaBytes = await downloadBuffer(media.mediaUrl, media.mediaType === "video");
                if (!mediaBytes) continue;
                if (media.mediaType === "image") mediaBytes = await applyBrandOverlay(mediaBytes);
                try {
                    const token = await uploadToMax(mediaBytes, media.mediaType);
                    if (token) uploaded.push({ token, type: media.mediaType });
                } catch (e) { }
                if (uploaded.length >= MEDIA_PACKET_MAX) break;
            }

            if (uploaded.length === 0 && mediaPacket.length > 0) {
                console.log(`⚠️ Медиа не скачалось.`);
                if (finalImportance < 7) {
                    console.log(`❌ Пропуск: медиа не скачалось, а важность ${finalImportance} < 7.`);
                    skippedNoMedia++;
                    continue;
                } else {
                    console.log(`Публикуем без медиа (важность ${finalImportance} >= 7).`);
                }
            } else if (uploaded.length > 0) {
                console.log(`✅ Успешно загружено медиа: ${uploaded.length}`);
            }

            let postHtml = `<b>${escapeHtml(post.headline)}</b>\n\n${post.body}\n\n`;
            if (post.insight) postHtml += `📌 <b>Что это значит для вас:</b>\n${escapeHtml(post.insight)}\n\n`;
            postHtml += `⚡️ <b>ФАКТОР</b> | ${post.hashtag}`;
            const pexelsClip = mediaPacket.find((media: any) => media.sourceType === "stock" && media.sourcePage);
            if (pexelsClip) postHtml += `\n🎞️ Видеоряд: <a href="${pexelsClip.sourcePage}">Pexels${pexelsClip.photographer ? " — " + escapeHtml(pexelsClip.photographer) : ""}</a>`;
            
            if (post.disclaimer) {
                if (post.is_fake) {
                    postHtml += `\n\n${post.disclaimer}`;
                } else {
                    postHtml += `\n\n${escapeHtml(post.disclaimer)}`;
                }
            }

            const sent = await sendPostToMax(postHtml, uploaded);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.headline);
                published++;
                
                await kv.set(["factor", "last_post_time"], Date.now());
                await kv.set(["factor", "last_tag"], post.hashtag);
                
                await kv.set(["factor", "pub", hash], true, { expireIn: HISTORY_TTL_MS });
                await kv.set(["factor", "topic", hash], { title: item.title, roots: getRoots(item.title) }, { expireIn: HISTORY_TTL_MS });
                await kv.set(["factor", "texthash", textHash], true, { expireIn: HISTORY_TTL_MS });
                if (contentHash) await kv.set(["factor", "content", contentHash], true, { expireIn: HISTORY_TTL_MS });

                recentDescs.push(item.desc); if (recentDescs.length > RECENT_HISTORY_LIMIT) recentDescs.shift();
                await kv.set(["factor", "recent_descs"], recentDescs, { expireIn: HISTORY_TTL_MS });
                recentTitles.push(post.headline); if (recentTitles.length > RECENT_HISTORY_LIMIT) recentTitles.shift();
                await kv.set(["factor", "recent_titles"], recentTitles, { expireIn: HISTORY_TTL_MS });

                await commitStateToGit();
                return true; 
            } else {
                console.log(`❌ Не удалось отправить пост в MAX. Пропускаем.`);
            }
        } catch (itemError) { console.error("Ошибка при обработке:", itemError); }
    }
    console.log(`\nИтого: дублей ${skippedDup}, неважных ${skippedImportance}, без медиа ${skippedNoMedia}, опубликовано ${published}`);
    return false;
}

const startTime = Date.now();
while (Date.now() - startTime < MAX_RUNTIME_MS) {
    let posted = false;
    try { posted = await run(); } catch (globalError) { console.error("🚨 ГЛОБАЛЬНАЯ ОШИБКА:", globalError); }
    if (posted) {
        console.log(`\n😴 Ждем 7 минут...`);
        await new Promise(r => setTimeout(r, LOOP_SLEEP_MIN_MS));
    } else {
        const sleepMs = LOOP_SLEEP_MIN_MS + Math.random() * (LOOP_SLEEP_MAX_MS - LOOP_SLEEP_MIN_MS);
        console.log(`\n💤 Новых новостей нет. Ожидание ${Math.round(sleepMs / 60000)} мин...`);
        await new Promise(r => setTimeout(r, sleepMs));
    }
}
await commitStateToGit();
console.log("=== Время истекло. ===");
Deno.exit(0);

    const packet: any[] = [];
    const seen = new Set<string>();
    if (!item.postKey) return [];
    const samePost = candidates.filter(c => c.postKey === item.postKey);
    
    const vids = samePost.filter(c => c.mediaType === "video");
    const imgs = samePost.filter(c => c.mediaType === "image");
    const ordered = [...vids, ...imgs];

    for (const c of ordered) {
        if (!c.mediaUrl || isTrashUrl(c.mediaUrl)) continue;
        if (seen.has(c.mediaUrl)) continue;
        seen.add(c.mediaUrl);
        packet.push(c);
        if (packet.length >= MEDIA_PACKET_MAX) break;
    }
    return packet;
}

async function commitStateToGit() {
    try {
        const runGit = async (args: string[]) => { const p = new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }); return await p.output(); };
        await runGit(["add", ".factor-state.json"]);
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
    console.log("=== ФАКТОР v220: Запуск (Direct Style) ===");
    
    const lastPostTime = (await kv.get(["factor", "last_post_time"])).value || 0;
    const timeSinceLastPost = Date.now() - lastPostTime;
    const isCooldownActive = timeSinceLastPost < POST_COOLDOWN_MS;

    if (isCooldownActive) {
        const waitMin = Math.round((POST_COOLDOWN_MS - timeSinceLastPost) / 60000);
        console.log(`⏳ Замок активен. Ждем ${waitMin} мин. Но ищем экстренные новости...`);
    }

    try {
        const stat = await kv.cleanup();
        console.log(`Очистка state: оставлено ${stat.kept}`);
    } catch (e) { }

    const tgCandidates = await fetchTelegramLiveFeed();
    const rssCandidates = await fetchRssFeeds();
    console.log(`Кандидатов: TG ${tgCandidates.length}, RSS ${rssCandidates.length}`);

    tgCandidates.sort((a, b) => b.postDate - a.postDate);
    rssCandidates.sort((a, b) => b.postDate - a.postDate);
    
    const mixedCandidates: any[] = [];
    const maxLen = Math.max(tgCandidates.length, rssCandidates.length);
    for (let i = 0; i < maxLen; i++) {
        if (i < tgCandidates.length) mixedCandidates.push(tgCandidates[i]);
        if (i < rssCandidates.length) mixedCandidates.push(rssCandidates[i]);
    }

    const seenPostKeys = new Set<string>();
    const uniqueCandidates: any[] = [];
    for (const c of mixedCandidates) {
        const key = c.postKey || c.title;
        if (seenPostKeys.has(key)) continue;
        seenPostKeys.add(key);
        uniqueCandidates.push(c);
    }

    uniqueCandidates.sort((a, b) => {
        const aMediaScore = a.mediaType === "video" ? 2 : (a.mediaType === "image" ? 1 : 0);
        const bMediaScore = b.mediaType === "video" ? 2 : (b.mediaType === "image" ? 1 : 0);
        const aScore = aMediaScore + (a.sourceType === "tg" ? 1 : 0); 
        const bScore = bMediaScore + (b.sourceType === "tg" ? 1 : 0);
        
        if (aScore !== bScore) return bScore - aScore;
        return b.postDate - a.postDate;
    });

    const topCandidates = uniqueCandidates.slice(0, 25);
    let skippedDup = 0, skippedImportance = 0, skippedNoMedia = 0, published = 0;
    const recentDescs: string[] = (await kv.get(["factor", "recent_descs"])).value || [];
    const recentTitles: string[] = (await kv.get(["factor", "recent_titles"])).value || [];
    const lastPublishedTag: string = (await kv.get(["factor", "last_tag"])).value || "";

    const processedInThisCycle = new Set<string>();

    for (const item of topCandidates) {
        try {
            if (processedInThisCycle.has(item.postKey)) { skippedDup++; continue; }
            processedInThisCycle.add(item.postKey);

            if (isGibberish(item.title) || isGibberish(item.desc)) { skippedDup++; continue; }
            const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(item.title)))).map(b => b.toString(16).padStart(2, "0")).join("");
            if ((await kv.get(["factor", "pub", hash])).value) { skippedDup++; continue; }
            if (await isDuplicate(item.title, item.desc)) { skippedDup++; continue; }
            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["factor", "content", contentHash])).value) { skippedDup++; continue; }

            let isSimilarFound = false;
            for (const pastDesc of recentDescs) { if (isSimilar(item.desc, pastDesc)) { isSimilarFound = true; break; } }
            if (isSimilarFound) { skippedDup++; continue; }

            const isBreaking = /(?:бунт|восстание|переворот|концлагерь|массов.*беспорядк|бомбят|бомбежка|прилет|пво|сбили.*над москвой|атака.*на москву|теракт|подстанц|удар|обстрел|поражен|погиб|разрушен|всу|вс\s+рф|минобороны|фронт|сожгли|пожар|чп|убийство|убит|суд|уголовное|путин|кремль|взорвался|взорвалась|погибли|выросло)/i.test(item.desc);
            
            if (!isBreaking && isCooldownActive) {
                console.log(`❌ Пропуск (кулдаун): ${item.title.slice(0, 50)}...`);
                skippedImportance++;
                continue;
            }

            console.log("\nОбработка: " + item.title);

            const mediaPacket = getMediaPacket(item, mixedCandidates);
            const post = await formatNewsPost(item.title, item.desc, lastPublishedTag);

            if (!post.headline || !post.body || post.body.length < 30) { 
                console.log(`❌ Пропуск: пустой или слишком короткий пост.`);
                skippedNoMedia++; 
                continue; 
            }
            if (post.is_ad) { skippedImportance++; continue; }

            let finalImportance = post.importance;
            if (isBreaking) {
                finalImportance = 10;
                console.log("🔥 ЭПИЧЕСКАЯ НОВОСТЬ (Важность 10). Игнорируем задержки!");
            }

            if (mediaPacket.length === 0 && finalImportance < 6) {
                console.log(`❌ Пропуск: нет медиа, важность ${finalImportance} < 6.`);
                skippedNoMedia++;
                continue;
            }

            if (finalImportance < MIN_IMPORTANCE) { 
                console.log(`❌ Пропуск: важность ${finalImportance} < ${MIN_IMPORTANCE}.`);
                skippedImportance++; 
                continue; 
            }

            let isTitleSimilar = false;
            for (const pastTitle of recentTitles) { if (isSimilar(post.headline, pastTitle)) { isTitleSimilar = true; break; } }
            if (isTitleSimilar) { skippedDup++; continue; }

            const textHash = await getTextHash(post.body);
            if ((await kv.get(["factor", "texthash", textHash])).value) { skippedDup++; continue; }

            // Проверяем исходник и готовый текст: ИИ мог сократить упоминание лица/организации.
            // Юридическую маркировку определяет детерминированный список, не ответ модели.
            const legalCheckText = (item.title + " " + item.desc + " " + post.headline + " " + post.body + " " + post.insight).toLowerCase();
            let finalDisclaimer = "";

            if (BANNED_ORGS_REGEX.test(legalCheckText)) {
                finalDisclaimer = BANNED_ORG_DISCLAIMER;
            }
            if (I_AGENTS_REGEX.test(legalCheckText)) {
                finalDisclaimer = finalDisclaimer ? `${finalDisclaimer}\n${I_AGENT_DISCLAIMER}` : I_AGENT_DISCLAIMER;
            }
            if (post.is_fake) {
                finalDisclaimer = finalDisclaimer ? `${finalDisclaimer}\n${FAKE_NEWS_DISCLAIMER}` : FAKE_NEWS_DISCLAIMER;
            }

            post.disclaimer = finalDisclaimer;

            const uploaded: Array<{ token: string; type: "image" | "video" }> = [];
            for (const media of mediaPacket) {
                console.log(`  📥 Скачиваем ${media.mediaType}...`);
                let mediaBytes = await downloadBuffer(media.mediaUrl, media.mediaType === "video");
                if (!mediaBytes) continue;
                if (media.mediaType === "image") mediaBytes = await applyBrandOverlay(mediaBytes);
                try {
                    const token = await uploadToMax(mediaBytes, media.mediaType);
                    if (token) uploaded.push({ token, type: media.mediaType });
                } catch (e) { }
                if (uploaded.length >= MEDIA_PACKET_MAX) break;
            }

            if (uploaded.length === 0 && mediaPacket.length > 0) {
                console.log(`⚠️ Медиа не скачалось.`);
                if (finalImportance < 7) {
                    console.log(`❌ Пропуск: медиа не скачалось, а важность ${finalImportance} < 7.`);
                    skippedNoMedia++;
                    continue;
                } else {
                    console.log(`Публикуем без медиа (важность ${finalImportance} >= 7).`);
                }
            } else if (uploaded.length > 0) {
                console.log(`✅ Успешно загружено медиа: ${uploaded.length}`);
            }

            let postHtml = `<b>${escapeHtml(post.headline)}</b>\n\n${post.body}\n\n`;
            if (post.insight) postHtml += `📌 <b>Что это значит для вас:</b>\n${escapeHtml(post.insight)}\n\n`;
            postHtml += `⚡️ <b>ФАКТОР</b> | ${post.hashtag}`;
            
            if (post.disclaimer) {
                if (post.is_fake) {
                    postHtml += `\n\n${post.disclaimer}`;
                } else {
                    postHtml += `\n\n${escapeHtml(post.disclaimer)}`;
                }
            }

            const sent = await sendPostToMax(postHtml, uploaded);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.headline);
                published++;
                
                await kv.set(["factor", "last_post_time"], Date.now());
                await kv.set(["factor", "last_tag"], post.hashtag);
                
                await kv.set(["factor", "pub", hash], true, { expireIn: HISTORY_TTL_MS });
                await kv.set(["factor", "topic", hash], { title: item.title, roots: getRoots(item.title) }, { expireIn: HISTORY_TTL_MS });
                await kv.set(["factor", "texthash", textHash], true, { expireIn: HISTORY_TTL_MS });
                if (contentHash) await kv.set(["factor", "content", contentHash], true, { expireIn: HISTORY_TTL_MS });

                recentDescs.push(item.desc); if (recentDescs.length > RECENT_HISTORY_LIMIT) recentDescs.shift();
                await kv.set(["factor", "recent_descs"], recentDescs, { expireIn: HISTORY_TTL_MS });
                recentTitles.push(post.headline); if (recentTitles.length > RECENT_HISTORY_LIMIT) recentTitles.shift();
                await kv.set(["factor", "recent_titles"], recentTitles, { expireIn: HISTORY_TTL_MS });

                await commitStateToGit();
                return true; 
            } else {
                console.log(`❌ Не удалось отправить пост в MAX. Пропускаем.`);
            }
        } catch (itemError) { console.error("Ошибка при обработке:", itemError); }
    }
    console.log(`\nИтого: дублей ${skippedDup}, неважных ${skippedImportance}, без медиа ${skippedNoMedia}, опубликовано ${published}`);
    return false;
}

const startTime = Date.now();
while (Date.now() - startTime < MAX_RUNTIME_MS) {
    let posted = false;
    try { posted = await run(); } catch (globalError) { console.error("🚨 ГЛОБАЛЬНАЯ ОШИБКА:", globalError); }
    if (posted) {
        console.log(`\n😴 Ждем 7 минут...`);
        await new Promise(r => setTimeout(r, LOOP_SLEEP_MIN_MS));
    } else {
        const sleepMs = LOOP_SLEEP_MIN_MS + Math.random() * (LOOP_SLEEP_MAX_MS - LOOP_SLEEP_MIN_MS);
        console.log(`\n💤 Новых новостей нет. Ожидание ${Math.round(sleepMs / 60000)} мин...`);
        await new Promise(r => setTimeout(r, sleepMs));
    }
}
await commitStateToGit();
console.log("=== Время истекло. ===");
Deno.exit(0);
