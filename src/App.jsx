import React, { useState, useEffect, useMemo } from 'react';
import {
  Sun,
  Moon,
  Home,
  Clapperboard,
  Headphones,
  Mic,
  Layers,
  Sparkles,
} from 'lucide-react';
import Sidebar from './components/Sidebar';
import HomeView from './components/HomeView';
import TheaterView from './components/TheaterView';
import VocabVaultView from './components/VocabVaultView';
import { apiRequest } from './utils/api';

export default function App() {
  // Default to the Soft Blush Pink & Warm Sage Light aesthetic from user's reference
  const [darkMode, setDarkMode] = useState(false);
  const [studyLang, setStudyLang] = useState('en'); // 'en' | 'zh'
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState('home');

  const [videos, setVideos] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [stats, setStats] = useState({});
  const [vocab, setVocab] = useState([]);

  const [activeVideo, setActiveVideo] = useState(null);
  const [jumpTimestamp, setJumpTimestamp] = useState(null);

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [needsManualSub, setNeedsManualSub] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const LS_VIDEOS = '4you_cinema_videos_v1';
  const LS_VOCAB = '4you_cinema_vocab_v1';

  const readLocal = (key, fallback = []) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  };

  const writeLocal = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore quota
    }
  };

  const loadData = async () => {
    const localVideos = readLocal(LS_VIDEOS, []);
    const localVocab = readLocal(LS_VOCAB, []);
    if (localVideos.length > 0) setVideos(localVideos);
    if (localVocab.length > 0) setVocab(localVocab);

    try {
      const [libRes, vocabRes] = await Promise.all([
        apiRequest('/api/library'),
        apiRequest('/api/vocab'),
      ]);
      setFeatured(libRes.featured || []);
      setStats(libRes.stats || {});

      // Merge local + server videos (preferring local progress & preserving local library across stateless cloud restarts)
      const serverVideos = libRes.videos || [];
      const mergedVideosMap = new Map();
      serverVideos.forEach((v) => mergedVideosMap.set(v.videoId, v));
      localVideos.forEach((v) => mergedVideosMap.set(v.videoId, v));
      const mergedVideos = Array.from(mergedVideosMap.values());
      setVideos(mergedVideos);
      writeLocal(LS_VIDEOS, mergedVideos);

      // Merge local + server vocab
      const serverVocab = vocabRes.vocab || [];
      const mergedVocabMap = new Map();
      serverVocab.forEach((w) => mergedVocabMap.set(w.word.toLowerCase(), w));
      localVocab.forEach((w) => mergedVocabMap.set(w.word.toLowerCase(), w));
      const mergedVocab = Array.from(mergedVocabMap.values());
      setVocab(mergedVocab);
      writeLocal(LS_VOCAB, mergedVocab);
    } catch (err) {
      console.error('Load data error:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (videos.length > 0) writeLocal(LS_VIDEOS, videos);
  }, [videos]);

  useEffect(() => {
    if (vocab.length > 0) writeLocal(LS_VOCAB, vocab);
  }, [vocab]);

  const dueReviewCount = useMemo(() => {
    const now = Date.now();
    return vocab.filter((v) => !v.nextReview || v.nextReview <= now).length;
  }, [vocab]);

  const handleImportUrl = async (url, targetTab = 'theater', langOverride = null) => {
    const lang = langOverride || studyLang;
    setImporting(true);
    setImportError('');
    setNeedsManualSub(null);
    try {
      const res = await apiRequest('/api/youtube/import', {
        method: 'POST',
        body: JSON.stringify({ url, lang }),
      });
      if (res.video) {
        setActiveVideo(res.video);
        setJumpTimestamp(null);
        setVideos((prev) => {
          const exists = prev.some(
            (v) => v.videoId === res.video.videoId && (v.lang || 'en') === (res.video.lang || 'en')
          );
          return exists
            ? prev.map((v) =>
                v.videoId === res.video.videoId && (v.lang || 'en') === (res.video.lang || 'en')
                  ? res.video
                  : v
              )
            : [res.video, ...prev];
        });
        setActiveTab(targetTab);
        showToast(
          res.cached
            ? 'Đã mở lại bài học từ thư viện!'
            : `Đã tách ${res.video.subtitles.length} câu phụ đề ${lang === 'zh' ? 'Trung – Việt + Pinyin' : 'Anh – Việt'}!`
        );
      }
    } catch (err) {
      setImportError(err.message);
      if (err.data?.needsManualSubtitles) {
        setNeedsManualSub(err.data);
      }
    } finally {
      setImporting(false);
    }
  };

  const handleImportCustom = async ({ url, title, srtText }) => {
    setImporting(true);
    setImportError('');
    try {
      const res = await apiRequest('/api/youtube/import-custom', {
        method: 'POST',
        body: JSON.stringify({ url, title, srtText, lang: studyLang }),
      });
      if (res.video) {
        setActiveVideo(res.video);
        setJumpTimestamp(null);
        setVideos((prev) => [res.video, ...prev.filter((v) => v.videoId !== res.video.videoId)]);
        setNeedsManualSub(null);
        setActiveTab('theater');
        showToast(`Đã tạo bài học với ${res.video.subtitles.length} câu phụ đề!`);
        return true;
      }
    } catch (err) {
      setImportError(err.message);
    } finally {
      setImporting(false);
    }
    return false;
  };

  const handleDeleteVideo = async (videoId) => {
    await apiRequest(`/api/library/${videoId}`, { method: 'DELETE' }).catch(() => {});
    setVideos((prev) => {
      const next = prev.filter((v) => v.videoId !== videoId);
      writeLocal(LS_VIDEOS, next);
      return next;
    });
    if (activeVideo?.videoId === videoId) setActiveVideo(null);
    showToast('Đã xóa video khỏi thư viện.');
  };

  const handleOpenVideo = (video, mode = 'theater', timestamp = null) => {
    setActiveVideo(video);
    setJumpTimestamp(timestamp);
    setActiveTab(mode);
  };

  const handleJumpToVideoById = async (videoId, timestamp) => {
    const existing = videos.find((v) => v.videoId === videoId);
    if (existing) {
      handleOpenVideo(existing, 'theater', timestamp);
    } else {
      await handleImportUrl(`https://www.youtube.com/watch?v=${videoId}`, 'theater');
      setJumpTimestamp(timestamp);
    }
  };

  const handleSaveWord = async (wordPayload) => {
    try {
      const res = await apiRequest('/api/vocab', {
        method: 'POST',
        body: JSON.stringify(wordPayload),
      });
      if (res.item && !res.duplicate) {
        setVocab((prev) => [res.item, ...prev]);
        showToast(`Đã lưu từ "${res.item.word}" vào Flashcard!`);
      }
    } catch {
      // ignore
    }
  };

  const handleReviewWord = async (id, rating) => {
    // Update locally first so SRS always works even if stateless cloud restarted
    const qMap = { again: 1, hard: 3, good: 4, easy: 5 };
    const q = qMap[rating] ?? 4;
    setVocab((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextItem = { ...item };
        if (q < 3) {
          nextItem.repetitions = 0;
          nextItem.interval = 0.01;
          nextItem.mastery = Math.max(0, (nextItem.mastery || 0) - 1);
        } else {
          nextItem.repetitions = (nextItem.repetitions || 0) + 1;
          if (nextItem.repetitions === 1) nextItem.interval = 1;
          else if (nextItem.repetitions === 2) nextItem.interval = 4;
          else nextItem.interval = Math.round((nextItem.interval || 1) * (nextItem.easeFactor || 2.5));
          nextItem.mastery = Math.min(4, (nextItem.mastery || 0) + 1);
        }
        nextItem.easeFactor = Math.max(1.3, (nextItem.easeFactor || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
        nextItem.nextReview = Date.now() + nextItem.interval * 24 * 60 * 60 * 1000;
        return nextItem;
      })
    );
    apiRequest(`/api/vocab/${id}/review`, {
      method: 'PUT',
      body: JSON.stringify({ rating }),
    }).catch(() => {});
  };

  const handleDeleteWord = async (id) => {
    await apiRequest(`/api/vocab/${id}`, { method: 'DELETE' }).catch(() => {});
    setVocab((prev) => {
      const next = prev.filter((v) => v.id !== id);
      writeLocal(LS_VOCAB, next);
      return next;
    });
    showToast('Đã xóa từ khỏi sổ từ vựng.');
  };

  const handleSelectTab = (tab) => {
    if ((tab === 'theater' || tab === 'dictation' || tab === 'shadowing') && !activeVideo && videos.length > 0) {
      setActiveVideo(videos[0]);
    }
    setActiveTab(tab);
  };

  const isTheaterTab = activeTab === 'theater' || activeTab === 'dictation' || activeTab === 'shadowing';
  const isVocabTab = activeTab === 'vocab' || activeTab === 'review' || activeTab === 'garden';

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        hasActiveVideo={Boolean(activeVideo)}
        dueReviewCount={dueReviewCount}
        vocabCount={vocab.length}
      />

      {/* Right Main Column — Framed like the Blush & Sage Pastel App */}
      <div className="flex-1 flex flex-col min-w-0 p-2 sm:p-3 pb-20 md:pb-3">
        <div
          style={{ backgroundColor: 'var(--bg-sage)' }}
          className="flex-1 rounded-[34px] overflow-hidden shadow-[0_18px_46px_rgba(74,53,58,0.14)] flex flex-col"
        >
          {/* Sage-Stone Top Bar */}
          <header className="px-5 sm:px-8 pt-5 pb-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="md:hidden w-8 h-8 rounded-full bg-white/75 flex items-center justify-center font-display-soft font-bold text-xs">
                4Y
              </div>
              <button
                onClick={() => setStudyLang((l) => (l === 'en' ? 'zh' : 'en'))}
                className="soft-pill px-4 py-1.5 rounded-full text-[11px] font-bold tracking-wider uppercase flex items-center gap-2 cursor-pointer"
                title="Bấm để đổi ngôn ngữ học Anh / Trung"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-rose)' }} />
                <span>{studyLang === 'zh' ? '🇨🇳 ZH → 🇻🇳 VI' : '🇺🇸 EN → 🇻🇳 VI'}</span>
              </button>
              {stats?.linesDictated + stats?.linesShadowed > 0 && (
                <span className="hidden sm:inline-flex soft-pill px-3.5 py-1.5 rounded-full text-[11px] font-mono-num">
                  {stats.linesDictated} chép • {stats.linesShadowed} nói
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => setDarkMode((d) => !d)}
                className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                title="Đổi giao diện Sáng Pastel / Tối Dịu"
              >
                {darkMode ? (
                  <>
                    <Sun className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                    <span className="hidden sm:inline">Blush Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                    <span className="hidden sm:inline">Dusk Dark</span>
                  </>
                )}
              </button>

              {/* Soft Circular Avatar Pill like Screen 2 */}
              <div
                style={{ backgroundColor: 'var(--bg-blush)' }}
                className="w-9 h-9 rounded-full flex items-center justify-center text-sm shadow-sm border border-white/60"
                title="Góc học tập của chị"
              >
                🌷
              </div>
            </div>
          </header>

          {/* Curved Overlapping Blush Sheet */}
          <main
            style={{ backgroundColor: 'var(--bg-blush)' }}
            className="flex-1 rounded-t-[36px] overflow-y-auto"
          >
            {(activeTab === 'home' || activeTab === 'library') && (
              <HomeView
                mode={activeTab}
                studyLang={studyLang}
                onChangeStudyLang={setStudyLang}
                videos={videos}
                featured={featured}
                stats={stats}
                onOpenVideo={(v) => handleOpenVideo(v, 'theater')}
                onImportUrl={(url) => handleImportUrl(url, 'theater')}
                onImportCustom={handleImportCustom}
                onDeleteVideo={handleDeleteVideo}
                importing={importing}
                importError={importError}
                needsManualSub={needsManualSub}
                onClearError={() => {
                  setImportError('');
                  setNeedsManualSub(null);
                }}
              />
            )}

            {isTheaterTab && (
              <TheaterView
                video={activeVideo}
                initialMode={activeTab === 'theater' ? 'cinema' : activeTab}
                initialTimestamp={jumpTimestamp}
                savedWords={vocab}
                onSaveWord={handleSaveWord}
                onUpdateVideo={(updated) => {
                  setActiveVideo(updated);
                  setVideos((prev) =>
                    prev.map((v) => (v.videoId === updated.videoId ? updated : v))
                  );
                }}
                onBackHome={() => setActiveTab('home')}
              />
            )}

            {isVocabTab && (
              <VocabVaultView
                initialSection={activeTab}
                vocab={vocab}
                onReviewWord={handleReviewWord}
                onDeleteWord={handleDeleteWord}
                onAddWord={handleSaveWord}
                onJumpToVideo={handleJumpToVideoById}
              />
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        style={{ backgroundColor: 'var(--bg-pill)', borderColor: 'var(--border-subtle)' }}
        className="md:hidden fixed bottom-2 inset-x-3 z-40 h-15 rounded-full border shadow-xl grid grid-cols-5 items-center px-2"
      >
        {[
          { id: 'home', label: 'Trang chủ', icon: Home },
          { id: 'theater', label: 'Rạp', icon: Clapperboard },
          { id: 'dictation', label: 'Chép', icon: Headphones },
          { id: 'shadowing', label: 'Nhại', icon: Mic },
          { id: 'review', label: 'Từ vựng', icon: Layers },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelectTab(item.id)}
              style={active ? { color: 'var(--accent-rose)' } : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
                active ? 'font-bold' : 'opacity-60'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
          className="fixed bottom-20 md:bottom-6 right-6 z-50 px-5 py-3 rounded-full font-medium text-xs sm:text-sm shadow-xl flex items-center gap-2"
        >
          <Sparkles className="w-4 h-4" style={{ color: '#e8b6c0' }} />
          {toast}
        </div>
      )}
    </div>
  );
}
