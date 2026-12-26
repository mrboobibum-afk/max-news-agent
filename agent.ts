// ============================================================
// MAX NEWS AGENT — «ГОРОД В КАДРЕ» (v14.4 - MORE SOURCES, FASTER, LIVELIER)
// ============================================================

import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";
import {
    EDITORIAL_STYLE_GUIDE,
    getEditorialVoiceGuide,
    getCooldownMsForHour,
    getPublicationGateReasons,
    getEffectiveCooldownUntil,
    getMediaPacketLimit,
    getLegalDisclaimersForText,
    isPublisherBrandedMedia,
    isTelegramMediaSourceAllowed,
    canAddMediaType,
    hasStrongCommonsTitleMatch,
    isAllowedCommonsLicense,
    isDuplicateVisualHash,
    normalizeEditorialSelection,
    selectEditorialCandidateIndexes,
    buildFallbackEditorialSelection,
    isFreshUrgent,
    isGenericEvergreenAdvice,
    isEditorialScorePublishable,
    isPublishableImportance,
    formatMaxEditorialPost
} from "./editorial-policy.ts";

const MAX_API = "https://platform-api2.max.ru";
const MAX_BOT_TOKEN = Deno.env.get("MAX_BOT_TOKEN") ?? "";
const TARGET_CHAT_ID = Deno.env.get("TARGET_CHAT_ID") ?? "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const ANYMODEL_API_KEY = Deno.env.get("ANYMODEL_API_KEY") ?? "";
const CHEAPDEV_API_KEY = Deno.env.get("CHEAPDEV_API_KEY") ?? "";

const CHEAPDEV_API_URL = "https://cheapdev.ru/v1/chat/completions";

const MAX_RUNTIME_MS = 3.75 * 60 * 60 * 1000;
const LOOP_SLEEP_MIN_MS = 2 * 60 * 1000;
const LOOP_SLEEP_MAX_MS = 4 * 60 * 1000;
const COOLDOWN_RECHECK_MAX_MS = 15 * 60 * 1000;
let suggestedLoopSleepMs = 0;

const MAX_POST_AGE_MS = 24 * 60 * 60 * 1000;
const MEDIA_PACKET_MAX = 3; // One strong visual by default; up to two more only when genuinely distinct.
const MIN_IMPORTANCE = 6;
// MAX benchmark: @mskint averages about 9 posts/day, with busier days reaching 11–19.
// Keep a flexible cap for strong news days; cadence is controlled by the cooldown below.
const DAILY_POST_LIMIT = 18;
const DAILY_MILITARY_LIMIT = 3;
const REGULAR_POSTING_START_HOUR = 8;
const REGULAR_POSTING_END_HOUR = 24;
const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
const META_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const COMMONS_REPEAT_DAYS = 14;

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
const LLM_TIMEOUT_MS = 60000;

const NOW = new Date();
const TODAY_STR = NOW.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
const CURRENT_YEAR = NOW.getFullYear();

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

// Media is discovered from the individual article/post itself. Do not blanket-disable
// official publishers: their original photos and videos are often the cleanest sources.
const NO_MEDIA_CHANNELS = new Set<string>();
// Telegram posts remain editorial leads; media is used only from the explicit official/public-service allowlist.
// Telegram attachments are enabled only for explicitly approved official/public-service channels.
// Unapproved channels remain editorial leads; watermarked or mismatched files are never stripped or reused.
const NO_VIDEO_CHANNELS = new Set<string>();

const SAFE_TG_CHANNELS = new Set<string>([
    "moscowach", "moscow_life", "msk_life", "moscow_news",
    "mosmetro", "mosgortrans", "transport_moscow",
    "moscow_walks", "moscow_places", "moscow_afisha",
    "moscow_chp", "chp_moscow", "moskvapark", "moskva_live",
    "moscow_news_ru", "ria_moscow", "tass_moscow",
    "mchs_moscow", "mosgortrans_ru", "transport_moscow_ru",
    "mos_sobyanin", "mos_news", "dep_transport",
    "mos_zdrav", "mos_kultura", "mos_obrazovanie",
    "mos_stroy", "mos_zhkh", "mos_ekologiya", "mos_gorod"
]);

const UNOFFICIAL_TG_CHANNELS = new Set<string>([
    "moscowach", "moscow_life", "moscow_chp", "chp_moscow", "msk_life",
    "moscow_news", "mosmetro", "mosgortrans", "transport_moscow",
    "moscow_walks", "moscow_places", "moscow_afisha",
    "moskvapark", "moskva_live", "moscow_news_ru"
]);

const FIRST_MEDIA_ONLY_CHANNELS = new Set<string>([
    "moscowach", "moscow_life", "msk_life"
]);



const TG_LIVE_CHANNELS = [
    // Официальные
    "government_rus", "news_kremlin", "kremlinpress",
    "mod_russia", "mchs_official", "mediamvd", "MID_Russia", "sledcom_press",
    "genprocru", "rosgvardofficial",
    "duma_gov_ru", "sovfedofficial", "centralbank_russia", "minfin", "minec_russia",
    "mintsifry", "minenergo_official", "minpromtorg_ru", "mcx_ru", "mintrudrf",
    "minstroyrf", "minzdrav_ru", "minobrnaukiofficial", "minsport_russia",
    "mincultrussia", "mintransrussia", "prirodovedenie_rus", "minvostok",
    "rostecnews", "rosatominfo", "rzdtg", "GazpromNews", "rosneftinfo",
    // Городские / виральные / ЧП
    "moscowach", "moscow_life", "moscow_chp", "chp_moscow", "msk_life",
    "moscow_news", "mosmetro", "mosgortrans", "transport_moscow",
    "moscow_walks", "moscow_places", "moscow_afisha",
    "moskvapark", "moskva_live", "moscow_news_ru",
    "ria_moscow", "tass_moscow", "mchs_moscow",
    "mosgortrans_ru", "transport_moscow_ru",
    "mos_sobyanin", "mos_news", "dep_transport",
    "mos_zdrav", "mos_kultura", "mos_obrazovanie",
    "mos_stroy", "mos_zhkh", "mos_ekologiya", "mos_gorod"
];

const NEWS_FEEDS = [
    { name: "mos.ru", url: "https://www.mos.ru/rss" },
    { name: "mos.ru/news", url: "https://www.mos.ru/news/rss.xml" },
    { name: "Вечерняя Москва", url: "https://vm.ru/rss/mailru/all.xml" },
    { name: "m24", url: "https://www.m24.ru/yandex.xml" },
    { name: "mskagency", url: "https://www.mskagency.ru/rss/yandex.xml" },
    { name: "360.ru", url: "https://360.ru/rss/" },
    { name: "mosregtoday", url: "https://mosregtoday.ru/rss/" },
    { name: "riamo", url: "https://riamo.ru/rss/" },
    { name: "govoritmoskva", url: "https://govoritmoskva.ru/rss/news/9/" },
    { name: "Российская газета", url: "https://rg.ru/xml/index.xml" },
    { name: "Коммерсантъ", url: "https://www.kommersant.ru/RSS/main.xml" },
    { name: "Ведомости", url: "https://www.vedomosti.ru/rss/news" },
    // Broad national desks: used to surface the same kind of federal, economic,
    // consumer, technology and world stories visible in the @mskint feed.
    { name: "Интерфакс", url: "https://www.interfax.ru/rss.asp" },
    { name: "Газета.Ru", url: "https://www.gazeta.ru/export/rss/first.xml" },
    { name: "Известия", url: "https://iz.ru/xml/rss/all.xml" },
    { name: "Лента.ру", url: "https://lenta.ru/rss" },
    { name: "Вести.Ru", url: "https://www.vesti.ru/vesti.rss" },
    { name: "Московский комсомолец", url: "https://www.mk.ru/rss/index.xml" }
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
    "Cultural heritage monuments in Moscow",
    "Squares in Moscow",
    "Fountains in Moscow",
    "Museums in Moscow",
    "Theatres in Moscow",
    "Universities in Moscow",
    "Hospitals in Moscow",
    "Markets in Moscow",
    "Gardens in Moscow",
    "Churches in Moscow",
    "Historical images of Moscow"
];

const NATIONAL_FEED_NAMES = new Set(["Интерфакс", "Газета.Ru", "Известия", "Лента.ру", "Вести.Ru", "Московский комсомолец", "Российская газета", "Коммерсантъ", "Ведомости"]);

const MOSCOW_REGEX = /(?:москв|подмосковь|зеленоград|тинао|новая москва|московск(?:ий|ая|ое|ие)|столиц(?:а|ы|е)|мкад|садовое\s+кольцо|ттк|арбат|замоскворечь|хамовник|пресн|таганк|сокольник|измайлов|кунцев|строгин|митин|люблин|перов|бабушкин|медведков|ясенев|черемушк|бирюлев|новогиреев|солнцев|крылатск|раменк|марьин|капотн|печатник|текстильщик|южнопортов|нижегородск|лефортов|басман|красносельск|мещанск|тверск|дорогомилов|филевск|хорошев|войковск|головинск|дегунин|останкин|ростовкин|бутырск|алтуфьев|лианозов|бибирев|северное\s+измайлово|северное\s+тушино|северное\s+медведково|южное\s+тушино|южное\s+бутово|южное\s+медведково|южное\s+чертаново|центральный\s+округ|зао|юзао|сзао|свао|ювао|вао|сао|собянин|реноваци|мцд|мцк|мосметро|мосводоканал|мосгаз|мосэнерго|мосгортранс|московский\s+транспорт|московские\s+школы|московские\s+больницы|московские\s+поликлиники|московские\s+парки|московские\s+улицы|московские\s+дворы|московские\s+тарифы|московские\s+дороги|московские\s+пробки|московская\s+погода|московский\s+регион|московская\s+область)/i;

const MOSCOW_ANCHOR_REGEX = /(?:в\s+москв|москв|кремл|собянин|мкад|метро|москвич|красная\s+площадь|москва-река|лефортов|внуково|шереметьево|домодедово|останкин|лужник|зарядь|горького\s+парк|сокольник|измайлов|вднх|центр\s+москвы)/i;

const CHP_REGEX = /(?:пожар|возгорани|огонь|горит|взрыв|взорвал|обрушен|авар|чп|теракт|катастроф|крушен|дтп|столкновен|наезд|сбил|погиб|пострадал|жертв|травм|упал|рухнул|затоп|подтоплен|потоп|прорвало|труб|снегопад|метель|гололед|гололёд|ураган|шторм|гроза|мороз|жара|смог|дым|эвакуац|спасател|мчс|полици|скорая|розыск|пропал|утонул|отравил|укус|напад|стрельб|нож|драк|грабеж|краж|мошеннич|взлом|поджог|поджигател|нарушен|ограничен|перекрыт|закрыт|эвакуирован)/i;


const MILITARY_REGEX = /(?:\bсво\b|специальн(?:ая|ой)\s+военн|военн(?:ый|ая|ое|ые)|арм(?:ия|ии|ейск)|фронт|беспилотник|бпла|дрон|пво|ракет|обстрел|удар по|минобороны|вооруж[её]нн(?:ые|ых)\s+сил)/i;

const LIFESTYLE_REGEX = /(?:курь[её]з|истори[яи]|находк|странн|необычн|исследован|уч[её]н|психолог|опрос|зумер|миллениал|жител[иь]|москвич|ресторан|кафе|парк|прогулк|выходн|кофе|еда|животн|собак|кошк|корги|метро|курьер|доставк|погод|снег|мороз|жар|дожд|гроза|голол[её]д|луна|кот|лис|птиц|зоопарк|снеговик|ёлка|елк|каток|новогодн)/i;

// Legal labels are generated by fail-closed, named-entity policy in editorial-policy.ts.

const WATERMARK_RISK_REGEX = /(?:mash|shot|baza|readovka|рыбарь|112|360\.ru|m24|москва\s*24|осторожно\s*новости|военный\s*осведомитель|два\s*майора|оперативные\s*сводки|подслушано|честный\s*детектив)/i;

const URL_WATERMARK_RISK_REGEX = /(?:mash|shot|baza|readovka|112|360\.ru|m24|moskva24|t\.me\/(?:mash|shot|baza|readovka|ostorozhno|112))/i;

const LOGO_EMBLEM_REGEX = /(?:logo|emblem|gerb|coat[_-]?of[_-]?arms|shield|badge|banner|watermark|логотип|эмблем|герб|символ)/i;

