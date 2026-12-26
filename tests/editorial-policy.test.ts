import {
    EDITORIAL_STYLE_GUIDE,
    getCooldownMsForHour,
    shouldBypassCooldown,
    getPublicationGateReasons,
    getEffectiveCooldownUntil,
    getMediaPacketLimit,
    getLegalDisclaimersForText,
    isPublisherBrandedMedia,
    canAddMediaType,
    hasStrongCommonsTitleMatch,
    isAllowedCommonsLicense,
    isDuplicateVisualHash,
    isFreshUrgent,
    isPublishableImportance,
    isEditorialScorePublishable,
    formatMaxEditorialPost,
    normalizeEditorialSelection,
    selectEditorialCandidateIndexes,
    buildFallbackEditorialSelection,
    getEditorialVoiceGuide,
    isGenericEvergreenAdvice,
    OFFICIAL_MEDIA_ONLY_CHANNELS,
    TELEGRAM_MEDIA_ALLOWED_CHANNELS,
    isTelegramMediaSourceAllowed,
    URGENT_REGEX
} from "../editorial-policy.ts";
import { assert, assertEquals, assertFalse, assertMatch, assertNotMatch, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";

Deno.test("official government sources are limited to one media item", () => {
    assert(OFFICIAL_MEDIA_ONLY_CHANNELS.size >= 30);
    assertEquals(getMediaPacketLimit("government_rus", 10), 1);
    assertEquals(getMediaPacketLimit("mchs_official", 10), 1);
    assertEquals(getMediaPacketLimit("rosatominfo", 10), 1);
});

Deno.test("non-official sources are capped at three distinct media items", () => {
    assertEquals(getMediaPacketLimit("moscowach"), 3);
    assertEquals(getMediaPacketLimit("moscowach", 10), 3);
    assertEquals(getMediaPacketLimit("independent_city_media", 2), 2);
    assertEquals(getMediaPacketLimit("independent_city_media", 6), 3);
});

Deno.test("perceptual image hashes suppress exact and near-duplicate frames", () => {
    assert(isDuplicateVisualHash("0000000000000000", ["0000000000000000"]));
    assert(isDuplicateVisualHash("0000000000000007", ["0000000000000000"], 3));
    assertFalse(isDuplicateVisualHash("00000000000000ff", ["0000000000000000"], 3));
    assertFalse(isDuplicateVisualHash("not-a-hash", ["0000000000000000"]));
});

Deno.test("urgent detector accepts concrete emergencies", () => {
    assert(URGENT_REGEX.test("В Москве произошёл пожар в жилом доме"));
    assert(URGENT_REGEX.test("Жителей эвакуируют из здания"));
    assert(URGENT_REGEX.test("Из здания эвакуируют посетителей"));
    assert(URGENT_REGEX.test("Угроза жителям: проводится эвакуация"));
    assert(URGENT_REGEX.test("Движение метро перекрыто после происшествия"));
});

Deno.test("urgent detector rejects abstract or medical wording", () => {
    assertFalse(URGENT_REGEX.test("Ключевая угроза MERS — высокая патогенность"));
    assertFalse(URGENT_REGEX.test("Эксперты обсудили угрозу новых вирусов"));
    assertFalse(URGENT_REGEX.test("Угроза рынку из-за роста цен"));
});

Deno.test("urgent candidate must be fresh and not future-dated", () => {
    const now = 2_000_000;
    assert(isFreshUrgent({ title: "Пожар в центре", postDate: now - 60_000 }, now));
    assert(isFreshUrgent({ title: "Пожар в центре", postDate: now - 90 * 60_000 }, now));
    assertFalse(isFreshUrgent({ title: "Пожар в центре", postDate: now - 90 * 60_000 - 1 }, now));
    assertFalse(isFreshUrgent({ title: "Пожар в центре", postDate: now + 1_000 }, now));
    assertFalse(isFreshUrgent({ title: "Плановое заседание", postDate: now }, now));
});

Deno.test("cooldown is a short pacing preference during daytime", () => {
    assertEquals(getCooldownMsForHour(9, 0), 25 * 60_000);
    assertEquals(getCooldownMsForHour(9, 1), 45 * 60_000);
    assertEquals(getCooldownMsForHour(17, 0.5), 35 * 60_000);
});

Deno.test("cooldown remains shorter during the evening peak", () => {
    assertEquals(getCooldownMsForHour(18, 0), 20 * 60_000);
    assertEquals(getCooldownMsForHour(21, 1), 35 * 60_000);
    assertEquals(getCooldownMsForHour(23, 0.5), 27.5 * 60_000);
});

Deno.test("cooldown handles hour wrap and invalid random values deterministically", () => {
    assertEquals(getCooldownMsForHour(24, 0), 25 * 60_000);
    assertEquals(getCooldownMsForHour(-1, 0), 20 * 60_000);
    assertEquals(getCooldownMsForHour(12, Number.NaN), 25 * 60_000);
});

Deno.test("editorial threshold publishes only valid scores from six to ten", () => {
    for (const score of [6, 7, 8, 9, 10, "7"]) {
        assert(isPublishableImportance(score));
    }
    for (const score of [0, 1, 5, 5.99, 11, Number.NaN, "invalid", null]) {
        assertFalse(isPublishableImportance(score));
    }
});

Deno.test("editorial benchmark defines a distinctive live city-media voice", () => {
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Москва — это интересно");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "@mskint");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "живое городское медиа");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "человеческую деталь");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "не копируй его тексты");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Москва и Подмосковье");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "не новостной RSS-агрегатор");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "собственный узнаваемый голос");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "QR-коды");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "зарубежных катастроф");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Жёстко отсекай рекламу");
});

