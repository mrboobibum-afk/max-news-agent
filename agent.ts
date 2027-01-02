// ============================================================
// MAX NEWS AGENT — «ГОРОД В КАДРЕ» (v15.5 - CLEAN COLLAGE FILTER)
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
const LOOP_SLEEP_MIN_MS = 90 * 1000;
const LOOP_SLEEP_MAX_MS = 150 * 1000;
const POSTS_PER_CYCLE = 4;
const MIN_PAUSE_BETWEEN_POSTS_MS = 20 * 1000;

const MAX_POST_AGE_MS = 24 * 60 * 60 * 1000;
const MEDIA_PACKET_MAX = 10;
const MIN_IMPORTANCE = 2;
const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
const META_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const COMMONS_REPEAT_DAYS = 14;

const STATE_MAX_ENTRIES = 500;
const STATE_KEEP_ENTRIES = 80;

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

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const NO_MEDIA_CHANNELS = new Set<string>([
    "360.ru", "m24", "mskagency", "vm.ru", "Вечерняя Москва",
    "moscow_chp", "chp_moscow", "moscow_news"
]);

const NO_VIDEO_CHANNELS = new Set<string>([
    "360.ru", "m24", "mskagency", "vm.ru", "Вечерняя Москва"
]);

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
    "government_rus", "news_kremlin", "kremlinpress",
    "mod_russia", "mchs_official", "mediamvd", "MID_Russia", "sledcom_press",
    "genprocru", "rosgvardofficial",
    "duma_gov_ru", "sovfedofficial", "centralbank_russia", "minfin", "minec_russia",
    "mintsifry", "minenergo_official", "minpromtorg_ru", "mcx_ru", "mintrudrf",
    "minstroyrf", "minzdrav_ru", "minobrnaukiofficial", "minsport_russia",
    "mincultrussia", "mintransrussia", "prirodovedenie_rus", "minvostok",
    "rostecnews", "rosatominfo", "rzdtg", "GazpromNews", "rosneftinfo",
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
    { name: "Ведомости", url: "https://www.vedomosti.ru/rss/news" }
];

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const COMMONS_CATEGORIES = [
    "Parks in Moscow", "Bridges in Moscow", "Moscow Metro stations",
    "Architecture of Moscow", "Streets in Moscow", "Embankments in Moscow",
    "Railway stations in Moscow", "Monuments and memorials in Moscow",
    "Cultural heritage monuments in Moscow", "Squares in Moscow",
    "Fountains in Moscow", "Museums in Moscow", "Theatres in Moscow",
    "Universities in Moscow", "Hospitals in Moscow", "Markets in Moscow",
    "Gardens in Moscow", "Churches in Moscow", "Historical images of Moscow"
];

const MOSCOW_REGEX = /(?:москв|подмосковь|зеленоград|тинао|новая москва|московск(?:ий|ая|ое|ие)|столиц(?:а|ы|е)|мкад|садовое\s+кольцо|ттк|арбат|замоскворечь|хамовник|пресн|таганк|сокольник|измайлов|кунцев|строгин|митин|люблин|перов|бабушкин|медведков|ясенев|черемушк|бирюлев|новогиреев|солнцев|крылатск|раменк|марьин|капотн|печатник|текстильщик|южнопортов|нижегородск|лефортов|басман|красносельск|мещанск|тверск|дорогомилов|филевск|хорошев|войковск|головинск|дегунин|останкин|ростовкин|бутырск|алтуфьев|лианозов|бибирев|северное\s+измайлово|северное\s+тушино|северное\s+медведково|южное\s+тушино|южное\s+бутово|южное\s+медведково|южное\s+чертаново|центральный\s+округ|зао|юзао|сзао|свао|ювао|вао|сао|собянин|реноваци|мцд|мцк|мосметро|мосводоканал|мосгаз|мосэнерго|мосгортранс|московский\s+транспорт|московские\s+школы|московские\s+больницы|московские\s+поликлиники|московские\s+парки|московские\s+улицы|московские\s+дворы|московские\s+тарифы|московские\s+дороги|московские\s+пробки|московская\s+погода|московский\s+регион|московская\s+область)/i;

const MOSCOW_ANCHOR_REGEX = /(?:в\s+москв|москв|кремл|собянин|мкад|метро|москвич|красная\s+площадь|москва-река|лефортов|внуково|шереметьево|домодедово|останкин|лужник|зарядь|горького\s+парк|сокольник|измайлов|вднх|центр\s+москвы)/i;

const CHP_REGEX = /(?:пожар|возгорани|огонь|горит|взрыв|взорвал|обрушен|авар|чп|теракт|катастроф|крушен|дтп|столкновен|наезд|сбил|погиб|пострадал|жертв|травм|упал|рухнул|затоп|подтоплен|потоп|прорвало|труб|снегопад|метель|гололед|гололёд|ураган|шторм|гроза|мороз|жара|смог|дым|эвакуац|спасател|мчс|полици|скорая|розыск|пропал|утонул|отравил|укус|напад|стрельб|нож|драк|грабеж|краж|мошеннич|взлом|поджог|поджигател|нарушен|ограничен|перекрыт|закрыт|эвакуирован)/i;

const LIFESTYLE_REGEX = /(?:курь[её]з|истори[яи]|находк|странн|необычн|исследован|уч[её]н|психолог|опрос|зумер|миллениал|жител[иь]|москвич|ресторан|кафе|парк|прогулк|выходн|кофе|еда|животн|собак|кошк|корги|метро|курьер|доставк|погод|снег|мороз|жар|дожд|гроза|голол[её]д|луна|кот|лис|птиц|зоопарк|снеговик|ёлка|елк|каток|новогодн)/i;