const AD_HARD_REGEX = /(?:erid\s*[:=]?\s*[A-Za-z0-9_-]{6,}|ИНН\s*:?\s*\d{10,12}|ОГРН\s*:?\s*\d{13,15}|ООО\s+["«]|Реклама\s*[.:]|на\s+правах\s+рекламы|рекламодатель|партн[её]рск(?:ий|ая|ое)\s+материал|нативн(?:ая|ый|ое)\s+интеграц|рекламн(?:ая|ый|ое)\s+интеграц|спонсорск(?:ий|ая|ое)\s+материал|совместно\s+с\s+[А-ЯЁA-Z]|при\s+поддержке\s+[А-ЯЁA-Z]|промо(?:акци|материал|код))/i;

const AD_SOFT_PATTERNS: RegExp[] = [
    /(?:рассрочк|беспроцентн)/i,
    /(?:плат[её]ж|всего)\s*\d[\d\s]*\s*(?:руб|₽)?\s*в\s*месяц/i,
    /(?:под\s+ключ)/i,
    /(?:замер|выезд\s+дизайнера|дизайн[- ]проект)/i,
    /(?:гарантия\s+на\s+(?:работы|материалы))/i,
    /(?:бесплатн(?:ый|ая|ое)\s+(?:выезд|замер|дизайн|расч[её]т|проект))/i,
    /(?:оставьте\s+заявку|закажите|звоните|пишите\s+в\s+директ)/i,
    /(?:цена\s+от|только\s+сегодня|до\s+конца\s+месяца|подарок\s+при\s+заказе)/i,
    /(?:при\s+покупке|можно\s+выиграть|подарок\s+за\s+покупку|новинка\s+в\s+меню|попробуйте\s+новинк|закажите\s+сейчас)/i
];

const HISTORICAL_REGEX = /(?:ретро[- ]?кадр|ретро[- ]?фото|старинн(?:ый|ая|ое)\s+(?:кадр|снимок|фото|вид)|как\s+выглядел[ао]?\s+москв|тогда\s+и\s+сейчас|легендарн(?:ый|ая|ое)\s+(?:кадр|снимок|фото)|старое\s+(?:видео|фото|кадр)|кадр\s+из\s+прошлого|архивн(?:ый|ая|ое)\s+(?:кадр|снимок|фото|видео)|в\s+(?:18|19)\d{2}\s+год|много\s+лет\s+назад)/i;

const BORING_TOPICS = [
    /(?:прямо\s+сейчас|в\s+эфире|смотрите\s+трансляци|включайте\s+стрим)/i,
    /(?:гороскоп|курс\s+валют|скидк|распродаж|черн[аы][яй]\s+пятниц)/i,
    /подписывайтесь\s+(?:на|по)/i,
    /переходите\s+по\s+ссылк/i,
    /промокод/i,
    /реклама\s*[.:!]/i,
    /(?:розыгрыш|разыгрыва|разыграем|приз[ыа]\b|выиграй|выиграть|конкурс|мерч|участвуй)/i,
    /(?:реквизиты|сбор\s+(?:средств|на)|номер\s+карты|перевод\s+на\s+карту|по\s+сбп|сбербанк|\bсбер\b|альфа-?банк|\bвтб\b|тинькофф)/i,
    /(?:\b\d{16}\b|\b\d{4}\s\d{4}\s\d{4}\s\d{4}\b)/i,
    /(?:связь\s+и\s+отчеты|подписывайтесь\s+на\s+канал|переходите\s+в\s+наш|t\.me\/[a-z0-9_]+\?boost)/i,
    /(?:erid\s*[:=]?\s*[A-Za-z0-9_-]{6,}|ИНН\s*:?\s*\d{10,12}|ОГРН\s*:?\s*\d{13,15}|ООО\s+["«]|на\s+правах\s+рекламы|партн[её]рск(?:ий|ая|ое)\s+материал)/i
];

const META_KEYS = new Set([
    '["cityframe","post_counter"]',
    '["cityframe","posts_since_history"]',
    '["cityframe","history_backoff_until"]',
    '["cityframe","last_post_time"]',
    '["cityframe","next_post_at"]',
    '["cityframe","posts_today"]',
    '["cityframe","posts_day"]',
    '["cityframe","military_posts_today"]',
    '["cityframe","military_posts_day"]',
    '["cityframe","last_media_type"]',
    '["cityframe","last_topic_kind"]',
    '["cityframe","recent_descs"]',
    '["cityframe","recent_titles"]',
    '["cityframe","editorial_memory"]',
    '["cityframe","commons_seen"]'
]);

function getMskHour(): number {
    const now = new Date();
    return (now.getUTCHours() + 3) % 24;
}

function getMskDay(): number {
    const now = new Date();
    return new Date(now.getTime() + 3 * 60 * 60 * 1000).getUTCDay();
}

function getMskDateKey(): string {
    return new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getCooldownMs(): number {
    return getCooldownMsForHour(getMskHour());
}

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

    async getAllTopics() {
        const d = await this.load();
        const now = Date.now();
        const res: any[] = [];
        for (const [k, v] of Object.entries<any>(d.entries)) {
            if (k.startsWith('["cityframe","topic",') && v?.value) {
                if (!v.expiresAt || v.expiresAt > now) res.push(v.value);
            }
        }
        return res;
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
                const metaSurvivors = survivors.filter(s => META_KEYS.has(s.key));
                const otherSurvivors = survivors.filter(s => !META_KEYS.has(s.key));
                otherSurvivors.sort((a, b) => (b.entry?.expiresAt ?? 0) - (a.entry?.expiresAt ?? 0));
                const keepCount = Math.max(0, STATE_KEEP_ENTRIES - metaSurvivors.length);
                const keep = [...metaSurvivors, ...otherSurvivors.slice(0, keepCount)];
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
    t = t.replace(/([а-яё])([А-ЯЁ])/g, "$1 $2");
    t = t.replace(/\s+([ВвКкСсУуОоАаИи])\s+(?=[А-ЯЁ])/g, (match, p1) => " " + p1.toLowerCase() + " ");
    return t.trim();
}

function escapeHtml(val: any): string {
    return String(val ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isAdvertisement(text: string): boolean {
    if (!text) return false;
    if (AD_HARD_REGEX.test(text)) return true;
    let softMatches = 0;
    for (const re of AD_SOFT_PATTERNS) {
        if (re.test(text)) softMatches++;
    }
    if (softMatches >= 2) return true;
    if (/(?:рассрочк|плат[её]ж\s+в\s+месяц).*(?:кухн|мебел|ремонт|окн|двер|квартир|услуг)/i.test(text) && softMatches >= 1) return true;
    return false;
}

function isHistoricalContent(text: string): boolean {
    if (!text) return false;
    return HISTORICAL_REGEX.test(text);
}

function normalizeHistoricalText(text: string): string {
    let t = text.trim();
    const histPrefix = /^🏛️?\s*История(?:\s+Москвы)?\s*[.:—-]\s*/i;
    if (histPrefix.test(t)) {
        t = t.replace(histPrefix, "").trim();
        return `🏛️ История Москвы. ${t}`.trim();
    }
    const rubricPrefix = /^(?:(?:👀|⚡️|⚡|❗️|❗|🚨|☃️|☃|🚇|🏗️|🏗|🏙️|🏙|📈|🎭|📜|🧠|🏥|📋|🏠)\s*)?(?:Срочно|Важно|ЧП|Погода|Транспорт|Город|Москва|Экономика|Культура|История(?:\s+Москвы)?|Лайфстайл|Наука|Здоровье|Социалка|Недвижимость)\s*[.:—-]\s*/i;
    t = t.replace(rubricPrefix, "").trim();
    return `🏛️ История Москвы. ${t}`.trim();
}

function extractMentionedHandles(text: string, exclude?: string): string[] {
    const res = new Set<string>();
    if (!text) return [];
    for (const m of text.matchAll(/(?:t\.me\/|@)([a-zA-Z0-9_]{3,})/gi)) {
        const h = m[1].toLowerCase();
        if (exclude && h === exclude.toLowerCase()) continue;
        res.add(h);
    }
    return [...res];
}

function normalizeCommonsTitle(title: string): string {
    return title.toLowerCase()
        .replace(/[_]/g, " ")
        .replace(/[^a-zа-я0-9\s]/gi, " ")
        .replace(/\s+/g, " ")
        .replace(/\b(?:улица|ул|проспект|пр-т|переулок|пер|шоссе|ш|набережная|наб|станция|метро|мост|парк|площадь|пл)\b/gi, "")
        .trim()
        .slice(0, 80);
}

function isLogoOrEmblemUrl(url: string): boolean {
    if (!url) return false;
    return LOGO_EMBLEM_REGEX.test(url);
}

function isUrlWatermarkRisk(url: string): boolean {
    if (!url) return false;
    return URL_WATERMARK_RISK_REGEX.test(url);
}

function isNonEditorialMediaUrl(url: string): boolean {
    return /(?:qrcode|qr[-_]?code|barcode|invite|invitation|share[-_]?qr|avatar|userpic|profile[-_]?photo|site[-_]?logo|sprite|favicon|banner[-_]?ad)/i.test(url);
}

// Reject QR/service graphics using image pixels, not just filenames.
async function isQrCodeImage(bytes: Uint8Array): Promise<boolean> {
    try {
        const image = await Image.decode(bytes);
        if (image.width < 120 || image.height < 120) return false;
        image.resize(192, 192);
        const dark = (x: number, y: number): boolean => {
            const rgba = image.getRGBAAt(x, y);
            return (0.299 * rgba[0] + 0.587 * rgba[1] + 0.114 * rgba[2]) < 128;
        };
        const hasFinderPair = (horizontal: boolean): boolean => {
            for (let line = 8; line < 184; line += 3) {
                const runs: Array<{ dark: boolean; length: number }> = [];
                let current = dark(horizontal ? 0 : line, horizontal ? line : 0);
                let length = 0;
                for (let pos = 0; pos < 192; pos++) {
                    const value = dark(horizontal ? pos : line, horizontal ? line : pos);
                    if (value === current) length++;
                    else { runs.push({ dark: current, length }); current = value; length = 1; }
                }
                runs.push({ dark: current, length });
                let matches = 0;
                for (let i = 0; i <= runs.length - 5; i++) {
                    const r = runs.slice(i, i + 5);
                    if (!r[0].dark || r[1].dark || !r[2].dark || r[3].dark || !r[4].dark) continue;
                    const unit = (r[0].length + r[1].length + r[3].length + r[4].length) / 4;
                    if (unit < 2 || r[2].length < unit * 2.2 || r[2].length > unit * 4.2) continue;
                    if (r.some((part, index) => index !== 2 && (part.length < unit * 0.45 || part.length > unit * 1.8))) continue;
                    matches++;
                    i += 4;
                }
                if (matches >= 2) return true;
            }
            return false;
        };
        return hasFinderPair(true) && hasFinderPair(false);
    } catch {
        return false;
    }
}

function getRoots(str: string): string[] {
    const stops = new Set(["россия", "москва", "сегодня", "вчера", "сообщили", "после", "видео", "новости", "словам", "данный", "момент", "стало", "известно", "заявил", "сообщил", "рассказал"]);
    return cleanText(str).toLowerCase().replace(/[^a-zа-я0-9]+/gi, " ").split(" ")
        .filter(w => w.length >= 5 && !stops.has(w))
        .map(w => w.slice(0, 5));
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

function getProperNames(text: string): Set<string> {
    const stop = new Set(["россия", "москва", "сегодня", "вчера", "после", "видео", "новости", "словам", "данный", "момент", "стало", "известно", "заявил", "сообщил", "рассказал", "который", "которая", "которое", "которые", "этот", "эта", "эти", "было", "будет", "может", "также", "только", "всего", "более", "менее", "около", "человек", "люди", "страна", "страны", "город", "города", "один", "одна", "одно", "очень", "уже", "еще", "ещё", "при", "для", "что", "как", "где", "кто", "чем", "теперь", "сейчас", "год", "года", "году", "годы", "декабря", "января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября"]);
    const names = text.match(/\b[А-ЯЁ][а-яё]{3,}\b/g) || [];
    return new Set(names.map(n => n.toLowerCase().slice(0, 5)).filter(n => !stop.has(n)));
}

function getSemanticEntities(text: string): Set<string> {
    const lower = text.toLowerCase();
    const stopWords = new Set(["россия", "москва", "сегодня", "вчера", "сообщили", "после", "видео", "новости", "словам", "данный", "момент", "стало", "известно", "заявил", "сообщил", "рассказал", "который", "которая", "которое", "которые", "этот", "эта", "это", "эти", "было", "будет", "может", "также", "только", "всего", "более", "менее", "около", "человек", "люди", "страна", "страны", "город", "города", "один", "одна", "одно", "очень", "уже", "еще", "ещё", "при", "для", "что", "как", "где", "кто", "чем", "теперь", "сейчас", "год", "года", "году", "годы"]);
    const words = lower.replace(/[^a-zа-я0-9\s]/gi, " ").split(/\s+/).filter(w => w.length >= 4 && !stopWords.has(w)).map(w => w.slice(0, 5));
    const properNames = text.match(/\b[А-ЯЁ][а-яё]{3,}\b/g) || [];
    const names = properNames.map(n => n.toLowerCase().slice(0, 5)).filter(n => !stopWords.has(n));
    const numbers = text.match(/\b\d{2,}\b/g) || [];
    const set = new Set<string>();
    words.forEach(w => set.add(w));
    names.forEach(n => set.add(n));
    numbers.forEach(n => set.add(n));
    return set;
}

async function isSemanticDuplicate(title: string, desc?: string): Promise<boolean> {
    const fullText = title + " " + (desc || "");
    const newEntities = getSemanticEntities(fullText);
    if (newEntities.size === 0) return false;
    const newNames = getProperNames(fullText);
    const newNums = new Set((fullText.match(/\b\d{2,}\b/g) || []).map(n => n.slice(0, 4)));
    const past = await kv.getAllTopics();
    for (const item of past) {
        const pastEntities = new Set<string>(item.entities || []);
        if (pastEntities.size === 0) continue;
        let matches = 0;
        for (const e of newEntities) if (pastEntities.has(e)) matches++;
        if (matches >= 3) return true;
        const pastNames = getProperNames((item.title || "") + " " + (item.desc || ""));
        let nameMatches = 0;
        for (const n of newNames) if (pastNames.has(n)) nameMatches++;
        const pastNums = new Set(((item.title || "") + " " + (item.desc || "")).match(/\b\d{2,}\b/g) || []);
        let numMatches = 0;
        for (const n of newNums) for (const pn of pastNums) if (pn.startsWith(n) || n.startsWith(pn)) { numMatches++; break; }
        if (nameMatches >= 2 && numMatches >= 1) return true;
        if (nameMatches >= 2) return true;
    }
    return false;
}

async function isDuplicate(title: string, desc?: string): Promise<boolean> {
    const titleRoots = getRoots(title);
    const allRoots = [...new Set([...titleRoots, ...(desc ? getRoots(desc) : [])])];
    if (!allRoots.length) return false;
    const extractNumbers = (text: string) => {
        const nums = text.match(/\b\d{2,}\b/g) || [];
        return new Set(nums.map(n => n.slice(0, 3)));
    };
    const newNums = extractNumbers(title + " " + (desc || ""));
    const past = await kv.getAllTopics();
    for (const item of past) {
        const set = new Set(item.roots || []);
        let tm = 0;
        for (const r of titleRoots) if (set.has(r)) tm++;
        if (tm >= 2) return true;
        let fm = 0;
        for (const r of allRoots) if (set.has(r)) fm++;
        if (fm >= 4 && titleRoots.length > 0) return true;
        if (newNums.size > 0) {
            const pastNums = extractNumbers(item.title || "");
            let numMatches = 0;
            for (const n of newNums) if (pastNums.has(n)) numMatches++;
            if (numMatches >= 2) return true;
        }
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

function simpleHash(str: string): string {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h).toString(36);
}

function isTrashUrl(url: string): boolean {
    // Signed CDN query strings are random access tokens; never classify media
    // by incidental words inside those tokens. Apply URL filters to host/path.
    let low = url.toLowerCase();
    try {
        const parsed = new URL(url);
        low = `${parsed.hostname}${parsed.pathname}`.toLowerCase();
    } catch {
        // Keep the raw value so malformed URLs remain subject to rejection.
    }
    if (/(?:meme|funny|joke|humor|прикол|смешн|anekdot|анекдот)/i.test(low)) return true;
    // QR codes and barcodes are not editorial photographs, even when feeds expose them as lead images.
    if (/(?:^|[\\/_?.=&-])(?:qr|qrcode|qr-code|barcode|bar-code)(?:$|[\\/_?.=&-])/i.test(low)) return true;
    if (
        low.includes("gerb") || low.includes("coat_of_arms") || low.includes("coat-of-arms") ||
        low.includes("vks") || low.includes("minoborony") || low.includes("emblem") ||
        low.includes("default") || low.includes("og_image") || low.includes("og-image") ||
        low.includes("share_image") || low.includes("share-image") || low.includes("placeholder") ||
        low.includes("watermark") || low.includes("водян")
    ) return true;
    if (
        low.includes("yandex") || low.includes("yadro") || low.includes("google-analytics") ||
        low.includes("mc.yandex") || low.includes("counter") || low.includes("pixel") ||
        low.includes("/static/") || low.includes("/assets/") || low.includes("/img/logo") ||
        low.includes("avatar") || low.includes("userpic") || low.includes("stub") || low.includes("1x1") || low.endsWith(".svg") ||
        low.includes("google.com") || low.includes("data:image") || low.includes("base64,") ||
        low.includes("mockup")
    ) return true;
    if (isLogoOrEmblemUrl(url)) return true;
    if (isUrlWatermarkRisk(url)) return true;
    return false;
}

function detectMediaMime(bytes: Uint8Array): { mime: string; ext: string; kind: "image" | "video" } | null {
    if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF)
        return { mime: "image/jpeg", ext: "jpg", kind: "image" };
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47)
        return { mime: "image/png", ext: "png", kind: "image" };
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
        return { mime: "image/webp", ext: "webp", kind: "image" };
    if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(4, 8)) === "ftyp")
        return { mime: "video/mp4", ext: "mp4", kind: "video" };
    if (bytes.length >= 4 && bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3)
        return { mime: "video/webm", ext: "webm", kind: "video" };
    return null;
}

function decodeMediaHtml(value: string): string {
    return String(value || "")
        .replace(/&amp;/gi, "&")
        .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .trim();
}

function resolveMediaUrl(raw: string, pageUrl: string): string | null {
    const value = decodeMediaHtml(raw).replace(/^['"]|['"]$/g, "").trim();
    if (!value || /^(?:data:|blob:|javascript:|mailto:)/i.test(value)) return null;
    try {
        const u = new URL(value, pageUrl);
        if (u.protocol !== "https:" && u.protocol !== "http:") return null;
        if (/\.(?:svg|ico)(?:$|[?#])/i.test(u.pathname)) return null;
        if (isTrashUrl(u.href) || isLogoOrEmblemUrl(u.href) || isNonEditorialMediaUrl(u.href)) return null;
        return u.href;
    } catch { return null; }
}

function extractArticleMedia(
    html: string,
    pageUrl: string,
    sourceName: string,
    postKey: string,
    postDate: number
): any[] {
    const found: any[] = [];
    const seen = new Set<string>();
    const add = (raw: string, mediaType: "image" | "video", priority: number) => {
        const url = resolveMediaUrl(raw, pageUrl);
        if (!url || seen.has(url)) return;
        // Never substitute a media item from another story. Every URL here was
        // extracted from this exact article page.
        seen.add(url);
        found.push({
            mediaUrl: url, mediaType, sourceName, sourceType: "article",
            sourcePage: pageUrl, postKey, postDate, mediaPriority: priority,
            mediaOrigin: (mediaType === "video" ? priority <= 1 : priority >= 4) ? "article-primary" : "article-page"
        });
    };

    // Open Graph / Twitter metadata usually points to the publisher's article image.
    for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
        const rawTag = tag[0];
        const attr = (name: string) => rawTag.match(new RegExp("\\b" + name + "\\s*=\\s*['\"]([^'\"]+)['\"]", "i"))?.[1] || "";
        const key = (attr("property") || attr("name") || attr("itemprop")).toLowerCase();
        const value = attr("content");
        if (!value) continue;
        if (/^(?:og:image(?::url)?|twitter:image(?::src)?|image)$/i.test(key)) add(value, "image", 5);
        if (/^(?:og:video(?::url)?|twitter:player:stream)$/i.test(key)) add(value, "video", 1);
    }

    // Structured article metadata (NewsArticle, Article, VideoObject, ImageObject).
    const walk = (value: any, depth = 0) => {
        if (depth > 8 || value == null) return;
        if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return; }
        if (typeof value !== "object") return;
        for (const [key, child] of Object.entries(value)) {
            const k = key.toLowerCase();
            if (typeof child === "string") {
                if (["image", "contenturl", "thumbnailurl"].includes(k)) {
                    const isVideo = /video/i.test(String(value["@type"] || ""));
                    add(child, isVideo && k === "contenturl" ? "video" : "image", 4);
                }
            } else if (typeof child === "object") {
                // ImageObject commonly nests its URL one level below "image".
                if (key.toLowerCase() === "image" && child && typeof child === "object") {
                    const imageUrl = (child as any).url || (child as any).contentUrl;
                    if (typeof imageUrl === "string") add(imageUrl, "image", 4);
                }
                walk(child, depth + 1);
            }
        }
    };
    for (const script of html.matchAll(/<script\b[^>]*type=['"]application\/ld\+json['"][^>]*>([\s\S]*?)<\/script>/gi)) {
        try { walk(JSON.parse(decodeMediaHtml(script[1]))); } catch { /* malformed publisher JSON-LD */ }
    }

    // Direct image/video elements and lazy-loaded image attributes.
    for (const match of html.matchAll(/<(?:img|source|video)\b[^>]*>/gi)) {
        const tag = match[0];
        const isVideoTag = /^<video\b/i.test(tag);
        const isSourceTag = /^<source\b/i.test(tag);
        const attr = (name: string) => tag.match(new RegExp("\\b" + name + "\\s*=\\s*['\"]([^'\"]+)['\"]", "i"))?.[1] || "";
        const classAndAlt = (attr("class") + " " + attr("alt") + " " + attr("title")).toLowerCase();
        if (/(?:logo|avatar|icon|sprite|banner|placeholder|social|share|qr|barcode|advert|promo)/i.test(classAndAlt)) continue;
        const raw = attr("src") || attr("data-src") || attr("data-original") || attr("data-lazy-src");
        const mediaType = attr("type").toLowerCase();
        if (raw) {
            if (isVideoTag || (isSourceTag && (mediaType.startsWith("video/") || /\.(?:mp4|webm|mov)(?:[?#]|$)/i.test(raw)))) {
                add(raw, "video", 4);
            } else if (!isSourceTag || mediaType.startsWith("image/") || /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)/i.test(raw)) {
                add(raw, "image", 1);
            }
        }
        const srcset = attr("srcset") || attr("data-srcset");
        if (srcset) {
            const largest = srcset.split(",").map(x => x.trim().split(/\s+/)[0]).filter(Boolean).pop();
            if (largest) add(largest, "image", 2);
        }
    }

    return found.sort((a, b) => a.mediaPriority - b.mediaPriority).slice(0, MEDIA_PACKET_MAX);
}

async function downloadBuffer(url: string, isVideo = false): Promise<Uint8Array | null> {
    if (!url || isTrashUrl(url)) return null;
    let referer = "";
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
        referer = parsed.origin;
    } catch { return null; }

    const controller = new AbortController();
    const auditMode = Deno.env.get("MEDIA_AUDIT_MODE") === "1";
    const timeout = auditMode ? (isVideo ? 60000 : 45000) : (isVideo ? 300000 : DOWNLOAD_TIMEOUT_MS);
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    try {
        // Download the publisher's original URL only. Third-party image proxies can
        // transform media, obscure provenance, or return a different asset.
        const response = await fetch(url, {
            method: "GET",
            headers: {
                "User-Agent": USER_AGENT,
                "Referer": referer,
                "Accept": isVideo ? "video/mp4,video/webm,video/*;q=0.8" : "image/jpeg,image/png,image/webp,*/*;q=0.5"
            },
            signal: controller.signal,
            redirect: "follow"
        });
        if (!response.ok) {
            console.warn(`⚠️ Медиа недоступно: HTTP ${response.status} (${new URL(url).hostname})`);
            return null;
        }
        const contentType = (response.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html") || contentType.includes("application/json") ||
            contentType.includes("application/xml") || contentType.includes("mpegurl")) return null;

        const contentLength = Number(response.headers.get("content-length") || 0);
        const max = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (contentLength > max) {
            console.warn("⚠️ Медиа превышает допустимый размер.");
            return null;
        }

        const buff = new Uint8Array(await response.arrayBuffer());
        const min = isVideo ? MIN_VIDEO_BYTES : MIN_IMAGE_BYTES;
        if (buff.byteLength < min || buff.byteLength > max) return null;

        const detected = detectMediaMime(buff);
        if (!detected || detected.kind !== (isVideo ? "video" : "image")) {
            console.warn("⚠️ Файл не прошёл проверку сигнатуры медиа.");
            return null;
        }
        if (contentType && !contentType.includes(detected.mime.split("/")[1]) &&
            !(detected.mime === "video/mp4" && contentType.includes("octet-stream"))) {
            console.warn(`⚠️ MIME не совпадает с содержимым: ${contentType} / ${detected.mime}`);
        }
        if (detected.kind === "image" && await isQrCodeImage(buff)) {
            console.warn("⏭️ QR-код/служебное изображение отклонено; вложение не отправляется.");
            return null;
        }
        console.log(`✅ Проверен оригинал: ${detected.mime}, ${Math.round(buff.byteLength / 1024)} КБ`);
        return buff;
    } catch (e: any) {
        console.warn(`⚠️ Ошибка скачивания медиа: ${e?.name || "network"}`);
        return null;
    } finally {
        clearTimeout(timeoutId);
    }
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
        console.log(`   📐 Ресайз: ${maxW}x${newH}`);
        return out;
    } catch (e) {
        console.log("⚠️ Ресайз не удался, отправляем как есть.");
        return bytes;
    }
}

function fixTruncated(text: string, sourceText: string): string {
    const trimmed = text.trim();
    if (!trimmed) return trimmed;
    const lastWord = trimmed.split(/\s+/).pop()?.toLowerCase() || "";
    const badEndings = ["то", "на", "в", "с", "и", "но", "за", "из", "от", "до", "для", "при", "под", "над", "о", "у"];
    if (badEndings.includes(lastWord)) {
        const sourceWords = sourceText.split(/\s+/);
        const idx = sourceWords.findIndex(w => w.toLowerCase() === lastWord);
        if (idx >= 0 && idx + 1 < sourceWords.length) {
            const nextWord = sourceWords[idx + 1].replace(/[^а-яёa-z0-9.,!?]/gi, "");
            if (nextWord) return trimmed + " " + nextWord;
        }
    }
    return trimmed;
}

function truncateByWord(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    const sliced = text.slice(0, maxLength);
    const lastSpace = sliced.lastIndexOf(" ");
    if (lastSpace > 10) return sliced.slice(0, lastSpace).trim();
    return sliced.trim();
}

function truncateBySentence(text: string, maxWords: number): string {
    const words = text.split(/\s+/);
    if (words.length <= maxWords) return text;
    const sliced = words.slice(0, maxWords).join(" ");
    const lastPunct = Math.max(sliced.lastIndexOf("."), sliced.lastIndexOf("!"), sliced.lastIndexOf("?"));
    if (lastPunct > 20) return sliced.slice(0, lastPunct + 1).trim();
    return sliced.trim();
}

function extractVideoFromHtml(html: string): string[] {
    const urls: string[] = [];
    // Only direct video elements or explicitly typed video sources.
    // Generic iframe embeds can point to unrelated players, ads, or previews.
    for (const match of html.matchAll(/<(?:video|source)\b[^>]*>/gi)) {
        const tag = match[0];
        const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1] || "";
        const type = tag.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() || "";
        if (!src || isTrashUrl(src) || isNonEditorialMediaUrl(src)) continue;
        if (type.startsWith("video/") || /\.(?:mp4|webm|mov)(?:[?#]|$)/i.test(src)) urls.push(src);
    }
    return [...new Set(urls)];
}

function extractImgFromHtml(html: string): string[] {
    const urls: string[] = [];
    for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
        const tag = match[0];
        const src = tag.match(/\bsrc=["']([^"']+)["']/i)?.[1] || "";
        const meta = [tag.match(/\bclass=["']([^"']+)["']/i)?.[1] || "", tag.match(/\balt=["']([^"']+)["']/i)?.[1] || "", tag.match(/\btitle=["']([^"']+)["']/i)?.[1] || ""].join(" ").toLowerCase();
        if (!src || isTrashUrl(src) || isNonEditorialMediaUrl(src)) continue;
        if (/(?:logo|avatar|icon|sprite|favicon|qr|barcode|banner|placeholder|social|share|advert|promo)/i.test(meta)) continue;
        urls.push(src);
    }
    return [...new Set(urls)];
}

async function fetchWikipediaSummary(query: string): Promise<string> {
    if (!query || query.length < 3) return "";
    try {
        const url = `https://ru.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json`;
        const res = await fetch(url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) return "";
        const data = await res.json();
        const first = data?.query?.search?.[0];
        if (!first?.title) return "";
        const summaryUrl = `https://ru.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&titles=${encodeURIComponent(first.title)}&format=json`;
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

function isTechnicalFilename(name: string): boolean {
    const low = name.toLowerCase();
    if (/^(?:img|dsc|pano|panoramio|photo|pic|image|file|unnamed|apx|b)[\s._-]?\d*/i.test(low)) return true;
    if (/^(?:architecture|geometry|building|house|street|bridge|park|metro|station)[\s._-]?/i.test(low)) return true;
    if (/^[0-9a-f]{8,}/i.test(low)) return true;
    if (/^\d{4,}/.test(low)) return true;
    if (/^\d{2,}\.\d{2,}\.\d{4}/.test(low)) return true;
    if (/^[\s._-]+$/.test(low)) return true;
    return false;
}

async function fetchWikimediaItems(): Promise<any[]> {
    const items: any[] = [];
    const seen = new Set<string>();
    const now = Date.now();
    const repeatMs = COMMONS_REPEAT_DAYS * 24 * 60 * 60 * 1000;
    const seenMap: Record<string, number> = ((await kv.get(["cityframe", "commons_seen"])).value as Record<string, number>) || {};
    for (const category of COMMONS_CATEGORIES) {
        try {
            const listUrl = `${COMMONS_API}?action=query&list=categorymembers&cmtitle=Category:${encodeURIComponent(category)}&cmtype=file&cmlimit=30&format=json`;
            const listRes = await fetch(listUrl, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(15000) });
            if (!listRes.ok) continue;
            const listData = await listRes.json();
            const members = listData?.query?.categorymembers || [];
            if (members.length === 0) continue;
            const titles = members.map((m: any) => m.title).join("|");
            const infoUrl = `${COMMONS_API}?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1200&format=json`;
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
                if (isTechnicalFilename(rawTitle)) continue;
                if (isLogoOrEmblemUrl(thumbUrl) || LOGO_EMBLEM_REGEX.test(rawTitle)) continue;
                const description = cleanText(extmeta.ImageDescription?.value || "");
                const artist = cleanText(extmeta.Artist?.value || "Wikimedia Commons");
                const license = cleanText(extmeta.LicenseShortName?.value || "CC");
                if (isGibberish(rawTitle) || !imageinfo.url) continue;
                const normTitle = normalizeCommonsTitle(rawTitle);
                const postKey = `commons_${category}_${simpleHash(imageinfo.url)}`;
                if (seen.has(postKey)) continue;
                const lastSeen = seenMap[normTitle] || 0;
                if (lastSeen && (now - lastSeen) < repeatMs) continue;
                seen.add(postKey);
                let wikiSummary = "";
                const cleanQuery = rawTitle.replace(/[_]/g, " ").replace(/\s+\d+$/, "").slice(0, 60);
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
                    normTitle,
                    postDate: Date.now() - items.length * 3600000,
                    credit: `Фото: Wikimedia Commons / ${artist} (${license})`
                });
            }
        } catch (e) {}
    }
    return items;
}

async function markCommonsSeen(normTitle: string) {
    const seenMap: Record<string, number> = ((await kv.get(["cityframe", "commons_seen"])).value as Record<string, number>) || {};
    seenMap[normTitle] = Date.now();
    const entries = Object.entries(seenMap).sort((a, b) => b[1] - a[1]).slice(0, 800);
    await kv.set(["cityframe", "commons_seen"], Object.fromEntries(entries), { expireIn: META_TTL_MS });
}

async function fetchTelegramLiveFeed(): Promise<any[]> {
    const liveItems: any[] = [];
    const now = Date.now();
    await Promise.allSettled(TG_LIVE_CHANNELS.map(async (ch) => {
        try {
            const res = await fetch(`https://t.me/s/${ch}`, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
            if (!res.ok) return;
            const html = await res.text();
            const posts = html.match(/<div class="tgme_widget_message_wrap[\s\S]*?(?=<div class="tgme_widget_message_wrap|$)/g) || [];
            for (const post of posts.slice(-15).reverse()) {
                const postDateMatch = post.match(/<time[^>]+datetime="([^"]+)"/i);
                if (!postDateMatch) continue;
                const postDate = Date.parse(postDateMatch[1]);
                if (isNaN(postDate) || (now - postDate) > MAX_POST_AGE_MS) continue;
                const textRaw = cleanText(post.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "");
                if (!textRaw || textRaw.length < 50 || textRaw.length > 2000) continue;
                if (isGibberish(textRaw)) continue;
                if (isAdvertisement(textRaw) || AD_HARD_REGEX.test(post)) continue;
                if (BORING_TOPICS.some(r => r.test(textRaw))) continue;
                const sanitized = cleanText(textRaw);
                if (isAdvertisement(sanitized)) continue;
                if (LOGO_EMBLEM_REGEX.test(sanitized) && /(?:логотип|эмблем|герб)/i.test(sanitized)) continue;

                const isSafe = SAFE_TG_CHANNELS.has(ch);
                const isUnofficial = UNOFFICIAL_TG_CHANNELS.has(ch);
                const watermarkRisk = !isSafe && isUnofficial && (
                    WATERMARK_RISK_REGEX.test(textRaw) ||
                    WATERMARK_RISK_REGEX.test(post)
                );
                if (watermarkRisk) {
                    console.log(`⚠️ Водяной знак в @${ch} — медиа не прикрепляем, только текст.`);
                }

                const firstSentence = sanitized.split(/(?<=[.!?])\s/)[0] || sanitized;
                let truncatedTitle = firstSentence;
                if (truncatedTitle.trim().length < 15) truncatedTitle = sanitized;
                const postIdMatch = post.match(/data-post="([^"]+)"/i);
                const postKey = postIdMatch ? postIdMatch[1] : "tg_" + simpleHash(sanitized);
                const sourcePage = `https://t.me/${postKey}`;

                let images: string[] = [];
                let videos: string[] = [];
                if (isTelegramMediaSourceAllowed(ch) && !watermarkRisk && !NO_MEDIA_CHANNELS.has(ch)) {
                    // Telegram's explicit photo wrapper is the post attachment.
                    // Generic <img> tags also include avatars and interface images.
                    images = [...post.matchAll(/<a[^>]+class="tgme_widget_message_photo_wrap[^"]*"[^>]+style="[^"]*background-image:\s*url\(['"]?([^'")]+)['"]?\)/gi)]
                        .map(m => m[1])
                        .filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u) && !isNonEditorialMediaUrl(u));
                    if (!NO_VIDEO_CHANNELS.has(ch)) {
                        videos = [...new Set([
                            ...extractVideoFromHtml(post),
                            ...[...post.matchAll(/https:\/\/cdn\d*\.telesco\.pe\/file\/[^\s"'<>]+?\.(?:mp4|webm)(?:\?[^\s"'<>]*)?/gi)].map(m => m[0])
                        ])].filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u) && !isNonEditorialMediaUrl(u));
                    }
                    if (FIRST_MEDIA_ONLY_CHANNELS.has(ch)) {
                        images = images.slice(0, 1);
                        videos = videos.slice(0, 1);
                    }
                }
                videos = [...new Set(videos)];
                const mediaUrls: any[] = [];
                const uniqueImages = [...new Set(images)];
                videos.forEach(url => mediaUrls.push({ mediaUrl: url, mediaType: "video", sourceName: ch, sourceType: "tg", sourcePage }));
                uniqueImages.forEach(url => mediaUrls.push({ mediaUrl: url, mediaType: "image", sourceName: ch, sourceType: "tg", sourcePage }));

                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        liveItems.push({
                            title: truncatedTitle, desc: sanitized,
                            mediaUrl: media.mediaUrl, mediaType: media.mediaType,
                            sourceName: media.sourceName, sourceType: media.sourceType,
                            sourcePage: media.sourcePage, mediaCredit: `Источник фото/видео: официальный канал @${ch}`, mediaOrigin: "telegram-official", postKey, postDate
                        });
                    });
                } else {
                    liveItems.push({
                        title: truncatedTitle, desc: sanitized,
                        mediaUrl: null, mediaType: "none",
                        sourceName: ch, sourceType: "tg", sourcePage, postKey, postDate
                    });
                }
            }
        } catch (e) {}
    }));
    return liveItems;
}

async function fetchRssFeeds(): Promise<any[]> {
    const items: any[] = [];
    const now = Date.now();
    await Promise.allSettled(NEWS_FEEDS.map(async (feed) => {
        try {
            const res = await fetch(feed.url, { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10000) });
            if (!res.ok) return;
            const xml = await res.text();
            for (const raw of (xml.match(/<item[\s\S]*?<\/item>/gi) || []).slice(0, 15)) {
                const pubDateMatch = raw.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
                if (!pubDateMatch) continue;
                const pubDate = Date.parse(pubDateMatch[1]);
                if (isNaN(pubDate) || (now - pubDate) > MAX_POST_AGE_MS) continue;
                const title = cleanText(raw.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "");
                const descHtml = raw.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? "";
                const desc = cleanText(descHtml);
                const link = cleanText(raw.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? "");
                if (isGibberish(title) || isGibberish(desc)) continue;
                if (isAdvertisement(`${title} ${desc}`) || AD_HARD_REGEX.test(raw)) continue;
                if (BORING_TOPICS.some(r => r.test(`${title} ${desc}`))) continue;
                if (!title || desc.length < 30) continue;
                if (LOGO_EMBLEM_REGEX.test(desc) && /(?:логотип|эмблем|герб)/i.test(desc)) continue;

                const isMoscowFeed = ["mos.ru", "mos.ru/news", "m24", "mskagency", "Вечерняя Москва", "360.ru", "mosregtoday", "riamo", "govoritmoskva"].includes(feed.name);
                const isNationalFeed = NATIONAL_FEED_NAMES.has(feed.name);
                const fullText = `${title} ${desc}`;
                if (!isMoscowFeed && !isNationalFeed && !MOSCOW_REGEX.test(fullText) && !MOSCOW_ANCHOR_REGEX.test(fullText)) continue;

                const postKey = `${feed.name.toLowerCase()}_${simpleHash(title + link)}`;
                const skipVideo = NO_VIDEO_CHANNELS.has(feed.name) || NO_MEDIA_CHANNELS.has(feed.name);
                const skipAllMedia = NO_MEDIA_CHANNELS.has(feed.name);
                const watermarkRisk = WATERMARK_RISK_REGEX.test(fullText) || WATERMARK_RISK_REGEX.test(descHtml);

                const htmlVideos = (skipVideo || watermarkRisk) ? [] : extractVideoFromHtml(descHtml);
                const htmlImgs = (skipAllMedia || watermarkRisk) ? [] : extractImgFromHtml(descHtml);

                const enclosureAttrs = raw.match(/<enclosure\b([^>]*)\/?>/i)?.[1] || "";
                const enclosureUrl = enclosureAttrs.match(/url=["']([^"']+)["']/i)?.[1] || "";
                const enclosureType = enclosureAttrs.match(/type=["']([^"']+)["']/i)?.[1] || "";
                const mediaContents = [...raw.matchAll(/<media:content\b([^>]*)\/?>/gi)];
                const parsedMediaContents = mediaContents.map(m => {
                    const url = m[1].match(/url=["']([^"']+)["']/i)?.[1] || "";
                    const type = m[1].match(/type=["']([^"']+)["']/i)?.[1] || "";
                    return { url, type };
                }).filter(x => x.url && !isTrashUrl(x.url) && !isLogoOrEmblemUrl(x.url));

                const mediaImages = (skipAllMedia || watermarkRisk) ? [] : parsedMediaContents
                    .filter(x => x.type.startsWith("image/") || /\.(?:jpe?g|png|webp|gif)(?:\?|#|$)/i.test(x.url)).map(x => x.url);
                const mediaVideos = (skipVideo || watermarkRisk) ? [] : parsedMediaContents
                    .filter(x => x.type.startsWith("video/") || /\.(?:mp4|m3u8|mov)(?:\?|#|$)/i.test(x.url)).map(x => x.url);
                const enclosureImg = (!skipAllMedia && !watermarkRisk && enclosureType.startsWith("image/") && !isLogoOrEmblemUrl(enclosureUrl)) ? enclosureUrl : null;
                const enclosureVideo = (!skipVideo && !watermarkRisk && enclosureType.startsWith("video/") && !isLogoOrEmblemUrl(enclosureUrl)) ? enclosureUrl : null;
                const mediaThumbnail = (!skipAllMedia && !watermarkRisk) ? raw.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] : null;
                const safeThumb = mediaThumbnail && !isLogoOrEmblemUrl(mediaThumbnail) ? mediaThumbnail : null;

                let uniqueImages = [...new Set([enclosureImg, ...mediaImages, safeThumb, ...htmlImgs]
                    .filter((u): u is string => typeof u === "string" && !!u)
                    .filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u)))];
                let uniqueVideos = [...new Set([enclosureVideo, ...mediaVideos, ...htmlVideos]
                    .filter((u): u is string => typeof u === "string" && !!u)
                    .filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u)))];

                // If the feed omits media, inspect the exact article page for its
                // original Open Graph, JSON-LD, and direct media assets.
                let articleMedia: any[] = [];
                if (link && uniqueImages.length === 0 && uniqueVideos.length === 0 && !watermarkRisk) {
                    try {
                        const articleResponse = await fetch(link, {
                            headers: { "User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml" },
                            signal: AbortSignal.timeout(12000),
                            redirect: "follow"
                        });
                        if (articleResponse.ok) {
                            const articleHtml = (await articleResponse.text()).slice(0, 2_500_000);
                            articleMedia = extractArticleMedia(articleHtml, articleResponse.url || link, feed.name, postKey, pubDate);
                            console.log(`🔎 ${feed.name}: медиа со страницы статьи — ${articleMedia.length}`);
                        }
                    } catch (e) {
                        console.log(`⚠️ Не удалось проверить страницу статьи: ${feed.name}`);
                    }
                }

                const mediaUrls: any[] = [];
                uniqueVideos.forEach(v => mediaUrls.push({ mediaUrl: v, mediaType: "video", sourceName: feed.name, sourceType: "rss", sourcePage: link, postKey, postDate: pubDate }));
                uniqueImages.forEach(i => mediaUrls.push({ mediaUrl: i, mediaType: "image", sourceName: feed.name, sourceType: "rss", sourcePage: link, postKey, postDate: pubDate }));
                articleMedia.forEach(m => mediaUrls.push(m));
                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        items.push({
                            title: title.slice(0, 100), desc,
                            mediaUrl: media.mediaUrl, mediaType: media.mediaType,
                            mediaPriority: media.mediaPriority,
                            mediaOrigin: media.mediaOrigin || "feed-attachment",
                            sourceName: feed.name, sourceType: "rss",
                            sourcePage: link, postKey, postDate: pubDate
                        });
                    });
                } else {
                    items.push({
                        title: title.slice(0, 100), desc,
                        mediaUrl: null, mediaType: "none",
                        sourceName: feed.name, sourceType: "rss",
                        sourcePage: link, postKey, postDate: pubDate
                    });
                }
            }
        } catch (e) {}
    }));
    return items;
}


async function searchCommonsImageForStory(item: any): Promise<any | null> {
    const headlineTerms = [...new Set((cleanText(String(item.title || "")).toLowerCase().match(/[а-яёa-z]{4,}/g) || [])
        .filter((word: string) => !new Set(["это","как","что","для","при","после","перед","между","будет","стали","может","могут","который","которая","которые","россии","россия","москве","москва","человек","людей","тысяч","миллион","стадии","крайней","игровой","зависимости","сообщили","сегодня","вчера","года","лет","the","and","with","from"]).has(word)))].slice(0, 7);
    if (headlineTerms.length < 2) return null;
    const terms = headlineTerms;
    const searchUrl = new URL(COMMONS_API);
    searchUrl.search = new URLSearchParams({action:"query",generator:"search",gsrsearch:"filetype:bitmap " + terms.join(" "),gsrnamespace:"6",gsrlimit:"12",prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"1200",format:"json"}).toString();
    try {
        const response = await fetch(searchUrl, {headers:{"User-Agent":USER_AGENT},signal:AbortSignal.timeout(15000)});
        if (!response.ok) return null;
        const data = await response.json();
        for (const page of Object.values<any>(data?.query?.pages || {})) {
            const info = page?.imageinfo?.[0];
            if (!info?.thumburl) continue;
            const title = cleanText(String(page.title || "").replace(/^File:/i, ""));
            const meta = info.extmetadata || {};
            const description = cleanText(meta.ImageDescription?.value || "");
            if (!hasStrongCommonsTitleMatch(String(item.title || ""), title)) continue;
            if (isLogoOrEmblemUrl(info.thumburl) || LOGO_EMBLEM_REGEX.test(title)) continue;
            if (WATERMARK_RISK_REGEX.test(title) || WATERMARK_RISK_REGEX.test(description)) continue;
            const license = cleanText(meta.LicenseShortName?.value || "");
            const licenseUrl = cleanText(meta.LicenseUrl?.value || "");
            if (!isAllowedCommonsLicense(license)) continue;
            const artist = cleanText(meta.Artist?.value || "Wikimedia Commons");
            const filePage = "https://commons.wikimedia.org/wiki/" + encodeURIComponent(String(page.title || "").replace(/ /g, "_"));
            return {mediaUrl:info.thumburl,mediaType:"image",sourceName:"Wikimedia Commons (тематический поиск)",sourceType:"commons-search",sourcePage:item.sourcePage,mediaOrigin:filePage,mediaLicense:license,mediaLicenseUrl:licenseUrl,mediaCredit:"Фото: Wikimedia Commons / " + artist + " (" + license + ")",postKey:item.postKey,postDate:item.postDate,mediaPriority:20};
        }
    } catch (error) {
        console.log("⚠️ Тематический поиск Wikimedia Commons не удался: " + String(error).slice(0,180));
    }
    return null;
}

async function getImageDifferenceHash(bytes: Uint8Array): Promise<string | null> {
    try {
        const image = await Image.decode(bytes);
        image.resize(9, 8);
        let hash = 0n;
        for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
                const left = image.getRGBAAt(x, y);
                const right = image.getRGBAAt(x + 1, y);
                const leftLuma = 0.299 * left[0] + 0.587 * left[1] + 0.114 * left[2];
                const rightLuma = 0.299 * right[0] + 0.587 * right[1] + 0.114 * right[2];
                hash = (hash << 1n) | (leftLuma > rightLuma ? 1n : 0n);
            }
        }
        return hash.toString(16).padStart(16, "0");
    } catch {
        return null;
    }
}

