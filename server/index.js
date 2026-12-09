const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { getVideoDetails, getSubtitles } = require('youtube-caption-extractor');
const { pinyin } = require('pinyin-pro');

const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const SEED_PATH = path.join(__dirname, 'seed-captions.json');
let SEED_CAPTIONS = {};
try {
  if (fs.existsSync(SEED_PATH)) {
    SEED_CAPTIONS = JSON.parse(fs.readFileSync(SEED_PATH, 'utf8'));
  }
} catch {}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DEFAULT_STORE = {
  videos: [],
  vocab: [
    {
      id: 'sample-1',
      word: 'procrastinate',
      phonetic: '/prəˈkræstɪneɪt/',
      audio: 'https://api.dictionaryapi.dev/media/pronunciations/en/procrastinate-au.mp3',
      partOfSpeech: 'verb',
      meaningVi: 'trì hoãn, chần chừ',
      meaningEn: 'To delay or postpone action; put off doing something.',
      exampleEn: 'Most people procrastinate when a task feels overwhelming.',
      exampleVi: 'Hầu hết mọi người đều trì hoãn khi một nhiệm vụ có vẻ quá sức.',
      videoId: 'arj7oStGLkU',
      videoTitle: 'Inside the Mind of a Master Procrastinator | Tim Urban | TED',
      timestamp: 12.6,
      interval: 1,
      easeFactor: 2.5,
      repetitions: 1,
      mastery: 1,
      nextReview: Date.now(),
      createdAt: Date.now() - 86400000,
    },
    {
      id: 'sample-2',
      word: 'gratification',
      phonetic: '/ˌɡrætɪfɪˈkeɪʃən/',
      audio: '',
      partOfSpeech: 'noun',
      meaningVi: 'sự hài lòng, thỏa mãn tức thời',
      meaningEn: 'Pleasure, especially when gained from the satisfaction of a desire.',
      exampleEn: 'The Instant Gratification Monkey only cares about easy and fun.',
      exampleVi: 'Chú Khỉ Thỏa Mãn Tức Thời chỉ quan tâm đến những gì dễ dàng và vui vẻ.',
      videoId: 'arj7oStGLkU',
      videoTitle: 'Inside the Mind of a Master Procrastinator | Tim Urban | TED',
      timestamp: 180,
      interval: 3,
      easeFactor: 2.5,
      repetitions: 2,
      mastery: 2,
      nextReview: Date.now(),
      createdAt: Date.now() - 172800000,
    },
  ],
  dictCache: {},
  translateCache: {},
  stats: {
    streakDays: 1,
    lastStudyDate: new Date().toISOString().slice(0, 10),
    linesShadowed: 0,
    linesDictated: 0,
    minutesStudied: 0,
  },
};

function loadStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2));
      return JSON.parse(JSON.stringify(DEFAULT_STORE));
    }
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      ...DEFAULT_STORE,
      ...parsed,
      dictCache: parsed.dictCache || {},
      translateCache: parsed.translateCache || {},
      stats: { ...DEFAULT_STORE.stats, ...(parsed.stats || {}) },
    };
  } catch (err) {
    console.error('Failed to read store:', err);
    return JSON.parse(JSON.stringify(DEFAULT_STORE));
  }
}

function saveStore(store) {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
  } catch (err) {
    console.error('Failed to save store:', err);
  }
}

function extractVideoId(input) {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /[?&]v=([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match && match[1]) return match[1];
  }
  return null;
}