Deno.test("agent prompt actually injects the tested editorial guide", async () => {
    const source = await Deno.readTextFile(new URL("../agent.ts", import.meta.url));
    assertStringIncludes(source, "${EDITORIAL_STYLE_GUIDE}");
    assertMatch(source, /importance < MIN_IMPORTANCE|isPublishableImportance\(/);
    assertStringIncludes(source, "getMediaPacketLimit(sourceName, MEDIA_PACKET_MAX)");
    assertStringIncludes(source, "getImageDifferenceHash(mediaBytes)");
    assertStringIncludes(source, "Повторяющиеся медиа пропущены");
    assertStringIncludes(source, "isTelegramMediaSourceAllowed(ch)");
    assertStringIncludes(source, "Источник фото/видео: официальный канал");
    assert(!source.includes("TELEGRAM_SOURCE_MEDIA_ENABLED = false"));
    assertStringIncludes(source, "qrcode|qr-code|barcode|bar-code");
    assertStringIncludes(source, "Не делай из каждого материала короткую новостную сводку");
    assertStringIncludes(source, "Не превращай исходную заметку в нейтральную сводку из двух абзацев");
    assertStringIncludes(source, "buildFallbackEditorialSelection(items, 10)");
    assertStringIncludes(source, "Чередуй подачу, не используй один шаблон подряд");
    assertStringIncludes(source, "isFreshUrgent(item, Date.now())");
});

Deno.test("editorial guide balances local life with genuinely important national and world stories", () => {
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Федеральные и мировые новости допустимы");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Не превращай канал в поток зарубежных катастроф");
    assertStringIncludes(EDITORIAL_STYLE_GUIDE, "Практичная жизнь");
});


Deno.test("AI editorial shortlist validates candidate IDs and sorts by score", () => {
    const result = normalizeEditorialSelection([
        { candidateId: 1, score: 82, topic: "город", angle: "Что изменится для жителей", format: "короткая" },
        { candidateId: 0, score: 95, topic: "люди", angle: "Необычная человеческая история", format: "история" },
        { candidateId: 1, score: 99, topic: "дубль", angle: "Повтор ID не должен пройти", format: "новость" },
        { candidateId: 9, score: 100, angle: "Несуществующий кандидат" },
        { candidateId: 2, score: 120, angle: "Недопустимый балл" },
        { candidateId: 3, score: 70, angle: "" }
    ], 3);
    assertEquals(result.map(item => item.candidateId), [0, 1]);
    assertEquals(result[0].score, 95);
    assertEquals(normalizeEditorialSelection("invalid", 3), []);
});