function getMediaPacket(item: any, candidates: any[], preferredType: "image" | "video" = "video"): any[] {
    const packet: any[] = [];
    const seen = new Set<string>();
    if (!item.postKey) return [];
    // Require both the stable post key and the exact originating page.
    // This prevents a media candidate from another source/post being borrowed
    // even if two feeds happen to produce the same key.
    const samePost = candidates.filter(c =>
        c.postKey === item.postKey &&
        !!item.sourcePage &&
        !!c.sourcePage &&
        c.sourcePage === item.sourcePage
    ).sort((a, b) => (a.mediaPriority ?? 99) - (b.mediaPriority ?? 99));
    // RSS page scraping can collect gallery tiles, recommendations and author portraits.
    // Keep only explicit feed attachments and primary article metadata; discard generic page images.
    const eligible = item.sourceType === "rss"
        ? samePost.filter(c => c.mediaOrigin !== "article-page")
        : samePost;
    const videos = eligible.filter(c => c.mediaType === "video");
    const imgs = eligible.filter(c => c.mediaType === "image");
    const ordered = preferredType === "video" ? [...videos, ...imgs] : [...imgs, ...videos];
    const sourceName = String(item.sourceName || "");
    const packetLimit = getMediaPacketLimit(sourceName, MEDIA_PACKET_MAX);
    const selectedTypes = new Set<string>();
    for (const c of ordered) {
        if (!c.mediaUrl || isTrashUrl(c.mediaUrl) || isLogoOrEmblemUrl(c.mediaUrl)) continue;
        if (seen.has(c.mediaUrl) || !canAddMediaType(c.mediaType, [...selectedTypes])) continue;
        seen.add(c.mediaUrl);
        selectedTypes.add(c.mediaType);
        packet.push(c);
        if (packet.length >= packetLimit) break;
    }
    return packet;
}

