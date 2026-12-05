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

export function speakEnglish(text, rate = 0.95) {
  if (!text || typeof window === 'undefined' || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'en-US';
  utter.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => v.lang === 'en-US' && /Samantha|Google US|Alex|Natural/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en'));
  if (preferred) utter.voice = preferred;
  window.speechSynthesis.speak(utter);
}

export function playAudioOrSpeak(audioUrl, fallbackText) {
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    audio.play().catch(() => speakEnglish(fallbackText));
  } else {
    speakEnglish(fallbackText);
  }
}

export function normalizeWord(w) {
  return (w || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9']/g, '');
}

export function compareSentenceWords(targetText, spokenOrTypedText) {
  const targetTokens = (targetText || '').split(/\s+/).filter(Boolean);
  const inputTokens = (spokenOrTypedText || '')
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  const inputPool = [...inputTokens];
  let matchedCount = 0;

  const results = targetTokens.map((raw, idx) => {
    const norm = normalizeWord(raw);
    if (!norm) return { raw, status: 'correct' };

    // Exact positional match first
    if (inputTokens[idx] === norm) {
      matchedCount++;
      return { raw, status: 'correct' };
    }
    // Near match in pool
    const poolIdx = inputPool.indexOf(norm);
    if (poolIdx !== -1) {
      inputPool.splice(poolIdx, 1);
      matchedCount++;
      return { raw, status: 'correct' };
    }
    return { raw, status: 'missing' };
  });

  const validTotal = targetTokens.filter((t) => normalizeWord(t)).length || 1;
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
