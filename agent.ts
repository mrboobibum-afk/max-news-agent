// ============================================================
// MAX NEWS AGENT — «ГОРОД В КАДРЕ» (v10.2 - CITY LIFESTYLE)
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

// v10.2: КАТЕГОРИИ ПОД ГОРОДСКОЙ ЛАЙФСТАЙЛ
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

// v10.2: ЗАПРОС К ВИКИПЕДИИ ДЛЯ ОПИСАНИЯ МЕСТА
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
        return cleanText(page?.extract || "").slice(0, 600);
    } catch (e) {
        return "";
    }
}

// v10.2: ЗАГРУЗКА ИЗ WIKIMEDIA COMMONS + ВИКИПЕДИЯ
async function fetchWikimediaItems(): Promise<any[]> {
    const items: any[] = [];
    const seen = new Set<string>();

    for (const category of COMMONS_CATEGORIES) {
        try {
            const listUrl = `${COMMONS_API}?action=query&list=categorymembers&cmtitle=Category:${encodeURIComponent(category)}&cmtype=file&cmlimit=10&format=json&origin=*`;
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

                const imageUrl = imageinfo.url;
                const thumbUrl = imageinfo.thumburl || imageUrl;
                const extmeta = imageinfo.extmetadata || {};

                const rawTitle = cleanText(page.title?.replace(/^File:/, "").replace(/\.[a-z]+$/i, "") || category);
                const description = cleanText(extmeta.ImageDescription?.value || "");
                const artist = cleanText(extmeta.Artist?.value || "Wikimedia Commons");
                const license = cleanText(extmeta.LicenseShortName?.value || "CC");

                if (isGibberish(rawTitle) || !imageUrl) continue;

                const postKey = `commons_${category}_${simpleHash(imageUrl)}`;
                if (seen.has(postKey)) continue;
                seen.add(postKey);

                // v10.2: подтягиваем описание из Википедии по названию
                let wikiSummary = "";
                const cleanQuery = rawTitle.replace(/[_-]/g, " ").replace(/\s+\d+$/, "").slice(0, 60);
                if (cleanQuery.length > 4) {
                    wikiSummary = await fetchWikipediaSummary(cleanQuery);
                }

                items.push({
                    title: rawTitle.slice(0, 80),
                    desc: description || rawTitle,
                    wikiSummary,
                    mediaUrl: thumbUrl,
                    mediaType: "image",
                    sourceName: "Wikimedia Commons",
                    sourceType: "commons",
                    postKey,
                    postDate: Date.now() - items.length * 3600000,
                    credit: `Фото: Wikimedia Commons / ${artist} (${license})`
                });
            }
        } catch (e) { }
    }

    return items;
}

