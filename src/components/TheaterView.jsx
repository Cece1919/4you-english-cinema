import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Repeat,
  Languages,
  Clapperboard,
  Headphones,
  Mic,
  Search,
  CheckCircle2,
  PauseCircle,
  ArrowLeft,
  Loader2,
} from 'lucide-react';
import { apiRequest, formatTime, tokenizeSentence } from '../utils/api';
import DictationPanel from './DictationPanel';
import ShadowingPanel from './ShadowingPanel';
import WordPopover from './WordPopover';

let ytApiPromise = null;
function loadYouTubeApi() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        if (prev) prev();
        resolve(window.YT);
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(tag);
    });
  }
  return ytApiPromise;
}

export default function TheaterView({
  video,
  initialMode = 'cinema',
  initialTimestamp = null,
  savedWords,
  onSaveWord,
  onUpdateVideo,
  onBackHome,
}) {
  const videoLang = video?.lang === 'zh' ? 'zh' : 'en';
  const isZh = videoLang === 'zh';
  const [practiceMode, setPracticeMode] = useState(initialMode);
  const [activeIndex, setActiveIndex] = useState(video?.progress?.lastLineIndex || 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [syncOffset, setSyncOffset] = useState(0.35); // seconds ahead so subtitles never lag
  const [showEn, setShowEn] = useState(true);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showVi, setShowVi] = useState(true);
  const [loopLine, setLoopLine] = useState(false);
  const [autoPause, setAutoPause] = useState(false);
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [selectedWord, setSelectedWord] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [subtitles, setSubtitles] = useState(video?.subtitles || []);

  const playerRef = useRef(null);
  const playerContainerRef = useRef(null);
  const activeIndexRef = useRef(activeIndex);
  const loopLineRef = useRef(loopLine);
  const autoPauseRef = useRef(autoPause);
  const syncOffsetRef = useRef(syncOffset);
  const subtitlesRef = useRef(subtitles);
  const lineRefs = useRef({});
  const transcriptContainerRef = useRef(null);
  const pausedForLineRef = useRef(-1);
  const inFlightTranslateIdsRef = useRef(new Set());

  useEffect(() => {
    setPracticeMode(initialMode);
    if (initialMode === 'dictation' || initialMode === 'shadowing') setAutoPause(true);
  }, [initialMode]);

  useEffect(() => {
    setSubtitles(video?.subtitles || []);
    setActiveIndex(video?.progress?.lastLineIndex || 0);
    inFlightTranslateIdsRef.current.clear();
  }, [video?.videoId]);

  useEffect(() => { activeIndexRef.current = activeIndex; }, [activeIndex]);
  useEffect(() => { loopLineRef.current = loopLine; }, [loopLine]);
  useEffect(() => { autoPauseRef.current = autoPause; }, [autoPause]);
  useEffect(() => { syncOffsetRef.current = syncOffset; }, [syncOffset]);
  useEffect(() => { subtitlesRef.current = subtitles; }, [subtitles]);

  // Lazy translate nearby lines (using in-flight Set so advancing lines never deadlocks translation!)
  useEffect(() => {
    if (!video?.videoId || subtitles.length === 0) return;
    const windowStart = Math.max(0, activeIndex - 1);
    const windowEnd = Math.min(subtitles.length, activeIndex + 15);
    const missingLines = [];
    for (let i = windowStart; i < windowEnd; i++) {
      const line = subtitles[i];
      if (!line.vi && !inFlightTranslateIdsRef.current.has(line.id)) {
        missingLines.push({ id: line.id, en: line.en });
      }
    }
    if (missingLines.length === 0) return;

    missingLines.forEach((l) => inFlightTranslateIdsRef.current.add(l.id));
    setTranslating(true);

    apiRequest('/api/translate-lines', {
      method: 'POST',
      body: JSON.stringify({ videoId: video.videoId, lang: videoLang, lines: missingLines }),
    })
      .then((res) => {
        if (!res.translations) return;
        setSubtitles((prev) => {
          const next = prev.map((l) =>
            res.translations[l.id] ? { ...l, vi: res.translations[l.id] } : l
          );
          onUpdateVideo({ ...video, subtitles: next });
          return next;
        });
      })
      .catch(() => {})
      .finally(() => {
        missingLines.forEach((l) => inFlightTranslateIdsRef.current.delete(l.id));
        if (inFlightTranslateIdsRef.current.size === 0) setTranslating(false);
      });
  }, [activeIndex, video?.videoId, subtitles.length]);

  // Initialize YouTube IFrame Player
  useEffect(() => {
    if (!video?.videoId) return;
    let destroyed = false;
    let timer = null;

    loadYouTubeApi().then((YT) => {
      if (destroyed || !playerContainerRef.current) return;
      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch {}
      }

      const mountEl = document.createElement('div');
      playerContainerRef.current.innerHTML = '';
      playerContainerRef.current.appendChild(mountEl);

      playerRef.current = new YT.Player(mountEl, {
        videoId: video.videoId,
        width: '100%',
        height: '100%',
        playerVars: { rel: 0, modestbranding: 1, cc_load_policy: 0, playsinline: 1 },
        events: {
          onReady: (e) => {
            if (initialTimestamp && initialTimestamp > 0) e.target.seekTo(initialTimestamp, true);
          },
          onStateChange: (e) => setIsPlaying(e.data === YT.PlayerState.PLAYING),
        },
      });

      timer = setInterval(() => {
        const p = playerRef.current;
        if (!p || typeof p.getCurrentTime !== 'function') return;
        if (p.getPlayerState?.() !== YT.PlayerState.PLAYING) return;

        const now = p.getCurrentTime();
        const subs = subtitlesRef.current;
        if (!subs.length) return;

        const curIdx = activeIndexRef.current;
        const curLine = subs[curIdx];
        const nextLine = subs[curIdx + 1];
        // Effective end of current line respects next line's start (prevents lag on overlapping YouTube captions)
        const effectiveEnd =
          nextLine && nextLine.start > curLine.start && nextLine.start < curLine.end
            ? nextLine.start
            : curLine?.end;

        // 1. Loop current line
        if (loopLineRef.current && curLine) {
          if (now >= effectiveEnd - 0.05) {
            p.seekTo(curLine.start, true);
          }
          return;
        }

        // 2. Auto-pause at the end of the current line (don't let syncOffset skip ahead before pausing!)
        if (autoPauseRef.current && curLine) {
          if (now >= effectiveEnd - 0.05 && pausedForLineRef.current !== curIdx) {
            pausedForLineRef.current = curIdx;
            p.pauseVideo();
            return;
          }
          // Stay locked on current line until it finishes and pauses, unless user manually scrubbed far away
          if (pausedForLineRef.current !== curIdx && now >= curLine.start - 0.5 && now < effectiveEnd) {
            return;
          }
        }

        // 3. Normal sync: pick the LATEST subtitle whose start <= now + syncOffset
        const adjustedNow = now + syncOffsetRef.current;
        let foundIdx = -1;
        for (let i = subs.length - 1; i >= 0; i--) {
          if (adjustedNow >= subs[i].start) {
            foundIdx = i;
            break;
          }
        }
        if (foundIdx !== -1 && foundIdx !== curIdx) {
          pausedForLineRef.current = -1;
          setActiveIndex(foundIdx);
        }
      }, 60);
    });

    return () => {
      destroyed = true;
      if (timer) clearInterval(timer);
      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch {}
        playerRef.current = null;
      }
    };
  }, [video?.videoId]);

  useEffect(() => {
    const container = transcriptContainerRef.current;
    const el = lineRefs.current[activeIndex];
    if (container && el && !transcriptQuery) {
      const targetTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
      container.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [activeIndex, transcriptQuery]);

  const jumpToLine = useCallback(
    (idx, shouldPlay = true) => {
      if (idx < 0 || idx >= subtitlesRef.current.length) return;
      const target = subtitlesRef.current[idx];
      pausedForLineRef.current = -1;
      setActiveIndex(idx);
      const p = playerRef.current;
      if (p && typeof p.seekTo === 'function') {
        p.seekTo(target.start, true);
        if (shouldPlay) p.playVideo();
      }
      apiRequest(`/api/library/${video.videoId}/progress`, {
        method: 'POST',
        body: JSON.stringify({ lastLineIndex: idx }),
      }).catch(() => {});
    },
    [video?.videoId]
  );

  const replayCurrentLine = useCallback(() => jumpToLine(activeIndexRef.current, true), [jumpToLine]);

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p || typeof p.getPlayerState !== 'function') return;
    if (isPlaying) {
      p.pauseVideo();
    } else {
      // If we just auto-paused at the end of a line, pressing Play advances cleanly to the next sentence!
      if (autoPauseRef.current && pausedForLineRef.current === activeIndexRef.current) {
        const nextIdx = Math.min(subtitlesRef.current.length - 1, activeIndexRef.current + 1);
        if (nextIdx !== activeIndexRef.current) {
          jumpToLine(nextIdx, true);
          return;
        }
      }
      pausedForLineRef.current = -1;
      p.playVideo();
    }
  }, [isPlaying, jumpToLine]);

  const changeRate = (rate) => {
    setPlaybackRate(rate);
    if (playerRef.current?.setPlaybackRate) playerRef.current.setPlaybackRate(rate);
  };

  useEffect(() => {
    const handleKey = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); replayCurrentLine(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); jumpToLine(Math.max(0, activeIndexRef.current - 1)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); jumpToLine(Math.min(subtitlesRef.current.length - 1, activeIndexRef.current + 1)); }
      else if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [jumpToLine, replayCurrentLine, togglePlay]);

  const handleMarkProgress = async (type, lineId) => {
    const prevProgress = video.progress || { lastLineIndex: 0, dictatedIds: [], shadowedIds: [] };
    const nextProgress = {
      ...prevProgress,
      dictatedIds:
        type === 'dictation' && !prevProgress.dictatedIds.includes(lineId)
          ? [...prevProgress.dictatedIds, lineId]
          : prevProgress.dictatedIds,
      shadowedIds:
        type === 'shadowing' && !prevProgress.shadowedIds.includes(lineId)
          ? [...prevProgress.shadowedIds, lineId]
          : prevProgress.shadowedIds,
      updatedAt: Date.now(),
    };
    onUpdateVideo({ ...video, progress: nextProgress });

    const payload = type === 'dictation' ? { dictatedId: lineId } : { shadowedId: lineId };
    apiRequest(`/api/library/${video.videoId}/progress`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  if (!video) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center space-y-4">
        <Clapperboard className="w-12 h-12 mx-auto opacity-30" />
        <h2 className="font-display-soft text-2xl font-bold">Chưa có video nào đang mở</h2>
        <p className="font-editorial-mono text-xs sm:text-sm opacity-70">
          Chị hãy dán một link YouTube hoặc chọn video từ Trang chủ để bắt đầu học song ngữ, Dictation và Shadowing nhé!
        </p>
        <button
          onClick={onBackHome}
          style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
          className="px-6 py-3 rounded-full font-semibold text-sm shadow-md cursor-pointer"
        >
          Về Trang chủ chọn video
        </button>
      </div>
    );
  }

  const currentLine = subtitles[activeIndex] || subtitles[0];
  const filteredSubs = transcriptQuery.trim()
    ? subtitles.filter(
        (s) =>
          s.en.toLowerCase().includes(transcriptQuery.toLowerCase()) ||
          (s.vi || '').toLowerCase().includes(transcriptQuery.toLowerCase())
      )
    : subtitles;

  const dictatedSet = new Set(video.progress?.dictatedIds || []);
  const shadowedSet = new Set(video.progress?.shadowedIds || []);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBackHome}
            className="soft-pill p-2.5 rounded-full shrink-0 cursor-pointer"
            title="Quay lại"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display-soft font-bold text-lg sm:text-xl truncate">{video.title}</h1>
            <div className="flex items-center gap-2 font-editorial-mono text-xs opacity-65">
              <span>{video.channel}</span>
              <span>•</span>
              <span>{subtitles.length} câu</span>
              {translating && (
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent-rose)' }}>
                  <Loader2 className="w-3 h-3 animate-spin" /> Đang dịch thêm...
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Mode Switcher Pills */}
        <div className="soft-pill inline-flex p-1.5 rounded-full self-start lg:self-auto gap-1 shrink-0">
          {[
            { id: 'cinema', label: 'Song ngữ', icon: Clapperboard },
            { id: 'dictation', label: 'Dictation', icon: Headphones },
            { id: 'shadowing', label: 'Shadowing', icon: Mic },
          ].map((m) => {
            const Icon = m.icon;
            const active = practiceMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => {
                  setPracticeMode(m.id);
                  if (m.id === 'dictation' || m.id === 'shadowing') setAutoPause(true);
                }}
                style={active ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  active ? 'shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Video Player + Controls + Active Studio */}
        <div className="lg:col-span-8 space-y-4">
          <div className="relative aspect-video rounded-[28px] overflow-hidden bg-black shadow-xl">
            <div ref={playerContainerRef} className="w-full h-full" />
          </div>

          {/* Control Strip */}
          <div className="soft-sage-card px-4 py-3 rounded-[24px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => jumpToLine(Math.max(0, activeIndex - 1))}
                className="soft-pill p-2 rounded-full cursor-pointer"
                title="Câu trước (←)"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                onClick={togglePlay}
                style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                className="p-2.5 rounded-full shadow-md cursor-pointer"
                title="Phát / Tạm dừng (Space)"
              >
                {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              </button>
              <button
                onClick={replayCurrentLine}
                className="soft-pill px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                title="Nghe lại câu hiện tại (R)"
              >
                <RotateCcw className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                Nghe lại
              </button>
              <button
                onClick={() => jumpToLine(Math.min(subtitles.length - 1, activeIndex + 1))}
                className="soft-pill p-2 rounded-full cursor-pointer"
                title="Câu tiếp theo (→)"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                onClick={() => setLoopLine((v) => !v)}
                style={loopLine ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                className={`px-3 py-1.5 rounded-full font-semibold flex items-center gap-1 transition cursor-pointer ${
                  loopLine ? '' : 'soft-pill opacity-85'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                Lặp câu
              </button>
              <button
                onClick={() => setAutoPause((v) => !v)}
                style={autoPause ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                className={`px-3 py-1.5 rounded-full font-semibold flex items-center gap-1 transition cursor-pointer ${
                  autoPause ? '' : 'soft-pill opacity-85'
                }`}
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Dừng từng câu
              </button>

              <select
                value={playbackRate}
                onChange={(e) => changeRate(parseFloat(e.target.value))}
                className="soft-pill px-3 py-1.5 rounded-full font-mono-num font-semibold outline-none cursor-pointer"
              >
                {[0.5, 0.75, 0.9, 1, 1.15, 1.25, 1.5].map((r) => (
                  <option key={r} value={r}>{r}x</option>
                ))}
              </select>

              {/* Subtitle sync fine-tuning (- / +) */}
              <div
                className="soft-pill inline-flex items-center rounded-full px-1.5 py-0.5 gap-1 font-mono-num text-[11px]"
                title="Chỉnh độ sớm/trễ của phụ đề so với tiếng nói"
              >
                <button
                  type="button"
                  onClick={() => setSyncOffset((v) => Number((v - 0.25).toFixed(2)))}
                  className="px-1.5 py-0.5 rounded-full hover:bg-black/10 font-bold cursor-pointer"
                  title="Chữ chạy chậm lại 0.25s"
                >
                  −
                </button>
                <span className="opacity-85 min-w-[44px] text-center">
                  {syncOffset >= 0 ? `+${syncOffset.toFixed(2)}s` : `${syncOffset.toFixed(2)}s`}
                </span>
                <button
                  type="button"
                  onClick={() => setSyncOffset((v) => Number((v + 0.25).toFixed(2)))}
                  className="px-1.5 py-0.5 rounded-full hover:bg-black/10 font-bold cursor-pointer"
                  title="Chữ chạy sớm hơn 0.25s"
                >
                  +
                </button>
              </div>

              <button
                onClick={() => setShowEn((v) => !v)}
                style={showEn ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                className={`px-3 py-1.5 rounded-full font-mono-num font-semibold cursor-pointer ${
                  showEn ? '' : 'soft-pill opacity-50'
                }`}
              >
                {isZh ? '中文' : 'EN'}
              </button>
              {isZh && (
                <button
                  onClick={() => setShowPinyin((v) => !v)}
                  style={showPinyin ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                  className={`px-3 py-1.5 rounded-full font-mono-num font-semibold cursor-pointer ${
                    showPinyin ? '' : 'soft-pill opacity-50'
                  }`}
                >
                  Pinyin
                </button>
              )}
              <button
                onClick={() => setShowVi((v) => !v)}
                style={showVi ? { backgroundColor: 'var(--accent-rose)', color: '#fff' } : undefined}
                className={`px-3 py-1.5 rounded-full font-mono-num font-semibold flex items-center gap-1 cursor-pointer ${
                  showVi ? '' : 'soft-pill opacity-50'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                VI
              </button>
            </div>
          </div>

          {/* Bilingual Cinema Subtitle Stage */}
          {practiceMode === 'cinema' && currentLine && (
            <div style={{ backgroundColor: 'var(--bg-pill)' }} className="p-6 rounded-[28px] text-center space-y-2.5 shadow-md min-h-[190px] flex flex-col justify-center">
              <div className="text-[11px] font-editorial-mono opacity-55">
                {isZh
                  ? 'Bấm vào bất kỳ chữ Hán nào để xem Pinyin, tra nghĩa & lưu Flashcard'
                  : 'Bấm vào bất kỳ từ tiếng Anh nào để tra từ điển & lưu Flashcard'}
              </div>
              {showEn && (
                <div
                  className={`flex flex-wrap items-center justify-center ${
                    isZh ? 'gap-x-1 gap-y-1 text-2xl sm:text-3xl' : 'gap-x-2 gap-y-1 text-xl sm:text-2xl'
                  } font-bold leading-relaxed`}
                >
                  {tokenizeSentence(currentLine.en, videoLang).map((word, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        playerRef.current?.pauseVideo?.();
                        setSelectedWord(word);
                      }}
                      className="px-1.5 py-0.5 rounded-xl hover:bg-[#e8d3d6] dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              )}
              {isZh && showPinyin && currentLine.pinyin && (
                <p className="text-sm sm:text-base font-mono-num opacity-80">
                  {currentLine.pinyin}
                </p>
              )}
              {showVi && (
                <p className="text-base sm:text-lg font-semibold" style={{ color: 'var(--accent-rose)' }}>
                  {currentLine.vi || 'Đang dịch câu này...'}
                </p>
              )}
            </div>
          )}

          {practiceMode === 'dictation' && (
            <DictationPanel
              line={currentLine}
              lang={videoLang}
              lineIndex={activeIndex}
              totalLines={subtitles.length}
              onReplayLine={replayCurrentLine}
              onNextLine={() => jumpToLine(Math.min(subtitles.length - 1, activeIndex + 1))}
              onMarkCompleted={(lineId) => handleMarkProgress('dictation', lineId)}
              onWordClick={(w) => {
                playerRef.current?.pauseVideo?.();
                setSelectedWord(w);
              }}
            />
          )}

          {practiceMode === 'shadowing' && (
            <ShadowingPanel
              line={currentLine}
              lang={videoLang}
              lineIndex={activeIndex}
              totalLines={subtitles.length}
              onReplayLine={replayCurrentLine}
              onNextLine={() => jumpToLine(Math.min(subtitles.length - 1, activeIndex + 1))}
              onMarkCompleted={(lineId) => handleMarkProgress('shadowing', lineId)}
              onWordClick={(w) => {
                playerRef.current?.pauseVideo?.();
                setSelectedWord(w);
              }}
            />
          )}
        </div>

        {/* Right: Soft Sage Transcript Card */}
        <div className="soft-sage-card lg:col-span-4 rounded-[28px] flex flex-col h-[520px] lg:h-[680px] overflow-hidden p-3.5">
          <div className="pb-3 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display-soft font-bold text-base">
                Kịch bản song ngữ ({subtitles.length})
              </h2>
              <span className="text-[11px] font-mono-num opacity-70">
                {activeIndex + 1}/{subtitles.length}
              </span>
            </div>
            <div className="soft-pill flex items-center gap-2 px-3.5 py-2 rounded-full">
              <Search className="w-3.5 h-3.5 opacity-50" />
              <input
                type="text"
                value={transcriptQuery}
                onChange={(e) => setTranscriptQuery(e.target.value)}
                placeholder="Tìm từ hoặc câu..."
                className="bg-transparent outline-none text-xs w-full"
              />
            </div>
          </div>

          <div ref={transcriptContainerRef} className="relative flex-1 overflow-y-auto space-y-2 pr-1">
            {filteredSubs.map((line) => {
              const idx = line.id;
              const isActive = idx === activeIndex;
              const isDictDone = dictatedSet.has(idx);
              const isShadDone = shadowedSet.has(idx);
              const hideTextInDictation = practiceMode === 'dictation' && isActive && !isDictDone;

              return (
                <div
                  key={idx}
                  ref={(el) => (lineRefs.current[idx] = el)}
                  onClick={() => jumpToLine(idx, true)}
                  style={
                    isActive
                      ? { backgroundColor: 'var(--bg-pill)', boxShadow: 'var(--shadow-pill)' }
                      : { backgroundColor: 'var(--bg-blush)' }
                  }
                  className={`p-3.5 rounded-[20px] transition cursor-pointer ${
                    isActive ? 'ring-2 ring-[#c77b8b]/50' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-mono-num px-2 py-0.5 rounded-full bg-black/5">
                      {formatTime(line.start)}
                    </span>
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                      {isDictDone && (
                        <span className="flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" /> Chép
                        </span>
                      )}
                      {isShadDone && (
                        <span className="flex items-center gap-0.5" style={{ color: 'var(--accent-rose)' }}>
                          <CheckCircle2 className="w-3 h-3" /> Nói
                        </span>
                      )}
                    </div>
                  </div>

                  {hideTextInDictation ? (
                    <p className="text-xs italic opacity-60">
                      [Đang ẩn câu {isZh ? 'tiếng Trung' : 'tiếng Anh'} để chị luyện Dictation...]
                    </p>
                  ) : (
                    <>
                      {showEn && <p className="text-sm font-semibold leading-snug">{line.en}</p>}
                      {isZh && showPinyin && line.pinyin && (
                        <p className="text-[11px] font-mono-num opacity-75 mt-0.5">{line.pinyin}</p>
                      )}
                    </>
                  )}

                  {showVi && line.vi && (
                    <p className="text-xs mt-1 leading-snug font-medium opacity-90">{line.vi}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {selectedWord && (
        <WordPopover
          word={selectedWord}
          lang={videoLang}
          contextSentenceEn={currentLine?.en}
          contextSentenceVi={currentLine?.vi}
          videoId={video.videoId}
          videoTitle={video.title}
          timestamp={currentLine?.start || 0}
          savedWords={savedWords}
          onSaveWord={onSaveWord}
          onClose={() => setSelectedWord(null)}
        />
      )}
    </div>
  );
}
