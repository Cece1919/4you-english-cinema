import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { compareSentenceWords, normalizeWord, tokenizeSentence } from '../utils/api';

export default function DictationPanel({
  line,
  lang = 'en',
  lineIndex,
  totalLines,
  onReplayLine,
  onNextLine,
  onMarkCompleted,
  onWordClick,
}) {
  const isZh = lang === 'zh';
  const [subMode, setSubMode] = useState('full');
  const [input, setInput] = useState('');
  const [clozeAnswers, setClozeAnswers] = useState({});
  const [checked, setChecked] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);

  const clozeTokens = useMemo(() => {
    if (!line?.en) return [];
    const words = tokenizeSentence(line.en, isZh ? 'zh' : 'en');
    return words.map((raw, idx) => {
      const clean = normalizeWord(raw, isZh ? 'zh' : 'en');
      const isBlank = isZh ? clean.length === 1 && idx % 4 === 1 : clean.length >= 4 && idx % 3 === 1;
      return { raw, clean, isBlank, idx };
    });
  }, [line?.id, line?.en, isZh]);

  useEffect(() => {
    setInput('');
    setClozeAnswers({});
    setChecked(null);
    setShowAnswer(false);
  }, [line?.id, subMode]);

  if (!line) return null;

  const handleCheckFull = (e) => {
    e?.preventDefault();
    const res = compareSentenceWords(line.en, input, isZh ? 'zh' : 'en');
    setChecked(res);
    if (res.score >= 85) onMarkCompleted(line.id);
  };

  const handleHint = () => {
    if (subMode === 'full') {
      const targetWords = tokenizeSentence(line.en, isZh ? 'zh' : 'en');
      const currentWords = isZh
        ? Array.from(input.trim()).filter((c) => c.trim())
        : input.trim().split(/\s+/).filter(Boolean);
      const nextIdx = currentWords.length;
      if (nextIdx < targetWords.length) {
        const nextWord = targetWords[nextIdx];
        setInput((prev) =>
          isZh ? `${prev}${nextWord}` : prev.trim() ? `${prev.trim()} ${nextWord} ` : `${nextWord} `
        );
      }
    } else {
      const firstEmpty = clozeTokens.find(
        (t) => t.isBlank && normalizeWord(clozeAnswers[t.idx] || '', isZh ? 'zh' : 'en') !== t.clean
      );
      if (firstEmpty) {
        setClozeAnswers((prev) => ({ ...prev, [firstEmpty.idx]: firstEmpty.clean }));
      }
    }
  };

  const handleCheckCloze = () => {
    const blanks = clozeTokens.filter((t) => t.isBlank);
    if (blanks.length === 0) return;
    let correct = 0;
    blanks.forEach((b) => {
      if (normalizeWord(clozeAnswers[b.idx] || '', isZh ? 'zh' : 'en') === b.clean) correct++;
    });
    const score = Math.round((correct / blanks.length) * 100);
    setChecked({ score, matchedCount: correct, total: blanks.length, isCloze: true });
    if (score >= 85) onMarkCompleted(line.id);
  };

  return (
    <div className="soft-sage-card rounded-[28px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-bold">
            Dictation • Câu {lineIndex + 1}/{totalLines}
          </span>
          <div className="soft-pill p-1 rounded-full inline-flex">
            <button
              onClick={() => setSubMode('full')}
              style={subMode === 'full' ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                subMode === 'full' ? '' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Gõ cả câu
            </button>
            <button
              onClick={() => setSubMode('cloze')}
              style={subMode === 'cloze' ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
              className={`px-3 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                subMode === 'cloze' ? '' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Điền từ khuyết
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onReplayLine}
            className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
            Nghe lại (R)
          </button>
          <button
            onClick={handleHint}
            className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            Gợi ý từ
          </button>
          <button
            onClick={() => setShowAnswer((s) => !s)}
            className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {showAnswer ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {showAnswer ? 'Ẩn đáp án' : 'Xem đáp án'}
          </button>
        </div>
      </div>

      {line.vi && (
        <div style={{ backgroundColor: 'var(--bg-blush)' }} className="text-xs px-4 py-2.5 rounded-2xl font-editorial-mono">
          <span className="opacity-60 mr-1.5">Gợi ý nghĩa:</span>
          {line.vi}
        </div>
      )}

      {subMode === 'full' ? (
        <form onSubmit={handleCheckFull} className="space-y-3">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleCheckFull();
              }
            }}
            placeholder={
              isZh
                ? 'Nghe kỹ câu tiếng Trung đang phát và gõ chữ Hán rồi nhấn Enter...'
                : 'Nghe kỹ câu đang phát và gõ lại bằng tiếng Anh rồi nhấn Enter...'
            }
            style={{ backgroundColor: 'var(--bg-pill)' }}
            className="w-full p-4 rounded-[22px] text-base outline-none resize-none shadow-inner"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs font-editorial-mono opacity-65">Mẹo: Nhấn Enter để chấm ngay</span>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                className="px-5 py-2.5 rounded-full font-semibold text-xs sm:text-sm flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Kiểm tra
              </button>
              <button
                type="button"
                onClick={onNextLine}
                className="soft-pill px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                Câu tiếp <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div
            style={{ backgroundColor: 'var(--bg-pill)' }}
            className="flex flex-wrap items-center gap-x-2 gap-y-2.5 text-base leading-loose p-4 rounded-[22px]"
          >
            {clozeTokens.map((t) =>
              t.isBlank ? (
                <input
                  key={t.idx}
                  type="text"
                  value={clozeAnswers[t.idx] || ''}
                  onChange={(e) =>
                    setClozeAnswers((prev) => ({ ...prev, [t.idx]: e.target.value }))
                  }
                  style={{ width: `${Math.max(5, t.clean.length + 2)}ch` }}
                  placeholder={'•'.repeat(Math.min(6, t.clean.length))}
                  className={`px-2.5 py-0.5 rounded-full border text-center font-semibold outline-none text-sm transition ${
                    checked
                      ? normalizeWord(clozeAnswers[t.idx] || '') === t.clean
                        ? 'border-emerald-600 bg-emerald-500/20 text-emerald-900 dark:text-emerald-200'
                        : 'border-rose-500 bg-rose-500/20 text-rose-900 dark:text-rose-200'
                      : 'border-[#c77b8b]/50 bg-white/70 dark:bg-black/20'
                  }`}
                />
              ) : (
                <button
                  key={t.idx}
                  type="button"
                  onClick={() => onWordClick(t.raw)}
                  className="hover:underline cursor-pointer"
                >
                  {t.raw}
                </button>
              )
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={handleCheckCloze}
              style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
              className="px-5 py-2.5 rounded-full font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Chấm bài điền từ
            </button>
            <button
              onClick={onNextLine}
              className="soft-pill px-4 py-2.5 rounded-full text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              Câu tiếp <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {checked && (
        <div
          style={{ backgroundColor: 'var(--bg-blush)' }}
          className="p-4 rounded-[22px] space-y-2 shadow-sm"
        >
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-rose)' }} />
              Độ chính xác: {checked.score}% ({checked.matchedCount}/{checked.total} từ)
            </span>
            {checked.score >= 85 && (
              <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                Tuyệt vời! Đã hoàn thành ✓
              </span>
            )}
          </div>

          {!checked.isCloze && checked.results && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {checked.results.map((r, i) => (
                <button
                  key={i}
                  onClick={() => onWordClick(r.raw)}
                  className={`px-2.5 py-0.5 rounded-full text-sm font-semibold cursor-pointer ${
                    r.status === 'correct'
                      ? 'bg-emerald-600/20 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-500/20 text-rose-900 dark:text-rose-200 underline decoration-dotted'
                  }`}
                >
                  {r.raw}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showAnswer && (
        <div style={{ backgroundColor: 'var(--bg-pill)' }} className="p-4 rounded-[22px] space-y-1.5">
          <div className="text-[10px] font-editorial-mono uppercase tracking-wider opacity-55">
            Đáp án đầy đủ (bấm vào từ để tra)
          </div>
          <div className={`flex flex-wrap ${isZh ? 'gap-0.5 text-xl' : 'gap-1.5 text-base'} font-semibold`}>
            {tokenizeSentence(line.en, isZh ? 'zh' : 'en').map((w, idx) => (
              <button
                key={idx}
                onClick={() => onWordClick(w)}
                className="hover:underline cursor-pointer"
              >
                {w}
              </button>
            ))}
          </div>
          {isZh && line.pinyin && (
            <div className="text-xs font-mono-num" style={{ color: 'var(--accent-rose)' }}>
              {line.pinyin}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