Deno.test("editorial memory recognizes only explicitly linked follow-ups", () => {
    const result = normalizeEditorialSelection([
        { candidateId: 0, score: 90, topic: "город", angle: "Новый этап проекта", format: "новость", storyRelation: "followup", relatedStoryId: "story-123" },
        { candidateId: 1, score: 80, topic: "люди", angle: "Новая история", format: "история" }
    ], 2);
    assertEquals(result[0].storyRelation, "followup");
    assertEquals(result[0].relatedStoryId, "story-123");
    assertEquals(result[1].storyRelation, "new");
    assertEquals(result[1].relatedStoryId, "");
});

Deno.test("editorial voice guide changes tone by story type", () => {
    assertStringIncludes(getEditorialVoiceGuide("происшествие", "ЧП"), "Без шуток");
    assertStringIncludes(getEditorialVoiceGuide("полезное", "изменение правил"), "кого касается");
    assertStringIncludes(getEditorialVoiceGuide("люди", "человеческая история"), "человека");
    assertStringIncludes(getEditorialVoiceGuide("технологии", "исследование"), "простым языком");
    assertStringIncludes(getEditorialVoiceGuide("неизвестная категория", ""), "естественный формат");
});

Deno.test("agent persists a 30-day editorial memory and injects story follow-ups", async () => {
    const source = await Deno.readTextFile(new URL("../agent.ts", import.meta.url));
    assertStringIncludes(source, '["cityframe", "editorial_memory"]');
    assertStringIncludes(source, "30 * 24 * 60 * 60 * 1000");
    assertStringIncludes(source, "storyRelation");
    assertStringIncludes(source, "item.editorialFollowup");
    assertStringIncludes(source, "getEditorialVoiceGuide");
});


Deno.test("AI editorial score is a real publication gate", () => {
    assert(isEditorialScorePublishable(72));
    assert(isEditorialScorePublishable(100));
    assertFalse(isEditorialScorePublishable(71));
    assertFalse(isEditorialScorePublishable(60));
    assert(isEditorialScorePublishable(60, true));
    assertFalse(isEditorialScorePublishable(59, true));
    assertFalse(isEditorialScorePublishable(101, true));
});


Deno.test("exceptional news bypasses the soft cooldown but ordinary stories do not", () => {
    assert(shouldBypassCooldown(88));
    assert(shouldBypassCooldown(100));
    assert(shouldBypassCooldown(40, true));
    assertFalse(shouldBypassCooldown(87));
    assertFalse(shouldBypassCooldown(101));
});

Deno.test("agent evaluates news before applying the publication cadence", async () => {
    const source = await Deno.readTextFile(new URL("../agent.ts", import.meta.url));
    const editorialCall = source.indexOf("const editorialRanked = await rankCandidatesWithAI");
    const cooldownGate = source.indexOf("getPublicationGateReasons({");
    const candidateFilter = source.indexOf("const publicationEligible: any[] = []");
    assert(editorialCall >= 0);
    assert(candidateFilter > editorialCall);
    assert(cooldownGate > candidateFilter);
    assertStringIncludes(source, "if (!editorialRanked.length)");
    assertStringIncludes(source, "Мониторинг и редакционная оценка выполняются независимо");
    assertStringIncludes(source, "Историческая рубрика добавлена как дополнительный выбор");
});

Deno.test("editorial shortlist samples a broad pool and retains a local fallback", async () => {
    const source = await Deno.readTextFile(new URL("../agent.ts", import.meta.url));
    assertStringIncludes(source, "if (shortlist.length === 0) return [];");
    assertStringIncludes(source, "selectEditorialCandidateIndexes(items, 60)");
    assertStringIncludes(source, "sourceName: String(item.sourceName || \"неизвестный источник\")");
    assertStringIncludes(source, "ритуальные церемонии");
    assertStringIncludes(source, "ограниченный локальный отбор");
});


Deno.test("legacy long cooldowns are capped by the new cadence after deployment", () => {
    const last = 1_000_000;
    assertEquals(getEffectiveCooldownUntil(last + 120 * 60_000, last), last + 45 * 60_000);
    assertEquals(getEffectiveCooldownUntil(last + 30 * 60_000, last), last + 30 * 60_000);
    assertEquals(getEffectiveCooldownUntil(0, last), last + 45 * 60_000);
    assertEquals(getEffectiveCooldownUntil(last + 120 * 60_000, 0), last + 120 * 60_000);
});


