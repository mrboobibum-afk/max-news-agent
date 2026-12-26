// Pure editorial and publishing policy helpers.
// Kept separate from agent.ts so policy can be tested without calling MAX or AI APIs.


export function formatMaxEditorialPost(input: string, topicText = ""): string {
    let value = String(input || "")
        .replace(/\r\n?/g, "\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/^\s*(?:<b>)?\s*ГОРОД\s+В\s+КАДРЕ\s*(?:<\/b>)?\s*$/gim, "")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    if (!value) return "";

    const blocks = value.split(/\n\s*\n/).map(block => block.trim()).filter(Boolean);
    if (!blocks.length) return "";

    const splitReadableParagraph = (paragraph: string): string[] => {
        const protectedText = paragraph.replace(/\b(?:г|ул|пр-т|д|стр|им|тыс|млн|млрд|руб|коп|т\.е|т\.к|т\.д|др|см|рис)\./gi, match => match.replace(/\./g, "\uE000"));
        const sentences = protectedText
            .split(/(?<=[.!?])\s+(?=[А-ЯЁ0-9«„"([])/u)
            .map(sentence => sentence.replace(/\uE000/g, ".").trim())
            .filter(Boolean);
        if (sentences.length <= 2 && paragraph.length <= 320) return [paragraph];
        const result: string[] = [];
        let current = "";
        for (const sentence of sentences) {
            if (current && (current.length + sentence.length + 1 > 320 || current.split(/(?<=[.!?])\s+/u).length >= 2)) {
                result.push(current);
                current = sentence;
            } else {
                current = current ? current + " " + sentence : sentence;
            }
        }
        if (current) result.push(current);
        return result;
    };

    const firstLines = blocks[0].split("\n").map(line => line.trim()).filter(Boolean);
    let heading = firstLines.shift() || "";
    const remainder = firstLines.join("\n").trim();
    const plainHeading = heading.replace(/<\/?[^>]+>/g, "").trim();
    let outputBlocks: string[] = [];

    // A real headline is short and standalone. Never bold an entire paragraph by mistake.
    if (plainHeading.length > 0 && plainHeading.length <= 160) {
        if (!/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(plainHeading)) {
            const context = (plainHeading + " " + topicText).toLocaleLowerCase("ru-RU");
            let emoji = "👀";
            if (/(?:суд|иск|апелляц|взыскан|штраф)/i.test(context)) emoji = "⚖️";
            else if (/(?:пожар|авари|дтп|погиб|пострадал|краж|ограблен|происшеств|эвакуац)/i.test(context)) emoji = "🚨";
            else if (/(?:ии|нейросет|искусственн.{0,12}интеллект|технолог|смартфон|гаджет)/i.test(context)) emoji = "🤖";
            else if (/(?:метро|транспорт|автобус|поезд|такси|автомобил|машин|дорог)/i.test(context)) emoji = "🚗";
            else if (/(?:цена|стоимост|рубл|подорож|скидк|покупк|магазин|ресторан|кафе|билет)/i.test(context)) emoji = "💸";
            else if (/(?:кино|фильм|театр|выстав|концерт|музык|культур)/i.test(context)) emoji = "🎭";
            else if (/(?:снег|мороз|погод|дожд|ветер)/i.test(context)) emoji = "🌨️";
            else if (/(?:животн|собак|кошк|птиц)/i.test(context)) emoji = "🐾";
            else if (/(?:москв|город|улиц|двор|парк|дом)/i.test(context)) emoji = "🏙️";
            heading = emoji + " " + heading;
        }
        if (!/<b>[\s\S]*<\/b>/i.test(heading)) heading = "<b>" + heading + "</b>";
        outputBlocks.push(heading);
        if (remainder) outputBlocks.push(...splitReadableParagraph(remainder));
        for (const block of blocks.slice(1)) outputBlocks.push(...splitReadableParagraph(block));
    } else {
        outputBlocks = blocks.flatMap(splitReadableParagraph);
    }

    return outputBlocks.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const OFFICIAL_MEDIA_ONLY_CHANNELS = new Set<string>([
    "government_rus", "news_kremlin", "kremlinpress",
    "mod_russia", "mchs_official", "mediamvd", "MID_Russia", "sledcom_press",
    "genprocru", "rosgvardofficial",
    "duma_gov_ru", "sovfedofficial", "centralbank_russia", "minfin", "minec_russia",
    "mintsifry", "minenergo_official", "minpromtorg_ru", "mcx_ru", "mintrudrf",
    "minstroyrf", "minzdrav_ru", "minobrnaukiofficial", "minsport_russia",
    "mincultrussia", "mintransrussia", "prirodovedenie_rus", "minvostok",
    "rostecnews", "rosatominfo", "rzdtg", "GazpromNews", "rosneftinfo"
]);

// Do not treat generic wording such as “угроза MERS” as breaking news.
// Urgent bypass is reserved for concrete incidents and immediate public-safety actions.
export const TELEGRAM_MEDIA_ALLOWED_CHANNELS = new Set<string>([
    ...[...OFFICIAL_MEDIA_ONLY_CHANNELS].map(channel => channel.toLowerCase()),
    // Official Moscow public-service and city-information channels.
    "mchs_moscow", "mosmetro", "mosgortrans", "transport_moscow",
    "mos_sobyanin", "mos_news", "dep_transport", "mos_zdrav",
    "mos_kultura", "mos_obrazovanie", "mos_stroy", "mos_zhkh",
    "mos_ekologiya", "mos_gorod"
]);

export function isTelegramMediaSourceAllowed(channel: string): boolean {
    return TELEGRAM_MEDIA_ALLOWED_CHANNELS.has(String(channel || "").trim().toLowerCase());
}

export const URGENT_REGEX = /(?:пожар|взрыв|обрушен|крупн(?:ая|ой|ую)\s+авари|массов(?:ое|ая)\s+(?:дтп|отравлен|эвакуац)|эвакуац|эвакуир|угроз[аыу].{0,35}(?:населен|жител|эвакуац|территор|взрыв|пожар|напад|теракт)|перекрыт.{0,30}(?:метро|дорог|мост)|(?:метро|дорог|мост).{0,30}перекрыт|погиб|пострадал|чрезвычайное\s+происшествие|срочно)/i;

export const EDITORIAL_STYLE_GUIDE = `
ПОЗИЦИОНИРОВАНИЕ:
«ГОРОД В КАДРЕ» — живое городское медиа с широким кругозором. Это не новостной RSS-агрегатор и не сухая лента происшествий. Читатель должен чувствовать, что редактор сам заметил интересное, разобрался и рассказал человеческим языком.

ТЕМЫ:
- Москва и Подмосковье: улицы, дворы, транспорт, стройки, необычные места, городские привычки и повседневные детали.
- Люди: удивительные поступки, судьбы, спасения, добрые и странные случаи, животные, локальные герои, истории с неожиданным поворотом.
- Культура и досуг: открытия, выставки, кино, музыка, спорт, еда, места и события.
- Практичная жизнь: цены, жильё, работа, транспорт, погода, сервисы и изменения правил.
- Наука, технологии, интернет и гаджеты — через понятный результат и человеческий смысл.
- Федеральные и мировые новости допустимы, если это действительно сильный инфоповод. Не превращай канал в поток зарубежных катастроф, смертей, криминальных сводок и политических заявлений. Иностранное происшествие без связи с Россией должно быть исключительным по масштабу или значению.
- Не привязывай каждую тему к Москве искусственно. Москва и жизнь людей остаются естественной точкой сборки.

РЕДАКТОРСКИЙ ПОДХОД:
- Сначала спроси себя: почему обычный человек остановит ленту именно на этой истории? Если нет ясного ответа — не публикуй.
- Выбирай не просто факт, а интересный угол: неожиданный поворот, человеческую деталь, контраст, масштаб, необычную причину или конкретное последствие.
- Не переписывай заголовок источника и не пересказывай его абзац за абзацем. Источник — фактура, а не готовый пост.
- Не начинай все публикации одинаково. Чередуй наблюдение, яркую деталь, контраст, короткий вопрос, цифру и прямое сообщение о событии.
- Не добавляй пустые фразы, очевидные выводы и повторы одной мысли другими словами.
- Не выдумывай цитаты, мотивы, эмоции, последствия, географию и детали. Если фактуры мало, сделай короткую заметку, а не раздувай текст.
- Тон живой, уверенный, понятный. Лёгкая ирония допустима для курьёзов и повседневных историй, но не для трагедий и ЧП.
- Публикации должны отличаться по ритму и объёму. Не превращай каждый пост в один и тот же заголовок плюс два одинаковых абзаца.

ВИЗУАЛ:
- Фото и видео должны показывать именно описываемое событие, место или предмет.
- Не использовать вложения из чужих Telegram-постов. Telegram — только сигнал о теме; для иллюстрации нужны собственные, официальные, лицензированные или проверенные материалы.
- Не прикреплять QR-коды, штрихкоды, рекламные карточки, баннеры, скриншоты интерфейсов, заглушки, случайные картинки и чужие логотипы.
- Если чистого и соответствующего теме изображения нет, лучше опубликовать сильный текст без картинки.
- Не обещай юридическую чистоту медиа только по отсутствию водяного знака: учитывай происхождение и права на использование.

РЕКЛАМА:
- Жёстко отсекай рекламу, нативные интеграции, партнёрки, промокоды, конкурсы, реферальные ссылки и замаскированные продажи.
- Не путай рекламу с общественно значимой новостью о компании или продукте без призыва купить, заказать или перейти.

ОРИЕНТИР:
- Изучай механику подачи @mskint: широкую тематику, сочетание коротких заметок и полноценных историй, естественный ритм и разнообразие визуала.
- Фото и видео должны регулярно появляться, когда есть подходящий, чистый и соответствующий теме материал; не прикрепляй медиа ради квоты.
- Не пересылай и не перепечатывай публикации чужих Telegram-каналов; используй их только как сигнал о теме для самостоятельной проверки.
- Геополитика и федеральная повестка допустимы, когда событие действительно значимо, но не должны вытеснять город, людей, культуру и полезные истории.
- Жёсткий рекламный фильтр обязателен и не ослабляется ради количества публикаций.
Изучай широкую тематику, разнообразие форматов, естественный ритм и живую интонацию канала «Москва — это интересно» (@mskint), но не копируй его тексты, заголовки, последовательность публикаций или чужие медиа. У «Города в кадре» должен быть собственный узнаваемый голос.
`.trim();;


const I_AGENT_ENTITY_ALIASES = [
    "медуза", "meduza", "deutsche welle", "радио свобода", "svoboda",
    "можем объяснить", "the bell", "thebell", "новая газета", "yurydud",
    "дудь", "sota", "голос америки", "настоящее время", "холод",
    "важные истории", "bellingcat", "беллингкэт", "фонд борьбы с коррупцией",
    "фбк", "алексей навальный", "леонид волков", "иван жданов",
    "любовь соболь", "владимир кара-мурза", "илья яшин", "мария певчих",
    "максим кац"
] as const;

const BANNED_ORG_ENTITY_ALIASES = [
    "исламское государство", "игил", "игиш", "аль каида",
    "джебхат ан нусра", "джабхат ан нусра", "хайят тахрир аш шам",
    "правый сектор", "батальон азов", "полк азов", "уна унсо",
    "свобода россии", "легион свобода россии", "русский добровольческий корпус",
    "фонд борьбы с коррупцией", "фбк", "штабы навального"
] as const;

const I_AGENT_STATUS_REGEX = /(?:внес[её]н[аоы]?|включ[её]н[аоы]?|признан[аоы]?) .{0,90}(?:в реестр иностранных агентов|в реестр иноагентов|иностранным агентом)/i;
const BANNED_STATUS_REGEX = /(?:признан[аоы]? .{0,80}(?:экстремистск|террористическ)|деятельность .{0,80}запрещен|включ[её]н[аоы]? .{0,80}(?:перечень|список) террористическ)/i;

function findNamedEntity(text: string, aliases: readonly string[]): string {
    const normalizedText = ` ${String(text || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim()} `;
    return aliases.find(alias => {
        const normalizedAlias = alias.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
        return normalizedAlias.length > 0 && normalizedText.includes(` ${normalizedAlias} `);
    }) || "";
}

function displayLegalEntity(alias: string): string {
    if (/^[a-zа-я]{2,4}$/i.test(alias)) return alias.toLocaleUpperCase("ru-RU");
    return alias.charAt(0).toLocaleUpperCase("ru-RU") + alias.slice(1);

}

export function getLegalDisclaimersForText(text: string): string[] {
    const value = String(text || "");
    const disclaimers: string[] = [];
    const bannedEntity = findNamedEntity(value, BANNED_ORG_ENTITY_ALIASES);
    const foreignAgentEntity = findNamedEntity(value, I_AGENT_ENTITY_ALIASES);
    if (bannedEntity && BANNED_STATUS_REGEX.test(value)) {
        disclaimers.push(`⚠️ «${displayLegalEntity(bannedEntity)}» указана в источнике как организация, деятельность которой запрещена в РФ.`);
    }
    if (foreignAgentEntity && I_AGENT_STATUS_REGEX.test(value)) {
        disclaimers.push(`⚠️ «${displayLegalEntity(foreignAgentEntity)}» имеет статус иностранного агента по сведениям, приведённым в новости.`);
    }
    return disclaimers;
}

const PUBLISHER_NAMES = [
    "интерфакс", "interfax", "российская газета", "коммерсант", "ведомости",
    "газета.ru", "известия", "лента.ру", "вести.ru", "московский комсомолец", "рбк", "тасс"
];
const PUBLISHER_DOMAINS = [
    "interfax.ru", "rg.ru", "kommersant.ru", "vedomosti.ru", "gazeta.ru",
    "iz.ru", "lenta.ru", "vesti.ru", "mk.ru", "rbc.ru", "tass.ru"
];

export function isPublisherBrandedMedia(sourceName: string, mediaUrl: string): boolean {
    const name = String(sourceName || "").toLowerCase().trim();
    let host = "";
    try { host = new URL(mediaUrl).hostname.toLowerCase().replace(/^www\./, ""); } catch { return false; }
    const publisherSource = PUBLISHER_NAMES.some(value => name.includes(value));
    const publisherHost = PUBLISHER_DOMAINS.some(domain => host === domain || host.endsWith("." + domain));
    // News-agency images are not assumed reusable merely because they are embedded
    // in the article body. Without an explicit reuse license, use text or licensed Commons media.
    return publisherSource || publisherHost;
}

export function isAllowedCommonsLicense(license: string): boolean {
    return /^(?:CC0|Public domain|CC BY(?:-SA)? 4\.0|CC BY(?:-SA)? 3\.0|CC BY(?:-SA)? 2\.0)$/i.test(String(license || "").trim());
}

export function canAddMediaType(mediaType: unknown, selectedTypes: string[]): boolean {
    const type = String(mediaType || "");
    return (type === "image" || type === "video") && !selectedTypes.includes(type);
}

export function hasStrongCommonsTitleMatch(storyTitle: string, imageTitle: string): boolean {
    const stopWords = new Set([
        "это","как","что","для","при","после","перед","между","будет","стали","может","могут",
        "который","которая","которые","россии","россия","москве","москва","человек","людей",
        "тысяч","миллион","стадии","крайней","игровой","зависимости","сообщили","умер",
        "скончался","сегодня","вчера","года","год","лет","the","and","with","from"
    ]);
    const terms = [...new Set(String(storyTitle || "").toLowerCase().replace(/ё/g, "е").match(/[а-яa-z]{4,}/g) || [])]
        .filter(word => !stopWords.has(word));
    if (terms.length < 2) return false;
    const candidate = String(imageTitle || "").toLowerCase().replace(/ё/g, "е").replace(/[^а-яa-z0-9]+/g, " ");
    return terms.filter(word => candidate.includes(word)).length >= 2;
}

export function getCooldownMsForHour(hour: number, random = Math.random()): number {
    const normalizedHour = ((Math.trunc(hour) % 24) + 24) % 24;
    const eveningPeak = normalizedHour >= 18 && normalizedHour <= 23;
    // Cadence is a soft pacing preference, never a reason to stop monitoring.
    const minMinutes = eveningPeak ? 20 : 25;
    const maxMinutes = eveningPeak ? 35 : 45;
    const safeRandom = Math.max(0, Math.min(0.999999999, Number.isFinite(random) ? random : 0));
    return Math.round((minMinutes + safeRandom * (maxMinutes - minMinutes)) * 60_000);
}

export function shouldBypassCooldown(score: unknown, urgent = false): boolean {
    const value = Number(score);
    return urgent || (Number.isFinite(value) && value >= 88 && value <= 100);
}


export function getPublicationGateReasons(input: {
    score: unknown;
    urgent?: boolean;
    inRegularWindow: boolean;
    cooldownActive: boolean;
    dailyLimitReached: boolean;
}): string[] {
    const score = Number(input.score);
    const urgent = Boolean(input.urgent);
    const reasons: string[] = [];
    if (!input.inRegularWindow && !urgent && !(Number.isFinite(score) && score >= 92)) reasons.push("outside_regular_window");
    if (input.cooldownActive && !shouldBypassCooldown(score, urgent)) reasons.push("cooldown");
    if (input.dailyLimitReached && !urgent) reasons.push("daily_limit");
    return reasons;
}
export function getEffectiveCooldownUntil(nextPostAt: unknown, lastPostTime: unknown, maxCooldownMs = 45 * 60_000): number {
    const next = Number(nextPostAt || 0);
    const last = Number(lastPostTime || 0);
    if (!Number.isFinite(next) || !Number.isFinite(last) || maxCooldownMs < 0) return 0;
    if (last <= 0) return Math.max(0, next);
    const migratedMaximum = last + maxCooldownMs;
    return Math.min(next > 0 ? next : migratedMaximum, migratedMaximum);
}

export function getMediaPacketLimit(sourceName: string, defaultLimit = 3): number {
    return OFFICIAL_MEDIA_ONLY_CHANNELS.has(String(sourceName || "")) ? 1 : Math.min(3, Math.max(1, defaultLimit));
}

export function isDuplicateVisualHash(hash: string, previousHashes: string[], maxDistance = 6): boolean {
    if (!/^[0-9a-f]{16}$/i.test(hash)) return false;
    const candidate = BigInt(`0x${hash}`);
    const threshold = Math.max(0, Math.min(64, Math.trunc(maxDistance)));
    for (const previous of previousHashes) {
        if (!/^[0-9a-f]{16}$/i.test(previous)) continue;
        let difference = candidate ^ BigInt(`0x${previous}`);
        let distance = 0;
        while (difference !== 0n) {
            difference &= difference - 1n;
            distance++;
            if (distance > threshold) break;
        }
        if (distance <= threshold) return true;
    }
    return false;
}

export function isFreshUrgent(
    item: { title?: unknown; desc?: unknown; postDate?: unknown } | null | undefined,
    now = Date.now(),
    maxAgeMs = 90 * 60_000
): boolean {
    if (!item) return false;
    const text = `${String(item.title || "")} ${String(item.desc || "")}`;
    const postDate = Number(item.postDate || 0);
    const age = now - postDate;
    return URGENT_REGEX.test(text) && Number.isFinite(postDate) && age >= 0 && age <= maxAgeMs;
}

export function isPublishableImportance(value: unknown, minimum = 6): boolean {
    const importance = Number(value);
    return Number.isFinite(importance) && importance >= minimum && importance <= 10;
}

// The editorial shortlist is a real veto, not a cosmetic ranking.
// Fresh emergencies may pass at a lower score; routine items need a stronger signal.
export function isEditorialScorePublishable(value: unknown, urgent = false): boolean {
    const score = Number(value);
    const minimum = urgent ? 60 : 72;
    return Number.isFinite(score) && score >= minimum && score <= 100;
}

export interface EditorialSelection {
    candidateId: number;
    score: number;
    topic: string;
    angle: string;
    format: string;
    storyRelation: "new" | "followup";
    relatedStoryId: string;
}


function editorialBucket(item: Record<string, unknown>): string {
    const value = String(item.title || "") + " " + String(item.desc || "");
    if (URGENT_REGEX.test(value)) return "urgent";
    if (/(?:животн|пчел|кот|собак|ребен|ребён|женщин|мужчин|жител|нашли|спас|поступ|необыч|курьез|курьёз|странн|вирусн)/i.test(value)) return "people";
    if (/(?:выстав|музе|театр|кино|фильм|музык|концерт|артист|книг|спорт|фестивал)/i.test(value)) return "culture";
    if (/(?:цен[аы]|тариф|налог|правил|штраф|выплат|жиль|работ|сервис|огранич|открыт|закрыт|проезд|расписан)/i.test(value)) return "useful";
    if (/(?:технолог|исследован|учен|наук|гаджет|интернет|нейросет|космос|разработ)/i.test(value)) return "tech";
    if (/(?:москв|подмосков|метро|улиц|двор|район|парк|мост|транспорт|город|дом|набережн|площад)/i.test(value)) return "city";
    if (/(?:росси|стране|европ|мир|сша|китай|украин|итал|франц|япон|международ)/i.test(value)) return "world";
    return "general";
}

export function selectEditorialCandidateIndexes(items: Array<Record<string, unknown>>, maxCandidates = 60): number[] {
    if (!Array.isArray(items) || !items.length) return [];
    const limit = Math.max(1, Math.min(100, Math.trunc(Number(maxCandidates) || 60)));
    const buckets = new Map<string, number[]>();
    const ordered = items.map((item, index) => ({ item: item || {}, index }))
        .filter(({ item }) => String(item.title || "").trim() && String(item.desc || "").trim())
        .sort((a, b) => Number(b.item.postDate || 0) - Number(a.item.postDate || 0));
    for (const entry of ordered) {
        const key = editorialBucket(entry.item);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key)!.push(entry.index);
    }
    const priority = ["urgent", "people", "city", "useful", "culture", "tech", "world", "general"];
    const selected: number[] = [];
    const used = new Set<number>();
    const sourceCounts = new Map<string, number>();
    while (selected.length < limit && selected.length < ordered.length) {
        let added = false;
        for (const bucket of priority) {
            const queue = buckets.get(bucket);
            if (!queue || !queue.length || selected.length >= limit) continue;
            let position = queue.findIndex(index => (sourceCounts.get(String(items[index].sourceName || "unknown")) || 0) < 12);
            if (position < 0) position = 0;
            const index = queue.splice(position, 1)[0];
            if (used.has(index)) continue;
            used.add(index);
            selected.push(index);
            const source = String(items[index].sourceName || "unknown");
            sourceCounts.set(source, (sourceCounts.get(source) || 0) + 1);
            added = true;
        }
        if (!added) break;
    }
    if (selected.length < limit) {
        for (const entry of ordered) {
            if (selected.length >= limit) break;
            if (!used.has(entry.index)) selected.push(entry.index);
        }
    }
    return selected;
}

export function buildFallbackEditorialSelection(items: Array<Record<string, unknown>>, limit = 8, now = Date.now()): EditorialSelection[] {
    if (!Array.isArray(items)) return [];
    type LocalEditorialSelection = Omit<EditorialSelection, "storyRelation"> & { storyRelation: "new" };
    const ranked = items.map((item, candidateId) => {
        const title = String(item?.title || "");
        const desc = String(item?.desc || "");
        const value = title + " " + desc;
        const age = now - Number(item?.postDate || now);
        if (!title.trim() || desc.trim().length < 35 || age < 0 || age > 24 * 60 * 60 * 1000) return null;
        if (isGenericEvergreenAdvice(value) || /(?:реклама|промокод|розыгрыш|партнерск|партн[её]рск|подписывайтесь|купить|заказать)/i.test(value)) return null;
        const bucket = editorialBucket(item || {});
        let score = 50;
        if (bucket === "urgent") score += 24;
        else if (bucket === "people") score += 19;
        else if (bucket === "city" || bucket === "useful") score += 15;
        else if (bucket === "culture") score += 14;
        else if (bucket === "tech") score += 13;
        else if (bucket === "world") score += 8;
        if (/(?:москв|подмосков|москвич|метро|мкад|собянин)/i.test(value)) score += 8;
        if (/(?:[0-9]|перв(?:ый|ой|ое)|необычн|впервые|сам(?:ый|ая|ое)|рекорд|спас|нашли|запрет|ввели|открыл|закрыл)/i.test(value)) score += 5;
        if (String(item?.mediaType || "none") !== "none") score += 8;
        if (desc.length >= 140) score += 4;
        if (age <= 2 * 60 * 60 * 1000) score += 3;
        else if (age > 12 * 60 * 60 * 1000) score -= 8;
        if (bucket === "general") score -= 8;
        // Foreign casualty reports should not crowd out local life unless the event is exceptional.
        const foreignTragedy = /(?:погиб|погибли|погибших|погибло|жертв|пострадал|пострадали|оползень|землетрясен|наводнен|авиакатастроф|теракт)/i.test(value)
            && !/(?:росси|россиян|москв|подмосков|российск)/i.test(value);
        if (foreignTragedy && bucket === "world") score -= 18;
        if (/(?:пресс.?релиз|совещани|возложили цветы|торжественн(?:ая|ое) церемония|подвели итоги)/i.test(value)) score -= 10;
        score = Math.max(0, Math.min(95, score));
        const formats: Record<string, [string, string]> = {
            urgent: ["срочные события", "срочная новость"],
            people: ["люди и необычные истории", "человеческая история"],
            culture: ["культура и досуг", "культурная находка"],
            useful: ["полезные изменения", "полезная информация"],
            tech: ["наука и технологии", "простое объяснение"],
            city: ["городская жизнь", "городское наблюдение"],
            world: ["важные события", "короткая новость"],
            general: ["интересные события", "короткая заметка"]
        };
        const pair = formats[bucket];
        const angle = bucket === "people" ? "Начать с самой выразительной человеческой или необычной детали."
            : bucket === "city" ? "Показать конкретную городскую деталь и объяснить, чем она примечательна."
            : bucket === "useful" ? "Сразу назвать, что меняется, кого касается и когда."
            : bucket === "culture" ? "Выделить конкретную деталь события или места."
            : bucket === "tech" ? "Объяснить главный результат простыми словами."
            : bucket === "urgent" ? "Коротко сообщить подтверждённое событие, место и последствия."
            : "Выделить самый конкретный и значимый факт.";
        return { candidateId, score, topic: pair[0], angle, format: pair[1], storyRelation: "new" as const, relatedStoryId: "" };
    }).filter((item): item is LocalEditorialSelection => item !== null && item.score >= 72);
    return ranked.sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.min(20, limit)));
}

const GENERIC_ADVICE_REGEX = /(?:врач|доктор|отоларинголог|кардиолог|невролог|специалист|эксперт).{0,100}(?:совету(?:ет|ют)|рекоменду(?:ет|ют)|предупрежда(?:ет|ют)|рассказал|объяснил)|(?:первые признаки|симптомы.{0,80}(?:требуют|могут|нужно|важно)|что делать при|не игнорируйте|не тяните|обратиться к врачу|может быть сигналом|важно обратиться к специалисту)/iu;
const CONCRETE_NEWS_HOOK_REGEX = /(?:вспышк|эпидеми|заражени|массов[а-яё]*\s+отравлен[а-яё]*|госпитализир|пострадавш|летальн|исследовани[ея].{0,80}(?:опублик|выявил|доказал|установил)|одобрил[аи]? .{0,60}(?:вакцин|препарат|лекарств)|вводят карантин|ввели запрет|новые правила|изменил[аи]? правила|статистик[аеи].{0,60}(?:рост|сниз|увелич|сократ)|в россии.{0,60}(?:введ|запрет|начал|обнаруж)|в москве.{0,60}(?:введ|обнаруж|зафиксир))/iu;

export function isGenericEvergreenAdvice(text: string): boolean {
    const value = String(text || "");
    return GENERIC_ADVICE_REGEX.test(value) && !CONCRETE_NEWS_HOOK_REGEX.test(value);
}

export function getEditorialVoiceGuide(topic: string, format: string): string {
    const value = `${topic} ${format}`.toLowerCase();
    if (/(?:срочн|чп|происшеств|авари|пожар|дтп|криминал)/i.test(value)) {
        return "ФОРМАТ 1 — СРОЧНАЯ НОВОСТЬ. Подача оперативная и спокойная: первая строка сообщает подтверждённое событие и место/масштаб, затем 1–2 коротких абзаца с обстоятельствами и последствиями. Без шуток, вопросов и нагнетания.";
    }
    if (/(?:полез|сервис|тариф|правил|транспорт|инфраструктур|изменени)/i.test(value)) {
        return "ФОРМАТ 3 — ПОЛЕЗНАЯ ИНФОРМАЦИЯ. Сразу назови конкретное изменение или проблему, затем объясни, кого касается изменение и когда оно действует. Практично, ясно, без канцелярита и непрошеных советов.";
    }
    if (/(?:люди|человеч|истори|геро|семь|судьб|курьёз|курьез|животн|необыч|вирус)/i.test(value)) {
        return "ФОРМАТ 2 — НЕОБЫЧНАЯ ИСТОРИЯ. Начни с самой выразительной подтверждённой детали, покажи человека и контекст, объясни, что произошло и почему это примечательно. Допустима мягкая ирония, но без выдуманных эмоций и насмешек.";
    }
    if (/(?:городск|лайфстайл|место|улиц|погод|сезон|визуал|наблюден|афиш|культур|выстав|музык|театр|кино)/i.test(value)) {
        return "ФОРМАТ 4 — ГОРОДСКАЯ ЖИЗНЬ И ВИЗУАЛЬНАЯ ИСТОРИЯ. Сделай акцент на конкретной детали городской сцены, места или повседневной жизни. Пиши легко и наблюдательно; фото/видео должно точно соответствовать истории, без рекламной интонации.";
    }
    if (/(?:наук|технолог|исследован|гаджет|космос)/i.test(value)) {
        return "Объясни сложное простым языком. Выдели главный результат, масштаб и практический смысл; отделяй доказанный факт от предварительной оценки.";
    }
    if (/(?:эконом|федерал|мир|политик|геополит)/i.test(value)) {
        return "Нейтральная подача без лозунгов. Сначала событие, затем конкретное влияние на людей или город. Не превращай публикацию в политическую колонку.";
    }
    return "Подача: выбери естественный формат по сути новости. Начни с конкретного факта, объясни человеческий смысл и не используй шаблонную подводку.";
}

export function normalizeEditorialSelection(value: unknown, candidateCount: number): EditorialSelection[] {
    if (!Array.isArray(value) || !Number.isInteger(candidateCount) || candidateCount < 1) return [];
    const seen = new Set<number>();
    const normalized: EditorialSelection[] = [];
    for (const raw of value) {
        if (!raw || typeof raw !== "object") continue;
        const item = raw as Record<string, unknown>;
        const candidateId = Number(item.candidateId);
        const score = Number(item.score);
        if (!Number.isInteger(candidateId) || candidateId < 0 || candidateId >= candidateCount || seen.has(candidateId)) continue;
        if (!Number.isFinite(score) || score < 0 || score > 100) continue;
        const topic = String(item.topic || "").trim().slice(0, 40);
        const angle = String(item.angle || "").trim().slice(0, 240);
        const format = String(item.format || "").trim().slice(0, 40);
        const relation = String(item.storyRelation || "new").trim().toLowerCase();
        const storyRelation = relation === "followup" ? "followup" : "new";
        const relatedStoryId = String(item.relatedStoryId || "").trim().slice(0, 40);
        if (!angle) continue;
        seen.add(candidateId);
        normalized.push({ candidateId, score, topic, angle, format, storyRelation, relatedStoryId });
    }
    return normalized.sort((a, b) => b.score - a.score);
}
