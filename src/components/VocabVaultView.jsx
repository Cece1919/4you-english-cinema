import React, { useState, useMemo } from 'react';
import {
  Volume2,
  Trash2,
  Search,
  Layers,
  BookOpen,
  Sprout,
  RotateCw,
  PlayCircle,
  Plus,
  CheckCircle2,
} from 'lucide-react';
import { playAudioOrSpeak, formatTime, apiRequest } from '../utils/api';

const GARDEN_STAGES = [
  { emoji: '🌰', label: 'Hạt giống' },
  { emoji: '🌱', label: 'Mầm non' },
  { emoji: '🌿', label: 'Lá xanh' },
  { emoji: '🌸', label: 'Nở hoa' },
  { emoji: '🌳', label: 'Cây vàng' },
];

export default function VocabVaultView({
  initialSection = 'vocab',
  vocab,
  onReviewWord,
  onDeleteWord,
  onAddWord,
  onJumpToVideo,
}) {
  const [section, setSection] = useState(initialSection);
  const [query, setQuery] = useState('');
  const [quickWord, setQuickWord] = useState('');
  const [addingQuick, setAddingQuick] = useState(false);

  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [sessionDone, setSessionDone] = useState(0);

  React.useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const dueCards = useMemo(() => {
    const now = Date.now();
    const due = vocab.filter((v) => !v.nextReview || v.nextReview <= now);
    return due.length > 0 ? due : vocab;
  }, [vocab]);

  const filteredVocab = useMemo(() => {
    if (!query.trim()) return vocab;
    const q = query.toLowerCase();
    return vocab.filter(
      (v) =>
        v.word.toLowerCase().includes(q) ||
        (v.meaningVi || '').toLowerCase().includes(q) ||
        (v.exampleEn || '').toLowerCase().includes(q)
    );
  }, [vocab, query]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!quickWord.trim() || addingQuick) return;
    setAddingQuick(true);
    try {
      const dict = await apiRequest(`/api/dictionary?word=${encodeURIComponent(quickWord.trim())}`);
      await onAddWord({
        word: dict.word || quickWord.trim(),
        lang: dict.lang || (/[\u4E00-\u9FFF]/.test(quickWord) ? 'zh' : 'en'),
        phonetic: dict.phonetic || '',
        audio: dict.audio || '',
        partOfSpeech: dict.partOfSpeech || '',
        meaningVi: dict.meaningVi || '',
        meaningEn: dict.meaningEn || '',
      });
      setQuickWord('');
    } catch {
      // ignore
    } finally {
      setAddingQuick(false);
    }
  };

  const currentCard = dueCards[cardIndex % Math.max(1, dueCards.length)];

  const handleRate = async (rating) => {
    if (!currentCard) return;
    await onReviewWord(currentCard.id, rating);
    setFlipped(false);
    setSessionDone((c) => c + 1);
    setCardIndex((i) => i + 1);
  };

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-9 py-8 space-y-6">
      {/* Header + Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display-soft text-3xl sm:text-4xl font-medium">
            Kho từ vựng &amp;{' '}
            <span className="font-bold" style={{ color: 'var(--accent-rose)' }}>
              Memory Vault
            </span>
          </h1>
          <p className="font-editorial-mono text-xs opacity-65 mt-1">
            Ôn tập theo lặp lại ngắt quãng (SRS) gắn liền ngữ cảnh video YouTube
          </p>
        </div>

        <div className="soft-pill inline-flex p-1.5 rounded-full self-start gap-1 shrink-0">
          {[
            { id: 'vocab', label: 'Sổ từ vựng', icon: BookOpen },
            { id: 'review', label: 'Flashcard', icon: Layers },
            { id: 'garden', label: 'Word Garden', icon: Sprout },
          ].map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                style={active ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active ? 'shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: VOCABULARY NOTEBOOK */}
      {section === 'vocab' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="soft-pill flex-1 flex items-center gap-2.5 px-4 py-2.5 rounded-full">
              <Search className="w-4 h-4 opacity-50" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm từ tiếng Anh hoặc nghĩa tiếng Việt..."
                className="bg-transparent outline-none text-sm w-full"
              />
            </div>

            <form onSubmit={handleQuickAdd} className="flex gap-2">
              <input
                type="text"
                value={quickWord}
                onChange={(e) => setQuickWord(e.target.value)}
                placeholder="Tra & thêm nhanh 1 từ..."
                className="soft-pill px-4 py-2.5 rounded-full text-sm outline-none w-48 sm:w-56"
              />
              <button
                type="submit"
                disabled={addingQuick || !quickWord.trim()}
                style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                className="px-5 py-2.5 rounded-full font-semibold text-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {addingQuick ? 'Đang tra...' : 'Thêm'}
              </button>
            </form>
          </div>

          {filteredVocab.length === 0 ? (
            <div className="soft-sage-card p-12 rounded-[28px] text-center opacity-75 text-sm">
              Chưa có từ vựng nào. Khi xem video, chị chỉ cần bấm vào bất kỳ từ tiếng Anh nào để tra &amp; lưu nhé!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredVocab.map((w) => {
                const stage = GARDEN_STAGES[Math.min(4, w.mastery || 0)];
                return (
                  <div
                    key={w.id}
                    className="soft-sage-card p-5 rounded-[28px] space-y-2.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display-soft text-xl font-bold">{w.word}</span>
                          {w.phonetic && (
                            <span className="text-xs font-mono-num" style={{ color: 'var(--accent-rose)' }}>
                              {w.phonetic}
                            </span>
                          )}
                          <button
                            onClick={() => playAudioOrSpeak(w.audio, w.word, w.lang || 'en')}
                            className="soft-pill p-1.5 rounded-full cursor-pointer"
                          >
                            <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                          </button>
                        </div>
                        <span className="text-lg" title={stage.label}>{stage.emoji}</span>
                      </div>

                      <div className="text-sm font-bold">{w.meaningVi}</div>
                      {w.meaningEn && <p className="text-xs opacity-75">{w.meaningEn}</p>}

                      {w.exampleEn && (
                        <div
                          style={{ backgroundColor: 'var(--bg-blush)' }}
                          className="p-3 rounded-[18px] text-xs space-y-0.5 mt-2"
                        >
                          <p className="italic font-medium">“{w.exampleEn}”</p>
                          {w.exampleVi && <p className="opacity-75">{w.exampleVi}</p>}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                      {w.videoId ? (
                        <button
                          onClick={() => onJumpToVideo(w.videoId, w.timestamp)}
                          className="font-semibold hover:underline flex items-center gap-1 truncate max-w-[240px] cursor-pointer"
                          style={{ color: 'var(--accent-rose)' }}
                        >
                          <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {formatTime(w.timestamp)} • {w.videoTitle || 'Mở video'}
                          </span>
                        </button>
                      ) : (
                        <span className="font-editorial-mono opacity-55">Từ thêm thủ công</span>
                      )}

                      <button
                        onClick={() => onDeleteWord(w.id)}
                        className="p-1.5 rounded-full hover:bg-black/10 opacity-55 hover:opacity-100 cursor-pointer"
                        title="Xóa từ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: 3D FLASHCARD SRS */}
      {section === 'review' && (
        <div className="max-w-xl mx-auto space-y-5">
          {vocab.length === 0 ? (
            <div className="soft-sage-card p-12 rounded-[28px] text-center opacity-75 text-sm">
              Chị hãy lưu ít nhất 1 từ vựng để bắt đầu ôn tập Flashcard nhé!
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between font-editorial-mono text-xs opacity-70 px-1">
                <span>Đã ôn phiên này: {sessionDone} thẻ</span>
                <span>Tổng số thẻ: {dueCards.length}</span>
              </div>

              <div
                className="perspective-1000 h-80 cursor-pointer"
                onClick={() => setFlipped((f) => !f)}
              >
                <div
                  className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${
                    flipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div
                    style={{ backgroundColor: 'var(--bg-pill)' }}
                    className="absolute inset-0 backface-hidden rounded-[34px] p-8 flex flex-col items-center justify-center text-center space-y-4 shadow-xl"
                  >
                    <span className="text-[10px] font-editorial-mono uppercase tracking-widest opacity-50">
                      Mặt trước • Bấm để lật thẻ
                    </span>
                    <div className="font-display-soft text-4xl font-bold tracking-tight">
                      {currentCard.word}
                    </div>
                    {currentCard.phonetic && (
                      <div className="font-mono-num text-base" style={{ color: 'var(--accent-rose)' }}>
                        {currentCard.phonetic}
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        playAudioOrSpeak(currentCard.audio, currentCard.word, currentCard.lang || 'en');
                      }}
                      style={{ backgroundColor: 'var(--bg-blush)' }}
                      className="px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" style={{ color: 'var(--accent-rose)' }} />
                      Nghe phát âm
                    </button>
                    {currentCard.exampleEn && (
                      <p className="text-xs opacity-70 italic max-w-md line-clamp-2">
                        “{currentCard.exampleEn}”
                      </p>
                    )}
                  </div>

                  {/* Back */}
                  <div
                    style={{ backgroundColor: 'var(--bg-sage)' }}
                    className="absolute inset-0 backface-hidden rotate-y-180 rounded-[34px] p-8 flex flex-col items-center justify-center text-center space-y-3 shadow-xl"
                  >
                    <span className="text-[10px] font-editorial-mono uppercase tracking-widest opacity-60">
                      Nghĩa &amp; Ngữ cảnh
                    </span>
                    <div className="font-display-soft text-2xl font-bold">
                      {currentCard.meaningVi}
                    </div>
                    {currentCard.meaningEn && (
                      <p className="text-sm opacity-80 max-w-md">{currentCard.meaningEn}</p>
                    )}
                    {currentCard.exampleEn && (
                      <div
                        style={{ backgroundColor: 'var(--bg-blush)' }}
                        className="p-3.5 rounded-[20px] text-xs space-y-1 w-full max-w-md"
                      >
                        <p className="font-semibold">“{currentCard.exampleEn}”</p>
                        {currentCard.exampleVi && <p className="opacity-80">{currentCard.exampleVi}</p>}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {flipped ? (
                <div className="grid grid-cols-4 gap-2.5">
                  {[
                    { id: 'again', label: 'Quên', sub: '15 phút' },
                    { id: 'hard', label: 'Khó', sub: '1 ngày' },
                    { id: 'good', label: 'Tốt', sub: '4 ngày' },
                    { id: 'easy', label: 'Rất dễ', sub: '7+ ngày' },
                  ].map((b) => (
                    <button
                      key={b.id}
                      onClick={() => handleRate(b.id)}
                      className="soft-pill py-3 rounded-[22px] font-bold text-sm flex flex-col items-center hover:-translate-y-0.5 transition cursor-pointer"
                    >
                      <span>{b.label}</span>
                      <span className="text-[10px] opacity-60 font-normal mt-0.5">{b.sub}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  onClick={() => setFlipped(true)}
                  style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                  className="w-full py-3.5 rounded-full font-semibold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  Lật thẻ xem nghĩa
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* SECTION 3: WORD GARDEN */}
      {section === 'garden' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {GARDEN_STAGES.map((st, idx) => {
              const count = vocab.filter((v) => Math.min(4, v.mastery || 0) === idx).length;
              return (
                <div
                  key={idx}
                  className="soft-pill p-4 rounded-[24px] text-center space-y-1"
                >
                  <div className="text-2xl">{st.emoji}</div>
                  <div className="text-lg font-bold font-mono-num">{count}</div>
                  <div className="text-[11px] opacity-70">{st.label}</div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {vocab.map((w) => {
              const stage = GARDEN_STAGES[Math.min(4, w.mastery || 0)];
              return (
                <div
                  key={w.id}
                  onClick={() => playAudioOrSpeak(w.audio, w.word, w.lang || 'en')}
                  className="soft-sage-card p-5 rounded-[26px] text-center space-y-1.5 hover:-translate-y-0.5 transition cursor-pointer"
                >
                  <div className="text-3xl">{stage.emoji}</div>
                  <div className="font-display-soft font-bold text-base truncate">{w.word}</div>
                  <div className="text-xs opacity-75 line-clamp-1">{w.meaningVi}</div>
                  <div className="text-[10px] font-editorial-mono opacity-60 flex items-center justify-center gap-1 pt-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Ôn {w.repetitions || 0} lần
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