Deno.test("legal labels require a named entity and explicit legal status in the story", () => {
    assertEquals(getLegalDisclaimersForText("Крымский мост временно не пропускает автомобили."), []);
    assertEquals(getLegalDisclaimersForText("Интерфакс сообщил о перекрытии моста."), []);
    assertEquals(getLegalDisclaimersForText("Фото предоставлено Reuters. В тексте нет юридического статуса."), []);
    assertEquals(getLegalDisclaimersForText("Медуза сообщила о событии."), []);
    assertEquals(getLegalDisclaimersForText("В статье говорится об иностранном агенте без названия."), []);
    const foreignAgentLabels = getLegalDisclaimersForText("Издание «Медуза» включено в реестр иностранных агентов.");
    assertEquals(foreignAgentLabels.length, 1);
    assertStringIncludes(foreignAgentLabels[0], "Медуза");
    assertEquals(getLegalDisclaimersForText("Исламское государство упомянуто в сообщении."), []);
    const bannedLabels = getLegalDisclaimersForText("Исламское государство признано террористической организацией, его деятельность запрещена.");
    assertEquals(bannedLabels.length, 1);
    assertStringIncludes(bannedLabels[0], "Исламское государство");
    assertEquals(getLegalDisclaimersForText("Упоминается некая террористическая организация."), []);
});

Deno.test("publisher card filter rejects OG/feed cards but allows original body photos", () => {
    assert(isPublisherBrandedMedia("Интерфакс", "https://static.interfax.ru/images/card.jpg"));
    assert(isPublisherBrandedMedia("Interfax News", "https://cdn.example.org/article-photo.jpg"));
    assert(isPublisherBrandedMedia("other source", "https://cdn.rbc.ru/images/card.jpg"));
    assert(isPublisherBrandedMedia("Интерфакс", "https://cdn.example.org/article-photo.jpg"));
    assertFalse(isPublisherBrandedMedia("independent city media", "https://cdn.example.org/photo.jpg"));
});

Deno.test("one post cannot attach two images or two videos", () => {
    assert(canAddMediaType("image", []));
    assertFalse(canAddMediaType("image", ["image"]));
    assert(canAddMediaType("video", ["image"]));
    assertFalse(canAddMediaType("video", ["video"]));
    assertFalse(canAddMediaType("audio", []));
});

Deno.test("Commons image fallback requires a strong headline match", () => {
    assertFalse(hasStrongCommonsTitleMatch("150 тысяч человек в России на крайней стадии игровой зависимости", "Green leather armchair in an empty living room"));
    assertFalse(hasStrongCommonsTitleMatch("Крымский мост временно не пускает автомобили", "Generic sea landscape"));
    assert(hasStrongCommonsTitleMatch("Актёр Николай Маликов умер в 78 лет", "Николай Маликов actor portrait"));
});


Deno.test("Commons licensing accepts only public domain and reusable CC BY licenses", () => {
    assert(isAllowedCommonsLicense("CC0"));
    assert(isAllowedCommonsLicense("Public domain"));
    assert(isAllowedCommonsLicense("CC BY 4.0"));
    assert(isAllowedCommonsLicense("CC BY-SA 3.0"));
    assertFalse(isAllowedCommonsLicense("CC BY-NC 4.0"));
    assertFalse(isAllowedCommonsLicense("All rights reserved"));
});


Deno.test("editorial voice guide selects the four distinct post formats", () => {
    assertStringIncludes(getEditorialVoiceGuide("происшествие", "срочная новость"), "ФОРМАТ 1");
    assertStringIncludes(getEditorialVoiceGuide("люди", "необычная история"), "ФОРМАТ 2");
    assertStringIncludes(getEditorialVoiceGuide("сервис", "полезная информация"), "ФОРМАТ 3");
    assertStringIncludes(getEditorialVoiceGuide("город", "городская жизнь"), "ФОРМАТ 4");
});

