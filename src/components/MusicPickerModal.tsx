import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  X,
  Music2,
  Play,
  Pause,
  Check,
  Loader2,
  Upload,
  Disc3,
} from 'lucide-react';
import { StoryMusic, formatAudioDuration } from '../types';
import { MAX_CHAT_MEDIA_BYTES } from '../lib/appwrite';
import { useBackHandler } from '../utils/backHistory';

export interface SelectedMomentMusic {
  music: StoryMusic;
  localFile?: File;
  localPreviewUrl?: string;
}

interface ItunesTrack {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
}

interface MusicPickerModalProps {
  open: boolean;
  initialSelection?: SelectedMomentMusic | null;
  onClose: () => void;
  onSelect: (selection: SelectedMomentMusic) => void;
}

const DISCOVERY_MOODS = [
  { label: 'Trending', query: 'top hits 2026' },
  { label: 'Hindi', query: 'arijit singh hindi' },
  { label: 'Punjabi', query: 'diljit dosanjh punjabi' },
  { label: 'Pop', query: 'billie eilish the weeknd pop' },
  { label: 'Hip-Hop', query: 'drake travis scott hip hop' },
  { label: 'Lo-fi', query: 'lofi chill beats' },
  { label: 'Phonk', query: 'phonk drift' },
];

const DEFAULT_CLIP_DURATION = 15;

