import React, { useEffect, useState } from 'react';
import { Volume2, BookmarkPlus, BookmarkCheck, X, Loader2 } from 'lucide-react';
import { apiRequest, playAudioOrSpeak } from '../utils/api';

export default function WordPopover({
  word,
  lang = 'en',
  contextSentenceEn,
  contextSentenceVi,
  videoId,
  videoTitle,
  timestamp,
  savedWords,
  onSaveWord,
  onClose,
}) {
  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState(null);
  const [saving, setSaving] = useState(false);

  const isZh = lang === 'zh' || /[\u4E00-\u9FFF]/.test(word || '');
  const cleanWord = isZh
    ? (word || '').replace(/[^\u4E00-\u9FFF]/g, '')
    : (word || '').replace(/^[^a-zA-Z]+|[^a-zA-Z']+$/g, '');
  const isSaved = savedWords.some(
    (w) => w.word.toLowerCase() === cleanWord.toLowerCase()
  );

  useEffect(() => {
    if (!cleanWord) return;
    let cancelled = false;
    setLoading(true);
    apiRequest(`/api/dictionary?word=${encodeURIComponent(cleanWord)}&lang=${isZh ? 'zh' : 'en'}`)
      .then((data) => {
        if (!cancelled) {
          setEntry(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEntry({
            word: cleanWord,
            phonetic: '',
            audio: '',
            meaningVi: 'Không tìm thấy nghĩa',
            meanings: [],
          });
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [cleanWord]);

  if (!cleanWord) return null;

  const handleSave = async () => {
    if (!entry || saving || isSaved) return;
    setSaving(true);
    await onSaveWord({
      word: entry.word || cleanWord,
      lang: isZh ? 'zh' : 'en',
      phonetic: entry.phonetic || '',
      audio: entry.audio || '',
      partOfSpeech: entry.partOfSpeech || '',
      meaningVi: entry.meaningVi || '',
      meaningEn: entry.meaningEn || '',
      exampleEn: contextSentenceEn || '',
      exampleVi: contextSentenceVi || '',
      videoId,
      videoTitle,
      timestamp,
    });
    setSaving(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: 'var(--bg-blush)' }}
        className="w-full max-w-md rounded-[32px] p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h3 className="font-display-soft text-2xl font-bold tracking-tight">
                {entry?.word || cleanWord}
              </h3>
              {entry?.phonetic && (
                <span className="font-mono-num text-sm" style={{ color: 'var(--accent-rose)' }}>
                  {entry.phonetic}
                </span>
              )}
              <button
                onClick={() => playAudioOrSpeak(entry?.audio, cleanWord, isZh ? 'zh' : 'en')}
                className="soft-pill p-2 rounded-full transition cursor-pointer"
                title="Nghe phát âm"
              >
                <Volume2 className="w-4 h-4" style={{ color: 'var(--accent-rose)' }} />
              </button>
            </div>
            {entry?.partOfSpeech && (
              <span className="inline-block mt-1.5 soft-pill px-3 py-0.5 rounded-full text-[11px] font-editorial-mono opacity-80">
                {entry.partOfSpeech}
              </span>
            )}
          </div>
          <button onClick={onClose} className="soft-pill p-2 rounded-full cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-sm opacity-65">
            <Loader2 className="w-4 h-4 animate-spin" />
            Đang tra từ điển...
          </div>
        ) : (
          <div className="space-y-3">
            {/* Vietnamese Meaning */}
            <div style={{ backgroundColor: 'var(--bg-pill)' }} className="p-4 rounded-[22px] shadow-sm">
              <div className="text-[10px] font-editorial-mono uppercase tracking-wider opacity-55 mb-1">
                Nghĩa tiếng Việt
              </div>
              <div className="text-base font-bold">{entry?.meaningVi}</div>
            </div>

            {/* English Definitions */}
            {entry?.meanings?.length > 0 && (
              <div className="space-y-2 max-h-40 overflow-y-auto px-1">
                {entry.meanings.map((m, i) => (
                  <div key={i} className="text-xs space-y-1">
                    <div
                      className="font-editorial-mono font-semibold uppercase tracking-wide text-[10px]"
                      style={{ color: 'var(--accent-rose)' }}
                    >
                      {m.partOfSpeech}
                    </div>
                    {m.definitions.map((d, j) => (
                      <div key={j} className="leading-relaxed opacity-85">
                        • {d.definition}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Context sentence */}
            {contextSentenceEn && (
              <div
                style={{ backgroundColor: 'var(--bg-sage)' }}
                className="p-3.5 rounded-[22px] text-xs space-y-1"
              >
                <div className="opacity-60 text-[10px] font-editorial-mono uppercase tracking-wider">
                  Ngữ cảnh trong video
                </div>
                <p className="font-semibold leading-relaxed">“{contextSentenceEn}”</p>
                {contextSentenceVi && <p className="opacity-80">{contextSentenceVi}</p>}
              </div>
            )}

            {/* Save button */}
            <button
              onClick={handleSave}
              disabled={isSaved || saving}
              style={
                isSaved
                  ? { backgroundColor: 'var(--bg-pill)', color: 'var(--accent-rose)' }
                  : { backgroundColor: 'var(--accent-ink)', color: '#fff' }
              }
              className="w-full py-3 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition shadow-md cursor-pointer"
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  Đã lưu trong Sổ từ vựng
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-4 h-4" />
                  {saving ? 'Đang lưu...' : 'Lưu vào Sổ từ vựng & Flashcard'}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
