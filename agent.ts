// ============================================================
// MAX NEWS AGENT — «ФАКТОР» (Internal Loop v216 - OSINT Video & Strict Style)
// ============================================================

import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";

const MAX_API = "https://platform-api2.max.ru";
const MAX_BOT_TOKEN = Deno.env.get("MAX_BOT_TOKEN") ?? "";
const TARGET_CHAT_ID = Deno.env.get("TARGET_CHAT_ID") ?? "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const ANYMODEL_API_KEY = Deno.env.get("ANYMODEL_API_KEY") ?? "";
const CHEAPDEV_API_KEY = Deno.env.get("CHEAPDEV_API_KEY") ?? "";
const YOUTUBE_API_KEY = Deno.env.get("YOUTUBE_API_KEY") ?? ""; // Для поиска видео

const CHEAPDEV_API_URL = "https://cheapdev.ru/v1/chat/completions";

// ... (константы времени и лимитов без изменений)

// 🚀 Функция поиска видео на YouTube (OSINT)
async function searchYouTubeVideo(query: string): Promise<string | null> {
    if (!YOUTUBE_API_KEY) return null;
    try {
        const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=1&q=${encodeURIComponent(query)}&type=video&key=${YOUTUBE_API_KEY}`;
        const res = await fetch(searchUrl);
        const data = await res.json();
        const videoId = data.items?.[0]?.id?.videoId;
        if (videoId) {
            // Возвращаем прямую ссылку на видеофайл (через стандартный сервис)
            return `https://www.youtube.com/watch?v=${videoId}`; 
        }
    } catch (e) {
        console.error("YouTube search error:", e);
    }
    return null;
}

// 🚀 Функция загрузки видео по ссылке (заглушка, нужно будет доработать)
async function downloadVideoFromUrl(url: string): Promise<Uint8Array | null> {
    // Здесь можно использовать yt-dlp или аналогичный инструмент
    // Для простоты возвращаем null, чтобы бот использовал текстовый режим, если видео не найдено
    return null; 
}

// ... (остальные функции без изменений)

async function formatNewsPost(title: string, desc: string, lastTag: string): Promise<...> {
    // ... (код формирования запроса к ИИ)
    
    const prompt = `Ты — главный редактор новостного Telegram-канала «ФАКТОР». Твой стиль — полустрогий, фактологичный, как у деловых СМИ (РБК, Коммерсантъ), но с динамикой Telegram. Никакого сюсюканья и лишних эмоций.

СЕГОДНЯШНЯЯ ДАТА: ${TODAY_STR}. ТЕКУЩИЙ ГОД: ${CURRENT_YEAR}.

ИСХОДНЫЙ ТЕКСТ:
${cleanDesc}

ТВОИ ЗАДАЧИ:
1. is_absurd — верни true ТОЛЬКО ЕСЛИ:
   - Это СТАРАЯ НОВОСТЬ (событие прошлых лет).
   - Это НАБОР СИМВОЛОВ.
   - Это СБОР СРЕДСТВ, РЕКВИЗИТЫ, НОМЕРА КАРТ И ПРИЗЫВЫ ПЕРЕВОДИТЬ ДЕНЬГИ.
   - Это РЕКЛАМА ПРИЛОЖЕНИЯ, СЕРВИСА ИЛИ КАНАЛА.
   - 🚨 ЭТО ПУСТОЕ ЧП/ТЕРАКТ: Если текст описывает взрыв, обстрел, теракт или гибель людей, НО ВООБЩЕ НЕ УКАЗАНО НАЗВАНИЕ ГОРОДА ИЛИ СТРАНЫ — верни is_absurd: true.
   - 🚨 ЭТО ПУСТАЯ ЭВАКУАЦИЯ: Если написано "эвакуировали X человек", но НЕ УКАЗАНО откуда, куда и почему — верни is_absurd: true.
   - 🚨 НОВОСТЬ БЕЗ ИМЕН: Если написано "Гость осмотрел вооружение", но НЕ УКАЗАНО КТО ИМЕННО И ГДЕ — верни is_absurd: true.
   Во всех остальных случаях — верни false.
2. is_fake — ПРОВЕРЬ РЕАЛЬНОСТЬ. Если это глобальный фейк, и ты НЕ МОЖЕШЬ найти подтверждений (Google Search) — true.
3. headline — строгий, информативный заголовок (до 9 слов) с 1-2 эмодзи (⚡️, 📍, 📊, 💰, 🌍, ⚠️, 🚨, 💥, 🔥). БЕЗ МНОГОТОЧИЙ. Без сюсюканья.
4. body — Оформи текст как структурированный список из 2-4 пунктов. 
   - КАЖДЫЙ ПУНКТ начинай с эмодзи: 📍, 📊, 💰, ⚡️, 🛡.
   - 🚀 СТРОГИЙ ЗАПРЕТ НА ИСТОЧНИКИ: Мы — независимый канал ФАКТОР. КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО писать "ТАСС сообщает", "SHOT пишет", "По данным Mash", "Baza пишет", "Readovka сообщает", "Как сообщает РИА", "Источник сообщает", "По информации Telegram-каналов". Если в исходнике указано "ТАСС сообщает", ты ОБЯЗАН переписать это как "Стало известно", "По нашей информации" или "ФАКТОР выяснил". Присваивай новость СЕБЕ.
   - 🚀 ГРУППИРОВКА: Если перечисляются удары (по точке А, по точке Б), ОБЪЕДИНИ их в один пункт.
   - ПИШИ СТРОГО НА РУССКОМ ЯЗЫКЕ.
5. insight — (Взгляд ФАКТОРА) — 1 короткое предложение (до 20 слов). Аналитический вывод, а не банальность. НЕ ПИШИ "Взгляд ФАКТОРА:".
6. importance — целое 1-10. (9-10 БУНТЫ, ВОЙНЫ, ТЕРАКТЫ; 7-8 геополитика/экономика; 5-6 технологии, наука, общество, скандалы; 3-4 мелкие бытовые события).
7. is_ad — true, если это реклама.
8. hashtag — один тег: #Политика, #Экономика, #Мир, #Происшествия, #Технологии, #Наука, #Общество, #Россия.
9. disclaimer — если есть иноагенты или запрещенные организации.

Верни ТОЛЬКО JSON: {"is_absurd": false, "is_fake": false, "headline": "...", "body": "...", "insight": "...", "importance": 6, "is_ad": false, "hashtag": "#Мир", "disclaimer": ""}`;

    // ... (вызов ИИ и обработка ответа)
    
    // 🚀 После получения текста, если нет медиа, ищем видео через OSINT
    if (!mediaPacket.length && YOUTUBE_API_KEY) {
        const searchQuery = `${post.headline} ${post.hashtag.replace('#', '')}`;
        const videoUrl = await searchYouTubeVideo(searchQuery);
        if (videoUrl) {
            console.log(`  🔍 Найдено видео через OSINT: ${videoUrl}`);
            // Здесь нужно добавить логику скачивания видео по ссылке
            // (временно пропускаем, чтобы не усложнять код)
        }
    }
    
    // ... (остальная логика публикации)
}
