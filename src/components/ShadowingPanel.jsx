import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  RotateCcw,
  Volume2,
  ArrowRight,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { compareSentenceWords, speakText, tokenizeSentence } from '../utils/api';

export default function ShadowingPanel({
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
  const [recording, setRecording] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recognitionRef = useRef(null);

  useEffect(() => {
    stopRecording();
    setSpokenText('');
    setRecordedUrl(null);
    setResult(null);
    setErrorMsg('');
  }, [line?.id]);

  useEffect(() => {
    return () => stopRecording();
  }, []);

  const stopRecording = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setRecording(false);
  };

  const startRecording = async () => {
    setErrorMsg('');
    setSpokenText('');
    setResult(null);
    setRecordedUrl(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setRecordedUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
      mediaRecorderRef.current = mr;
    } catch {
      setErrorMsg('Chưa cấp quyền Micro. Chị vui lòng cho phép trình duyệt truy cập Micro để ghi âm và chấm phát âm.');
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = isZh ? 'zh-CN' : 'en-US';
      rec.interimResults = true;
      rec.continuous = true;
      let finalTranscript = '';

      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += piece + (isZh ? '' : ' ');
          else interim += piece;
        }
        const combined = (finalTranscript + interim).trim();
        setSpokenText(combined);
        if (combined && line?.en) {
          const evalRes = compareSentenceWords(line.en, combined, isZh ? 'zh' : 'en');
          setResult(evalRes);
          if (evalRes.score >= 75) onMarkCompleted(line.id);
        }
      };

      rec.onerror = (e) => {
        if (e.error !== 'aborted' && e.error !== 'no-speech') {
          setErrorMsg(`Nhận diện giọng nói: ${e.error}. Chị vẫn có thể nghe lại bản ghi âm của mình.`);
        }
      };

      rec.start();
      recognitionRef.current = rec;
    }

    setRecording(true);
  };

  if (!line) return null;

  return (
    <div className="soft-sage-card rounded-[28px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-bold">
          Shadowing • Câu {lineIndex + 1}/{totalLines}
        </span>

        <div className="flex items-center gap-2">
          <button
            onClick={onReplayLine}
            className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" style={{ color: 'var(--accent-rose)' }} />
            Nghe giọng gốc (R)
          </button>
          <button
            onClick={() => speakText(line.en, isZh ? 'zh' : 'en', 0.8)}
            className="soft-pill px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Đọc chậm 0.8x ({isZh ? 'ZH' : 'EN'})
          </button>
        </div>
      </div>

      {/* Target Sentence */}
      <div style={{ backgroundColor: 'var(--bg-pill)' }} className="p-5 rounded-[22px] space-y-2 shadow-inner">
        <div className={`flex flex-wrap ${isZh ? 'gap-0.5 text-2xl' : 'gap-1.5 text-lg sm:text-xl'} font-bold leading-relaxed`}>
          {tokenizeSentence(line.en, isZh ? 'zh' : 'en').map((w, idx) => {
            const evalWord = result?.results?.[idx];
            return (
              <button
                key={idx}
                onClick={() => onWordClick(w)}
                className={`px-1 rounded-lg transition cursor-pointer hover:underline ${
                  evalWord && evalWord.status !== 'punctuation'
                    ? evalWord.status === 'correct'
                      ? 'bg-emerald-600/20 text-emerald-900 dark:text-emerald-200'
                      : 'bg-rose-500/20 text-rose-900 dark:text-rose-200'
                    : ''
                }`}
              >
                {w}
              </button>
            );
          })}
        </div>
        {isZh && line.pinyin && (
          <p className="text-sm font-mono-num" style={{ color: 'var(--accent-rose)' }}>
            {line.pinyin}
          </p>
        )}
        {line.vi && (
          <p className="text-sm font-editorial-mono" style={{ color: 'var(--text-secondary)' }}>
            {line.vi}
          </p>
        )}
      </div>

      {/* Recording Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!recording ? (
            <button
              onClick={startRecording}
              style={{ backgroundColor: 'var(--accent-ink)', color: '#fff' }}
              className="px-6 py-3 rounded-full font-semibold text-sm flex items-center gap-2 shadow-md hover:opacity-90 transition cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Bấm để nói theo (Shadow)
            </button>
          ) : (
            <button
              onClick={stopRecording}
              className="px-6 py-3 rounded-full bg-rose-500 hover:bg-rose-600 text-white font-semibold text-sm flex items-center gap-2 animate-pulse shadow-md cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Đang ghi âm... Bấm dừng
            </button>
          )}

          {recordedUrl && !recording && (
            <audio controls src={recordedUrl} className="h-9 max-w-[220px]" />
          )}
        </div>

        <button
          onClick={onNextLine}
          className="soft-pill px-4 py-2.5 rounded-full text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          Câu tiếp <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-rose-500/15 text-rose-900 dark:text-rose-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {(spokenText || result) && (
        <div style={{ backgroundColor: 'var(--bg-blush)' }} className="p-4 rounded-[22px] space-y-1.5">
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-rose)' }} />
              Độ khớp phát âm: {result?.score ?? 0}%
            </span>
            {(result?.score || 0) >= 75 && (
              <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                Rất tự nhiên! Đã lưu tiến độ ✓
              </span>
            )}
          </div>
          <p className="text-xs font-editorial-mono opacity-80">
            <span className="opacity-65">Máy nghe được: </span>“{spokenText}”
          </p>
        </div>
      )}
    </div>
  );
}