function sanitizeEditorialPostText(input: string): string {
    let value = String(input || "").replace(/\r\n/g, "\n").trim();
    value = value.replace(/^\s*(?:<b>)?ГОРОД\s+В\s+КАДРЕ(?:<\/b>)?\s*(?:[—–:|·]\s*)?(?:\n+|$)/i, "");
    const publisher = "(?:SHOT|Mash|Baza|Readovka|112|Осторожно\\s*,?\\s*новости|РИА\\s*Новости|ТАСС|Интерфакс|РБК|Медуза|The\\s*Bell)";
    const attribution = new RegExp("\\s*,?\\s*(?:как\\s+)?(?:сообщает|пишет|переда[её]т|уточняет|рассказывает|отмечает|утверждает)\\s+(?:(?:издание|телеканал|телеграм-?канал|канал)\\s+)?"+publisher+"\\b", "gi");
    value = value.replace(attribution, "");
    const prefixAttribution = new RegExp("(?:по\\s+данным|по\\s+информации|как\\s+сообщает|как\\s+пишет)\\s+(?:(?:издания|телеканала|телеграм-?канала|канала)\\s+)?"+publisher+"\\s*[,—–:]?\\s*", "gi");
    value = value.replace(prefixAttribution, "");
    const sourceLine = new RegExp("^\\s*(?:источник|источник новости)\\s*:\\s*"+publisher+"\\s*$", "gim");
    value = value.replace(sourceLine, "");
    const inlineSource = new RegExp("\\s*(?:\\(|—|,)?\\s*(?:источник|источник новости)\\s*:\\s*" + publisher + "\\s*\\)?\\.?", "gi");
    value = value.replace(inlineSource, "");
    return value.replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;!?])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}

async function formatCityPost(title: string, desc: string, isHistorical = false, editorialBrief = "", voiceGuide = ""): Promise<{ text: string; importance: number; hashtag: string }> {
    try {
        if (isAdvertisement(`${title} ${desc}`)) return { text: "", importance: 0, hashtag: "" };

        const histInstruction = isHistorical
            ? `\nВНИМАНИЕ: ЭТО ИСТОРИЧЕСКАЯ СВОДКА / АРХИВ. Обязательно начни строго с «🏛️ История Москвы.».`
            : "";

        const prompt = `Ты — редактор живого городского медиа «ГОРОД В КАДРЕ». Это не газетная сводка и не автоматический пересказ источника. У текста должен быть человеческий голос: наблюдательный, любопытный, понятный, иногда с лёгкой иронией. Пиши так, будто редактор нашёл интересную историю и рассказывает её читателю, а не переписывает ленту агентства.

Не начинай все публикации одинаково. Не обязателен эмодзи в заголовке; если он нужен — только один уместный. Заголовок может быть коротким наблюдением, контрастом, неожиданной деталью или конкретным фактом. Не используй кликбейт и не обещай того, чего нет в материале. Абзацы разделяй пустой строкой.

${EDITORIAL_STYLE_GUIDE}

РЕДАКЦИОННЫЕ ТЕМЫ:
- Городская жизнь: транспорт, улицы, дворы, ЖКХ, стройки, необычные места и изменения.
- Необычные городские истории, находки, животные, люди, курьёзы и вирусные видео.
- Культура, события, выставки, прогулки, еда и городские открытия.
- Практичная повседневность: погода, здоровье, цены, жильё, работа, сервисы и полезные изменения правил.
- Наука, технологии, гаджеты и неожиданные факты для широкой аудитории.
- Федеральные и мировые темы — только если они действительно цепляют широкую аудиторию; не превращай канал в политическую сводку.
- Чередуй городские новости, полезные факты, человеческие истории, лёгкие курьёзы и действительно важные события.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.${histInstruction}

ИСХОДНАЯ НОВОСТЬ:
${title}
${desc}

РЕШЕНИЕ AI-РЕДАКТОРА ПО ЭТОЙ НОВОСТИ:
${editorialBrief || "Самостоятельно выбери самый интересный и честный угол подачи по исходным фактам."}
${voiceGuide ? "СТИЛЬ ПОДАЧИ ДЛЯ ЭТОГО ТИПА НОВОСТИ:\\n" + voiceGuide : ""}
Используй этот угол как редакционную подсказку, но не добавляй факты, которых нет в исходнике.

ПРАВИЛА РЕДАКЦИОННОЙ ПОДАЧИ:
1. Не делай из каждого материала короткую новостную сводку только ради шаблона. Не подгоняй все публикации под один объём. Срочное событие — коротко, только подтверждённая суть. Простая новость — столько текста, сколько нужно, чтобы ясно объяснить событие. Необычная, человеческая или городская история может быть заметно подробнее, если в исходнике есть фактура. Не сокращай важные обстоятельства ради формального лимита слов и не растягивай слабый материал ради объёма.
2. Не копируй формулировки источника, но сохраняй его фактическое содержание. Сначала определи, что именно произошло и какие детали делают историю интересной. Затем выбери естественный угол и расскажи: конкретная деталь или событие → необходимые обстоятельства → результат или значение для читателя. Не заменяй факты красивой подводкой. Не добавляй искусственную мораль и не повторяй одну мысль разными словами.
3. Выбери естественную конструкцию, подходящую именно этой истории. Чередуй:
   - короткая заметка: один сильный факт и одна строка контекста;
   - мини-история: необычная деталь → что произошло → чем закончилось;
   - человеческая история: человек или группа людей в центре, без выдуманных чувств;
   - городское наблюдение: конкретная сцена, место или деталь, которую читатель мог не замечать;
   - полезное изменение: что меняется, кого касается и с какого момента;
   - простое объяснение: что произошло и почему это важно обычному человеку;
   - культурная/досуговая находка: что интересного и в чём особенность;
   - срочное сообщение: подтверждённые факты и последствия без шуток.
   Не называй формат в самом посте и не вставляй декоративные рубрики. Не делай каждый текст из трёх абзацев: иногда достаточно двух предложений, иногда нужна полноценная история.
4. Заголовок должен быть самостоятельным и конкретным, а не просто пересказом источника. Всегда ставь заголовок отдельной первой строкой, затем пустую строку и основной текст. Заголовок оформляй HTML-тегом <b>; не выделяй жирным весь текст. Допустим один уместный тематический эмодзи перед заголовком. Основной текст дели на короткие смысловые абзацы по 1–3 предложения; не отправляй длинную сплошную стену текста. Допустимы только поддерживаемые HTML-теги <b> и <i>.
5. Эмодзи — необязательный инструмент, а не обязательный шаблон. Не ставь их в каждый абзац и не используй одинаковые комбинации подряд.
6. Не добавляй название канала, название рубрики, хэштеги или декоративные разделители в тело сообщения. Отправляемый текст начинается сразу с заголовка или первой фразы.
7. Не заканчивай публикацию пустым советом или очевидной моралью. Запрещены общие хвосты вроде «стоит учитывать это при выборе маршрута», «это напоминает о важности», «счёт идёт не на месяцы, а на дни», если исходник не содержит конкретного практического действия или вывода.
8. Канал должен звучать как живая городская редакция: конкретно, естественно, с любопытством к людям и повседневной жизни. Не превращай исходную заметку в нейтральную сводку из двух абзацев и безликую агентскую сводку, но и не изображай остроумие любой ценой. Редакторская ценность — это точная деталь, понятный контекст, человеческий масштаб, неожиданное сопоставление или ясное объяснение, а не выдуманная шутка. Если исходник не даёт дополнительного угла, честно и интересно изложи сам факт, не выдумывая украшений.
9. Для ЧП, трагедий и официальных решений — спокойно, ясно и без шуток. Для лайфстайла, животных, необычных мест и городских наблюдений — свободнее и живее.
10. ФАКТИЧЕСКАЯ ТОЧНОСТЬ ВАЖНЕЕ КРАСИВОГО ТЕКСТА. Перед написанием мысленно составь список фактов исходника и проверь, что важные пункты сохранены. Не теряй конкретные суммы, цены, даты, сроки, имена, названия мест и организаций, участников, причины спора, суть решения и итог события, если они присутствуют в исходнике. Не заменяй точную сумму словами «крупный долг», а конкретное обстоятельство — общей фразой. Не выдумывай факты, цифры, цитаты, последствия, географию, мотивы, эмоции и детали. Не выдавай предположение за установленный факт. Если ключевой детали нет в исходнике, не додумывай её и не создавай ложное впечатление, будто она известна. Если фактуры недостаточно для честной публикации — верни пустой текст.
11. Не используй канцелярит и фразы: «свидетельствует о», «важны для истории», «стоит отметить», «таким образом», «подробности на сайте», «читайте на сайте», «узнайте больше».
12. Никогда не упоминай в публикации название СМИ, Telegram-канала или автора исходной перепечатки: SHOT, Mash, Baza, Readovka и любые другие редакции. Не используй «сообщает», «пишет», «по данным», «как передаёт» с названием источника. Источники остаются только во внутренней редакционной проверке. Перепиши материал самостоятельным текстом на основе проверенных фактов; если фактуры недостаточно — верни пустой текст.
13. В срочных новостях и ЧП вопросов не добавляй. В лайфстайле и необычных историях можно один короткий естественный вопрос, если он действительно вовлекает.
14. importance — редакционная оценка от 1 до 10: 9–10 — срочно/очень значимо; 7–8 — сильная и интересная новость; 6 — годная публикация при наличии конкретики; 1–5 — не публиковать.
15. Если исходник — реклама, партнёрка или промо, верни пустой текст и importance 0.
16. Чередуй подачу, не используй один шаблон подряд, не копируй ритм предыдущих публикаций и не делай разнообразие искусственной целью. Не начинай каждый текст с одинаковой интриги, вопроса или конструкции «в ... произошло». Не заканчивай каждый пост шуткой, моралью или риторическим вопросом. Пусть форма определяется самой историей.
17. НЕ ПРИДУМЫВАЙ «ЖИВОСТЬ». Запрещены натянутые шутки, псевдоирония, саркастические приписки и сравнения, которых нет в фактуре: например, фразы вроде «взрослый рядом выглядит ещё внушительнее», «как небольшой отпуск», «вот это сюрприз» и подобные авторские украшения. Не приписывай людям мысли и чувства. Лёгкая ирония допустима только тогда, когда она естественно вытекает из самого события и не искажает его.
18. СОХРАНЯЙ СУТЬ И ДЕТАЛИ. Если в исходнике есть конкретная цена или сумма, укажи её в заголовке либо в тексте. Если описано судебное дело — объясни, кто с кем спорил, из-за чего, какое решение принято и в чью пользу, насколько это подтверждено исходником. Если речь о заведении или услуге — сохрани название, место, предмет новости и точную стоимость/условия. Не своди историю к общим словам вроде «суд взыскал деньги» или «услуга оказалась дорогой», когда исходник содержит конкретику.
19. ЗАГОЛОВОК ДОЛЖЕН ДАВАТЬ ПОНЯТЬ, ЧТО ИМЕННО ПРОИЗОШЛО. Используй конкретное событие, объект, сумму, место или необычную деталь. Не подменяй смысл общим эмоциональным крючком. Не усиливай заголовок сверх того, что подтверждает исходник.
20. ПЕРЕД ОТВЕТОМ СДЕЛАЙ ТИХУЮ ПРОВЕРКУ: (а) сохранены ли ключевые факты и цифры; (б) не потерялись ли причина и результат; (в) нет ли повторов; (г) нет ли выдуманной шутки, эмоции или сравнения; (д) звучит ли текст естественно, как сообщение живой городской редакции. Если любой факт искажен или украшение не помогает понять историю — перепиши.

Верни ТОЛЬКО JSON:
{"text":"...","importance":7,"hashtag":""}`;

        const aiProviders = [
            { name: "CheapDev (DeepSeek V4 Pro)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4-pro", type: "openai" },
            { name: "CheapDev (DeepSeek V4.1 Flash)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4.1-flash", type: "openai" },
            { name: "AnyModel (Nemotron)", url: "https://anymodel.org/v1/chat/completions", key: ANYMODEL_API_KEY, model: "nvidia/llama-3.1-nemotron-70b-instruct", type: "openai" },
            { name: "Официальный Gemini", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", key: GEMINI_API_KEY, model: "gemini-2.5-flash", type: "google" }
        ];

        let llmResult: any = null;
        for (const provider of aiProviders) {
            if (!provider.key || provider.key === "") continue;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    let bodyPayload: any;
                    let headers: any = { "Content-Type": "application/json" };
                    if (provider.type === "google") {
                        bodyPayload = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        bodyPayload = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.65 };
                    }
                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });
                    if (r.ok) {
                        const j = await r.json();
                        let rawText = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = rawText.match(/\{[\s\S]*\}/);
                        if (match) {
                            const parsed = JSON.parse(match[0]);
                            const candidateText = sanitizeEditorialPostText(String(parsed?.text || ""));
                            const importance = Number(parsed?.importance);
                            if (candidateText.length >= 30 && Number.isFinite(importance) && importance >= 1 && importance <= 10) {
                                llmResult = { ...parsed, text: candidateText };
                                console.log(`✅ Ответ от: ${provider.name}`);
                                break;
                            }
                        }
                    }
                } catch (e) {}
            }
            if (llmResult) break;
        }

        if (llmResult) {
            const rawText = String(llmResult.text ?? "").trim();
            const imp = Number(llmResult.importance);
            if (!rawText || (Number.isFinite(imp) && imp <= 0)) {
                return { text: "", importance: 0, hashtag: "" };
            }
            let textStr = sanitizeEditorialPostText(fixTruncated(rawText, desc));
            if (textStr.length < 30) return { text: "", importance: 0, hashtag: "" };
            if (isHistorical && !/^🏛️?\s*История/i.test(textStr)) {
                textStr = normalizeHistoricalText(textStr);
            }
            return {
                text: textStr,
                importance: Math.max(isHistorical ? 6 : 2, Math.min(10, Number.isFinite(imp) ? imp : 6)),
                hashtag: ""
            };
        }
        console.warn("⚠️ AI-редактор недоступен: исходник не публикуем без редакторской переработки.");
        return { text: "", importance: 0, hashtag: "" };
    } catch (e) {
        console.warn("⚠️ Ошибка редактора: исходник не публикуем без редакторской переработки.", e);
        return { text: "", importance: 0, hashtag: "" };
    }
}