const I_AGENTS_REGEX = /(?:медуза|meduza|deutsche\s+welle|\bdw\b|радио\s*свобода|svoboda|можем\s+объяснить|the\s*bell|thebell|insider|инсайдер|новая\s+газета|yurydud|дудь|\bsota\b|голос\s+америки|настоящее\s+время|радио\s+европа|холод\b|важные\s+истории|bellingcat|беллингкэт|reuters|фбк|фонд\s+борьбы\s+с\s+коррупцией|навальн|шлосберг|певчих|кара-?мурза|соболь|яшин|кац\b|волков\b|жданов\b)/i;
const I_AGENT_DISCLAIMER = "⚠️ Упомянутое лицо или организация включены Минюстом России в реестр иностранных агентов.";

const BANNED_ORGS_REGEX = /(?:исламское\s+государство|игил|игиш|аль-?каида|джебхат\s+ан-?нусра|джабхат\s+ан-?нусра|хайят\s+тахрир\s+аш-?шам|правый\s+сектор|батальон\s+["«]?азов["»]?|полк\s+["«]?азов["»]?|уна-?унсо|свобода\s+россии|легион\s+["«]?свобода\s+россии["»]?|\bрдк\b|\bкрдк\b|\bбрдк\b|русский\s+добровольческий\s+корпус|фбк|фонд\s+борьбы\s+с\s+коррупцией|штабы\s+навального|террористическ(?:ая|ой)\s+организац|экстремистск(?:ая|ой)\s+организац)/i;
const BANNED_ORG_DISCLAIMER = "⚠️ Упомянутая организация признана экстремистской или террористической; её деятельность запрещена на территории РФ.";

const FAKE_NEWS_TRIGGER_REGEX = /(?:фейк|вброс|фейков|неподтвержденн(?:ая|ой)\s+информац|слухи\s+о)/i;
const FAKE_NEWS_DISCLAIMER = "⚠️ <b>ВНИМАНИЕ: Данная новость является непроверенным вбросом или фейком!</b>";

const WATERMARK_RISK_REGEX = /(?:mash|shot|baza|readovka|рыбарь|112|360\.ru|m24|москва\s*24|осторожно\s*новости|военный\s*осведомитель|два\s*майора|оперативные\s*сводки|подслушано|честный\s*детектив)/i;

const URL_WATERMARK_RISK_REGEX = /(?:mash|shot|baza|readovka|112|360\.ru|m24|moskva24|t\.me\/(?:mash|shot|baza|readovka|ostorozhno|112))/i;

const LOGO_EMBLEM_REGEX = /(?:logo|emblem|gerb|coat[_-]?of[_-]?arms|shield|badge|banner|watermark|логотип|эмблем|герб|символ)/i;

// Расширенный список ведомственных/коллажных маркеров
const OFFICIAL_STRUCTURE_REGEX = /(?:росгвард|минобороны|мчс|фсб|мвд|погранич|ведомств|министерств|федеральн(?:ая|ой)\s+служб|нацгвард|спецназ|вооруженн(?:ые|ых)\s+сил|арми[яи]|главное|сводка|безопасность|подмосковные\s+сегодня|общество|минпромторг|рен\s*тв|2027|мчс\s+россии|сво\b|спецоперац|минтруд|россия\s+сегодня|тасс|риа\s+новости)/i;

const AD_HARD_REGEX = /(?:erid\s*[:=]?\s*[A-Za-z0-9_-]{6,}|ИНН\s*:?\s*\d{10,12}|ОГРН\s*:?\s*\d{13,15}|ООО\s+["«]|Реклама\s*[.:]|на\s+правах\s+рекламы|рекламодатель|партн[её]рск(?:ий|ая|ое)\s+материал)/i;

const AD_SOFT_PATTERNS: RegExp[] = [
    /(?:рассрочк|беспроцентн)/i,
    /(?:плат[её]ж|всего)\s*\d[\d\s]*\s*(?:руб|₽)?\s*в\s*месяц/i,
    /(?:под\s+ключ)/i,
    /(?:замер|выезд\s+дизайнера|дизайн[- ]проект)/i,
    /(?:гарантия\s+на\s+(?:работы|материалы))/i,
    /(?:бесплатн(?:ый|ая|ое)\s+(?:выезд|замер|дизайн|расч[её]т|проект))/i,
    /(?:оставьте\s+заявку|закажите|звоните|пишите\s+в\s+директ)/i,
    /(?:цена\s+от|только\s+сегодня|до\s+конца\s+месяца|подарок\s+при\s+заказе)/i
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
    '["cityframe","last_media_type"]',
    '["cityframe","last_topic_kind"]',
    '["cityframe","recent_descs"]',
    '["cityframe","recent_titles"]',
    '["cityframe","commons_seen"]'
]);

// ---------- PID LOCK ----------

const PID_FILE = ".cityframe.pid";

async function killOldInstance() {
    try {
        const oldPidText = await Deno.readTextFile(PID_FILE);
        const oldPid = Number(oldPidText.trim());
        if (Number.isFinite(oldPid) && oldPid > 0 && oldPid !== Deno.pid) {
            console.log(`🔪 Останавливаю старый процесс PID=${oldPid}`);
            try { Deno.kill(oldPid, "SIGTERM"); } catch (e) {}
            await new Promise(r => setTimeout(r, 1500));
            try { Deno.kill(oldPid, "SIGKILL"); } catch (e) {}
        }
    } catch (e) {}
    try { await Deno.writeTextFile(PID_FILE, String(Deno.pid)); } catch (e) {}
}

// ---------- Время ----------

function getMskHour(): number {
    const now = new Date();
    return (now.getUTCHours() + 3) % 24;
}

function getMskDay(): number {
    const now = new Date();
    return new Date(now.getTime() + 3 * 60 * 60 * 1000).getUTCDay();
}

function getCooldownMs(): number {
    return 20 * 1000;
}

// ---------- KV ----------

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
        return res.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0)).slice(0, 50);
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

