// Pure editorial and publishing policy helpers.
// Kept separate from agent.ts so policy can be tested without calling MAX or AI APIs.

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
export const URGENT_REGEX = /(?:пожар|взрыв|обрушен|крупн(?:ая|ой|ую)\s+авари|массов(?:ое|ая)\s+(?:дтп|отравлен|эвакуац)|эвакуац|эвакуир|угроз[аыу].{0,35}(?:населен|жител|эвакуац|территор|взрыв|пожар|напад|теракт)|перекрыт.{0,30}(?:метро|дорог|мост)|(?:метро|дорог|мост).{0,30}перекрыт|погиб|пострадал|чрезвычайное\s+происшествие|срочно)/i;

export const EDITORIAL_STYLE_GUIDE = `
ОРИЕНТИР ПО СТИЛЮ — «Москва — это интересно» (@mskint):
- Это городское медиа, а не безликая новостная сводка. В центре — город, его места, люди, перемены и повседневная жизнь.
- Приоритет тем: Москва и городская среда; транспорт и инфраструктура; необычные места и открытия; городские происшествия; культура и события; человеческие истории; животные, курьёзы и полезные городские детали.
- Федеральные и мировые новости включай только при понятной связи с жизнью горожан или высокой общественной значимости.
- Ищи конкретную деталь, которая делает новость интересной: цифру, необычное решение, контраст, человеческую историю, визуально понятное изменение.
- Заголовок/первая фраза должны сразу объяснять, что произошло и почему это стоит прочитать. Не начинай с канцелярского вводного оборота.
- Чередуй короткие заметки и средние посты. Простую новость не раздувай; сложному событию дай нужный контекст, но без повторов.
- Пиши естественно, разговорно и точно. Лёгкая ирония допустима в лайфстайле; в происшествиях и важных новостях — спокойный тон.
- Не копируй формулировки, заголовки или уникальные тексты @mskint. Переноси только редакционные принципы и тематический подход.
- Не превращай ленту в политическую, военную или федеральную хронику. Необычные и полезные городские истории должны регулярно конкурировать за место в ленте.
- Медиа должно подтверждать именно событие или место. Не прикрепляй случайные иллюстрации и повторяющиеся кадры.
`.trim();

export function getCooldownMsForHour(hour: number, random = Math.random()): number {
    const normalizedHour = ((Math.trunc(hour) % 24) + 24) % 24;
    const eveningPeak = normalizedHour >= 18 && normalizedHour <= 23;
    const minMinutes = eveningPeak ? 55 : 70;
    const maxMinutes = eveningPeak ? 80 : 100;
    const safeRandom = Math.max(0, Math.min(0.999999999, Number.isFinite(random) ? random : 0));
    return Math.round((minMinutes + safeRandom * (maxMinutes - minMinutes)) * 60_000);
}

export function getMediaPacketLimit(sourceName: string, defaultLimit = 10): number {
    return OFFICIAL_MEDIA_ONLY_CHANNELS.has(String(sourceName || "")) ? 1 : defaultLimit;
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
