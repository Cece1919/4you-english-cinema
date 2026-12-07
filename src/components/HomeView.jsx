import React, { useState, useEffect } from 'react';
import {
  Search,
  Clipboard,
  Play,
  Sparkles,
  FileText,
  Trash2,
  Loader2,
  Video,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { apiRequest, extractYouTubeIdClient } from '../utils/api';

export default function HomeView({
  mode = 'home',
  studyLang = 'en',
  onChangeStudyLang,
  videos,
  featured,
  onOpenVideo,
  onImportUrl,
  onImportCustom,
  onDeleteVideo,
  importing,
  importError,
  needsManualSub,
  onClearError,
}) {
  const isZh = studyLang === 'zh';
  const [urlInput, setUrlInput] = useState('');
  const [preview, setPreview] = useState(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualSrt, setManualSrt] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('All');

  useEffect(() => {
    if (needsManualSub) {
      setManualTitle(needsManualSub.title || '');
      setShowManualModal(true);
    }
  }, [needsManualSub]);

  useEffect(() => {
    const id = extractYouTubeIdClient(urlInput);
    if (!id) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    apiRequest('/api/youtube/preview', {
      method: 'POST',
      body: JSON.stringify({ url: urlInput }),
    })
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch(() => {
        if (!cancelled) {
          setPreview({
            videoId: id,
            title: `YouTube Video (${id})`,
            channel: 'YouTube',
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [urlInput]);

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setUrlInput(text.trim());
    } catch {
      // ignore
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!urlInput.trim() || importing) return;
    onImportUrl(urlInput.trim());
  };

  const handleTrySample = () => {
    setUrlInput('https://www.youtube.com/watch?v=arj7oStGLkU');
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const targetUrl = needsManualSub?.videoId || urlInput;
    if (!targetUrl || !manualSrt.trim()) return;
    const ok = await onImportCustom({
      url: targetUrl,
      title: manualTitle,
      srtText: manualSrt,
    });
    if (ok) {
      setShowManualModal(false);
      setManualSrt('');
    }
  };

  const topics = ['All', ...Array.from(new Set(featured.map((f) => f.topic)))];
  const filteredFeatured =
    selectedTopic === 'All' ? featured : featured.filter((f) => f.topic === selectedTopic);

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-9 py-8 space-y-10">
      {/* Hero section — Blush & Sage Pastel Editorial */}
      {mode === 'home' && (
        <section className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left Editorial Title + Pill Import Box */}
            <div className="lg:col-span-8 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="soft-pill inline-flex p-1 rounded-full gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeStudyLang?.('en')}
                    style={!isZh ? { backgroundColor: 'var(--accent-ink)', color: '#fff' } : undefined}
                    className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      !isZh ? '' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    🇺🇸 Tiếng Anh (EN)
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeStudyLang?.('zh')}
                    style={isZh ? { backgroundColor: 'var(--accent-rose)', color: '#fff' } : undefined}
                    className={`px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                      isZh ? '' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    🇨🇳 Tiếng Trung (中文)
                  </button>
                </div>
              </div>

              <h1 className="font-display-soft text-4xl sm:text-5xl font-semibold leading-[1.15] tracking-tight">
                Học{' '}
                <span className="font-bold" style={{ color: 'var(--accent-rose)' }}>
                  {isZh ? 'tiếng Trung song ngữ' : 'tiếng Anh song ngữ'}
                </span>
                <br />
                qua YouTube từng câu một.
              </h1>

              <p className="font-editorial-mono text-xs sm:text-sm font-medium leading-relaxed max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
                {isZh
                  ? 'Dán link YouTube có phụ đề tiếng Trung (CC) để tự động hiện Chữ Hán + Pinyin + Nghĩa Việt, luyện Shadowing giọng phổ thông (zh-CN), Dictation và lưu Flashcard.'
                  : 'Dán link YouTube để tự động tách phụ đề Anh – Việt, bấm vào từ để tra từ điển & lưu Flashcard, luyện Dictation và Shadowing theo cách êm dịu nhất.'}
              </p>

              {/* Floating Matte Pearl Pill URL Input (inspired by Screen 2 SEARCH pill) */}
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="soft-pill flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-[28px] sm:rounded-full transition focus-within:ring-2 focus-within:ring-[#c77b8b]/40">
                  <div className="flex items-center gap-3 flex-1 px-3 py-1.5">
                    <Search className="w-4 h-4 opacity-50 shrink-0" />
                    <input
                      type="text"
                      value={urlInput}
                      onChange={(e) => {
                        setUrlInput(e.target.value);
                        if (importError) onClearError();
                      }}
                      placeholder="Dán link YouTube vào đây (youtube.com/watch?v=...)..."
                      className="w-full bg-transparent outline-none text-sm placeholder:opacity-50"
                    />
                    {urlInput && (
                      <button
                        type="button"
                        onClick={() => setUrlInput('')}
                        className="p-1 rounded-full hover:bg-black/5 opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 px-1 sm:px-0">
                    <button
                      type="button"
                      onClick={handlePasteClipboard}
                      style={{ backgroundColor: 'var(--bg-blush)' }}
                      className="px-4 py-2.5 rounded-full text-xs font-semibold flex items-center gap-1.5 hover:brightness-95 transition cursor-pointer"
                    >
                      <Clipboard className="w-3.5 h-3.5" />
                      Dán link
                    </button>
                    <button
                      type="submit"
                      disabled={!urlInput.trim() || importing}
                      style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                      className="flex-1 sm:flex-none px-6 py-2.5 rounded-full font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 transition cursor-pointer"
                    >
                      {importing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Đang tách...
                        </>
                      ) : (
                        <>
                          <span>Bắt đầu học</span>
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Soft quick-start pills */}
                <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
                  <button
                    type="button"
                    onClick={handleTrySample}
                    className="soft-pill px-4 py-2 rounded-full flex items-center gap-1.5 font-medium transition cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                    Thử ngay clip TED mẫu
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowManualModal(true)}
                    style={{ backgroundColor: 'var(--bg-sage)' }}
                    className="px-4 py-2 rounded-full flex items-center gap-1.5 font-medium opacity-85 hover:opacity-100 transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Dán phụ đề .SRT thủ công
                  </button>
                </div>
              </form>
            </div>

            {/* Right Pastel Feature Card (inspired by Screen 1 aesthetic card) */}
            <div className="hidden lg:block lg:col-span-4">
              <div
                style={{ backgroundColor: 'var(--bg-sage)' }}
                className="rounded-[32px] p-6 relative overflow-hidden min-h-[250px] flex flex-col justify-between shadow-[0_16px_36px_rgba(74,53,58,0.12)]"
              >
                <div className="flex items-center justify-between">
                  <span className="soft-pill px-3.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    {featured.length} BÀI HỌC MẪU
                  </span>
                  <button
                    onClick={handleTrySample}
                    className="ripple-play w-11 h-11 rounded-full bg-white/85 flex items-center justify-center shadow-md hover:scale-105 transition cursor-pointer"
                    title="Thử clip mẫu"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5 text-[#252223]" />
                  </button>
                </div>

                <div className="space-y-1 pt-8">
                  <div className="font-editorial-mono text-xs font-bold text-[#141314]">.old tracks.</div>
                  <div className="font-display-soft text-3xl font-semibold leading-tight text-white drop-shadow-sm">
                    With new
                    <br />
                    sounds.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Detected YouTube Preview Card */}
          {preview && (
            <div
              style={{ backgroundColor: 'var(--bg-sage)' }}
              className="p-4 rounded-[28px] flex flex-col sm:flex-row items-start sm:items-center gap-4 shadow-md"
            >
              <img
                src={preview.thumbnail}
                alt={preview.title}
                className="w-full sm:w-44 aspect-video object-cover rounded-[20px] shrink-0"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-num uppercase tracking-wider px-3 py-1 rounded-full soft-pill">
                  <Video className="w-3 h-3" style={{ color: 'var(--accent-rose)' }} />
                  Đã nhận diện link YouTube
                </div>
                <h3 className="font-bold text-base line-clamp-2">{preview.title}</h3>
                <p className="text-xs font-editorial-mono opacity-70">{preview.channel}</p>
              </div>
              <button
                type="button"
                onClick={() => onImportUrl(urlInput)}
                disabled={importing}
                className="w-full sm:w-auto soft-pill px-5 py-3 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition shrink-0 cursor-pointer"
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUpRight className="w-4 h-4" />}
                Mở trong rạp
              </button>
            </div>
          )}

          {/* Error banner */}
          {importError && (
            <div className="p-4 rounded-[24px] bg-rose-500/15 border border-rose-500/30 text-rose-900 dark:text-rose-200 text-sm flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <div className="flex-1">
                <p>{importError}</p>
                {needsManualSub && (
                  <button
                    type="button"
                    onClick={() => setShowManualModal(true)}
                    className="mt-2 soft-pill px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    + Dán phụ đề SRT / Kịch bản cho video này
                  </button>
                )}
              </div>
              <button onClick={onClearError} className="opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* User's Saved Library */}
      {(videos.length > 0 || mode === 'library') && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display-soft text-2xl sm:text-3xl font-medium">
                Thư viện của chị{' '}
                <span className="text-sm font-mono-num opacity-60">({videos.length})</span>
              </h2>
              <p className="font-editorial-mono text-xs opacity-65 mt-0.5">
                Tự động lưu tiến độ xem, câu đã nghe chép và nhại giọng
              </p>
            </div>
          </div>

          {videos.length === 0 ? (
            <div
              style={{ backgroundColor: 'var(--bg-sage)' }}
              className="p-10 rounded-[28px] text-center space-y-2"
            >
              <p className="text-sm opacity-75">
                Chị chưa lưu video nào. Hãy dán link YouTube hoặc chọn 1 video mẫu bên dưới nhé!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {videos.map((v) => {
                const total = v.subtitles?.length || 1;
                const doneDict = v.progress?.dictatedIds?.length || 0;
                const doneShad = v.progress?.shadowedIds?.length || 0;
                return (
                  <div
                    key={v.videoId}
                    className="soft-sage-card group rounded-[28px] p-3.5 flex flex-col justify-between gap-3 hover:-translate-y-0.5 transition duration-200"
                  >
                    <div
                      onClick={() => onOpenVideo(v)}
                      className="relative aspect-video overflow-hidden rounded-[20px] cursor-pointer bg-black/15"
                    >
                      <img
                        src={v.thumbnail}
                        alt={v.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <span className="absolute top-2.5 left-2.5 soft-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold">
                        {v.lang === 'zh' ? '🇨🇳 ZH' : '🇺🇸 EN'} • {v.level || (v.lang === 'zh' ? 'HSK' : 'B1')}
                      </span>
                      <span className="absolute bottom-2.5 right-2.5 soft-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-semibold">
                        {v.duration}
                      </span>
                    </div>

                    <div className="px-1 space-y-2">
                      <div onClick={() => onOpenVideo(v)} className="cursor-pointer">
                        <h3 className="font-bold text-sm line-clamp-2 leading-snug">{v.title}</h3>
                        <p className="font-editorial-mono text-[11px] font-semibold opacity-85 mt-1">
                          {v.channel} • {total} câu
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div className="flex items-center gap-3 font-editorial-mono opacity-80">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
                            {doneDict} chép
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {doneShad} nói
                          </span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteVideo(v.videoId);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/10 opacity-55 hover:opacity-100 transition cursor-pointer"
                          title="Xóa khỏi thư viện"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Curated Featured YouTube Clips (matching Screen 2 "New arrivals" + filter pills + sage tiles) */}
      <section className="space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display-soft text-2xl sm:text-3xl font-medium">
              Video gợi ý luyện nghe – nói
            </h2>
            <span className="font-editorial-mono text-xs opacity-60 hidden sm:inline">
              TED &amp; TED-Ed
            </span>
          </div>

          {/* Floating matte pearl topic pills (just like "All | Headphones | Speakers") */}
          <div className="flex flex-wrap gap-2">
            {topics.map((t) => {
              const active = selectedTopic === t;
              return (
                <button
                  key={t}
                  onClick={() => setSelectedTopic(t)}
                  style={
                    active
                      ? { backgroundColor: 'var(--accent-ink)', color: '#fff' }
                      : undefined
                  }
                  className={`px-4 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                    active ? 'shadow-md' : 'soft-pill opacity-85 hover:opacity-100'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {/* Soft Sage-Stone Rounded Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredFeatured.map((item) => (
            <button
              key={item.videoId}
              disabled={importing}
              onClick={() => onImportUrl(`https://www.youtube.com/watch?v=${item.videoId}`)}
              className="soft-sage-card group text-left rounded-[28px] p-3.5 flex flex-col gap-3 hover:-translate-y-0.5 transition duration-200 cursor-pointer disabled:opacity-60"
            >
              <div className="relative aspect-video overflow-hidden rounded-[20px] bg-black/15 w-full">
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <span className="absolute top-2.5 left-2.5 soft-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-bold">
                  {item.level}
                </span>
                <span className="absolute bottom-2.5 right-2.5 soft-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono-num font-semibold">
                  {item.duration}
                </span>
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition bg-black/15">
                  <div className="ripple-play w-11 h-11 rounded-full bg-white/90 flex items-center justify-center shadow-lg">
                    <Play className="w-4 h-4 fill-current ml-0.5 text-[#252223]" />
                  </div>
                </div>
              </div>

              <div className="px-1 pb-1 space-y-1">
                <h3 className="font-bold text-sm line-clamp-2 leading-snug">{item.title}</h3>
                <div className="flex items-center justify-between font-editorial-mono text-[11px] font-semibold opacity-90 pt-0.5">
                  <span>{item.channel} • {item.topic}</span>
                  <span className="font-bold text-[#111111] dark:text-white">
                    Học ngay →
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Manual SRT / Transcript Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            style={{ backgroundColor: 'var(--bg-blush)' }}
            className="w-full max-w-lg rounded-[32px] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display-soft font-bold text-xl">Thêm phụ đề thủ công (.SRT)</h3>
              <button
                onClick={() => setShowManualModal(false)}
                className="soft-pill p-2 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleManualSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-editorial-mono opacity-75 block mb-1">Link YouTube</label>
                <input
                  type="text"
                  required
                  value={urlInput || (needsManualSub ? `https://www.youtube.com/watch?v=${needsManualSub.videoId}` : '')}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="soft-pill w-full px-4 py-2.5 rounded-full text-sm outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-editorial-mono opacity-75 block mb-1">Tiêu đề bài học (tùy chọn)</label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Tự động lấy từ YouTube nếu để trống"
                  className="soft-pill w-full px-4 py-2.5 rounded-full text-sm outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-editorial-mono opacity-80 block mb-1">
                  Dán bản chép lời YouTube (Show transcript), file .SRT, hoặc mỗi câu 1 dòng
                </label>
                <textarea
                  required
                  rows={6}
                  value={manualSrt}
                  onChange={(e) => setManualSrt(e.target.value)}
                  placeholder={`Mẹo nhanh: Mở video trên YouTube → bấm "Hiện bản chép lời (Show transcript)" → Copy & Dán thẳng vào đây!\n\nVí dụ:\n0:00\n茶歇中文第102集：孙中山的一生\n0:17\n大家好，欢迎来到茶歇中文...`}
                  style={{ backgroundColor: 'var(--bg-pill)' }}
                  className="w-full p-4 rounded-[22px] text-sm font-mono-num outline-none resize-none shadow-inner"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManualModal(false)}
                  className="soft-pill px-5 py-2.5 rounded-full text-sm cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={importing}
                  style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
                  className="px-6 py-2.5 rounded-full font-semibold text-sm cursor-pointer"
                >
                  {importing ? 'Đang xử lý...' : 'Tạo bài học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