// ---------- Текст ----------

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
    for (const w of set1) if (set2.has(w)) intersectionSize++;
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
        if (matches >= 4) return true;
        const pastNames = getProperNames((item.title || "") + " " + (item.desc || ""));
        let nameMatches = 0;
        for (const n of newNames) if (pastNames.has(n)) nameMatches++;
        const pastNums = new Set(((item.title || "") + " " + (item.desc || "")).match(/\b\d{2,}\b/g) || []);
        let numMatches = 0;
        for (const n of newNums) for (const pn of pastNums) if (pn.startsWith(n) || n.startsWith(pn)) { numMatches++; break; }
        if (nameMatches >= 2 && numMatches >= 1) return true;
        if (nameMatches >= 3) return true;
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
        if (tm >= 3) return true;
        let fm = 0;
        for (const r of allRoots) if (set.has(r)) fm++;
        if (fm >= 5 && titleRoots.length > 0) return true;
        if (newNums.size > 0) {
            const pastNums = extractNumbers(item.title || "");
            let numMatches = 0;
            for (const n of newNums) if (pastNums.has(n)) numMatches++;
            if (numMatches >= 3) return true;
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
    const low = url.toLowerCase();
    if (/(?:meme|funny|joke|humor|прикол|смешн|anekdot|анекдот)/i.test(low)) return true;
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

async function downloadBuffer(url: string, isVideo = false): Promise<Uint8Array | null> {
    if (!url || isTrashUrl(url)) return null;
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
                    "Accept": isVideo ? "video/mp4,video/*;q=0.9,*/*;q=0.8" : "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
                },
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            if (!response.ok) continue;
            const contentType = (response.headers.get("content-type") || "").toLowerCase();
            if (contentType.includes("text/html") || contentType.includes("application/json")) continue;
            const buff = new Uint8Array(await response.arrayBuffer());
            const head = new Uint8Array(buff.subarray(0, 4));
            const isJpeg = head[0] === 0xFF && head[1] === 0xD8 && head[2] === 0xFF;
            const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4E && head[3] === 0x47;
            const isWebp = head[0] === 0x52 && head[1] === 0x49 && head[2] === 0x46 && head[3] === 0x46;
            if (!isVideo && !isJpeg && !isPng && !isWebp) continue;
            const min = isVideo ? MIN_VIDEO_BYTES : MIN_IMAGE_BYTES;
            const max = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
            if (buff.byteLength < min || buff.byteLength > max) continue;
            console.log(`✅ Скачано: ${Math.round(buff.byteLength / 1024)} КБ`);
            return buff;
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

// Убираем двойной повтор заголовка в начале текста
function dedupeRepeatedHeader(text: string): string {
    const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length >= 2 && lines[0].length > 15 && lines[1] === lines[0]) {
        return lines.slice(1).join("\n\n");
    }
    const sentences = text.split(/(?<=[.!?])\s+/);
    if (sentences.length >= 2 && sentences[0] === sentences[1] && sentences[0].length > 15) {
        return sentences.slice(1).join(" ");
    }
    return text;
}

function extractVideoFromHtml(html: string): string[] {
    const urls: string[] = [];
    const videoSrc = [...html.matchAll(/<video[^>]+src=["']([^"']+)["']/gi)].map(m => m[1]);
    const sourceSrc = [...html.matchAll(/<source[^>]+src=["']([^"']+)["']/gi)].map(m => m[1]);
    const iframeSrc = [...html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)]
        .map(m => m[1])
        .filter(u => /(?:vk\.com|youtube\.com|youtu\.be|rutube\.ru)/i.test(u));
    for (const u of [...videoSrc, ...sourceSrc, ...iframeSrc]) {
        if (u && !isTrashUrl(u)) urls.push(u);
    }
    return [...new Set(urls)];
}

