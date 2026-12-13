import { useEffect, useRef, useState } from 'react';
import { FiPause, FiPlay } from 'react-icons/fi';

/* One note plays at a time. The pause button is our own, not the browser's
 * media bar — on a phone that bar shrinks while playing and the pause control
 * slides out of sight. */
let current = null;

function clock(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function readableDuration(audio) {
  const d = audio?.duration;
  return Number.isFinite(d) && d > 0 && d !== Infinity ? d : 0;
}

/**
 * WhatsApp-style voice note: a play/pause button that stays on screen,
 * a seek bar, and the time. `durationHint` covers a recording whose file
 * does not report a length until it has been played.
 */
export default function VoiceNotePlayer({ src, durationHint = 0, tone = 'incoming' }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [total, setTotal] = useState(durationHint || 0);
  const light = tone === 'outgoing';

  useEffect(() => {
    setPlaying(false);
    setAt(0);
    setTotal(durationHint || 0);
  }, [src, durationHint]);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    if (current === audio) current = null;
  }, []);

  const remember = () => {
    const found = readableDuration(audioRef.current);
    if (found) setTotal(found);
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    if (!audio.paused) {
      audio.pause();
      setPlaying(false);
      return;
    }
    if (current && current !== audio) current.pause();
    current = audio;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const seek = (event) => {
    const audio = audioRef.current;
    const next = Number(event.target.value);
    if (audio && Number.isFinite(next)) {
      audio.currentTime = next;
      setAt(next);
    }
  };

  const shown = playing || at > 0 ? at : total;

  return (
    <div className={`flex items-center gap-2 w-full min-w-0 ${light ? 'text-white' : 'text-gray-700'}`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        title={playing ? 'Pause voice note' : 'Play voice note'}
        className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center ${
          light ? 'bg-white text-teal-700' : 'bg-teal-600 text-white'
        }`}
      >
        {playing ? <FiPause className="w-4 h-4" /> : <FiPlay className="w-4 h-4 ms-0.5" />}
      </button>
      <input
        type="range"
        min={0}
        max={total || 0}
        step={0.1}
        value={total ? Math.min(at, total) : 0}
        onChange={seek}
        aria-label="Voice note position"
        className="flex-1 min-w-0 h-8 accent-teal-600"
      />
      <span className={`text-[11px] tabular-nums shrink-0 ${light ? 'text-teal-50' : 'text-gray-500'}`}>
        {clock(shown)}
      </span>
      {/* Kept in the layout but not shown. display:none stops playback on some phones. */}
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        playsInline
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
        onLoadedMetadata={remember}
        onDurationChange={remember}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          if (!audio) return;
          setAt(audio.currentTime || 0);
          remember();
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          if (current === audioRef.current) current = null;
        }}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
          const audio = audioRef.current;
          if (audio) audio.currentTime = 0;
        }}
      />
    </div>
  );
}
