import React, { useState, useRef, useEffect } from 'react';
import { Mic, Trash2, Send } from 'lucide-react';
import { formatAudioDuration } from '../types';

interface VoiceNoteRecorderProps {
  onSendVoiceNote: (file: File, durationSec: number) => void;
  onCancel: () => void;
}

export const VoiceNoteRecorder: React.FC<VoiceNoteRecorderProps> = ({
  onSendVoiceNote,
  onCancel,
}) => {
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const cancelledRef = useRef(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
    }, 250);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not supported in this browser.');
      return () => window.clearInterval(timer);
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        chunksRef.current = [];
        startedAtRef.current = Date.now();
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stopStream();
          if (cancelledRef.current) return;
          const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
          const type = recorder.mimeType || 'audio/webm';
          const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          const blob = new Blob(chunksRef.current, { type });
          if (blob.size === 0) return;
          const file = new File([blob], `voice-${Date.now()}.${ext}`, { type });
          onSendVoiceNote(file, durationSec);
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      })
      .catch(() => {
        if (active) setError('Microphone permission denied.');
      });

    return () => {
      active = false;
      window.clearInterval(timer);
      cancelledRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      stopStream();
    };
  }, [onSendVoiceNote]);

  const handleCancel = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    stopStream();
    onCancel();
  };

  const handleSend = () => {
    cancelledRef.current = false;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      onCancel();
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-between gap-2 w-full px-3 text-xs text-[#FFD2CF]">
        <span className="truncate">{error}</span>
        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1 rounded-full glass-btn-ghost text-xs cursor-pointer"
        >
          Close
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2 w-full px-1">
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Discard voice note"
        className="w-9 h-9 rounded-full bg-[#FF453A]/18 hover:bg-[#FF453A]/30 border border-[#FF453A]/35 text-[#FF6961] flex items-center justify-center cursor-pointer shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <div className="flex-1 flex items-center justify-center gap-2.5 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A] animate-pulse shrink-0" />
        <Mic className="w-4 h-4 text-[#FF6961] shrink-0" />
        <span className="text-sm font-semibold text-white tabular-nums">
          {formatAudioDuration(seconds)}
        </span>
        <div className="hidden sm:flex items-center gap-0.5 h-5">
          {[10, 16, 8, 18, 12, 16, 9, 14, 18, 10].map((h, i) => (
            <span
              key={i}
              className="w-0.5 rounded-full bg-[#64D2FF]/80 animate-pulse"
              style={{
                height: `${h}px`,
                animationDelay: `${i * 80}ms`,
              }}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={handleSend}
        aria-label="Send voice note"
        className="w-9 h-9 rounded-full glass-btn-primary flex items-center justify-center cursor-pointer shrink-0 active:scale-90 transition-transform"
      >
        <Send className="w-4 h-4" />
      </button>
    </div>
  );
};