Deno.test("generic evergreen advice is rejected unless there is a concrete news hook", () => {
    assert(isGenericEvergreenAdvice("Отоларинголог советует не тянуть с визитом к врачу при заложенности ушей."));
    assert(isGenericEvergreenAdvice("Врач объяснил, какие симптомы нельзя игнорировать."));
    assertFalse(isGenericEvergreenAdvice("В Москве выявили вспышку кори, врачи предупреждают о симптомах."));
    assertFalse(isGenericEvergreenAdvice("Опубликовано новое исследование, которое выявило ранее неизвестный фактор риска."));
    assertFalse(isGenericEvergreenAdvice("В России ввели новые правила оказания медицинской помощи."));
    assertFalse(isGenericEvergreenAdvice("Врач рассказал о необычном случае массового отравления в школе."));
});

Deno.test("editorial candidate sampling keeps topic diversity and original candidate IDs", () => {
    const items = [
        { title: "Московский транспорт изменит расписание", desc: "Подробное описание изменения расписания транспорта в Москве.", sourceName: "feed-a", postDate: 100 },
        { title: "В Москве нашли необычное животное", desc: "Жители обнаружили необычное животное во дворе жилого дома.", sourceName: "feed-a", postDate: 99 },
        { title: "В музее откроют новую выставку", desc: "Новая выставка откроется для посетителей на этой неделе.", sourceName: "feed-b", postDate: 98 },
        { title: "Учёные представили новое исследование", desc: "Исследователи опубликовали результаты новой научной работы.", sourceName: "feed-c", postDate: 97 },
        { title: "В районе изменят правила парковки", desc: "Новые правила парковки начнут действовать со следующего месяца.", sourceName: "feed-a", postDate: 96 }
    ];
    const selected = selectEditorialCandidateIndexes(items, 5);
    assertEquals(selected.length, 5);
    assertEquals(new Set(selected).size, 5);
    assert(selected.includes(1));
    assert(selected.includes(2));
    assert(selected.includes(3));
});

Deno.test("local editorial fallback selects only concrete, interesting, recent candidates", () => {
    const now = Date.now();
    const items = [
        { title: "В Москве нашли необычную скульптуру", desc: "Жители заметили необычную деталь на городской скульптуре. История быстро привлекла внимание прохожих.", sourceName: "city", sourceType: "tg", mediaType: "image", postDate: now - 30 * 60_000 },
        { title: "Врач рассказал, какие симптомы нельзя игнорировать", desc: "Специалист дал общие советы о здоровье и профилактике без нового события или исследования.", sourceName: "feed", sourceType: "rss", mediaType: "none", postDate: now - 20 * 60_000 },
        { title: "Рекламная акция: скидки на услуги", desc: "Промокод и предложение купить услугу со скидкой.", sourceName: "feed", sourceType: "rss", mediaType: "image", postDate: now - 10 * 60_000 }
    ];
    const selected = buildFallbackEditorialSelection(items, 8, now);
    assertEquals(selected.length, 1);
    assertEquals(selected[0].candidateId, 0);
    assert(selected[0].score >= 72);
});


Deno.test("MAX post formatter creates a clean branded headline and readable paragraph layout", () => {
    const formatted = formatMaxEditorialPost(
        "ГОРОД В КАДРЕ\n\nИИ поменял сюжет «Майкла» без пересъёмок\n\nСоздатели фильма использовали нейросеть. Деталей пока нет.\n\nЭто изменило процесс монтажа.",
        "ИИ поменял сюжет фильма"
    );
    assertStringIncludes(formatted, "<b>🤖 ИИ поменял сюжет «Майкла» без пересъёмок</b>");
    assertStringIncludes(formatted, "нейросеть. Деталей пока нет.");
    assertStringIncludes(formatted, "\n\nЭто изменило процесс монтажа.");
    assertNotMatch(formatted, /ГОРОД В КАДРЕ/);
});

Deno.test("MAX post formatter preserves existing topic emoji and history marker", () => {
    const formatted = formatMaxEditorialPost("🏛️ История Москвы.\n\nСтаринный вокзал сохранил необычную деталь.", "архитектура");
    assertStringIncludes(formatted, "<b>🏛️ История Москвы.</b>");
    assertEquals((formatted.match(/🏛️/g) || []).length, 1);
});