export const MusicPickerModal: React.FC<MusicPickerModalProps> = ({
  open,
  initialSelection,
  onClose,
  onSelect,
}) => {
  const [tab, setTab] = useState<'search' | 'upload'>('search');
  const [query, setQuery] = useState('');
  const [activeMood, setActiveMood] = useState(DISCOVERY_MOODS[0].query);
  const [tracks, setTracks] = useState<ItunesTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Currently previewing track id/key
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [pickedTrack, setPickedTrack] = useState<ItunesTrack | null>(null);
  const [clipStart, setClipStart] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(30);

  // Upload custom song state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadArtist, setUploadArtist] = useState('');
  const [uploadDuration, setUploadDuration] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const ownsUploadUrlRef = useRef(false);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingKey(null);
  };

  useBackHandler(open, () => {
    stopPreview();
    onClose();
  }, 'music-picker');

  useEffect(() => {
    if (!open) {
      stopPreview();
      return;
    }
    setSearchError(null);
    setUploadError(null);
    if (initialSelection?.music.source === 'upload' && initialSelection.localFile) {
      setTab('upload');
      setUploadFile(initialSelection.localFile);
      setUploadTitle(initialSelection.music.title);
      setUploadArtist(initialSelection.music.artist);
      setClipStart(initialSelection.music.startTime || 0);
      if (initialSelection.localPreviewUrl) {
        if (uploadUrl && ownsUploadUrlRef.current && uploadUrl !== initialSelection.localPreviewUrl) {
          URL.revokeObjectURL(uploadUrl);
        }
        ownsUploadUrlRef.current = false;
        setUploadUrl(initialSelection.localPreviewUrl);
      }
    } else if (initialSelection?.music.source === 'itunes') {
      setTab('search');
      setClipStart(initialSelection.music.startTime || 0);
    } else {
      setClipStart(0);
    }
  }, [open]);

  // Clean up local object URL only when this modal created and still owns it
  useEffect(() => {
    return () => {
      if (uploadUrl && ownsUploadUrlRef.current) {
        URL.revokeObjectURL(uploadUrl);
      }
    };
  }, [uploadUrl]);

  // Live debounced search via iTunes Search API (all songs, no API key needed)
  useEffect(() => {
    if (!open || tab !== 'search') return;
    const term = query.trim() || activeMood;
    if (!term) return;

    const timer = window.setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setSearchError(null);
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
          term
        )}&media=music&entity=song&limit=25`;
        const res = await fetch(url, { signal: ctrl.signal });
        if (!res.ok) throw new Error('Music search failed.');
        const data = await res.json();
        const items: ItunesTrack[] = (Array.isArray(data?.results) ? data.results : []).filter(
          (item: ItunesTrack) =>
            item?.trackName &&
            item?.artistName &&
            typeof item?.previewUrl === 'string' &&
            item.previewUrl.startsWith('https://')
        );
        setTracks(items);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setSearchError("Couldn't search songs right now. Try again or upload an audio file.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 320 : 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [open, tab, query, activeMood]);

  const togglePlayUrl = (key: string, src: string, startAt = 0) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingKey === key) {
      audio.pause();
      setPlayingKey(null);
      return;
    }
    audio.src = src;
    audio.currentTime = Math.max(0, startAt);
    audio.volume = 0.85;
    audio
      .play()
      .then(() => setPlayingKey(key))
      .catch(() => setPlayingKey(null));
  };

  const handleChooseTrack = (track: ItunesTrack) => {
    setPickedTrack(track);
    setClipStart(0);
    setPreviewDuration(30);
    if (track.previewUrl) {
      togglePlayUrl(`track-${track.trackId}`, track.previewUrl, 0);
    }
  };

  const handleConfirmTrack = () => {
    if (!pickedTrack?.previewUrl) return;
    stopPreview();
    const highResArt = pickedTrack.artworkUrl100
      ? pickedTrack.artworkUrl100.replace('100x100bb', '300x300bb')
      : undefined;
    onSelect({
      music: {
        title: pickedTrack.trackName.slice(0, 120),
        artist: pickedTrack.artistName.slice(0, 120),
        artworkUrl: highResArt?.startsWith('https://') ? highResArt : undefined,
        previewUrl: pickedTrack.previewUrl,
        startTime: Math.round(clipStart),
        duration: DEFAULT_CLIP_DURATION,
        source: 'itunes',
      },
    });
    onClose();
  };

  const handleUploadPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_CHAT_MEDIA_BYTES) {
      setUploadError('Audio file must be 20 MB or smaller.');
      return;
    }
    const isAudio =
      file.type.startsWith('audio/') ||
      /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i.test(file.name);
    if (!isAudio) {
      setUploadError('Please choose an MP3, M4A, WAV, or OGG audio file.');
      return;
    }
    if (uploadUrl && ownsUploadUrlRef.current) URL.revokeObjectURL(uploadUrl);
    const nextUrl = URL.createObjectURL(file);
    ownsUploadUrlRef.current = true;
    setUploadFile(file);
    setUploadUrl(nextUrl);
    setUploadError(null);
    setClipStart(0);
    const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const parts = cleanName.split(/\s+[-–]\s+/);
    if (parts.length >= 2) {
      setUploadArtist(parts[0].slice(0, 80));
      setUploadTitle(parts.slice(1).join(' - ').slice(0, 80));
    } else {
      setUploadTitle(cleanName.slice(0, 80) || 'Custom Song');
      setUploadArtist('Custom Audio');
    }

    // Read duration for clip start scrubber
    const probe = new Audio(nextUrl);
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setUploadDuration(probe.duration);
      }
    };
  };

  const handleConfirmUpload = () => {
    if (!uploadFile || !uploadUrl) return;
    stopPreview();
    onSelect({
      music: {
        title: uploadTitle.trim().slice(0, 120) || 'Custom Song',
        artist: uploadArtist.trim().slice(0, 120) || 'Custom Audio',
        startTime: Math.round(clipStart),
        duration: DEFAULT_CLIP_DURATION,
        source: 'upload',
      },
      localFile: uploadFile,
      localPreviewUrl: uploadUrl,
    });
    // Detach ownership so closing doesn't revoke the preview passed to CreateStoryModal
    ownsUploadUrlRef.current = false;
    setUploadUrl(null);
    onClose();
  };

  const maxStart =
    tab === 'search'
      ? Math.max(0, Math.floor(previewDuration - 5))
      : Math.max(0, Math.floor(uploadDuration - 5));

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          key="music-picker-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={() => {
            stopPreview();
            onClose();
          }}
          className="fixed inset-0 z-[9995] bg-black/70 backdrop-blur-lg flex items-end sm:items-center justify-center sm:p-4 overflow-hidden"
        >
          <audio
            ref={audioRef}
            onEnded={() => setPlayingKey(null)}
            className="hidden"
          />

          <motion.div
            key="music-picker-card"
            role="dialog"
            aria-label="Add a song to your moment"
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[84%] sm:h-[640px] max-h-full rounded-t-[26px] sm:rounded-[26px] bg-[#12121C]/96 backdrop-blur-2xl border border-white/18 shadow-[0_24px_80px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
          >
            {/* Header */}
            <div className="px-4 pt-3.5 pb-3 border-b border-white/10 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#FF375F] via-[#BF5AF2] to-[#0A84FF] flex items-center justify-center shrink-0">
                    <Music2 className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold text-white truncate">Add Music</h3>
                    <p className="text-[11px] text-white/55 truncate">Search millions of songs or upload yours</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopPreview();
                    onClose();
                  }}
                  aria-label="Close music picker"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/18 text-white/80 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search / Upload segmented control */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.07]">
                <button
                  type="button"
                  onClick={() => {
                    stopPreview();
                    setTab('search');
                  }}
                  className={`relative py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'search' ? 'text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {tab === 'search' && (
                    <motion.span
                      layoutId="musicPickerTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute inset-0 rounded-lg bg-white/16"
                    />
                  )}
                  <Search className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">All Songs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopPreview();
                    setTab('upload');
                  }}
                  className={`relative py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    tab === 'upload' ? 'text-white' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {tab === 'upload' && (
                    <motion.span
                      layoutId="musicPickerTabPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute inset-0 rounded-lg bg-white/16"
                    />
                  )}
                  <Upload className="relative z-10 w-3.5 h-3.5" />
                  <span className="relative z-10">Upload Audio</span>
                </button>
              </div>
            </div>

            {tab === 'search' ? (
              <>
                {/* Search bar + discovery chips */}
                <div className="px-4 pt-3 pb-2 space-y-2.5 shrink-0">
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/45 pointer-events-none" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search any song, artist, or movie..."
                      className="w-full pl-10 pr-9 py-2.5 rounded-full glass-field text-xs text-white placeholder:text-white/45"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery('')}
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-white/55 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {!query.trim() && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {DISCOVERY_MOODS.map((m) => {
                        const active = activeMood === m.query;
                        return (
                          <button
                            key={m.label}
                            type="button"
                            onClick={() => setActiveMood(m.query)}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-white/[0.06] text-white/60 hover:text-white hover:bg-white/12'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Song Results List */}
                <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-2">
                  {loading ? (
                    <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-white/60">
                      <Loader2 className="w-6 h-6 text-[#64D2FF] animate-spin" />
                      <span>Searching songs...</span>
                    </div>
                  ) : searchError ? (
                    <div className="py-14 px-6 text-center space-y-2">
                      <p className="text-xs text-[#FFD2CF]">{searchError}</p>
                    </div>
                  ) : tracks.length === 0 ? (
                    <div className="py-14 px-6 text-center space-y-2 text-white/55">
                      <Disc3 className="w-9 h-9 mx-auto opacity-45" />
                      <p className="text-xs">No songs found for &ldquo;{query}&rdquo;.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {tracks.map((track) => {
                        const key = `track-${track.trackId}`;
                        const isPlaying = playingKey === key;
                        const isPicked = pickedTrack?.trackId === track.trackId;
                        return (
                          <div
                            key={track.trackId}
                            onClick={() => handleChooseTrack(track)}
                            className={`flex items-center gap-3 px-2.5 py-2.5 rounded-xl cursor-pointer transition-colors ${
                              isPicked ? 'bg-white/[0.11]' : 'hover:bg-white/[0.06]'
                            }`}
                          >
                            {/* Album artwork */}
                            <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-gradient-to-br from-[#5E5CE6] to-[#FF375F] shrink-0 flex items-center justify-center">
                              {track.artworkUrl100 ? (
                                <img
                                  src={track.artworkUrl100}
                                  alt={track.trackName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Music2 className="w-5 h-5 text-white/80" />
                              )}
                              {isPlaying && (
                                <span className="absolute inset-0 bg-black/45 flex items-center justify-center gap-0.5">
                                  <span className="w-[3px] h-3.5 bg-white rounded-full eq-bar-1" />
                                  <span className="w-[3px] h-3.5 bg-white rounded-full eq-bar-2" />
                                  <span className="w-[3px] h-3.5 bg-white rounded-full eq-bar-3" />
                                </span>
                              )}
                            </div>

                            {/* Track metadata */}
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-semibold text-white truncate">
                                {track.trackName}
                              </p>
                              <p className="text-[11.5px] text-white/55 truncate">
                                {track.artistName}
                              </p>
                            </div>

                            {/* Preview / Selected controls */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (track.previewUrl) {
                                  togglePlayUrl(key, track.previewUrl, 0);
                                }
                              }}
                              aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
                              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                            >
                              {isPlaying ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 ml-0.5" />
                              )}
                            </button>

                            {isPicked && (
                              <span className="w-6 h-6 rounded-full bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Selected Song Trim & Confirm Footer */}
                <AnimatePresence>
                  {pickedTrack && (
                    <motion.div
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: 20, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      className="px-4 py-3 border-t border-white/12 bg-black/55 backdrop-blur-xl space-y-2.5 shrink-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
                        <span className="truncate font-medium">
                          {pickedTrack.trackName} · Start at <span className="tabular-nums text-[#64D2FF]">{formatAudioDuration(clipStart)}</span>
                        </span>
                        <span className="text-white/45 shrink-0 tabular-nums">15s clip</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={maxStart}
                        step={1}
                        value={clipStart}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setClipStart(v);
                          if (pickedTrack.previewUrl && audioRef.current) {
                            audioRef.current.src = pickedTrack.previewUrl;
                            audioRef.current.currentTime = v;
                            audioRef.current
                              .play()
                              .then(() => setPlayingKey(`track-${pickedTrack.trackId}`))
                              .catch(() => {});
                          }
                        }}
                        className="w-full accent-[#64D2FF] cursor-pointer"
                        aria-label="Choose clip start time"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmTrack}
                        className="w-full py-2.5 rounded-full glass-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Use This Song</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            ) : (
              /* Custom Audio Upload Tab */
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <input
                  ref={fileRef}
                  type="file"
                  accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                  onChange={handleUploadPick}
                  className="hidden"
                />

                {!uploadFile ? (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="w-full h-44 rounded-[20px] border border-dashed border-white/25 bg-white/[0.04] hover:bg-white/[0.08] flex flex-col items-center justify-center gap-2.5 text-xs text-white/70 cursor-pointer transition-colors"
                  >
                    <div className="w-12 h-12 rounded-full bg-[#0A84FF]/18 flex items-center justify-center">
                      <Upload className="w-5 h-5 text-[#64D2FF]" />
                    </div>
                    <div className="space-y-0.5 text-center px-4">
                      <p className="text-sm font-semibold text-white">Choose an audio file</p>
                      <p className="text-[11px] text-white/50">MP3, M4A, WAV, or OGG (max 20 MB)</p>
                    </div>
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-[18px] bg-white/[0.06] border border-white/12 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => uploadUrl && togglePlayUrl('upload-preview', uploadUrl, clipStart)}
                        className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#FF375F] to-[#5E5CE6] text-white flex items-center justify-center cursor-pointer shrink-0"
                        aria-label={playingKey === 'upload-preview' ? 'Pause audio' : 'Play audio'}
                      >
                        {playingKey === 'upload-preview' ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4 ml-0.5" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white truncate">{uploadFile.name}</p>
                        <p className="text-[11px] text-white/55 tabular-nums">
                          {uploadDuration > 0 ? formatAudioDuration(uploadDuration) : 'Ready to attach'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/18 text-[11px] font-medium text-white cursor-pointer shrink-0"
                      >
                        Change
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] text-white/60 mb-1 px-1">Song title</label>
                        <input
                          type="text"
                          value={uploadTitle}
                          maxLength={120}
                          onChange={(e) => setUploadTitle(e.target.value)}
                          placeholder="Song title"
                          className="w-full px-3.5 py-2 rounded-full glass-field text-xs text-white placeholder:text-white/40"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-white/60 mb-1 px-1">Artist</label>
                        <input
                          type="text"
                          value={uploadArtist}
                          maxLength={120}
                          onChange={(e) => setUploadArtist(e.target.value)}
                          placeholder="Artist name"
                          className="w-full px-3.5 py-2 rounded-full glass-field text-xs text-white placeholder:text-white/40"
                        />
                      </div>
                    </div>

                    {uploadDuration > 6 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] text-white/70 px-1">
                          <span>Start at <span className="tabular-nums text-[#64D2FF]">{formatAudioDuration(clipStart)}</span></span>
                          <span className="tabular-nums text-white/45">Max {formatAudioDuration(uploadDuration)}</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={maxStart}
                          step={1}
                          value={clipStart}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setClipStart(v);
                            if (uploadUrl && audioRef.current && playingKey === 'upload-preview') {
                              audioRef.current.currentTime = v;
                            }
                          }}
                          className="w-full accent-[#64D2FF] cursor-pointer"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleConfirmUpload}
                      className="w-full py-2.5 rounded-full glass-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>Attach Song</span>
                    </button>
                  </div>
                )}

                {uploadError && (
                  <p className="p-2.5 rounded-xl bg-[#FF453A]/18 border border-[#FF453A]/40 text-xs text-[#FFD2CF]">
                    {uploadError}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