async function formatHistoryPost(title: string, desc: string, wikiSummary: string): Promise<{ text: string; importance: number; hashtag: string }> {
    try {
        if (isAdvertisement(`${title} ${desc}`)) return { text: "", importance: 0, hashtag: "" };

        const prompt = `Ты — редактор канала «ГОРОД В КАДРЕ» о жизни Москвы. Пиши живо, как @mskint: коротко или длинно — сам решай по сути.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.

ИНФОРМАЦИЯ О МЕСТЕ (ЭТО ИСТОРИЧЕСКАЯ СВОДКА / АРХИВ):
Название: ${title}
Описание: ${desc}
Из Википедии: ${wikiSummary || "нет данных"}

ПРАВИЛА:
1. Один факт — одна мысль. Длина РАЗНАЯ: коротко (10-20 слов) или длинно (60-100 слов) — по сути.
2. НАЧНИ строго с «🏛️ История Москвы.». Потом — короткий цепляющий заголовок (до 7 слов), потом — суть.
3. НИКАКИХ фраз: «свидетельствует о», «важны для истории», «складывается из», «стоит отметить», «таким образом».
4. НЕ добавляй вопросов и призывов — только факт.
5. importance — от 1 до 10.
6. Без хэштегов.
7. Можно HTML <b>жирный</b> для ключевых дат/названий.

Верни ТОЛЬКО JSON:
{"text":"🏛️ История Москвы. Заголовок. Суть.","importance":6,"hashtag":""}`;

        const aiProviders = [
            { name: "CheapDev (DeepSeek V4.1 Flash)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4.1-flash", type: "openai" },
            { name: "CheapDev (DeepSeek V4 Pro)", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4-pro", type: "openai" },
            { name: "AnyModel (Nemotron)", url: "https://anymodel.org/v1/chat/completions", key: ANYMODEL_API_KEY, model: "nvidia/llama-3.1-nemotron-70b-instruct", type: "openai" },
            { name: "Официальный Gemini", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", key: GEMINI_API_KEY, model: "gemini-2.5-flash", type: "google" }
        ];

        let llmResult: any = null;
        for (const provider of aiProviders) {
            if (!provider.key || provider.key === "") continue;
            for (let attempt = 1; attempt <= 2; attempt++) {
                try {
                    let bodyPayload: any;
                    let headers: any = { "Content-Type": "application/json" };
                    if (provider.type === "google") {
                        bodyPayload = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        bodyPayload = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.7 };
                    }
                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });
                    if (r.ok) {
                        const j = await r.json();
                        let rawText = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = rawText.match(/\{[\s\S]*\}/);
                        if (match) {
                            const parsed = JSON.parse(match[0]);
                            const candidateText = String(parsed?.text || "").trim();
                            const importance = Number(parsed?.importance);
                            if (candidateText.length >= 30 && Number.isFinite(importance) && importance >= 1 && importance <= 10) {
                                llmResult = parsed;
                                console.log(`✅ Ответ от: ${provider.name}`);
                                break;
                            }
                        }
                    }
                } catch (e) {}
            }
            if (llmResult) break;
        }

        if (llmResult) {
            const rawText = String(llmResult.text ?? "").trim();
            const imp = Number(llmResult.importance);
            if (!rawText || (Number.isFinite(imp) && imp <= 0)) {
                return { text: "", importance: 0, hashtag: "" };
            }
            let textStr = fixTruncated(rawText, desc);
            textStr = normalizeHistoricalText(textStr);
            return {
                text: textStr,
                importance: Math.max(6, Math.min(10, Number.isFinite(imp) ? imp : 6)),
                hashtag: ""
            };
        }
        const safeTitle = cleanText(title).trim();
        const safeDesc = cleanText(desc).trim();
        if (!safeTitle || !safeDesc || isAdvertisement(safeTitle + " " + safeDesc)) return { text: "", importance: 0, hashtag: "" };
        return { text: "🏛️ <b>" + escapeHtml(safeTitle) + "</b>\n\n" + escapeHtml(safeDesc.slice(0, 650)), importance: 6, hashtag: "" };
    } catch (e) {
        const safeTitle = cleanText(title).trim();
        const safeDesc = cleanText(desc).trim();
        if (!safeTitle || !safeDesc || isAdvertisement(safeTitle + " " + safeDesc)) return { text: "", importance: 0, hashtag: "" };
        return { text: "🏛️ <b>" + escapeHtml(safeTitle) + "</b>\n\n" + escapeHtml(safeDesc.slice(0, 650)), importance: 6, hashtag: "" };
    }
}

async function uploadToMax(bytes: Uint8Array, type: "image" | "video"): Promise<string> {
    const detected = detectMediaMime(bytes);
    if (!detected || detected.kind !== type) throw new Error("Media signature/type mismatch");
    const upInit = await fetch(`${MAX_API}/uploads?type=${type}`, {
        method: "POST",
        headers: { "Authorization": MAX_BOT_TOKEN }
    });
    if (!upInit.ok) throw new Error(`MAX upload init failed: ${upInit.status} ${(await upInit.text()).slice(0, 200)}`);
    const initData = await upInit.json();
    if (!initData?.url) throw new Error("Upload URL error");
    const form = new FormData();
    form.append("data", new Blob([bytes], { type: detected.mime }), `file.${detected.ext}`);
    const res = await fetch(initData.url, {
        method: "POST",
        body: form,
        signal: AbortSignal.timeout(120000)
    });
    const responseText = await res.text();
    if (!res.ok) throw new Error(`MAX media upload failed: ${res.status} ${responseText.slice(0, 200)}`);
    let json: any = {};
    try { json = JSON.parse(responseText); } catch {}
    const photoTokens = json?.photos && typeof json.photos === "object" ? Object.values(json.photos) as any[] : [];
    const token = initData.token || json?.token || json?.photos?.photoIds?.token ||
        photoTokens.find((item: any) => item?.token)?.token ||
        json?.videos?.[0]?.token || json?.video?.token;
    if (!token) throw new Error("MAX upload returned no media token");
    return token;
}