function extractImgFromHtml(html: string): string[] {
    const urls: string[] = [];
    const matches = html.matchAll(/<img[^>]+src=["']([^"']+)["']/gi);
    for (const m of matches) {
        if (m[1] && !isTrashUrl(m[1])) urls.push(m[1]);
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
                if (watermarkRisk) console.log(`⚠️ Водяной знак в @${ch} — медиа не прикрепляем, только текст.`);

                const firstSentence = sanitized.split(/(?<=[.!?])\s/)[0] || sanitized;
                let truncatedTitle = firstSentence;
                if (truncatedTitle.trim().length < 15) truncatedTitle = sanitized;
                const postIdMatch = post.match(/data-post="([^"]+)"/i);
                const postKey = postIdMatch ? postIdMatch[1] : "tg_" + simpleHash(sanitized);
                const sourcePage = `https://t.me/${postKey}`;

                let images: string[] = [];
                let videos: string[] = [];
                if (!watermarkRisk && !NO_MEDIA_CHANNELS.has(ch)) {
                    images = [
                        ...post.matchAll(/<a[^>]+class="tgme_widget_message_photo_wrap[^"]*"[^>]+style="[^"]*background-image:\s*url\(['"]?([^'")]+)['"]?\)/gi),
                        ...post.matchAll(/<img[^>]+src="([^"]+)"/gi)
                    ].map(m => m[1]).filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u) && !u.includes("avatar") && !u.includes("userpic"));
                    if (!NO_VIDEO_CHANNELS.has(ch)) {
                        videos = [...post.matchAll(/https:\/\/cdn\d*\.telesco\.pe\/file\/[^\s"'<>]+?\.mp4[^\s"'<>]*/g)].map(m => m[0]).filter(u => !isLogoOrEmblemUrl(u));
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
                            sourcePage: media.sourcePage, postKey, postDate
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
                const fullText = `${title} ${desc}`;
                if (!isMoscowFeed && !MOSCOW_REGEX.test(fullText) && !MOSCOW_ANCHOR_REGEX.test(fullText)) continue;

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

                let uniqueImages = [...new Set([enclosureImg, ...mediaImages, safeThumb, ...htmlImgs].filter(Boolean).filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u)))];
                let uniqueVideos = [...new Set([enclosureVideo, ...mediaVideos, ...htmlVideos].filter(Boolean).filter(u => !isTrashUrl(u) && !isLogoOrEmblemUrl(u)))];

                const mediaUrls: any[] = [];
                uniqueVideos.forEach(v => mediaUrls.push({ mediaUrl: v, mediaType: "video", sourceName: feed.name, sourceType: "rss", sourcePage: link }));
                uniqueImages.forEach(i => mediaUrls.push({ mediaUrl: i, mediaType: "image", sourceName: feed.name, sourceType: "rss", sourcePage: link }));
                if (mediaUrls.length > 0) {
                    mediaUrls.forEach(media => {
                        items.push({
                            title: title.slice(0, 100), desc,
                            mediaUrl: media.mediaUrl, mediaType: media.mediaType,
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

function getMediaPacket(item: any, candidates: any[]): any[] {
    const packet: any[] = [];
    const seen = new Set<string>();
    if (!item.postKey) return [];
    const samePost = candidates.filter(c => c.postKey === item.postKey);
    const videos = samePost.filter(c => c.mediaType === "video");
    const imgs = samePost.filter(c => c.mediaType === "image");
    const ordered = [...videos, ...imgs];
    for (const c of ordered) {
        if (!c.mediaUrl || isTrashUrl(c.mediaUrl) || isLogoOrEmblemUrl(c.mediaUrl)) continue;
        if (seen.has(c.mediaUrl)) continue;
        seen.add(c.mediaUrl);
        packet.push(c);
        if (packet.length >= MEDIA_PACKET_MAX) break;
    }
    return packet;
}

// Универсальное правило чистки коллажей и эмблем
function normalizeMediaPacketForLogos(packet: any[], fullText: string, isLifestyle: boolean): any[] {
    if (packet.length <= 1) return packet;
    const hasStructureMention = OFFICIAL_STRUCTURE_REGEX.test(fullText);
    const hasLogoMention = /(?:эмблем|логотип|герб|символ)/i.test(fullText);
    const logoByUrl = packet.some(m => isLogoOrEmblemUrl(m.mediaUrl) || (m.mediaUrl || "").toLowerCase().includes("logo") || (m.mediaUrl || "").toLowerCase().includes("emblem"));

    // Если лайфстайл и 3+ картинок — берём только одну
    if (isLifestyle && packet.length > 2) {
        console.log(`🧹 Лайфстайл: оставляю только первое медиа из ${packet.length}`);
        return packet.slice(0, 1);
    }
    // Если 3+ картинок и есть ведомственные слова — берём только одно
    if (packet.length >= 3 && (hasStructureMention || hasLogoMention || logoByUrl)) {
        console.log(`🧹 Коллаж с эмблемами (${packet.length} шт.) — оставляю только первое медиа`);
        return packet.slice(0, 1);
    }
    if (packet.length >= 2 && (hasLogoMention || logoByUrl)) {
        console.log(`🧹 Фильтр логотипов: оставляю только первое медиа из ${packet.length}`);
        return packet.slice(0, 1);
    }
    return packet;
}

async function formatCityPost(title: string, desc: string, isHistorical = false): Promise<{ text: string; importance: number; hashtag: string }> {
    try {
        if (isAdvertisement(`${title} ${desc}`)) return { text: "", importance: 0, hashtag: "" };

        const histInstruction = isHistorical
            ? `\nВНИМАНИЕ: ЭТО ИСТОРИЧЕСКАЯ СВОДКА / АРХИВ. Обязательно начни строго с «🏛️ История Москвы.».`
            : "";

        const prompt = `Ты — редактор канала «ГОРОД В КАДРЕ» о жизни Москвы и России. Пиши живо, коротко, как @mskint. Первая строка — цифра, факт или интрига. Никаких «в одном из столичных торговых центров» и «как сообщается».

ТЕМЫ (как у @mskint):
- Город, транспорт, ЖКХ, погода, ЧП.
- Культура, лайфстайл, курьёзы, находки, животные.
- Социалка, законы, недвижимость, здоровье.
- Наука, технологии, гаджеты.
- Федеральные и мировые инфоповоды, если цепляют.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.${histInstruction}

ИСХОДНАЯ НОВОСТЬ:
${title}
${desc}

ПРАВИЛА:
1. Первая строка — ТОЛЬКО цифра, факт или интрига. Без вводных конструкций.
2. Максимум 2 абзаца. Коротко (10-30 слов) или средне (40-70 слов).
3. Эмодзи-настроение приветствуется (😱 🤷‍♂️ 🙅‍♂️ ⚡️ 🔥 😂 ❤️). Можно HTML <b>жирный</b> для ключевых цифр.
4. Для лайфстайла — «👀 Лайфстайл» + один короткий вопрос в конце. Для истории — «🏛️ История Москвы.».
5. НИКАКИХ фраз: «не про Москву», «пропускаем», «не по теме», «свидетельствует о», «важны для истории», «стоит отметить», «таким образом», «подробности на сайте», «читайте на сайте», «узнайте больше», «в одном из», «столичные», «горожане».
6. importance — от 1 до 10.
7. Без хэштегов.
8. ЕСЛИ ИСХОДНИК — РЕКЛАМА/ПАРТНЁРКА/ПРОМО — ВЕРНИ СТРОГО: {"text":"","importance":0,"hashtag":""}.
9. ЕСЛИ В ИСХОДНИКЕ НЕТ КОНКРЕТИКИ — ВЕРНИ СТРОГО: {"text":"","importance":0,"hashtag":""}.

Верни ТОЛЬКО JSON:
{"text":"...","importance":5,"hashtag":""}`;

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
                        bodyPayload = { model: provider.model, messages: [{ role: "user", content: prompt }], temperature: 0.85 };
                    }
                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });
                    if (r.ok) {
                        const j = await r.json();
                        let rawText = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        rawText = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = rawText.match(/\{[\s\S]*\}/);
                        if (match) { llmResult = JSON.parse(match[0]); console.log(`✅ Ответ от: ${provider.name}`); break; }
                    }
                } catch (e) {}
            }
            if (llmResult) break;
        }

        if (llmResult) {
            const rawText = String(llmResult.text ?? "").trim();
            const imp = Number(llmResult.importance);
            if (!rawText || (Number.isFinite(imp) && imp <= 0)) return { text: "", importance: 0, hashtag: "" };
            let textStr = fixTruncated(rawText, desc);
            textStr = dedupeRepeatedHeader(textStr);
            if (isHistorical && !/^🏛️?\s*История/i.test(textStr)) textStr = normalizeHistoricalText(textStr);
            return {
                text: textStr,
                importance: Math.max(2, Math.min(10, Number(llmResult.importance) || 5)),
                hashtag: ""
            };
        }
        if (isHistorical) return { text: `🏛️ История Москвы. ${title}. ${desc}`, importance: 5, hashtag: "" };
        return { text: `${title}. ${desc}`, importance: 5, hashtag: "" };
    } catch (e) {
        if (isHistorical) return { text: `🏛️ История Москвы. ${title}. ${desc}`, importance: 5, hashtag: "" };
        return { text: `${title}. ${desc}`, importance: 5, hashtag: "" };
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
{"text":"🏛️ История Москвы. Заголовок. Суть.","importance":5,"hashtag":""}`;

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
                        if (match) { llmResult = JSON.parse(match[0]); console.log(`✅ Ответ от: ${provider.name}`); break; }
                    }
                } catch (e) {}
            }
            if (llmResult) break;
        }

        if (llmResult) {
            const rawText = String(llmResult.text ?? "").trim();
            const imp = Number(llmResult.importance);
            if (!rawText || (Number.isFinite(imp) && imp <= 0)) return { text: "", importance: 0, hashtag: "" };
            let textStr = fixTruncated(rawText, desc);
            textStr = dedupeRepeatedHeader(textStr);
            textStr = normalizeHistoricalText(textStr);
            return {
                text: textStr,
                importance: Math.max(2, Math.min(10, Number(llmResult.importance) || 5)),
                hashtag: ""
            };
        }
        return { text: `🏛️ История Москвы. ${title}. ${desc}`, importance: 5, hashtag: "" };
    } catch (e) {
        return { text: `🏛️ История Москвы. ${title}. ${desc}`, importance: 5, hashtag: "" };
    }
}

async function uploadToMax(bytes: Uint8Array, type: "image" | "video"): Promise<string> {
    const upInit = await fetch(`${MAX_API}/uploads?type=${type}`, { method: "POST", headers: { "Authorization": MAX_BOT_TOKEN } });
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

async function sendPostToMax(text: string, media: Array<{ token: string; type: "image" | "video" }>) {
    const body: any = { text, format: "html", notify: true, disable_link_preview: true, attachments: media.map(item => ({ type: item.type, payload: { token: item.token } })) };
    const hasVideo = media.some(item => item.type === "video");
    const retryDelays = [2000, 4000, 8000, 12000, 16000];
    if (hasVideo) await new Promise(resolve => setTimeout(resolve, 2000));
    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
            const res = await fetch(MAX_API + "/messages?chat_id=" + encodeURIComponent(TARGET_CHAT_ID), { method: "POST", headers: { "Content-Type": "application/json", "Authorization": MAX_BOT_TOKEN }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
            if (res.ok) return true;
            const errText = await res.text();
            let errorCode = "";
            try {
                const errorBody = JSON.parse(errText);
                errorCode = String(errorBody?.code ?? "");
                if (errorCode && String(errorBody?.message ?? "").includes("errors.process.attachment.file.not.processed")) continue;
            } catch {}
            if (errorCode === "attachment.not.ready" && attempt < retryDelays.length) {
                const delay = retryDelays[attempt];
                console.warn(`⏳ MAX обрабатывает видео. Повтор ${attempt + 1}/${retryDelays.length} через ${delay / 1000}с...`);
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

async function run(): Promise<boolean> {
    const mskHour = getMskHour();
    const mskDay = getMskDay();
    const isNight = mskHour >= 0 && mskHour < 7;

    console.log(`=== ГОРОД В КАДРЕ v15.5: Запуск (МСК ${mskHour}:00, ${mskDay === 0 || mskDay === 6 ? "выходной" : "будний"}) ===`);
    if (isNight) console.log(`🌙 Ночной режим (МСК ${mskHour}:00) — только важное/ЧП/интересное.`);

    const cooldownMs = getCooldownMs();
    const lastPostTime = (await kv.get(["cityframe", "last_post_time"])).value || 0;
    const timeSinceLastPost = Date.now() - lastPostTime;
    const isCooldownActive = timeSinceLastPost < cooldownMs;
    if (isCooldownActive) {
        const waitMin = Math.max(1, Math.round((cooldownMs - timeSinceLastPost) / 60000));
        console.log(`⏳ Замок активен. Ждём ~${waitMin} мин.`);
        if (timeSinceLastPost + 90000 < cooldownMs) return false;
    }

    try { const stat = await kv.cleanup(); console.log(`Очистка state: оставлено ${stat.kept}`); } catch (e) {}

    const postCounter: number = (await kv.get(["cityframe", "post_counter"])).value || 0;
    const postsSinceHistory: number = (await kv.get(["cityframe", "posts_since_history"])).value ?? 0;
    const historyBackoffUntil: number = (await kv.get(["cityframe", "history_backoff_until"])).value ?? 0;
    const lastMediaType: string = (await kv.get(["cityframe", "last_media_type"])).value || "none";
    const lastTopicKind: string = (await kv.get(["cityframe", "last_topic_kind"])).value || "city";
    const nextIsHistory = postsSinceHistory >= 12 && Date.now() >= historyBackoffUntil;

    const mediaRoll = Math.random();
    let preferMedia: "video" | "image" | "text";
    if (mediaRoll < 0.10) preferMedia = "video";
    else if (mediaRoll < 0.85) preferMedia = "image";
    else preferMedia = "text";

    let candidates: any[] = [];
    let mediaPool: any[] = [];
    let isHistoryPost = false;

    if (nextIsHistory) {
        console.log("🏛️ Режим: ИСТОРИЧЕСКАЯ ВСТАВКА (Викисклад)");
        candidates = await fetchWikimediaItems();
        mediaPool = candidates;
        isHistoryPost = true;
    } else {
        console.log(`📰 Режим: НОВОСТЬ (roll медиа: ${preferMedia})`);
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
        mediaPool = mixedCandidates;
        const seenPostKeys = new Set<string>();
        for (const c of mixedCandidates) {
            const key = c.postKey || c.title;
            if (seenPostKeys.has(key)) continue;
            seenPostKeys.add(key);
            candidates.push(c);
        }
        const cityTgNames = new Set(["moscowach", "moscow_life", "moscow_chp", "chp_moscow", "msk_life", "moscow_news"]);
        candidates.sort((a, b) => {
            const prefScore = (c: any) => {
                if (preferMedia === "video") return c.mediaType === "video" ? 6 : 0;
                if (preferMedia === "image") return c.mediaType === "image" ? 6 : (c.mediaType === "video" ? -2 : 0);
                return c.mediaType === "none" ? 4 : (c.mediaType === "video" ? -4 : -1);
            };
            const antiRepeatMedia = (c: any) => {
                if (lastMediaType === "video" && c.mediaType === "video") return -4;
                if (lastMediaType === "image" && c.mediaType === "image") return -2;
                if (lastMediaType === "none" && c.mediaType === "none") return -2;
                return 0;
            };
            const topicBonus = (c: any) => {
                const kind = getTopicKind(`${c.title} ${c.desc}`);
                let bonus = 0;
                if (kind === "lifestyle") bonus += 12;
                else if (kind === "chp") bonus += 6;
                else bonus += 3;
                if (lastTopicKind === "lifestyle" && kind === "lifestyle") bonus -= 6;
                if (lastTopicKind === "city" && kind !== "city") bonus += 3;
                return bonus;
            };
            const aMoscowBonus = MOSCOW_REGEX.test(`${a.title} ${a.desc}`) ? 3 : 0;
            const bMoscowBonus = MOSCOW_REGEX.test(`${b.title} ${b.desc}`) ? 3 : 0;
            const aLifestyle = LIFESTYLE_REGEX.test(`${a.title} ${a.desc}`) ? 2 : 0;
            const bLifestyle = LIFESTYLE_REGEX.test(`${b.title} ${b.desc}`) ? 2 : 0;
            const aCityTg = cityTgNames.has(a.sourceName) ? 3 : 0;
            const bCityTg = cityTgNames.has(b.sourceName) ? 3 : 0;
            const aTg = a.sourceType === "tg" ? 1 : 0;
            const bTg = b.sourceType === "tg" ? 1 : 0;
            const aScore = prefScore(a) + antiRepeatMedia(a) + topicBonus(a) + aMoscowBonus + aLifestyle + aCityTg + aTg;
            const bScore = prefScore(b) + antiRepeatMedia(b) + topicBonus(b) + bMoscowBonus + bLifestyle + bCityTg + bTg;
            if (aScore !== bScore) return bScore - aScore;
            return b.postDate - a.postDate;
        });
    }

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
    const rejectStats: Record<string, number> = {};

    for (const item of candidates.slice(0, 15)) {
        if (published >= POSTS_PER_CYCLE) break;
        try {
            const cycleKey = item.postKey || item.title;
            if (processedInThisCycle.has(cycleKey)) continue;
            processedInThisCycle.add(cycleKey);

            if (isGibberish(item.title) || isGibberish(item.desc)) { rejectStats["gibberish"] = (rejectStats["gibberish"] || 0) + 1; continue; }
            if (BORING_TOPICS.some(r => r.test(`${item.title} ${item.desc}`))) { rejectStats["boring"] = (rejectStats["boring"] || 0) + 1; continue; }

            const fullText = `${item.title} ${item.desc}`;
            if (isAdvertisement(fullText)) { rejectStats["ad"] = (rejectStats["ad"] || 0) + 1; continue; }

            const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(item.title + item.desc)))).map(b => b.toString(16).padStart(2, "0")).join("");
            if ((await kv.get(["cityframe", "pub", hash])).value) { rejectStats["pub_dup"] = (rejectStats["pub_dup"] || 0) + 1; continue; }
            if (await isSemanticDuplicate(item.title, item.desc)) { rejectStats["semantic_dup"] = (rejectStats["semantic_dup"] || 0) + 1; continue; }
            if (await isDuplicate(item.title, item.desc)) { rejectStats["dup"] = (rejectStats["dup"] || 0) + 1; continue; }
            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["cityframe", "content", contentHash])).value) { rejectStats["content_dup"] = (rejectStats["content_dup"] || 0) + 1; continue; }

            let isSimilarFound = false;
            for (const pastDesc of recentDescs) { if (isSimilar(item.desc, pastDesc)) { isSimilarFound = true; break; } }
            if (isSimilarFound) { rejectStats["similar"] = (rejectStats["similar"] || 0) + 1; continue; }

            const isChp = CHP_REGEX.test(fullText);
            const historicalFlag = isHistoryPost || isHistoricalContent(fullText);

            console.log("\nОбзорка: " + item.title.slice(0, 80));
            let mediaPacket = isHistoryPost ? [] : getMediaPacket(item, mediaPool);
            if (!isHistoryPost && preferMedia === "text") mediaPacket = [];
            const isLifestylePreview = !historicalFlag && LIFESTYLE_REGEX.test(fullText) && !isChp;
            if (!isHistoryPost) mediaPacket = normalizeMediaPacketForLogos(mediaPacket, fullText, isLifestylePreview);

            const post = isHistoryPost
                ? await formatHistoryPost(item.title, item.desc, item.wikiSummary || "")
                : await formatCityPost(item.title, item.desc, historicalFlag);

            if (!post.text || post.text.length < 10) { rejectStats["empty"] = (rejectStats["empty"] || 0) + 1; continue; }
            if (isAdvertisement(post.text)) { rejectStats["ad_text"] = (rejectStats["ad_text"] || 0) + 1; continue; }
            if (/^(?:не\s+про\s+москву|пропускаем|не\s+по\s+теме|не\s+подходит)/i.test(post.text.trim())) { rejectStats["service"] = (rejectStats["service"] || 0) + 1; continue; }
            if (/подробности\s+на\s+сайте|читайте\s+на\s+сайте|узнайте\s+больше/i.test(post.text)) { rejectStats["site_ref"] = (rejectStats["site_ref"] || 0) + 1; continue; }
            if (post.importance < MIN_IMPORTANCE) { rejectStats["importance"] = (rejectStats["importance"] || 0) + 1; continue; }

            const historical = isHistoryPost || historicalFlag || /^(?:🏛️|🏛|📜)\s*Истори/i.test(post.text.trim()) || /История\s+Москвы/i.test(post.text);
            if (historical) {
                post.text = normalizeHistoricalText(post.text);
                post.hashtag = "";
            }

            if (isNight && !isChp && post.importance < 6) { rejectStats["night"] = (rejectStats["night"] || 0) + 1; continue; }

            const isCulturePost = /^(?:🎭|🎨|🎬|🎼)\s*Культура/i.test(post.text);
            if (isCulturePost && mediaPacket.length > 1 && !item.credit) mediaPacket = mediaPacket.slice(0, 1);

            const isLifestylePost = !historical && (/^(?:👀|🕶️|😎)\s*Лайфстайл/i.test(post.text) || (LIFESTYLE_REGEX.test(fullText) && !isChp));
            if (isLifestylePost && mediaPacket.length === 0 && !isHistoryPost) {
                const altMedia = findAlternativeMediaForLifestyle(item, mediaPool);
                if (altMedia.length > 0) {
                    mediaPacket = altMedia;
                    console.log(`🔄 Для лайфстайла найдено альтернативное медиа (${altMedia.length})`);
                } else {
                    rejectStats["lifestyle_no_media"] = (rejectStats["lifestyle_no_media"] || 0) + 1;
                    continue;
                }
            }

            let isTitleSimilar = false;
            for (const pastTitle of recentTitles) { if (isSimilar(post.text.slice(0, 100), pastTitle)) { isTitleSimilar = true; break; } }
            if (isTitleSimilar) { rejectStats["title_similar"] = (rejectStats["title_similar"] || 0) + 1; continue; }

            const textHash = await getTextHash(post.text);
            if ((await kv.get(["cityframe", "texthash", textHash])).value) { rejectStats["text_hash"] = (rejectStats["text_hash"] || 0) + 1; continue; }

            const uploaded: Array<{ token: string; type: "image" | "video" }> = [];

            if (isHistoryPost) {
                if (!item.mediaUrl) { rejectStats["history_no_media"] = (rejectStats["history_no_media"] || 0) + 1; continue; }
                let mediaBytes = await downloadBuffer(item.mediaUrl);
                if (!mediaBytes) { rejectStats["history_download"] = (rejectStats["history_download"] || 0) + 1; continue; }
                mediaBytes = await resizeImageIfNeeded(mediaBytes);
                const token = await uploadToMax(mediaBytes, "image");
                if (!token) { rejectStats["history_upload"] = (rejectStats["history_upload"] || 0) + 1; continue; }
                uploaded.push({ token, type: "image" });
            } else {
                for (const media of mediaPacket) {
                    let mediaBytes = await downloadBuffer(media.mediaUrl, media.mediaType === "video");
                    if (!mediaBytes) continue;
                    try {
                        const token = await uploadToMax(mediaBytes, media.mediaType);
                        if (token) uploaded.push({ token, type: media.mediaType });
                    } catch (e) {}
                    if (uploaded.length >= MEDIA_PACKET_MAX) break;
                }
                if (isLifestylePost && uploaded.length === 0) { rejectStats["lifestyle_upload"] = (rejectStats["lifestyle_upload"] || 0) + 1; continue; }
                if (uploaded.length === 0 && mediaPacket.length > 0 && post.importance < 7) { rejectStats["no_upload"] = (rejectStats["no_upload"] || 0) + 1; continue; }
            }

            let postHtml = post.text;
            postHtml += `\n\n📰 <b>ГОРОД В КАДРЕ</b>`;
            if (historical) postHtml += `\n📜 Историческая сводка (архив)`;
            if (isHistoryPost && item.credit) postHtml += `\n\n📷 ${escapeHtml(item.credit)}`;

            const combinedForDisclaimers = [fullText, post.text, item.sourceName || "", item.sourcePage || "", item.credit || ""].join(" ");
            const legalDisclaimers: string[] = [];
            if (BANNED_ORGS_REGEX.test(combinedForDisclaimers)) legalDisclaimers.push(BANNED_ORG_DISCLAIMER);
            if (I_AGENTS_REGEX.test(combinedForDisclaimers) || /иноагент|иностранн(?:ый|ого|ым)\s+агент/i.test(combinedForDisclaimers)) legalDisclaimers.push(I_AGENT_DISCLAIMER);
            if (FAKE_NEWS_TRIGGER_REGEX.test(combinedForDisclaimers)) legalDisclaimers.push(FAKE_NEWS_DISCLAIMER);
            for (const d of [...new Set(legalDisclaimers)]) if (!postHtml.includes(d)) postHtml += `\n\n${d}`;

            const sent = await sendPostToMax(postHtml, uploaded);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.text.slice(0, 80));
                published++;
                const newMediaType = uploaded.some(u => u.type === "video") ? "video" : (uploaded.length > 0 ? "image" : "none");
                const newTopicKind = getTopicKind(fullText);
                await kv.set(["cityframe", "last_post_time"], Date.now(), { expireIn: META_TTL_MS });
                await kv.set(["cityframe", "last_media_type"], newMediaType, { expireIn: META_TTL_MS });
                await kv.set(["cityframe", "last_topic_kind"], newTopicKind, { expireIn: META_TTL_MS });
                await kv.set(["cityframe", "post_counter"], postCounter + 1, { expireIn: META_TTL_MS });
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
                    entities: Array.from(getSemanticEntities(item.title + " " + item.desc)),
                    publishedAt: Date.now()
                }, { expireIn: HISTORY_TTL_MS });
                await kv.set(["cityframe", "texthash", textHash], true, { expireIn: HISTORY_TTL_MS });
                if (contentHash) await kv.set(["cityframe", "content", contentHash], true, { expireIn: HISTORY_TTL_MS });
                recentDescs.push(item.desc); if (recentDescs.length > RECENT_HISTORY_LIMIT) recentDescs.shift();
                await kv.set(["cityframe", "recent_descs"], recentDescs, { expireIn: META_TTL_MS });
                recentTitles.push(post.text.slice(0, 100)); if (recentTitles.length > RECENT_HISTORY_LIMIT) recentTitles.shift();
                await kv.set(["cityframe", "recent_titles"], recentTitles, { expireIn: META_TTL_MS });
                await commitStateToGit();
                if (published < POSTS_PER_CYCLE) {
                    await new Promise(r => setTimeout(r, MIN_PAUSE_BETWEEN_POSTS_MS));
                }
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

    console.log(`\nИтого: опубликовано ${published}`);
    if (Object.keys(rejectStats).length > 0) console.log("Причины отклонений:", JSON.stringify(rejectStats));
    return published > 0;
}

await killOldInstance();

const startTime = Date.now();
while (Date.now() - startTime < MAX_RUNTIME_MS) {
    let posted = false;
    try { posted = await run(); } catch (globalError) { console.error("🚨 ГЛОБАЛЬНАЯ ОШИБКА:", globalError); }
    const sleepMs = posted
        ? LOOP_SLEEP_MIN_MS
        : LOOP_SLEEP_MIN_MS + Math.random() * (LOOP_SLEEP_MAX_MS - LOOP_SLEEP_MIN_MS);
    console.log(`\n⏳ Ожидание ${Math.round(sleepMs / 1000)} сек...`);
    await new Promise(r => setTimeout(r, sleepMs));
}
await commitStateToGit();
console.log("=== Время истекло. ===");
Deno.exit(0);