Deno.test("MAX post formatter does not bold a long unstructured paragraph", () => {
    const paragraph = "Это длинный текст без отдельного заголовка. ".repeat(6).trim();
    const formatted = formatMaxEditorialPost(paragraph, "городская новость");
    assertEquals(formatted.replace(/\n\n/g, " "), paragraph);
    assertFalse(formatted.includes("<b>"));
});


Deno.test("MAX post formatter breaks long copy into short two-sentence paragraphs", () => {
    const formatted = formatMaxEditorialPost(
        "Заголовок новости\n\nПервое предложение объясняет, что произошло. Второе добавляет важную деталь. Третье раскрывает последствия для жителей. Четвёртое уточняет сроки изменений. Пятое сообщает, что будет дальше.",
        "городская новость"
    );
    const body = formatted.replace(/^<b>[\s\S]*?<\/b>\n\n/, "");
    const paragraphs = body.split("\n\n");
    assertEquals(paragraphs.length, 3);
    assertStringIncludes(paragraphs[0], "Первое предложение");
    assertStringIncludes(paragraphs[0], "Второе добавляет");
    assertStringIncludes(paragraphs[1], "Третье раскрывает");
    assertStringIncludes(paragraphs[2], "Пятое сообщает");
});


Deno.test("publication gates are evaluated per candidate and preserve urgent exceptions", () => {
    assertEquals(getPublicationGateReasons({ score: 84, urgent: false, inRegularWindow: true, cooldownActive: true, dailyLimitReached: false }), ["cooldown"]);
    assertEquals(getPublicationGateReasons({ score: 70, urgent: true, inRegularWindow: false, cooldownActive: true, dailyLimitReached: true }), []);
    assertEquals(getPublicationGateReasons({ score: 91, urgent: false, inRegularWindow: false, cooldownActive: false, dailyLimitReached: false }), ["outside_regular_window"]);
    assertEquals(getPublicationGateReasons({ score: 92, urgent: false, inRegularWindow: false, cooldownActive: false, dailyLimitReached: false }), []);
    assertEquals(getPublicationGateReasons({ score: 95, urgent: false, inRegularWindow: true, cooldownActive: false, dailyLimitReached: true }), ["daily_limit"]);
});

Deno.test("publication gate helper is used in the production candidate loop", async () => {
    const source = await Deno.readTextFile(new URL("../agent.ts", import.meta.url));
    assert(source.includes("getPublicationGateReasons({"));
    assert(source.includes("publicationEligible: any[]"));
    assert(source.includes("publicationEligible.length === 0"));
});


Deno.test("Telegram media is enabled only for approved official/public-service channels", () => {
    assert(TELEGRAM_MEDIA_ALLOWED_CHANNELS.size >= OFFICIAL_MEDIA_ONLY_CHANNELS.size + 10);
    assert(isTelegramMediaSourceAllowed("mchs_official"));
    assert(isTelegramMediaSourceAllowed("MOSMETRO"));
    assert(isTelegramMediaSourceAllowed("mosgortrans"));
    assertFalse(isTelegramMediaSourceAllowed("moscowach"));
    assertFalse(isTelegramMediaSourceAllowed("baza"));
    assertFalse(isTelegramMediaSourceAllowed("unknown_channel"));
});

Deno.test("fallback editorial selection gives a meaningful preference to media-backed stories", () => {
    const now = Date.now();
    const textOnly = buildFallbackEditorialSelection([
        { title: "В Москве открыли новый городской объект", desc: "Подробное описание события и его значения для жителей московского района.", sourceName: "mos.ru", postDate: now, mediaType: "none" }
    ], 1, now)[0];
    const withMedia = buildFallbackEditorialSelection([
        { title: "В Москве открыли новый городской объект", desc: "Подробное описание события и его значения для жителей московского района.", sourceName: "mos.ru", postDate: now, mediaType: "image" }
    ], 1, now)[0];
    assert(textOnly && withMedia);
    assertEquals(withMedia.score - textOnly.score, 8);
});