function cleanText(text) {
  return (text || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\r?\n/g, ' ')
    .replace(/^>+\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isLikelyChinese(subs) {
  if (!subs || subs.length === 0) return false;
  const sample = subs
    .slice(0, 12)
    .map((s) => cleanText(s.text || s.en || ''))
    .join(' ');
  return /[\u4E00-\u9FFF]/.test(sample);
}

function isLikelyVietnamese(subs) {
  if (!subs || subs.length === 0) return false;
  const sample = subs
    .slice(0, 12)
    .map((s) => cleanText(s.text || s.vi || ''))
    .join(' ');
  if (!sample) return false;
  // Reject Arabic, Cyrillic, CJK, Korean, Thai, Devanagari, etc.
  if (/[\u0600-\u06FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0E00-\u0E7F\u0900-\u097F]/.test(sample)) {
    return false;
  }
  // Must contain actual Vietnamese diacritics
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(sample);
}

function mergeCaptionLines(rawSubs, lang = 'en') {
  const merged = [];
  let buffer = null;
  const isZh = lang === 'zh';

  for (const item of rawSubs) {
    const start = parseFloat(item.start) || 0;
    const dur = parseFloat(item.dur) || 2.5;
    const text = cleanText(item.text);
    if (!text) continue;
    // Skip translator credits at 0s if present
    if (start < 2.5 && /translator:|reviewer:|翻译人员|校对人员/i.test(text)) continue;

    if (!buffer) {
      buffer = { start, end: start + dur, text };
    } else {
      const gap = start - buffer.end;
      const endsSentence = isZh ? /[。！？!?]["'”’]?$/.test(buffer.text) : /[.!?]["']?$/.test(buffer.text);
      const combinedLen = buffer.text.length + text.length;
      const maxLen = isZh ? 42 : 115;
      if (!endsSentence && gap < 1.2 && combinedLen < maxLen && (start + dur - buffer.start) < 9) {
        buffer.text = isZh
          ? `${buffer.text}${text}`.replace(/\s+/g, ' ').trim()
          : `${buffer.text} ${text}`.replace(/\s+/g, ' ').trim();
        buffer.end = Math.max(buffer.end, start + dur);
      } else {
        merged.push(buffer);
        buffer = { start, end: start + dur, text };
      }
    }
  }
  if (buffer) merged.push(buffer);

  return merged.map((line, idx) => ({
    id: idx,
    start: Number(line.start.toFixed(2)),
    end: Number(Math.max(line.end, line.start + 1.2).toFixed(2)),
    en: line.text,
    pinyin: isZh ? pinyin(line.text) : '',
    vi: '',
  }));
}

function alignVietnameseSubs(enLines, viRawSubs) {
  if (!viRawSubs || viRawSubs.length === 0) return enLines;
  const viCleaned = viRawSubs
    .map((v) => ({
      start: parseFloat(v.start) || 0,
      end: (parseFloat(v.start) || 0) + (parseFloat(v.dur) || 2.5),
      text: cleanText(v.text),
    }))
    .filter((v) => v.text && !(v.start < 2 && /translator:|reviewer:/i.test(v.text)));

  return enLines.map((enLine) => {
    const mid = (enLine.start + enLine.end) / 2;
    const overlapping = viCleaned.filter((v) => {
      const overlap = Math.min(enLine.end, v.end) - Math.max(enLine.start, v.start);
      return overlap > 0.35 || (v.start <= mid && v.end >= mid);
    });
    if (overlapping.length > 0) {
      return {
        ...enLine,
        vi: overlapping.map((o) => o.text).join(' ').replace(/\s+/g, ' ').trim(),
      };
    }
    // Nearest fallback within 1.5s
    let best = null;
    let bestDiff = 1.5;
    for (const v of viCleaned) {
      const diff = Math.abs(v.start - enLine.start);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = v;
      }
    }
    return { ...enLine, vi: best ? best.text : '' };
  });
}

async function translateText(text, store, sourceLang = 'en', targetLang = 'vi') {
  const key = cleanText(text);
  if (!key) return '';
  const src = sourceLang === 'zh' ? 'zh-CN' : sourceLang;
  const cacheKey = `${src}|${targetLang}:${key}`;
  if (store.translateCache[cacheKey]) return store.translateCache[cacheKey];
  if (src === 'en' && targetLang === 'vi' && store.translateCache[key]) return store.translateCache[key];

  // Primary: Google Translate GTX endpoint with browser User-Agent (fast, accurate, no strict 5k/day limit)
  try {
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(src)}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(key.slice(0, 800))}`;
    const res = await fetch(gtxUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.[0])) {
        const translated = cleanText(data[0].map((part) => part?.[0] || '').join(''));
        if (translated) {
          store.translateCache[cacheKey] = translated;
          return translated;
        }
      }
    }
  } catch (err) {
    console.warn('GTX translate fallback:', err.message);
  }

  // Fallback: MyMemory
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(key.slice(0, 480))}&langpair=${src}|${targetLang}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      if (translated && !/MYMEMORY WARNING/i.test(translated)) {
        const cleaned = cleanText(translated);
        store.translateCache[cacheKey] = cleaned;
        return cleaned;
      }
    }
  } catch (err) {
    console.warn('MyMemory translate error:', err.message);
  }
  return '';
}

function parseSrtOrVtt(raw) {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/, '');
  const blocks = normalized.split(/\n{2,}/);
  const lines = [];
  const timeRe = /(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(\d{1,2}:)?(\d{2}):(\d{2})[.,](\d{3})/;

  const toSec = (h, m, s, ms) =>
    (h ? parseInt(h, 10) : 0) * 3600 +
    parseInt(m, 10) * 60 +
    parseInt(s, 10) +
    parseInt(ms, 10) / 1000;

  for (const block of blocks) {
    const parts = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const timeIdx = parts.findIndex((p) => timeRe.test(p));
    if (timeIdx !== -1) {
      const m = parts[timeIdx].match(timeRe);
      const start = toSec(m[1], m[2], m[3], m[4]);
      const end = toSec(m[5], m[6], m[7], m[8]);
      const text = cleanText(parts.slice(timeIdx + 1).join(' ').replace(/<[^>]+>/g, ''));
      if (text) {
        lines.push({ id: lines.length, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)), en: text, vi: '' });
      }
    }
  }
  // Support YouTube's native "Show transcript" copy-paste format:
  // e.g. "0:00\n茶歇中文第102集...\n0:17\n大家好..."
  if (lines.length === 0) {
    const rawLines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
    const ytTimeRe = /^(\d{1,2}:)?(\d{1,2}):(\d{2})$/;
    const parsedYt = [];
    for (let i = 0; i < rawLines.length; i++) {
      const m = rawLines[i].match(ytTimeRe);
      if (m) {
        const h = m[1] ? parseInt(m[1], 10) : 0;
        const min = parseInt(m[2], 10);
        const sec = parseInt(m[3], 10);
        const start = h * 3600 + min * 60 + sec;
        const textParts = [];
        while (i + 1 < rawLines.length && !ytTimeRe.test(rawLines[i + 1])) {
          textParts.push(rawLines[++i]);
        }
        const text = cleanText(textParts.join(' '));
        if (text) parsedYt.push({ start, text });
      }
    }
    if (parsedYt.length > 0) {
      for (let i = 0; i < parsedYt.length; i++) {
        const start = parsedYt[i].start;
        const nextStart = parsedYt[i + 1]?.start;
        const end = nextStart && nextStart > start ? nextStart : start + 4;
        lines.push({ id: i, start, end, en: parsedYt[i].text, vi: '' });
      }
    }
  }
  // If user pasted plain text without timestamps, create 4-second spaced lines
  if (lines.length === 0) {
    const plainLines = raw
      .split(/\n+/)
      .map((l) => cleanText(l))
      .filter(Boolean);
    plainLines.forEach((text, i) => {
      lines.push({ id: i, start: i * 4, end: (i + 1) * 4, en: text, vi: '' });
    });
  }
  return lines;
}

async function fetchOEmbed(videoId) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
    );
    if (res.ok) return await res.json();
  } catch {
    // ignore
  }
  return null;
}

// Curated featured samples (metadata only — captions load live on click!)
const FEATURED_SAMPLES = [
  {
    videoId: 'arj7oStGLkU',
    title: 'Inside the Mind of a Master Procrastinator | Tim Urban | TED',
    channel: 'TED',
    level: 'B2',
    topic: 'Psychology',
    duration: '14:04',
    thumbnail: 'https://i.ytimg.com/vi/arj7oStGLkU/hqdefault.jpg',
  },
  {
    videoId: 'H14bBuluwB8',
    title: 'Grit: The power of passion and perseverance | Angela Lee Duckworth',
    channel: 'TED',
    level: 'B1',
    topic: 'Motivation',
    duration: '6:13',
    thumbnail: 'https://i.ytimg.com/vi/H14bBuluwB8/hqdefault.jpg',
  },
  {
    videoId: 'eIho2S0ZahI',
    title: 'How to speak so that people want to listen | Julian Treasure',
    channel: 'TED',
    level: 'B2',
    topic: 'Speaking',
    duration: '9:58',
    thumbnail: 'https://i.ytimg.com/vi/eIho2S0ZahI/hqdefault.jpg',
  },
  {
    videoId: '5MgBikgcWnY',
    title: 'The first 20 hours — how to learn anything | Josh Kaufman',
    channel: 'TEDx Talks',
    level: 'B1',
    topic: 'Learning',
    duration: '19:27',
    thumbnail: 'https://i.ytimg.com/vi/5MgBikgcWnY/hqdefault.jpg',
  },
  {
    videoId: 'W86cTIoMv2U',
    title: 'Why do we dream? | Amy Adkins | TED-Ed',
    channel: 'TED-Ed',
    level: 'B1',
    topic: 'Science',
    duration: '5:44',
    thumbnail: 'https://i.ytimg.com/vi/W86cTIoMv2U/hqdefault.jpg',
  },
  {
    videoId: '8jPQjjsBbIc',
    title: 'How to stay calm when you know you’ll be stressed | Daniel Levitin',
    channel: 'TED',
    level: 'B2',
    topic: 'Lifestyle',
    duration: '12:21',
    thumbnail: 'https://i.ytimg.com/vi/8jPQjjsBbIc/hqdefault.jpg',
  },
];

// --- API Routes ---

app.get('/api/health', (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/library', (req, res) => {
  const store = loadStore();
  let dirty = false;
  for (const v of store.videos) {
    if (v.subtitles?.some((s) => s.vi) && !isLikelyVietnamese(v.subtitles)) {
      v.subtitles.forEach((s) => {
        s.vi = '';
      });
      v.hasNativeVi = false;
      dirty = true;
    }
  }
  if (dirty) saveStore(store);
  res.json({
    videos: store.videos,
    featured: FEATURED_SAMPLES,
    stats: store.stats,
  });
});

app.post('/api/youtube/preview', async (req, res) => {
  const { url } = req.body || {};
  const videoId = extractVideoId(url);
  if (!videoId) return res.status(400).json({ error: 'Link YouTube không hợp lệ.' });

  const oembed = await fetchOEmbed(videoId);
  res.json({
    videoId,
    title: oembed?.title || `YouTube Video (${videoId})`,
    channel: oembed?.author_name || 'YouTube',
    thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  });
});

app.post('/api/youtube/import', async (req, res) => {
  try {
    const { url, forceRefresh, lang: reqLang } = req.body || {};
    const lang = reqLang === 'zh' ? 'zh' : 'en';
    const videoId = extractVideoId(url);
    if (!videoId) {
      return res.status(400).json({ error: 'Không nhận diện được link YouTube. Chị vui lòng dán link dạng youtube.com/watch?v=... hoặc youtu.be/...' });
    }

    const store = loadStore();
    const existing = store.videos.find((v) => v.videoId === videoId && (v.lang || 'en') === lang);
    const existingViValid = existing?.subtitles?.some((s) => s.vi) ? isLikelyVietnamese(existing.subtitles) : false;
    if (existing && !forceRefresh && existing.subtitles?.length > 0 && existingViValid) {
      return res.json({ video: existing, cached: true });
    }

    const [oembed, viSubs] = await Promise.all([
      fetchOEmbed(videoId),
      getSubtitles({ videoID: videoId, lang: 'vi' }).catch(() => []),
    ]);

    let sourceRaw = [];
    let detailsTitle = '';

    if (lang === 'zh') {
      const zhCodes = ['zh-Hans', 'zh-CN', 'zh', 'zh-Hant', 'zh-TW'];
      for (const code of zhCodes) {
        const subs = await getSubtitles({ videoID: videoId, lang: code }).catch(() => []);
        if (subs.length > 0 && isLikelyChinese(subs)) {
          sourceRaw = subs;
          break;
        }
      }
      if (sourceRaw.length === 0 && SEED_CAPTIONS[`${videoId}_zh`]) {
        sourceRaw = SEED_CAPTIONS[`${videoId}_zh`].raw || [];
      }
      if (sourceRaw.length === 0) {
        return res.status(422).json({
          error: 'YouTube đang chặn máy chủ đám mây (Render) đọc tự động phụ đề của video này. Chị chỉ cần mở video trên YouTube → bấm "Hiện bản chép lời (Show transcript)" → Copy toàn bộ rồi dán vào ô bên dưới (tự khớp đúng từng giây!), hoặc mở http://localhost:3456 trên máy Mac để tách tự động 100%.',
          needsManualSubtitles: true,
          videoId,
          lang: 'zh',
          title: oembed?.title || `YouTube (${videoId})`,
          channel: oembed?.author_name || 'YouTube',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }
    } else {
      const details = await getVideoDetails({ videoID: videoId, lang: 'en' }).catch(() => null);
      detailsTitle = details?.title || '';
      sourceRaw = details?.subtitles || [];
      if (sourceRaw.length === 0) {
        sourceRaw = await getSubtitles({ videoID: videoId, lang: 'en-US' }).catch(() => []);
      }
      if (sourceRaw.length === 0) {
        sourceRaw = await getSubtitles({ videoID: videoId, lang: 'en-GB' }).catch(() => []);
      }
      if (sourceRaw.length === 0 && SEED_CAPTIONS[`${videoId}_en`]) {
        sourceRaw = SEED_CAPTIONS[`${videoId}_en`].raw || [];
      }
      if (sourceRaw.length === 0) {
        return res.status(422).json({
          error: 'YouTube đang chặn máy chủ đám mây (Render) đọc tự động phụ đề của video này. Chị chỉ cần mở video trên YouTube → bấm "Hiện bản chép lời (Show transcript)" → Copy toàn bộ rồi dán vào ô bên dưới (tự khớp đúng từng giây!), hoặc mở http://localhost:3456 trên máy Mac để tách tự động 100%.',
          needsManualSubtitles: true,
          videoId,
          lang: 'en',
          title: oembed?.title || detailsTitle || `YouTube (${videoId})`,
          channel: oembed?.author_name || 'YouTube',
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        });
      }
    }

    let subtitles = mergeCaptionLines(sourceRaw, lang);
    const hasNativeVi = viSubs && viSubs.length > 0 && isLikelyVietnamese(viSubs);
    if (hasNativeVi) {
      subtitles = alignVietnameseSubs(subtitles, viSubs);
    } else {
      const initialCount = Math.min(15, subtitles.length);
      for (let i = 0; i < initialCount; i += 5) {
        const batch = subtitles.slice(i, Math.min(i + 5, initialCount));
        await Promise.all(
          batch.map(async (line) => {
            line.vi = await translateText(line.en, store, lang, 'vi');
          })
        );
      }
    }

    const lastEnd = subtitles[subtitles.length - 1]?.end || 0;
    const mins = Math.floor(lastEnd / 60);
    const secs = Math.floor(lastEnd % 60).toString().padStart(2, '0');

    const videoObj = {
      videoId,
      lang,
      title: oembed?.title || detailsTitle || `YouTube Video (${videoId})`,
      channel: oembed?.author_name || 'YouTube',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: `${mins}:${secs}`,
      level: existing?.level || (lang === 'zh' ? 'HSK' : 'B1'),
      hasNativeVi,
      subtitles,
      progress: existing?.progress || {
        lastLineIndex: 0,
        dictatedIds: [],
        shadowedIds: [],
        updatedAt: Date.now(),
      },
      addedAt: existing?.addedAt || Date.now(),
    };

    const idx = store.videos.findIndex((v) => v.videoId === videoId && (v.lang || 'en') === lang);
    if (idx >= 0) store.videos[idx] = videoObj;
    else store.videos.unshift(videoObj);

    saveStore(store);
    res.json({ video: videoObj, cached: false });
  } catch (err) {
    console.error('Import error:', err);
    res.status(500).json({ error: 'Có lỗi khi tải phụ đề YouTube: ' + err.message });
  }
});

app.post('/api/youtube/import-custom', async (req, res) => {
  try {
    const { url, title, srtText, lang: reqLang } = req.body || {};
    const videoId = extractVideoId(url);
    if (!videoId) return res.status(400).json({ error: 'Link YouTube không hợp lệ.' });
    if (!srtText || !srtText.trim()) return res.status(400).json({ error: 'Vui lòng dán nội dung phụ đề SRT hoặc kịch bản.' });

    const detectedZh = /[\u4E00-\u9FFF]/.test(srtText);
    const lang = reqLang === 'zh' || detectedZh ? 'zh' : 'en';

    const store = loadStore();
    const oembed = await fetchOEmbed(videoId);
    const subtitles = parseSrtOrVtt(srtText).map((line) => ({
      ...line,
      pinyin: lang === 'zh' ? pinyin(line.en) : '',
    }));

    const initialCount = Math.min(12, subtitles.length);
    for (let i = 0; i < initialCount; i += 4) {
      const batch = subtitles.slice(i, Math.min(i + 4, initialCount));
      await Promise.all(
        batch.map(async (line) => {
          line.vi = await translateText(line.en, store, lang, 'vi');
        })
      );
    }

    const lastEnd = subtitles[subtitles.length - 1]?.end || 0;
    const mins = Math.floor(lastEnd / 60);
    const secs = Math.floor(lastEnd % 60).toString().padStart(2, '0');

    const videoObj = {
      videoId,
      lang,
      title: title || oembed?.title || `YouTube Video (${videoId})`,
      channel: oembed?.author_name || 'YouTube',
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: `${mins}:${secs}`,
      level: lang === 'zh' ? 'HSK' : 'B1',
      hasNativeVi: false,
      subtitles,
      progress: { lastLineIndex: 0, dictatedIds: [], shadowedIds: [], updatedAt: Date.now() },
      addedAt: Date.now(),
    };

    const idx = store.videos.findIndex((v) => v.videoId === videoId && (v.lang || 'en') === lang);
    if (idx >= 0) store.videos[idx] = videoObj;
    else store.videos.unshift(videoObj);
    saveStore(store);

    res.json({ video: videoObj });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/translate-lines', async (req, res) => {
  try {
    const { videoId, lineIds, lines, lang: reqLang } = req.body || {};
    const lang = reqLang === 'zh' ? 'zh' : 'en';
    const store = loadStore();
    const video = store.videos.find((v) => v.videoId === videoId && (v.lang || 'en') === lang) ||
      store.videos.find((v) => v.videoId === videoId);
    const updated = {};

    // Stateless mode: client sends { id, en } directly (works even after cloud restarts)
    if (Array.isArray(lines) && lines.length > 0) {
      const targets = lines.slice(0, 15);
      for (let i = 0; i < targets.length; i += 5) {
        const batch = targets.slice(i, i + 5);
        await Promise.all(
          batch.map(async (item) => {
            if (!item?.en) return;
            const srcLang = /[\u4E00-\u9FFF]/.test(item.en) ? 'zh' : lang;
            const vi = await translateText(item.en, store, srcLang, 'vi');
            updated[item.id] = vi;
            if (video) {
              const found = video.subtitles.find((l) => l.id === item.id);
              if (found) found.vi = vi;
            }
          })
        );
      }
      saveStore(store);
      return res.json({ translations: updated });
    }

    if (!video) return res.status(404).json({ error: 'Không tìm thấy video.' });

    const targets = (lineIds || []).slice(0, 15);
    for (let i = 0; i < targets.length; i += 5) {
      const batch = targets.slice(i, i + 5);
      await Promise.all(
        batch.map(async (id) => {
          const line = video.subtitles.find((l) => l.id === id);
          if (line && !line.vi) {
            const vi = await translateText(line.en, store, video.lang || lang, 'vi');
            line.vi = vi;
            updated[id] = vi;
          } else if (line) {
            updated[id] = line.vi;
          }
        })
      );
    }
    saveStore(store);
    res.json({ translations: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/dictionary', async (req, res) => {
  try {
    const rawInput = (req.query.word || '').toString().trim();
    const isZh = req.query.lang === 'zh' || /[\u4E00-\u9FFF]/.test(rawInput);

    if (isZh) {
      const zhWord = rawInput.replace(/[^\u4E00-\u9FFF]/g, '');
      if (!zhWord) return res.status(400).json({ error: 'Thiếu chữ Hán cần tra.' });
      const store = loadStore();
      const cacheKey = `zh:${zhWord}`;
      if (store.dictCache[cacheKey]) return res.json(store.dictCache[cacheKey]);

      const [meaningVi, meaningEn] = await Promise.all([
        translateText(zhWord, store, 'zh', 'vi'),
        translateText(zhWord, store, 'zh', 'en'),
      ]);

      const result = {
        word: zhWord,
        lang: 'zh',
        phonetic: pinyin(zhWord),
        audio: '',
        meaningVi: meaningVi || zhWord,
        partOfSpeech: 'Tiếng Trung',
        meaningEn: meaningEn || '',
        meanings: meaningEn
          ? [{ partOfSpeech: 'English gloss', definitions: [{ definition: meaningEn, example: '' }] }]
          : [],
      };
      store.dictCache[cacheKey] = result;
      saveStore(store);
      return res.json(result);
    }

    const rawWord = rawInput.toLowerCase().replace(/[^a-z'-]/g, '');
    if (!rawWord) return res.status(400).json({ error: 'Thiếu từ cần tra.' });

    const store = loadStore();
    if (store.dictCache[rawWord]) {
      return res.json(store.dictCache[rawWord]);
    }

    const [dictRes, meaningVi] = await Promise.all([
      fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(rawWord)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      translateText(rawWord, store, 'en', 'vi'),
    ]);

    const entry = Array.isArray(dictRes) ? dictRes[0] : null;
    const phonetic =
      entry?.phonetic ||
      entry?.phonetics?.find((p) => p.text)?.text ||
      '';
    const audio =
      entry?.phonetics?.find((p) => p.audio && p.audio.includes('-us'))?.audio ||
      entry?.phonetics?.find((p) => p.audio)?.audio ||
      '';
    const meanings = (entry?.meanings || []).slice(0, 3).map((m) => ({
      partOfSpeech: m.partOfSpeech,
      definitions: (m.definitions || []).slice(0, 2).map((d) => ({
        definition: d.definition,
        example: d.example || '',
      })),
    }));

    const result = {
      word: entry?.word || rawWord,
      lang: 'en',
      phonetic,
      audio,
      meaningVi: meaningVi || rawWord,
      partOfSpeech: meanings[0]?.partOfSpeech || '',
      meaningEn: meanings[0]?.definitions?.[0]?.definition || '',
      meanings,
    };

    store.dictCache[rawWord] = result;
    saveStore(store);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/library/:videoId/progress', (req, res) => {
  const { videoId } = req.params;
  const { lastLineIndex, dictatedId, shadowedId } = req.body || {};
  const store = loadStore();
  const video = store.videos.find((v) => v.videoId === videoId);
  if (!video) return res.status(404).json({ error: 'Not found' });

  if (typeof lastLineIndex === 'number') {
    video.progress.lastLineIndex = lastLineIndex;
  }
  if (typeof dictatedId === 'number' && !video.progress.dictatedIds.includes(dictatedId)) {
    video.progress.dictatedIds.push(dictatedId);
    store.stats.linesDictated = (store.stats.linesDictated || 0) + 1;
  }
  if (typeof shadowedId === 'number' && !video.progress.shadowedIds.includes(shadowedId)) {
    video.progress.shadowedIds.push(shadowedId);
    store.stats.linesShadowed = (store.stats.linesShadowed || 0) + 1;
  }
  video.progress.updatedAt = Date.now();
  store.stats.lastStudyDate = new Date().toISOString().slice(0, 10);
  saveStore(store);
  res.json({ progress: video.progress, stats: store.stats });
});

app.delete('/api/library/:videoId', (req, res) => {
  const { videoId } = req.params;
  const store = loadStore();
  store.videos = store.videos.filter((v) => v.videoId !== videoId);
  saveStore(store);
  res.json({ ok: true });
});

// Vocabulary & SRS
app.get('/api/vocab', (req, res) => {
  const store = loadStore();
  res.json({ vocab: store.vocab });
});

app.post('/api/vocab', (req, res) => {
  const item = req.body || {};
  if (!item.word) return res.status(400).json({ error: 'Thiếu từ vựng.' });
  const store = loadStore();
  const normalized = item.word.trim().toLowerCase();
  const existing = store.vocab.find((v) => v.word.toLowerCase() === normalized);
  if (existing) {
    return res.json({ item: existing, duplicate: true });
  }
  const newItem = {
    id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    word: item.word.trim(),
    lang: item.lang || (/[\u4E00-\u9FFF]/.test(item.word) ? 'zh' : 'en'),
    phonetic: item.phonetic || '',
    audio: item.audio || '',
    partOfSpeech: item.partOfSpeech || '',
    meaningVi: item.meaningVi || '',
    meaningEn: item.meaningEn || '',
    exampleEn: item.exampleEn || '',
    exampleVi: item.exampleVi || '',
    videoId: item.videoId || '',
    videoTitle: item.videoTitle || '',
    timestamp: item.timestamp || 0,
    interval: 0,
    easeFactor: 2.5,
    repetitions: 0,
    mastery: 0, // 0: seed, 1: sprout, 2: bud, 3: bloom, 4: golden tree
    nextReview: Date.now(),
    createdAt: Date.now(),
  };
  store.vocab.unshift(newItem);
  saveStore(store);
  res.json({ item: newItem, duplicate: false });
});

app.put('/api/vocab/:id/review', (req, res) => {
  const { id } = req.params;
  const { rating } = req.body || {}; // 'again' | 'hard' | 'good' | 'easy'
  const store = loadStore();
  const item = store.vocab.find((v) => v.id === id);
  if (!item) return res.status(404).json({ error: 'Not found' });

  const qMap = { again: 1, hard: 3, good: 4, easy: 5 };
  const q = qMap[rating] ?? 4;

  if (q < 3) {
    item.repetitions = 0;
    item.interval = 0.01; // review again in ~15 mins
    item.mastery = Math.max(0, (item.mastery || 0) - 1);
  } else {
    item.repetitions = (item.repetitions || 0) + 1;
    if (item.repetitions === 1) item.interval = 1;
    else if (item.repetitions === 2) item.interval = 4;
    else item.interval = Math.round((item.interval || 1) * (item.easeFactor || 2.5));
    item.mastery = Math.min(4, (item.mastery || 0) + 1);
  }

  item.easeFactor = Math.max(1.3, (item.easeFactor || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  item.nextReview = Date.now() + item.interval * 24 * 60 * 60 * 1000;
  saveStore(store);
  res.json({ item });
});

app.delete('/api/vocab/:id', (req, res) => {
  const { id } = req.params;
  const store = loadStore();
  store.vocab = store.vocab.filter((v) => v.id !== id);
  saveStore(store);
  res.json({ ok: true });
});

// Serve built frontend in production mode
const DIST_DIR = path.join(__dirname, '..', 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`4You Cinema server running at http://localhost:${PORT}`);
});