async function sendPostToMax(text: string, media: Array<{ token: string; type: "image" | "video" }>) {
    const body: any = { text, format: "html", notify: true, disable_link_preview: true, attachments: media.map(item => ({ type: item.type, payload: { token: item.token } })) };
    const hasVideo = media.some(item => item.type === "video");
    const retryDelays = [2000, 4000, 8000, 12000, 16000];
    if (hasVideo) await new Promise(resolve => setTimeout(resolve, 2000));
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
            const res = await fetch(MAX_API + "/messages?chat_id=" + encodeURIComponent(TARGET_CHAT_ID), { method: "POST", headers: { "Content-Type": "application/json", "Authorization": MAX_BOT_TOKEN }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
            const responseText = await res.text();
            if (res.ok) {
                let responseData: any;
                try { responseData = JSON.parse(responseText); }
                catch {
                    console.error("🚨 MAX вернул успешный HTTP-статус, но ответ не является JSON. Публикация не подтверждена.");
                    return false;
                }
                const created = responseData?.message;
                const messageId = created?.body?.mid || created?.mid || "";
                const recipientChatId = created?.recipient?.chat_id;
                const recipientType = created?.recipient?.chat_type;
                if (!messageId) {
                    console.error("🚨 MAX вернул 2xx, но в ответе нет message.body.mid. Публикация не подтверждена.");
                    console.error("Ответ MAX: " + responseText.slice(0, 700));
                    return false;
                }
                if (String(recipientChatId ?? "") !== String(TARGET_CHAT_ID) || recipientType !== "channel") {
                    console.error(`🚨 MAX вернул сообщение, но получатель не совпадает с целевым каналом. Ожидался ${TARGET_CHAT_ID}/channel, получен ${recipientChatId ?? "нет ID"}/${recipientType ?? "нет типа"}; mid=${messageId}`);
                    return false;
                }

                // Read the created message back by its server-issued ID. A successful
                // POST response with a valid mid and matching channel is already an
                // acceptance; GET is an additional consistency check, not a reason
                // to resend and accidentally create a duplicate.
                try {
                    const verify = await fetch(MAX_API + "/messages/" + encodeURIComponent(messageId), {
                        headers: { "Authorization": MAX_BOT_TOKEN },
                        signal: AbortSignal.timeout(15000)
                    });
                    if (verify.ok) {
                        const verifyData = await verify.json();
                        const stored = verifyData?.message;
                        const storedMid = stored?.mid || stored?.body?.mid || "";
                        const storedChatId = verifyData?.recipient?.chat_id ?? verifyData?.message?.recipient?.chat_id;
                        const storedChatType = verifyData?.recipient?.chat_type ?? verifyData?.message?.recipient?.chat_type;
                        if (storedMid && storedMid !== messageId) {
                            console.error(`🚨 MAX read-back returned a different message ID: expected ${messageId}, got ${storedMid}`);
                            return false;
                        }
                        if (storedChatId != null && String(storedChatId) !== String(TARGET_CHAT_ID)) {
                            console.error(`🚨 MAX read-back recipient mismatch for mid=${messageId}: ${storedChatId}`);
                            return false;
                        }
                        if (storedChatType && storedChatType !== "channel") {
                            console.error(`🚨 MAX read-back is not a channel post for mid=${messageId}: ${storedChatType}`);
                            return false;
                        }
                        console.log(`✅ MAX подтвердил созданный пост: mid=${messageId}, channel_id=${recipientChatId}`);
                    } else {
                        console.warn(`⚠️ POST принят MAX (mid=${messageId}, channel_id=${recipientChatId}), но GET-проверка вернула HTTP ${verify.status}. Повторную отправку не выполняем.`);
                    }
                } catch (verifyError: any) {
                    console.warn(`⚠️ POST принят MAX (mid=${messageId}, channel_id=${recipientChatId}), но GET-проверка недоступна: ${verifyError?.message || verifyError}. Повторную отправку не выполняем.`);
                }
                return true;
            }
            const errText = responseText;
            let errorCode = "";
            try {
                const errorBody = JSON.parse(errText);
                errorCode = String(errorBody?.code ?? "");
                if (errorCode && String(errorBody?.message ?? "").includes("errors.process.attachment.file.not.processed")) {
                    if (attempt < retryDelays.length) {
                        await new Promise(resolve => setTimeout(resolve, retryDelays[attempt]));
                        continue;
                    }
                }
            } catch {}
            if (errorCode === "attachment.not.ready" && attempt < retryDelays.length) {
                const delay = retryDelays[attempt];
                console.warn(`⏳ MAX обрабатывает видео. Повтор ${attempt + 1}/${retryDelays.length} через ${delay / 1000}с...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            console.error(`🚨 ОШИБКА ОТПРАВКИ В MAX: ${errText.slice(0, 500)}`);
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
        const runGit = async (args: string[]) => { const p = new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }).output(); return await p; };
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
        else console.log("💾 Прогресс сохранён в GitHub");
    } catch (e) { console.error("Ошибка коммита:", e); }
}

function getTopicKind(text: string): "lifestyle" | "chp" | "city" {
    if (LIFESTYLE_REGEX.test(text)) return "lifestyle";
    if (CHP_REGEX.test(text)) return "chp";
    return "city";
}


async function rankCandidatesWithAI(
    items: any[],
    recentTitles: string[],
    recentDescs: string[],
    lastTopicKind: string,
    editorialMemory: Array<Record<string, any>>
): Promise<Array<{ candidateId: number; score: number; topic: string; angle: string; format: string; storyRelation: "new" | "followup"; relatedStoryId: string }>> {
    const shortlistIndexes = selectEditorialCandidateIndexes(items, 60);
    const shortlist = shortlistIndexes.map(candidateId => {
        const item = items[candidateId];
        return {
            candidateId,
            title: String(item.title || "").slice(0, 180),
            summary: String(item.desc || "").slice(0, 650),
            ageMinutes: Math.max(0, Math.round((Date.now() - Number(item.postDate || Date.now())) / 60000)),
            sourceName: String(item.sourceName || "неизвестный источник").slice(0, 80),
            sourceType: String(item.sourceType || "unknown"),
            mediaType: String(item.mediaType || "none")
        };
    });
    if (shortlist.length === 0) return [];

    const prompt = `Ты — выпускающий редактор живого городского медиа «ГОРОД В КАДРЕ». Ты не переписываешь новости, а выбираешь, что редакции действительно стоит опубликовать следующим.

ОРИЕНТИР: широкий, живой и разнообразный поток канала «Москва — это интересно» (@mskint), без копирования его постов.
Текущая тематическая категория последней публикации: ${lastTopicKind}.
Последние заголовки канала (не повторяй темы и формулировки):
${recentTitles.slice(0, 10).join("\\n") || "нет данных"}
Последние описания (для выявления повторов):
${recentDescs.slice(0, 6).map(value => value.slice(0, 180)).join("\\n") || "нет данных"}

ПАМЯТЬ РЕДАКЦИИ — уже опубликованные истории, за которыми можно следить:
${JSON.stringify(editorialMemory.slice(0, 20).map(story => ({
        id: story.id,
        title: String(story.title || "").slice(0, 140),
        summary: String(story.summary || "").slice(0, 220),
        topic: story.topic || "",
        lastPublishedAt: story.lastPublishedAt || 0,
        followUpCount: story.followUpCount || 0
    })))}

Для каждого кандидата определи: это самостоятельная новая история или содержательное продолжение одной из историй памяти?
Ставь storyRelation="followup" и relatedStoryId только если совпадает конкретная история и кандидат содержит НОВЫЙ факт, развитие, решение, последствие или существенное обновление. Простое повторение, перепечатка или та же тема без новой информации — не продолжение, оцени низко. Если подходящей истории нет, используй storyRelation="new" и relatedStoryId="".
Не привязывай разные события только потому, что они относятся к одной организации, району или общей теме.

Оцени каждый кандидат по шкале 0–100 с учётом:
- захочет ли обычный читатель открыть историю, а не просто узнать очередной факт;
- реального интереса широкой аудитории и силы повода;
- свежести и своевременности;
- пользы, человеческого интереса, необычности или обсуждаемости;
- московского контекста, если он естественно присутствует;
- качества и конкретности фактов;
- доверия к источнику и того, является ли он первоисточником, официальным сообщением или перепечаткой;
- наличия подходящего фото/видео, но не ставь медиа выше содержания;
- разнообразия ленты и отсутствия повторов последних публикаций;
- ощущения живого городского медиа: любопытство, человеческая деталь, узнаваемая ситуация, повод обсудить или переслать.

ШКАЛА ОТБОРА:
- 90–100: крупный, необычный, вирусный или очень полезный инфоповод, который действительно хочется открыть прямо сейчас.
- 80–89: сильная самостоятельная новость с понятной человеческой ценностью, конкретными фактами и хорошим углом.
- 72–79: пограничный материал; выбирай только если он закрывает важную тему или даёт действительно новую информацию.
- ниже 72: не публиковать.

СИЛЬНО СНИЖАЙ ОЦЕНКУ:
- зарубежные происшествия, катастрофы и сообщения о погибших без связи с Россией, если масштаб не исключительный и нет самостоятельного международного значения;
- потоковые криминальные сводки и сообщения о смерти без нового общественно значимого повода;
- общие советы врачей и экспертов, evergreen-статьи о симптомах, привычках и профилактике без нового события, исследования, решения, статистики или конкретного общественного последствия;
- экспертные предупреждения в духе «не тяните», «обратитесь к специалисту», «это может быть сигналом» без нового факта и ясного повода для новости;
- ритуальные церемонии, возложения цветов, совещания и формальные отчёты без необычной детали или нового общественно значимого факта;
- обычные статистические сводки без сравнения, динамики или понятного последствия;
- неконкретные сообщения «стало известно», «напоминает о важности», «может повлиять» без фактов;
- трагедии и смерти, если нет самостоятельного значимого повода кроме самого сообщения;
- материалы, где фото случайное, дублирующее или не связано с событием.

Отсекай пресс-релизы без общественной ценности, рекламные материалы, перепечатки без новой информации, слабые слухи и тексты, из которых нельзя понять, что произошло.
Не делай политические и происшественные темы автоматически приоритетными. Чередуй город, людей, полезное, культуру, технологии, необычные истории, погоду и значимые федеральные события. Не заполняй ленту зарубежными катастрофами и криминальными сводками только потому, что у них много погибших или сильная формулировка.
Если факт недостаточно подтверждён, снижай оценку. Не додумывай. Источник у каждого кандидата указан отдельно: учитывай его, но не считай известность бренда доказательством истинности.

Верни до 10 лучших кандидатов, отсортированных по score. Для каждого укажи короткую редакционную мысль — что именно заинтересует читателя и под каким углом раскрыть материал. Выбирай формат по природе истории: «срочная новость», «человеческая история», «необычный случай», «полезное изменение», «культура и досуг», «наука и технологии», «городское наблюдение», «короткая заметка». Не выбирай кандидата только потому, что он первый или самый свежий.

КАНДИДАТЫ:
${JSON.stringify(shortlist)}

Верни только JSON:
{"ranked":[{"candidateId":0,"score":91,"topic":"люди","angle":"Необычная деталь истории и почему она важна читателю","format":"человеческая история","storyRelation":"new","relatedStoryId":""}]}`;

    const providers = [
        { name: "CheapDev DeepSeek Pro", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4-pro", type: "openai" },
        { name: "CheapDev DeepSeek Flash", url: CHEAPDEV_API_URL, key: CHEAPDEV_API_KEY, model: "deepseek-v4.1-flash", type: "openai" },
        { name: "AnyModel Nemotron", url: "https://anymodel.org/v1/chat/completions", key: ANYMODEL_API_KEY, model: "nvidia/llama-3.1-nemotron-70b-instruct", type: "openai" },
        { name: "Gemini Flash", url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", key: GEMINI_API_KEY, model: "gemini-2.5-flash", type: "google" }
    ];

    for (const provider of providers) {
        if (!provider.key) continue;
        try {
            const headers: Record<string, string> = { "Content-Type": "application/json" };
            let body: any;
            if (provider.type === "google") {
                body = { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.25 } };
            } else {
                headers.Authorization = `Bearer ${provider.key}`;
                body = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.25, response_format: { type: "json_object" } };
            }
            const response = await fetch(provider.url, {
                method: "POST", headers, body: JSON.stringify(body),
                signal: AbortSignal.timeout(LLM_TIMEOUT_MS)
            });
            if (!response.ok) {
                console.warn(`⚠️ AI-редактор ${provider.name}: HTTP ${response.status}; пробуем резервную модель.`);
                continue;
            }
            const data = await response.json();
            let raw = provider.type === "google"
                ? data?.candidates?.[0]?.content?.parts?.[0]?.text ?? ""
                : data?.choices?.[0]?.message?.content ?? "";
            raw = String(raw).replace(/```json/gi, "").replace(/```/g, "").trim();
            const match = raw.match(/\{[\s\S]*\}/);
            if (!match) continue;
            const parsed = JSON.parse(match[0]);
            const ranked = normalizeEditorialSelection(parsed?.ranked, items.length)
                .filter(item => shortlistIndexes.includes(item.candidateId));
            if (ranked.length) {
                console.log(`🧠 AI-редактор ${provider.name}: оценил ${shortlist.length} кандидатов, отобрал ${ranked.length}.`);
                for (const item of ranked.slice(0, 5)) {
                    const candidate = items[item.candidateId];
                    console.log(`   ${item.score}/100 · ${item.topic || "тема"} · ${candidate.title.slice(0, 100)}`);
                }
                return ranked;
            }
        } catch (error: any) {
            console.warn(`⚠️ AI-редактор недоступен у ${provider.name}: ${String(error?.message || error).slice(0, 180)}`);
        }
    }
    const fallback = buildFallbackEditorialSelection(items, 10);
    if (fallback.length) {
        console.warn(`⚠️ AI-редактор недоступен: включён ограниченный локальный отбор, допущено ${fallback.length} материалов.`);
        for (const item of fallback.slice(0, 5)) {
            const candidate = items[item.candidateId];
            console.log(`   Локальная оценка ${item.score}/100 · ${item.topic || "тема"} · ${String(candidate?.title || "").slice(0, 100)}`);
        }
        return fallback;
    }
    console.warn("🛑 AI-редактор и локальный резервный отбор не нашли достаточно сильного материала.");
    return [];
}

async function run(): Promise<boolean> {
    const mskHour = getMskHour();
    const mskDay = getMskDay();
    const isNight = mskHour >= 0 && mskHour < 7;

    console.log(`=== ГОРОД В КАДРЕ v14.4: Запуск (МСК ${mskHour}:00, ${mskDay === 0 || mskDay === 6 ? "выходной" : "будний"}) ===`);
    if (isNight) console.log(`🌙 Ночной режим (МСК ${mskHour}:00) — только важное/ЧП/интересное.`);

    try { const stat = await kv.cleanup(); console.log(`Очистка state: оставлено ${stat.kept}`); } catch (e) {}

    const postCounter: number = (await kv.get(["cityframe", "post_counter"])).value || 0;
    const postsSinceHistory: number = (await kv.get(["cityframe", "posts_since_history"])).value ?? 0;
    const historyBackoffUntil: number = (await kv.get(["cityframe", "history_backoff_until"])).value ?? 0;
    const lastMediaType: string = (await kv.get(["cityframe", "last_media_type"])).value || "none";
    const lastTopicKind: string = (await kv.get(["cityframe", "last_topic_kind"])).value || "city";
    const historySlotDue = postsSinceHistory >= 4 && Date.now() >= historyBackoffUntil;

    // Prefer a real attachment on every candidate that has one. This only
    // affects ranking; it never suppresses media already found on the article.
    const mediaRoll = Math.random();
    const preferMedia: "video" | "image" = mediaRoll < 0.25 ? "video" : "image";

    let candidates: any[] = [];
    let mediaPool: any[] = [];
    let isHistoryPost = false;

    {
        console.log(`📰 Режим: МОНИТОРИНГ НОВОСТЕЙ (roll медиа: ${preferMedia})`);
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

        // A publisher may expose the same Telegram CDN photo on many adjacent
        // posts (for example, a channel header/preview reused by the page parser).
        // Keep the newest post's reference and prevent that URL from being attached
        // to unrelated later candidates. Text-only candidates remain eligible.
        mixedCandidates.sort((a, b) => (b.postDate || 0) - (a.postDate || 0));
        const seenMediaUrls = new Set<string>();
        const mediaCandidates: any[] = [];
        let duplicateMediaCount = 0;
        for (const candidate of mixedCandidates) {
            if (candidate.mediaUrl) {
                if (seenMediaUrls.has(candidate.mediaUrl)) {
                    // Preserve the story for text publication, but never attach
                    // the same CDN asset to several unrelated posts.
                    duplicateMediaCount++;
                    candidate.mediaUrl = "";
                    candidate.mediaType = "none";
                } else {
                    seenMediaUrls.add(candidate.mediaUrl);
                }
            }
            mediaCandidates.push(candidate);
        }
        if (duplicateMediaCount > 0) {
            console.log(`⏭️ Повторные медиа: ${duplicateMediaCount}; новости сохранены для текстового отбора без повторных вложений.`);
        }
        mediaPool = mediaCandidates;

        const seenPostKeys = new Set<string>();
        for (const c of mediaCandidates) {
            const key = c.postKey || c.title;
            if (seenPostKeys.has(key)) continue;
            seenPostKeys.add(key);
            candidates.push(c);
        }
        // Order the input batch by freshness only. Media preference and topic bonuses
        // must not hide a potentially important story before the AI editor sees it.
        candidates.sort((a, b) => (b.postDate || 0) - (a.postDate || 0));

        // Historical material is supplementary: news feeds are always checked first.
        if (historySlotDue) {
            const historicalItems = await fetchWikimediaItems();
            const additions = historicalItems.slice(0, Math.max(0, 25 - candidates.length)).map((item: any) => ({
                ...item,
                isHistory: true,
                sourceType: "history"
            }));
            if (additions.length) {
                candidates.push(...additions);
                mediaPool.push(...additions);
                console.log(`🏛️ Историческая рубрика добавлена как дополнительный выбор: ${additions.length}; новостные кандидаты сохранены.`);
            }
        }
    }

    const todayKey = getMskDateKey();
    const storedPostsDay = (await kv.get(["cityframe", "posts_day"])).value || "";
    const postsToday = storedPostsDay === todayKey ? Number((await kv.get(["cityframe", "posts_today"])).value || 0) : 0;
    const storedMilitaryDay = (await kv.get(["cityframe", "military_posts_day"])).value || "";
    const militaryPostsToday = storedMilitaryDay === todayKey ? Number((await kv.get(["cityframe", "military_posts_today"])).value || 0) : 0;

    const isFreshUrgentCandidate = (item: any) => isFreshUrgent(item, Date.now());
    // Keep urgent items at the top without disturbing the normal editorial ranking.
    candidates.sort((a, b) => Number(isFreshUrgentCandidate(b)) - Number(isFreshUrgentCandidate(a)));

    const nextPostAt = (await kv.get(["cityframe", "next_post_at"])).value || 0;
    const lastPostTime = (await kv.get(["cityframe", "last_post_time"])).value || 0;
    const cooldownUntil = getEffectiveCooldownUntil(nextPostAt, lastPostTime);
    const cooldownActive = Date.now() < cooldownUntil;
    const hasUrgentCandidate = candidates.some(isFreshUrgentCandidate);
    const scheduleHour = getMskHour();
    const inRegularWindow = scheduleHour >= REGULAR_POSTING_START_HOUR && scheduleHour < REGULAR_POSTING_END_HOUR;

    console.log("📡 Мониторинг и редакционная оценка выполняются независимо от паузы между публикациями.");
    if (!inRegularWindow) console.log("🌙 Ночной режим: новости продолжаем искать и оценивать; публикация — только для срочных или исключительных инфоповодов.");
    if (cooldownActive) {
        const waitMin = Math.max(1, Math.ceil((cooldownUntil - Date.now()) / 60000));
        console.log(`⏱️ Интервал обычных публикаций ещё действует (~${waitMin} мин.), но мониторинг и AI-отбор не останавливаются.`);
    }
    console.log(`📊 Сегодня: ${postsToday}/${DAILY_POST_LIMIT} обычных публикаций; военная тематика: ${militaryPostsToday}/${DAILY_MILITARY_LIMIT}.`);

    console.log(`Кандидатов: ${candidates.length}`);
    if (candidates.length === 0) {
        console.log("❌ Кандидатов нет.");
        if (isHistoryPost) {
            console.log("⏸️ История не удалась (0 кандидатов) — бэкофф 30 мин.");
            await kv.set(["cityframe", "history_backoff_until"], Date.now() + 30 * 60 * 1000, { expireIn: META_TTL_MS });
            await commitStateToGit();
        }
        return false;
    }

    let published = 0;
    const processedInThisCycle = new Set<string>();
    const recentDescs: string[] = (await kv.get(["cityframe", "recent_descs"])).value || [];
    const recentTitles: string[] = (await kv.get(["cityframe", "recent_titles"])).value || [];
    const editorialMemory: Array<Record<string, any>> = (await kv.get(["cityframe", "editorial_memory"])).value || [];

    // A real editorial desk evaluates a batch, checks prior coverage and spots meaningful follow-ups.
    const editorialRanked = await rankCandidatesWithAI(candidates, recentTitles, recentDescs, lastTopicKind, editorialMemory);
    if (!editorialRanked.length) {
        console.log("🛑 AI-редактор не выдал проверенный список. Не публикуем по одной только эвристике; повторим мониторинг.");
        suggestedLoopSleepMs = LOOP_SLEEP_MIN_MS;
        return false;
    }
    {
        const original = candidates.slice();
        const selected: any[] = [];
        for (const decision of editorialRanked) {
            const item = original[decision.candidateId];
            if (!item) continue;
            const urgentForThreshold = isFreshUrgent(item, Date.now());
            if (isGenericEvergreenAdvice(`${item.title || ""} ${item.desc || ""}`)) {
                console.log(`⏭️ AI-редактор отклонил общий совет без конкретного новостного повода: ${String(item.title || "").slice(0, 100)}`);
                continue;
            }
            if (!isEditorialScorePublishable(decision.score, urgentForThreshold)) {
                console.log(`⏭️ AI-редактор отклонил ${item.title.slice(0, 90)}: ${decision.score}/100 ниже редакционного порога.`);
                continue;
            }
            const linkedStory = decision.storyRelation === "followup"
                ? editorialMemory.find(story => story.id === decision.relatedStoryId)
                : null;
            item.editorialFollowup = Boolean(linkedStory);
            item.editorialStoryId = linkedStory?.id || "";
            item.editorialTopic = decision.topic || "город";
            item.editorialFormat = decision.format || "новость";
            item.editorialBrief = `Категория: ${decision.topic || "не указана"}. Формат: ${decision.format || "по ситуации"}. ${linkedStory ? "Это продолжение ранее опубликованной истории: " + String(linkedStory.title || "") + ". Новый материал должен чётко сообщить, что изменилось с прошлого раза." : "Это самостоятельная история."} Редакционный угол: ${decision.angle}`;
            item.editorialScore = decision.score;
            selected.push(item);
        }
        if (selected.length === 0) {
            console.log("🛑 AI-редактор не выбрал ни одной новости выше порога. Публикацию пропускаем, отклонённые кандидаты не возвращаем.");
            return false;
        }
        // The AI shortlist is authoritative: rejected candidates must never leak back into the publishing queue.
        candidates = selected;
        console.log(`🧠 Редакционный допуск: ${selected.length} из ${editorialRanked.length} кандидатов прошли порог качества.`);
    }


    // Apply schedule/cooldown/daily limits per candidate. Do not let a higher-scored
    // ordinary story hide a lower-ranked urgent story that is allowed to bypass them.
    const gateBlocked: Record<string, number> = {};
    const publicationEligible: any[] = [];
    for (const item of candidates) {
        const score = Number(item.editorialScore || 0);
        const urgent = isFreshUrgent(item, Date.now());
        const reasons = getPublicationGateReasons({
            score,
            urgent,
            inRegularWindow,
            cooldownActive,
            dailyLimitReached: postsToday >= DAILY_POST_LIMIT
        });
        if (reasons.length) {
            for (const reason of reasons) gateBlocked[reason] = (gateBlocked[reason] || 0) + 1;
            console.log("⏭️ Не допущен к публикации (" + reasons.join(", ") + "; " + score + "/100): " + String(item.title || "").slice(0, 110));
            continue;
        }
        publicationEligible.push(item);
    }
    if (publicationEligible.length === 0) {
        const summary = Object.entries(gateBlocked).map(([reason, count]) => reason + ": " + count).join("; ") || "нет кандидатов";
        console.log("🛑 Публикационный шлюз отклонил все " + candidates.length + " редакционно допущенных кандидатов: " + summary + ". Рейтинги и пороги не изменялись.");
        if (gateBlocked.cooldown) {
            const waitMin = Math.max(1, Math.ceil((cooldownUntil - Date.now()) / 60000));
            console.log("⏳ До окончания интервала осталось примерно " + waitMin + " мин.");
        }
        suggestedLoopSleepMs = LOOP_SLEEP_MIN_MS;
        return false;
    }
    console.log("✅ Публикационный шлюз: " + publicationEligible.length + "/" + candidates.length + " кандидатов допущено; блокировки: " + (Object.entries(gateBlocked).map(([reason, count]) => reason + "=" + count).join(", ") || "нет") + ".");
    candidates = publicationEligible;
    let candidateAttempts = 0;

    for (const item of candidates.slice(0, 15)) {
        candidateAttempts++;
        isHistoryPost = Boolean(item.isHistory);
        try {
            const cycleKey = item.postKey || item.title;
            if (processedInThisCycle.has(cycleKey)) continue;
            processedInThisCycle.add(cycleKey);

            if (isGibberish(item.title) || isGibberish(item.desc)) { console.log('⏭️ Пропуск: нечитаемый материал — ' + String(item.title || '').slice(0, 100)); continue; }
            if (BORING_TOPICS.some(r => r.test(`${item.title} ${item.desc}`))) { console.log('⏭️ Пропуск: запрещённая/скучная тема — ' + String(item.title || '').slice(0, 100)); continue; }

            const fullText = `${item.title} ${item.desc}`;
            if (isAdvertisement(fullText)) { console.log("❌ Реклама/нативная интеграция"); continue; }

            const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(item.title + item.desc)))).map(b => b.toString(16).padStart(2, "0")).join("");
            if ((await kv.get(["cityframe", "pub", hash])).value) { console.log("⏭️ Пропуск: точный дубль — " + item.title.slice(0, 100)); continue; }
            if (!item.editorialFollowup) {
                if (await isSemanticDuplicate(item.title, item.desc)) { console.log('⏭️ Пропуск: семантический дубль — ' + item.title.slice(0, 100)); continue; }
                if (await isDuplicate(item.title, item.desc)) { console.log('⏭️ Пропуск: дубль по истории — ' + item.title.slice(0, 100)); continue; }
            }
            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["cityframe", "content", contentHash])).value) { console.log("⏭️ Пропуск: совпадает содержимое — " + item.title.slice(0, 100)); continue; }

            let isSimilarFound = false;
            if (!item.editorialFollowup) {
                for (const pastDesc of recentDescs) { if (isSimilar(item.desc, pastDesc)) { isSimilarFound = true; break; } }
            }
            if (isSimilarFound) { console.log('⏭️ Пропуск: похожий материал уже выходил — ' + item.title.slice(0, 100)); continue; }

            const isChp = CHP_REGEX.test(fullText);
            const isUrgent = isFreshUrgent(item);
            const isMilitary = MILITARY_REGEX.test(fullText);
            if (isMilitary && militaryPostsToday >= DAILY_MILITARY_LIMIT) {
                console.log(`⛔ Дневной лимит военной тематики достигнут: ${DAILY_MILITARY_LIMIT}.`);
                continue;
            }
            const historicalFlag = isHistoryPost || isHistoricalContent(fullText);

            console.log("\nОбзорка: " + item.title.slice(0, 80));
            let mediaPacket = isHistoryPost ? [] : getMediaPacket(item, mediaPool, preferMedia);
            console.log(`🖼️ Медиа для кандидата: ${mediaPacket.length}; типы: ${mediaPacket.map(m => m.mediaType).join(", ") || "нет"}; источник: ${item.sourceName || "неизвестен"}.`);

            // Strict provenance: use only files attached to this exact source post.
            // If one URL is risky, discard it; do not borrow a loosely matching
            // picture/video from a different article.
            if (!isHistoryPost && mediaPacket.length > 0) {
                const originalMediaCount = mediaPacket.length;
                mediaPacket = mediaPacket.filter(m =>
                    !isTrashUrl(m.mediaUrl) &&
                    !isLogoOrEmblemUrl(m.mediaUrl) &&
                    !isUrlWatermarkRisk(m.mediaUrl) &&
                    !isPublisherBrandedMedia(m.sourceName || item.sourceName || "", m.mediaUrl)
                );
                if (mediaPacket.length < originalMediaCount) {
                    console.log(`🧹 Убрано брендированное медиа издателя (${originalMediaCount - mediaPacket.length}); оригинальные фотографии из тела статьи остаются допустимыми.`);
                }
            }

            // Commons fallback is allowed only when the image file title itself strongly
            // matches the concrete story headline. A weak keyword match is worse than text-only.
            let commonsFallback: any | null = null;
            if (!isHistoryPost && mediaPacket.length === 0 && item.sourcePage) {
                commonsFallback = await searchCommonsImageForStory(item);
                if (commonsFallback) {
                    mediaPacket.push(commonsFallback);
                    console.log("🖼️ Найдено строго совпадающее тематическое фото в Commons: " + commonsFallback.mediaOrigin);
                } else {
                    console.log("📝 Подходящего медиа не найдено — публикация останется текстовой, без случайной иллюстрации.");
                }
            }

            const voiceGuide = getEditorialVoiceGuide(item.editorialTopic || getTopicKind(fullText), item.editorialFormat || "");
            if (item.editorialBrief) {
                console.log(`🧭 Редакторский угол (${item.editorialScore ?? "fallback"}/100): ${item.editorialBrief.slice(0, 260)}`);
                console.log(`🎙️ Голос редакции: ${voiceGuide}`);
            }
            const post = isHistoryPost
                ? await formatHistoryPost(item.title, item.desc, item.wikiSummary || "")
                : await formatCityPost(item.title, item.desc, historicalFlag, item.editorialBrief || "", voiceGuide);

            if (!post.text || post.text.length < 10) { console.log("❌ Пустой пост."); continue; }
            if (/(?:стоит учитывать это при выборе маршрута|это напоминает о важности|сч[её]т ид[её]т не на месяцы, а на дни)/i.test(post.text)) {
                console.log("❌ Отклонён шаблонный вывод без новой информации.");
                continue;
            }
            if (isAdvertisement(post.text)) { console.log("❌ Реклама в сгенерированном тексте"); continue; }
            if (/^(?:не\s+про\s+москву|пропускаем|не\s+по\s+теме|не\s+подходит)/i.test(post.text.trim())) { console.log("❌ Служебный/мусорный текст."); continue; }
            if (/подробности\s+на\s+сайте|читайте\s+на\s+сайте|узнайте\s+больше/i.test(post.text)) { console.log("❌ Отсылка на сайт без сути."); continue; }
            if (!isPublishableImportance(post.importance, MIN_IMPORTANCE)) { console.log("❌ importance < MIN_IMPORTANCE"); continue; }

            const historical = isHistoryPost || historicalFlag || /^(?:🏛️|🏛|📜)\s*Истори/i.test(post.text.trim()) || /История\s+Москвы/i.test(post.text);
            if (historical) {
                post.text = normalizeHistoricalText(post.text);
                post.hashtag = "";
            }

            if (isNight && !isChp && post.importance < 6) {
                console.log("🌙 Ночью пропуск: не ЧП и importance < 6");
                continue;
            }

            const isCulturePost = /^(?:🎭|🎨|🎬|🎼)\s*Культура/i.test(post.text);
            if (isCulturePost && mediaPacket.length > 1 && !item.credit) {
                mediaPacket = mediaPacket.slice(0, 1);
                console.log("🎭 Культура без credit: берём только первое медиа");
            }

            const isLifestylePost = !historical && (/^(?:👀|🕶️|😎)\s*Лайфстайл/i.test(post.text) || LIFESTYLE_REGEX.test(fullText) && !isChp);
            if (isLifestylePost && mediaPacket.length === 0 && !isHistoryPost) {
                console.log("❌ Лайфстайл без медиа — пропуск");
                continue;
            }

            let isTitleSimilar = false;
            for (const pastTitle of recentTitles) { if (isSimilar(post.text.slice(0, 100), pastTitle)) { isTitleSimilar = true; break; } }
            if (isTitleSimilar) { console.log("❌ isTitleSimilar vs recentTitles"); continue; }

            post.text = sanitizeEditorialPostText(post.text);
            if (!post.text || post.text.length < 30) { console.log("❌ Пост пустой после финальной редакторской очистки."); continue; }
            const textHash = await getTextHash(post.text);
            if ((await kv.get(["cityframe", "texthash", textHash])).value) { console.log("❌ textHash уже в state"); continue; }

            const uploaded: Array<{ token: string; type: "image" | "video" }> = [];
            const mediaCredits: string[] = [];

            if (isHistoryPost) {
                if (!item.mediaUrl) { console.log("❌ История без фото."); continue; }
                let mediaBytes = await downloadBuffer(item.mediaUrl);
                if (!mediaBytes) { console.log("❌ Фото не скачалось."); continue; }
                mediaBytes = await resizeImageIfNeeded(mediaBytes);
                const token = await uploadToMax(mediaBytes, "image");
                if (!token) { console.log("❌ uploadToMax вернул null (история)."); continue; }
                uploaded.push({ token, type: "image" });
            } else {
                const seenContentHashes = new Set<string>();
                const seenVisualHashes: string[] = [];
                let duplicateMediaSkipped = 0;
                for (const media of mediaPacket) {
                    const mediaBytes = await downloadBuffer(media.mediaUrl, media.mediaType === "video");
                    if (!mediaBytes) { console.log(`⚠️ Медиа не скачалось (${media.mediaType}) из ${media.sourceName || item.sourceName}: ${String(media.mediaUrl || "").slice(0, 120)}`); continue; }

                    // Different CDN URLs can still contain the same file. Compare the
                    // actual bytes, then use a perceptual image hash for resized/re-encoded copies.
                    const digest = await crypto.subtle.digest("SHA-256", mediaBytes);
                    const contentHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
                    if (seenContentHashes.has(contentHash)) {
                        duplicateMediaSkipped++;
                        continue;
                    }

                    if (media.mediaType === "image") {
                        const visualHash = await getImageDifferenceHash(mediaBytes);
                        if (visualHash && isDuplicateVisualHash(visualHash, seenVisualHashes, 6)) {
                            duplicateMediaSkipped++;
                            continue;
                        }
                        if (visualHash) seenVisualHashes.push(visualHash);
                    }

                    seenContentHashes.add(contentHash);
                    try {
                        const token = await uploadToMax(mediaBytes, media.mediaType);
                        if (token) {
                            uploaded.push({ token, type: media.mediaType });
                            if (media.mediaCredit) mediaCredits.push(String(media.mediaCredit));
                        }
                    } catch (e) {}
                    if (uploaded.length >= MEDIA_PACKET_MAX) break;
                }
                if (duplicateMediaSkipped > 0) {
                    console.log(`🧹 Повторяющиеся медиа пропущены: ${duplicateMediaSkipped}; оставлено ${uploaded.length} уникальных вложений.`);
                }
                if (isLifestylePost && uploaded.length === 0) {
                    console.log("❌ Лайфстайл: медиа не скачалось — пропуск");
                    continue;
                }
                if (uploaded.length === 0 && mediaPacket.length > 0 && post.importance < 7) continue;
            }

            let postHtml = post.text;
            // Normalize every post into a clean MAX layout: one topical headline, bold title, readable blocks.
            postHtml = formatMaxEditorialPost(postHtml, fullText);
            // The sender label above the message is rendered by MAX itself; it is not part of this body.
            // No forced channel footer: keep the feed native and uncluttered.
            if (historical) postHtml += `\n📜 Историческая сводка (архив)`;
            if (isHistoryPost && item.credit) postHtml += `\n\n📷 ${escapeHtml(item.credit)}`;

            // Legal labels require a named entity AND explicit legal-status wording in story text.
            // Publisher names, URLs and photo credits are deliberately excluded.
            const legalDisclaimers = getLegalDisclaimersForText(`${fullText} ${post.text}`);
            for (const d of [...new Set(legalDisclaimers)]) {
                if (!postHtml.includes(d)) postHtml += `\n\n${d}`;
            }

            if (commonsFallback?.mediaCredit) postHtml += "\n\n" + escapeHtml(commonsFallback.mediaCredit);
            for (const credit of [...new Set(mediaCredits)]) postHtml += "\n\n" + escapeHtml(credit);
            const sent = await sendPostToMax(postHtml, uploaded);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.text.slice(0, 80));
                published++;
                const newMediaType = uploaded.some(u => u.type === "video") ? "video" : (uploaded.length > 0 ? "image" : "none");
                const newTopicKind = getTopicKind(fullText);
                await kv.set(["cityframe", "last_post_time"], Date.now(), { expireIn: META_TTL_MS });
                const nextCooldownMs = getCooldownMs();
                await kv.set(["cityframe", "next_post_at"], Date.now() + nextCooldownMs, { expireIn: META_TTL_MS });
                console.log(`⏱️ Предпочтительный интервал до следующей обычной публикации: ${Math.round(nextCooldownMs / 60000)} мин.; мониторинг не прекращается, сильная новость может пройти раньше.`);
                await kv.set(["cityframe", "last_media_type"], newMediaType, { expireIn: META_TTL_MS });
                await kv.set(["cityframe", "last_topic_kind"], newTopicKind, { expireIn: META_TTL_MS });
                await kv.set(["cityframe", "post_counter"], postCounter + 1, { expireIn: META_TTL_MS });
                if (!isUrgent) {
                    const nextPostsToday = postsToday + 1;
                    await kv.set(["cityframe", "posts_day"], todayKey, { expireIn: META_TTL_MS });
                    await kv.set(["cityframe", "posts_today"], nextPostsToday, { expireIn: META_TTL_MS });
                } else {
                    console.log("🚨 Срочная публикация: вне обычного дневного лимита.");
                }
                if (isMilitary) {
                    const nextMilitaryPostsToday = militaryPostsToday + 1;
                    await kv.set(["cityframe", "military_posts_day"], todayKey, { expireIn: META_TTL_MS });
                    await kv.set(["cityframe", "military_posts_today"], nextMilitaryPostsToday, { expireIn: META_TTL_MS });
                }
                if (isHistoryPost) {
                    await kv.set(["cityframe", "posts_since_history"], 0, { expireIn: META_TTL_MS });
                    await kv.set(["cityframe", "history_backoff_until"], 0, { expireIn: META_TTL_MS });
                    if (item.normTitle) await markCommonsSeen(item.normTitle);
                } else {
                    await kv.set(["cityframe", "posts_since_history"], postsSinceHistory + 1, { expireIn: META_TTL_MS });
                }
                await kv.set(["cityframe", "pub", hash], true, { expireIn: HISTORY_TTL_MS });
                await kv.set(["cityframe", "topic", hash], {
                    title: item.title, desc: item.desc,
                    roots: getRoots(item.title + " " + item.desc),
                    entities: Array.from(getSemanticEntities(item.title + " " + item.desc))
                }, { expireIn: HISTORY_TTL_MS });
                await kv.set(["cityframe", "texthash", textHash], true, { expireIn: HISTORY_TTL_MS });
                if (contentHash) await kv.set(["cityframe", "content", contentHash], true, { expireIn: HISTORY_TTL_MS });
                recentDescs.push(item.desc); if (recentDescs.length > RECENT_HISTORY_LIMIT) recentDescs.shift();
                await kv.set(["cityframe", "recent_descs"], recentDescs, { expireIn: META_TTL_MS });
                recentTitles.push(post.text.slice(0, 100)); if (recentTitles.length > RECENT_HISTORY_LIMIT) recentTitles.shift();
                await kv.set(["cityframe", "recent_titles"], recentTitles, { expireIn: META_TTL_MS });

                const memoryId = item.editorialStoryId || hash.slice(0, 16);
                const memoryIndex = editorialMemory.findIndex(story => story.id === memoryId);
                const previousStory = memoryIndex >= 0 ? editorialMemory[memoryIndex] : null;
                const memoryEntry = {
                    id: memoryId,
                    title: previousStory?.title || item.title,
                    summary: item.desc,
                    topic: item.editorialTopic || getTopicKind(fullText),
                    format: item.editorialFormat || "новость",
                    angle: item.editorialBrief || "",
                    firstPublishedAt: previousStory?.firstPublishedAt || Date.now(),
                    lastPublishedAt: Date.now(),
                    followUpCount: previousStory ? Number(previousStory.followUpCount || 0) + 1 : 0
                };
                if (memoryIndex >= 0) editorialMemory[memoryIndex] = memoryEntry;
                else editorialMemory.unshift(memoryEntry);
                editorialMemory.sort((a, b) => Number(b.lastPublishedAt || 0) - Number(a.lastPublishedAt || 0));
                await kv.set(["cityframe", "editorial_memory"], editorialMemory.slice(0, 40), { expireIn: 30 * 24 * 60 * 60 * 1000 });
                if (item.editorialFollowup) {
                    console.log(`🧵 Продолжение истории: ${memoryEntry.title.slice(0, 90)} · обновлений: ${memoryEntry.followUpCount}`);
                } else {
                    console.log(`🗂️ В редакционную память добавлена история: ${item.title.slice(0, 90)}`);
                }
                await commitStateToGit();
                return true;
            } else {
                console.log("❌ Не удалось отправить.");
            }
        } catch (e) { console.error("Ошибка:", e); }
    }

    if (isHistoryPost && published === 0) {
        console.log("⏸️ История не удалась (0 публикаций) — бэкофф 30 мин, следующий цикл в новости.");
        await kv.set(["cityframe", "history_backoff_until"], Date.now() + 30 * 60 * 1000, { expireIn: META_TTL_MS });
        await commitStateToGit();
    }

    console.log(`\nИтого: опубликовано ${published}; кандидатов на проверке: ${candidateAttempts}/${candidates.length}.`);
    if (published === 0 && candidateAttempts > 0) console.warn("🔎 Публикационный шлюз пропустил кандидатов, но ни один не дошёл до подтверждённой отправки. Причины пропуска и ошибки должны быть указаны выше.");
    return false;
}

async function downloadBufferForAudit(url: string, isVideo: boolean): Promise<{ bytes: Uint8Array | null; reason: string; httpStatus: number | null; contentType: string; finalUrl: string }> {
    if (!url || isTrashUrl(url)) return { bytes: null, reason: "rejected_url", httpStatus: null, contentType: "", finalUrl: "" };
    let referer = "";
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return { bytes: null, reason: "unsupported_protocol", httpStatus: null, contentType: "", finalUrl: "" };
        referer = parsed.origin;
    } catch {
        return { bytes: null, reason: "invalid_url", httpStatus: null, contentType: "", finalUrl: "" };
    }
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), isVideo ? 60000 : 30000);
    try {
        const response = await fetch(url, {
            method: "GET",
            headers: {
                "User-Agent": USER_AGENT,
                "Referer": referer,
                "Accept": isVideo ? "video/mp4,video/webm,video/*;q=0.8" : "image/jpeg,image/png,image/webp,*/*;q=0.5"
            },
            signal: controller.signal,
            redirect: "follow"
        });
        const contentType = (response.headers.get("content-type") || "").toLowerCase();
        const finalUrl = response.url || url;
        if (!response.ok) return { bytes: null, reason: "http_" + response.status, httpStatus: response.status, contentType, finalUrl };
        if (contentType.includes("text/html") || contentType.includes("application/json") ||
            contentType.includes("application/xml") || contentType.includes("mpegurl")) {
            return { bytes: null, reason: "non_media_content_type", httpStatus: response.status, contentType, finalUrl };
        }
        const contentLength = Number(response.headers.get("content-length") || 0);
        const max = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (contentLength > max) return { bytes: null, reason: "content_length_over_limit", httpStatus: response.status, contentType, finalUrl };
        const bytes = new Uint8Array(await response.arrayBuffer());
        const min = isVideo ? MIN_VIDEO_BYTES : MIN_IMAGE_BYTES;
        if (bytes.byteLength < min) return { bytes: null, reason: "file_too_small", httpStatus: response.status, contentType, finalUrl };
        if (bytes.byteLength > max) return { bytes: null, reason: "file_too_large", httpStatus: response.status, contentType, finalUrl };
        const detected = detectMediaMime(bytes);
        if (!detected) return { bytes: null, reason: "unknown_file_signature", httpStatus: response.status, contentType, finalUrl };
        if (detected.kind !== (isVideo ? "video" : "image")) {
            return { bytes: null, reason: "media_type_mismatch_" + detected.kind, httpStatus: response.status, contentType, finalUrl };
        }
        if (!isVideo && await isQrCodeImage(bytes)) {
            return { bytes: null, reason: "qr_code_or_service_graphic", httpStatus: response.status, contentType, finalUrl };
        }
        return { bytes, reason: "ok", httpStatus: response.status, contentType, finalUrl };
    } catch (error: any) {
        const reason = error?.name === "AbortError" ? "timeout" : "network_" + (error?.name || "error");
        return { bytes: null, reason, httpStatus: null, contentType: "", finalUrl: "" };
    } finally {
        clearTimeout(timeoutId);
    }
}

async function runMediaAudit(): Promise<void> {
    const rawLimit = Number(Deno.env.get("MEDIA_AUDIT_LIMIT") || "30");
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(30, Math.floor(rawLimit))) : 30;
    console.log(`=== MEDIA AUDIT: лимит новостей ${limit} ===`);
    console.log("Режим только чтения: MAX API, публикация и сохранение состояния отключены.");

    const [telegramItems, rssItems] = await Promise.all([
        fetchTelegramLiveFeed(),
        fetchRssFeeds()
    ]);
    const allItems = [...telegramItems, ...rssItems];
    const byPost = new Map<string, any>();
    for (const item of allItems) {
        if (!item?.postKey) continue;
        const existing = byPost.get(item.postKey);
        if (!existing || (!existing.mediaUrl && item.mediaUrl)) byPost.set(item.postKey, item);
    }

    const allPosts = [...byPost.values()];
    const rssPosts = allPosts.filter(p => p.sourceType === "rss");
    const telegramPosts = allPosts.filter(p => p.sourceType === "tg");
    const posts: any[] = [];
    while (posts.length < limit && (rssPosts.length || telegramPosts.length)) {
        if (rssPosts.length && posts.length < limit) posts.push(rssPosts.shift());
        if (telegramPosts.length && posts.length < limit) posts.push(telegramPosts.shift());
    }

    // Mirror the production runtime's URL de-duplication so the audit can
    // distinguish raw feed repeats (which may be channel logos/previews) from
    // media assignments that would actually reach candidate selection.
    const runtimeOrderedItems = [...allItems].sort((a, b) => (b.postDate || 0) - (a.postDate || 0));
    const runtimeSeenMediaUrls = new Set<string>();
    const runtimeEligibleMediaAssignments: any[] = [];
    const runtimeDuplicateMediaUrlsSuppressed: any[] = [];
    for (const item of runtimeOrderedItems) {
        if (!item?.mediaUrl) continue;
        if (runtimeSeenMediaUrls.has(item.mediaUrl)) {
            runtimeDuplicateMediaUrlsSuppressed.push({
                mediaUrl: item.mediaUrl,
                source: item.sourceName || "unknown",
                postUrl: item.sourcePage || "",
                title: item.title || ""
            });
            continue;
        }
        runtimeSeenMediaUrls.add(item.mediaUrl);
        runtimeEligibleMediaAssignments.push({
            mediaUrl: item.mediaUrl,
            mediaType: item.mediaType || "unknown",
            source: item.sourceName || "unknown",
            postUrl: item.sourcePage || ""
        });
    }
    const runtimeAssignmentUrlCounts = runtimeEligibleMediaAssignments.reduce((acc: Record<string, number>, item: any) => {
        acc[item.mediaUrl] = (acc[item.mediaUrl] || 0) + 1;
        return acc;
    }, {});
    const runtimeDuplicateEligibleAssignments = Object.entries(runtimeAssignmentUrlCounts)
        .filter(([, count]) => count > 1)
        .map(([mediaUrl, count]) => ({ mediaUrl, count }));

    const candidatesByPost = new Map<string, any[]>();
    for (const item of allItems) {
        if (!item?.postKey || !item?.mediaUrl) continue;
        const list = candidatesByPost.get(item.postKey) || [];
        list.push(item);
        candidatesByPost.set(item.postKey, list);
    }

    const uniqueTasks = new Map<string, any>();
    const duplicateReferences: any[] = [];
    for (const post of posts) {
        const candidates = candidatesByPost.get(post.postKey) || [];
        for (const mediaType of ["image", "video"]) {
            const candidate = candidates.find(c => c.mediaType === mediaType);
            if (!candidate?.mediaUrl) continue;
            const existing = uniqueTasks.get(candidate.mediaUrl);
            if (existing) {
                existing.references.push({ source: post.sourceName || "unknown", title: post.title || "", postUrl: post.sourcePage || "" });
                duplicateReferences.push({ mediaUrl: candidate.mediaUrl, repeatedFor: post.sourcePage || "" });
                continue;
            }
            uniqueTasks.set(candidate.mediaUrl, {
                post,
                media: candidate,
                references: [{ source: post.sourceName || "unknown", title: post.title || "", postUrl: post.sourcePage || "" }]
            });
        }
    }

    // Video URLs are rarer in the newest posts, so sample up to five videos
    // from the full discovered feed, not only from the first 30 selected posts.
    const availableVideoCandidates = allItems.filter(item => item?.mediaUrl && item.mediaType === "video");
    let selectedVideoCount = 0;
    for (const candidate of availableVideoCandidates) {
        if (selectedVideoCount >= 5) break;
        if (uniqueTasks.has(candidate.mediaUrl)) continue;
        uniqueTasks.set(candidate.mediaUrl, {
            post: {
                title: candidate.title || "",
                sourceName: candidate.sourceName || "unknown",
                sourceType: candidate.sourceType || "unknown",
                sourcePage: candidate.sourcePage || ""
            },
            media: candidate,
            references: [{
                source: candidate.sourceName || "unknown",
                title: candidate.title || "",
                postUrl: candidate.sourcePage || ""
            }]
        });
        selectedVideoCount++;
    }

    const availableMediaCounts = allItems.reduce((acc: Record<string, number>, item: any) => {
        if (item?.mediaUrl && (item.mediaType === "image" || item.mediaType === "video")) {
            acc[item.mediaType] = (acc[item.mediaType] || 0) + 1;
        }
        return acc;
    }, {});
    const tasks = [...uniqueTasks.values()];
    const results: any[] = [];
    let cursor = 0;
    const worker = async () => {
        while (cursor < tasks.length) {
            const task = tasks[cursor++];
            const media = task.media;
            const isVideo = media.mediaType === "video";
            console.log(`🔬 Проверка ${task.post.sourceName}: ${task.post.title}`);
            const checked = await downloadBufferForAudit(media.mediaUrl, isVideo);
            const detected = checked.bytes ? detectMediaMime(checked.bytes) : null;
            results.push({
                source: media.sourceName || task.post.sourceName || "unknown",
                sourceType: media.sourceType || task.post.sourceType || "unknown",
                title: task.post.title || "",
                postUrl: task.post.sourcePage || "",
                mediaUrl: media.mediaUrl,
                mediaType: media.mediaType,
                status: checked.bytes && detected ? "PASS" : "FAIL",
                failureReason: checked.bytes ? null : checked.reason,
                httpStatus: checked.httpStatus,
                responseContentType: checked.contentType,
                finalUrl: checked.finalUrl,
                detectedMime: detected?.mime || null,
                sizeBytes: checked.bytes?.byteLength || 0,
                references: task.references,
                check: "HTTP response + binary signature + size/type validation"
            });
        }
    };
    await Promise.all(Array.from({ length: Math.min(3, tasks.length) }, () => worker()));

    const report = {
        generatedAt: new Date().toISOString(),
        mode: "read-only-media-audit",
        publicationEnabled: false,
        maxApiCalled: false,
        stateWritten: false,
        requestedNewsLimit: limit,
        discoveredNews: allItems.length,
        uniqueNewsChecked: posts.length,
        mediaCandidatesChecked: results.length,
        availableMediaCandidates: availableMediaCounts,
        selectedVideoCandidates: selectedVideoCount,
        passed: results.filter(r => r.status === "PASS").length,
        failed: results.filter(r => r.status === "FAIL").length,
        failureReasons: results.filter(r => r.status === "FAIL").reduce((acc: Record<string, number>, r: any) => {
            acc[r.failureReason || "unknown"] = (acc[r.failureReason || "unknown"] || 0) + 1;
            return acc;
        }, {}),
        duplicateMediaReferences: duplicateReferences,
        runtimeEligibleMediaCount: runtimeEligibleMediaAssignments.length,
        runtimeDuplicateMediaUrlsSuppressed: runtimeDuplicateMediaUrlsSuppressed,
        runtimeDuplicateEligibleAssignments,
        newsWithoutMedia: posts.filter(p => !(candidatesByPost.get(p.postKey) || []).length).map(p => ({
            source: p.sourceName || "unknown",
            sourceType: p.sourceType || "unknown",
            title: p.title || "",
            postUrl: p.sourcePage || ""
        })),
        sources: [...new Set(posts.map(p => p.sourceName || "unknown"))],
        results
    };
    await Deno.writeTextFile("media-audit-report.json", JSON.stringify(report, null, 2) + "\n");
    console.log("=== MEDIA AUDIT SUMMARY ===");
    console.log(JSON.stringify({
        discoveredNews: report.discoveredNews,
        uniqueNewsChecked: report.uniqueNewsChecked,
        mediaCandidatesChecked: report.mediaCandidatesChecked,
        passed: report.passed,
        failed: report.failed,
        failureReasons: report.failureReasons,
        duplicateMediaReferences: report.duplicateMediaReferences.length,
        newsWithoutMedia: report.newsWithoutMedia.length,
        sourcesChecked: [...new Set(posts.map(p => p.sourceType))]
    }, null, 2));
    console.log("Отчёт сохранён: media-audit-report.json");
}

async function runMaxUploadTest(): Promise<void> {
    if (!MAX_BOT_TOKEN) throw new Error("MAX_BOT_TOKEN secret is missing; no upload request was sent.");

    const requested = (Deno.env.get("MAX_UPLOAD_TEST_TYPES") || "both").toLowerCase();
    const types: Array<"image" | "video"> = requested === "both"
        ? ["image", "video"]
        : requested.split(",").filter((value): value is "image" | "video" => value === "image" || value === "video");
    if (!types.length) throw new Error("MAX_UPLOAD_TEST_TYPES must be image, video, or both.");

    console.log("=== MAX UPLOAD-ONLY TEST ===");
    console.log("Тест загружает медиа в MAX и получает token. Публикация сообщений отключена.");
    const [telegramItems, rssItems] = await Promise.all([fetchTelegramLiveFeed(), fetchRssFeeds()]);
    const candidates = [...telegramItems, ...rssItems]
        .filter((item: any) => item?.mediaUrl && (item.mediaType === "image" || item.mediaType === "video"))
        .sort((a: any, b: any) => (b.postDate || 0) - (a.postDate || 0));

    const results: any[] = [];
    for (const type of types) {
        let selected: any = null;
        let bytes: Uint8Array | null = null;
        const seenUrls = new Set<string>();
        let downloadAttempts = 0;
        for (const candidate of candidates) {
            if (candidate.mediaType !== type || seenUrls.has(candidate.mediaUrl)) continue;
            seenUrls.add(candidate.mediaUrl);
            if (downloadAttempts >= 8) break;
            downloadAttempts++;
            const downloaded = await downloadBuffer(candidate.mediaUrl, type === "video");
            if (!downloaded) continue;
            const detected = detectMediaMime(downloaded);
            if (!detected || detected.kind !== type) continue;
            selected = candidate;
            bytes = downloaded;
            break;
        }

        // News feeds may have no downloadable video at the moment. Keep the upload
        // smoke test deterministic with a public CC0 sample; this fixture is never published.
        if ((!selected || !bytes) && type === "video") {
            const fixtureUrl = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";
            const fixtureBytes = await downloadBuffer(fixtureUrl, true);
            const fixtureMime = fixtureBytes ? detectMediaMime(fixtureBytes) : null;
            if (fixtureBytes && fixtureMime?.kind === "video") {
                selected = {
                    mediaUrl: fixtureUrl,
                    mediaType: "video",
                    sourceName: "MDN CC0 upload-test fixture",
                    sourcePage: fixtureUrl,
                    title: "Public sample video — upload validation only"
                };
                bytes = fixtureBytes;
                console.log("ℹ️ Нет доступного новостного видео; проверяем MAX video upload на публичном тестовом файле.");
            }
        }

        if (!selected || !bytes) {
            results.push({ type, status: "FAIL", reason: "No downloadable valid media candidate or test fixture found", downloadAttempts });
            continue;
        }

        // Intentionally call only POST /uploads and the returned upload URL.
        // Never call sendPostToMax, /messages, or commitStateToGit from this mode.
        try {
            const token = await uploadToMax(bytes, type);
            results.push({
                type,
                status: "PASS",
                source: selected.sourceName || "unknown",
                postUrl: selected.sourcePage || "",
                title: selected.title || "",
                sizeBytes: bytes.byteLength,
                mime: detectMediaMime(bytes)?.mime || "unknown",
                tokenReceived: Boolean(token)
            });
            console.log(`✅ MAX upload succeeded: ${type}, ${bytes.byteLength} bytes; token received (value hidden).`);
        } catch (error: any) {
            results.push({
                type,
                status: "FAIL",
                source: selected.sourceName || "unknown",
                postUrl: selected.sourcePage || "",
                sizeBytes: bytes.byteLength,
                reason: String(error?.message || error).slice(0, 300)
            });
            console.error(`MAX upload failed for ${type}: ${String(error?.message || error).slice(0, 300)}`);
        }
    }

    const report = {
        generatedAt: new Date().toISOString(),
        mode: "max-upload-only",
        publicationEnabled: false,
        messagesEndpointCalled: false,
        stateWritten: false,
        results
    };
    await Deno.writeTextFile("max-upload-test-report.json", JSON.stringify(report, null, 2) + "\n");
    console.log(JSON.stringify(report, null, 2));
    if (results.some((result: any) => result.status !== "PASS")) {
        throw new Error("One or more MAX upload-only tests failed. No messages were published.");
    }
}

if (Deno.env.get("MEDIA_AUDIT_MODE") === "1") {
    try {
        await runMediaAudit();
        Deno.exit(0);
    } catch (error) {
        console.error("MEDIA AUDIT FAILED:", error);
        Deno.exit(1);
    }
}

if (Deno.env.get("MAX_UPLOAD_TEST_MODE") === "1") {
    try {
        await runMaxUploadTest();
        Deno.exit(0);
    } catch (error) {
        console.error("MAX UPLOAD-ONLY TEST FAILED:", error);
        Deno.exit(1);
    }
}

const startTime = Date.now();
while (Date.now() - startTime < MAX_RUNTIME_MS) {
    let posted = false;
    try { posted = await run(); } catch (globalError) { console.error("🚨 ГЛОБАЛЬНАЯ ОШИБКА:", globalError); }
    if (posted) {
        const sleepMs = suggestedLoopSleepMs > 0 ? suggestedLoopSleepMs : LOOP_SLEEP_MIN_MS;
        suggestedLoopSleepMs = 0;
        console.log(`\n😴 Публикация завершена. Следующий проход через ${Math.max(1, Math.round(sleepMs / 60000))} мин...`);
        await new Promise(r => setTimeout(r, sleepMs));
    } else {
        const sleepMs = suggestedLoopSleepMs > 0
            ? suggestedLoopSleepMs
            : LOOP_SLEEP_MIN_MS + Math.random() * (LOOP_SLEEP_MAX_MS - LOOP_SLEEP_MIN_MS);
        suggestedLoopSleepMs = 0;
        console.log(`\n⏳ Ожидание ${Math.max(1, Math.round(sleepMs / 60000))} мин...`);
        await new Promise(r => setTimeout(r, sleepMs));
    }
}
await commitStateToGit();
console.log("=== Время истекло. ===");
Deno.exit(0);
