export async function apiRequest(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Đã có lỗi xảy ra.');
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const rem = (s % 60).toString().padStart(2, '0');
  return `${m}:${rem}`;
}

export function isChineseText(text) {
  return /[\u4E00-\u9FFF]/.test(text || '');
}

export function speakText(text, lang = 'en', rate = 0.95) {
  if (!text || typeof window === 'undefined' || !window.speechSynthesis) return;
  const resolvedLang = lang === 'zh' || isChineseText(text) ? 'zh' : 'en';
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = resolvedLang === 'zh' ? 'zh-CN' : 'en-US';
  utter.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  if (resolvedLang === 'zh') {
    const preferred =
      voices.find((v) => /zh[-_]CN/i.test(v.lang) && /Tingting|Google|Meijia|Natural/i.test(v.name)) ||
      voices.find((v) => /^zh/i.test(v.lang));
    if (preferred) utter.voice = preferred;
  } else {
    const preferred =
      voices.find((v) => v.lang === 'en-US' && /Samantha|Google US|Alex|Natural/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('en'));
    if (preferred) utter.voice = preferred;
  }
  window.speechSynthesis.speak(utter);
}

export function speakEnglish(text, rate = 0.95) {
  speakText(text, 'en', rate);
}

export function playAudioOrSpeak(audioUrl, fallbackText, lang = 'en') {
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    audio.play().catch(() => speakText(fallbackText, lang));
  } else {
    speakText(fallbackText, lang);
  }
}

export function normalizeWord(w, lang = 'en') {
  if (lang === 'zh' || isChineseText(w)) {
    return (w || '').replace(/[^\u4E00-\u9FFF0-9]/g, '');
  }
  return (w || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9']/g, '');
}

export function tokenizeSentence(text, lang = 'en') {
  if (!text) return [];
  if (lang === 'zh' || isChineseText(text)) {
    // Split into individual Chinese characters (keeping punctuation attached cleanly or separate)
    return Array.from(text).filter((ch) => ch.trim() !== '');
  }
  return text.split(/\s+/).filter(Boolean);
}

export function compareSentenceWords(targetText, spokenOrTypedText, lang = 'en') {
  const isZh = lang === 'zh' || isChineseText(targetText);
  const targetTokens = tokenizeSentence(targetText, isZh ? 'zh' : 'en');
  const inputTokens = isZh
    ? Array.from(spokenOrTypedText || '')
        .map((c) => normalizeWord(c, 'zh'))
        .filter(Boolean)
    : (spokenOrTypedText || '')
        .split(/\s+/)
        .map((w) => normalizeWord(w, 'en'))
        .filter(Boolean);

  const inputPool = [...inputTokens];
  let matchedCount = 0;

  const results = targetTokens.map((raw, idx) => {
    const norm = normalizeWord(raw, isZh ? 'zh' : 'en');
    if (!norm) return { raw, status: 'punctuation' };

    if (inputTokens[idx] === norm) {
      const pIdx = inputPool.indexOf(norm);
      if (pIdx !== -1) inputPool.splice(pIdx, 1);
      matchedCount++;
      return { raw, status: 'correct' };
    }
    const poolIdx = inputPool.indexOf(norm);
    if (poolIdx !== -1) {
      inputPool.splice(poolIdx, 1);
      matchedCount++;
      return { raw, status: 'correct' };
    }
    return { raw, status: 'missing' };
  });

  const validTotal = targetTokens.filter((t) => normalizeWord(t, isZh ? 'zh' : 'en')).length || 1;
  const score = Math.round((matchedCount / validTotal) * 100);
  return { results, score, matchedCount, total: validTotal };
}

export function extractYouTubeIdClient(input) {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/|youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /[?&]v=([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m && m[1]) return m[1];
  }
  return null;
}