// v10.2: СКАЧИВАНИЕ И РЕСАЙЗ
async function downloadBuffer(url: string): Promise<Uint8Array | null> {
    if (!url) return null;

    let referer = "https://commons.wikimedia.org/";
    try { referer = new URL(url).origin; } catch(e) {}

    const urlsToTry = [url, `https://wsrv.nl/?url=${encodeURIComponent(url)}`, `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`];

    for (const candidateUrl of urlsToTry) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

            const response = await fetch(candidateUrl, {
                method: "GET",
                headers: {
                    "User-Agent": USER_AGENT,
                    "Referer": referer,
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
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

            if (!isJpeg && !isPng && !isWebp) continue;
            if (buf.byteLength < MIN_IMAGE_BYTES || buf.byteLength > MAX_IMAGE_BYTES) continue;

            console.log(`      ✅ Скачано: ${Math.round(buf.byteLength / 1024)} КБ`);
            return buf;
        } catch (e: any) { continue; }
    }
    return null;
}

// v10.2: РЕСАЙЗ ДО 1200px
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

// v10.2: ГЕНЕРАЦИЯ ТЕКСТА ПОД ЛАЙФСТАЙЛ
async function formatCityPost(title: string, desc: string, wikiSummary: string, category: string): Promise<{ headline: string, body: string, importance: number, hashtag: string }> {
    try {
        const prompt = `Ты — редактор канала «ГОРОД В КАДРЕ» о жизни Москвы. Стиль — спокойный, дружелюбный, как у городского журнала. Мы рассказываем о местах: парки, мосты, станции метро, архитектура, улицы, набережные, вокзалы, памятники.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}.

ИНФОРМАЦИЯ О МЕСТЕ:
Название файла: ${title}
Описание: ${desc}
Из Википедии: ${wikiSummary || "нет данных"}
Категория: ${category}

ЗАДАЧА:
1. headline — короткий заголовок до 8 слов. Без эмодзи. Без многоточий. Например: «Парк Горького: главная зона отдыха Москвы» или «Мост через Москву-реку: история и виды».
2. body — 2-3 абзаца. Первый абзац начинай с 📍. Расскажи:
   - что это за место;
   - чем оно интересно (1-2 факта из описания/Википедии);
   - практический совет: как добраться, когда лучше посетить, что рядом (если данных нет — общая рекомендация «стоит увидеть»).
3. importance — от 1 до 10. Обычные места — 4-5. Известные — 6-7.
4. hashtag — один тег: #Парки, #Мосты, #Метро, #Архитектура, #Улицы, #Набережные, #Вокзалы, #Памятники, #Москва.

Если информации о месте мало — пиши общие формулировки, но не выдумывай конкретные факты.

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
                        bodyPayload = {
                            contents: [{ parts: [{ text: prompt }] }],
                            generationConfig: { responseMimeType: "application/json", maxOutputTokens: 2000 }
                        };
                    } else {
                        headers["Authorization"] = `Bearer ${provider.key}`;
                        bodyPayload = {
                            model: provider.model,
                            messages: [{ role: "user", content: prompt }],
                            temperature: 0.2,
                            max_tokens: 2000,
                            stream: false
                        };
                    }

                    const r = await fetch(provider.url, { method: "POST", headers, body: JSON.stringify(bodyPayload), signal: AbortSignal.timeout(LLM_TIMEOUT_MS) });

                    if (r.ok) {
                        const j = await r.json();
                        let text = provider.type === "google" ? j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "" : j?.choices?.[0]?.message?.content ?? "";
                        text = text.replace(/```json/gi, "").replace(/```/g, "").trim();
                        const match = text.match(/\{[\s\S]*\}/);
                        if (match) {
                            llmResult = JSON.parse(match[0]);
                            console.log(`✅ Ответ от: ${provider.name}`);
                            break;
                        }
                    }
                } catch (e) { }
            }
            if (llmResult) break;
        }

        if (llmResult) {
            return {
                headline: String(llmResult.headline || title.slice(0, 60)),
                body: String(llmResult.body || `📍 ${desc}`),
                importance: Math.max(2, Math.min(10, Number(llmResult.importance) || 5)),
                hashtag: String(llmResult.hashtag || "#Москва")
            };
        }

        return {
            headline: title.slice(0, 60),
            body: `📍 ${desc || title}`,
            importance: 5,
            hashtag: "#Москва"
        };
    } catch (e) {
        return { headline: title.slice(0, 60), body: `📍 ${desc || title}`, importance: 5, hashtag: "#Москва" };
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
                if (!errorCode && String(errorBody?.message ?? "").includes("errors.process.attachment.file.not.processed")) {
                    errorCode = "attachment.not.ready";
                }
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
    console.log("=== ГОРОД В КАДРЕ v10.2: Запуск (City Lifestyle) ===");

    const lastPostTime = (await kv.get(["cityframe", "last_post_time"])).value || 0;
    const isCooldownActive = (Date.now() - lastPostTime) < POST_COOLDOWN_MS;

    try { const stat = await kv.cleanup(); console.log(`Очистка state: оставлено ${stat.kept}`); } catch (e) { }

    const items = await fetchWikimediaItems();
    console.log(`Кандидатов из Wikimedia Commons: ${items.length}`);

    if (items.length === 0) {
        console.log("💤 Wikimedia Commons не отдал материалы. Ожидание.");
        return false;
    }

    items.sort((a, b) => b.postDate - a.postDate);

    let published = 0;

    for (const item of items.slice(0, 15)) {
        try {
            const hash = await getTextHash(item.title + item.mediaUrl);
            if ((await kv.get(["cityframe", "pub", hash])).value) { continue; }

            const contentHash = await getContentHash(item.desc);
            if (contentHash && (await kv.get(["cityframe", "content", contentHash])).value) { continue; }

            const mediaHash = await getTextHash(item.mediaUrl);
            if ((await kv.get(["cityframe", "media", mediaHash])).value) { continue; }

            console.log(`\nОбработка: ${item.title.slice(0, 60)}...`);

            const post = await formatCityPost(item.title, item.desc, item.wikiSummary, item.sourceName);

            if (!post.headline || !post.body || post.body.length < 20) {
                console.log("❌ Слишком короткий пост.");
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

            console.log(`  📥 Скачиваем изображение...`);
            let mediaBytes = await downloadBuffer(item.mediaUrl);
            if (!mediaBytes) {
                console.log("❌ Медиа не скачалось.");
                continue;
            }

            // v10.2: ресайз, чтобы не были огромными
            mediaBytes = await resizeImageIfNeeded(mediaBytes);

            const token = await uploadToMax(mediaBytes, "image");
            if (!token) {
                console.log("❌ Не удалось загрузить в MAX.");
                continue;
            }

            let postHtml = `<b>${escapeHtml(post.headline)}</b>\n\n${post.body}\n\n`;
            postHtml += `⚡️ <b>ГОРОД В КАДРЕ</b> | ${post.hashtag}\n`;
            postHtml += `📷 ${escapeHtml(item.credit)}`;

            const sent = await sendPostToMax(postHtml, [{ token, type: "image" }]);
            if (sent) {
                console.log("🔥 ОПУБЛИКОВАНО: " + post.headline);
                published++;

                await kv.set(["cityframe", "last_post_time"], Date.now());
                await kv.set(["cityframe", "pub", hash], true, { expireIn: HISTORY_TTL_MS });
                await kv.set(["cityframe", "media", mediaHash], true, { expireIn: HISTORY_TTL_MS });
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
        console.log(`\n😴 Ждем 7 минут...`);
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
