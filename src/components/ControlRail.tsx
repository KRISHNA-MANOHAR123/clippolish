import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  Frame,
  Languages,
  Mic,
  MicOff,
  Music,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type {
  AspectRatioPreset,
  CaptionPosition,
  CaptionStyle,
  EasingStyle,
  FrameChromeStyle,
  OverlayKind,
  StudioToolTab,
  WebcamCorner,
  WebcamShape,
} from '../types/studio';
import { BACKDROP_PRESETS } from '../utils/backdrops';
import {
  applyTranslatedLines,
  parseSubtitleText,
  serializeCuesToSrt,
} from '../utils/captions';
import { formatTimecode } from '../utils/format';
import { FX_PRESETS } from '../utils/fxPresets';
import { sanitizeDownloadFilename, validateVideoFile } from '../utils/security';

const TABS: Array<{ id: StudioToolTab; label: string; icon: typeof Frame }> = [
  { id: 'frame', label: 'Frame', icon: Frame },
  { id: 'fx', label: 'FX', icon: Sparkles },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'captions', label: 'Caps', icon: Subtitles },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'webcam', label: 'Cam', icon: Camera },
];

const ASPECT_OPTIONS: Array<{ id: AspectRatioPreset; label: string; hint: string }> = [
  { id: '16:9', label: '16:9', hint: 'YouTube' },
  { id: '9:16', label: '9:16', hint: 'Reels' },
  { id: '1:1', label: '1:1', hint: 'Square' },
  { id: 'auto', label: 'Auto', hint: 'Source' },
];

const CHROME_OPTIONS: Array<{ id: FrameChromeStyle; label: string }> = [
  { id: 'macos', label: 'macOS' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'none', label: 'None' },
];

const EASING_OPTIONS: Array<{ id: EasingStyle; label: string }> = [
  { id: 'smooth', label: 'Smooth' },
  { id: 'snappy', label: 'Snappy' },
  { id: 'gentle', label: 'Gentle' },
];

const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 2];

const STICKER_PRESETS: Array<{ kind: OverlayKind; label: string; text: string; color: string }> = [
  { kind: 'badge', label: 'NEW', text: 'NEW', color: '#3B82F6' },
  { kind: 'badge', label: 'LIVE', text: 'LIVE', color: '#EF4444' },
  { kind: 'badge', label: 'PRO TIP', text: 'PRO TIP', color: '#22C55E' },
  { kind: 'badge', label: 'STEP 1', text: 'STEP 1', color: '#F59E0B' },
  { kind: 'title', label: 'Title', text: 'Keynote Title', color: '#3B82F6' },
  { kind: 'callout', label: 'Callout', text: 'Watch this step', color: '#3B82F6' },
];

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function ControlRail() {
  const activeTab = useStudioStore((s) => s.activeTab);
  const setActiveTab = useStudioStore((s) => s.setActiveTab);

  // Frame & Motion
  const aspectRatio = useStudioStore((s) => s.aspectRatio);
  const padding = useStudioStore((s) => s.padding);
  const cornerRadius = useStudioStore((s) => s.cornerRadius);
  const shadowEnabled = useStudioStore((s) => s.shadowEnabled);
  const chromeStyle = useStudioStore((s) => s.chromeStyle);
  const backdropId = useStudioStore((s) => s.backdropId);
  const customBackdropColor = useStudioStore((s) => s.customBackdropColor);
  const zoomStrength = useStudioStore((s) => s.zoomStrength);
  const easingStyle = useStudioStore((s) => s.easingStyle);
  const idleSpeedUpEnabled = useStudioStore((s) => s.idleSpeedUpEnabled);
  const idleSpeedMultiplier = useStudioStore((s) => s.idleSpeedMultiplier);

  const setAspectRatio = useStudioStore((s) => s.setAspectRatio);
  const setPadding = useStudioStore((s) => s.setPadding);
  const setCornerRadius = useStudioStore((s) => s.setCornerRadius);
  const setShadowEnabled = useStudioStore((s) => s.setShadowEnabled);
  const setChromeStyle = useStudioStore((s) => s.setChromeStyle);
  const setBackdropId = useStudioStore((s) => s.setBackdropId);
  const setCustomBackdropColor = useStudioStore((s) => s.setCustomBackdropColor);
  const setZoomStrength = useStudioStore((s) => s.setZoomStrength);
  const setEasingStyle = useStudioStore((s) => s.setEasingStyle);
  const setIdleSpeedUpEnabled = useStudioStore((s) => s.setIdleSpeedUpEnabled);
  const setIdleSpeedMultiplier = useStudioStore((s) => s.setIdleSpeedMultiplier);

  // FX
  const fx = useStudioStore((s) => s.fx);
  const updateFx = useStudioStore((s) => s.updateFx);
  const resetFx = useStudioStore((s) => s.resetFx);

  // Captions
  const clip = useStudioStore((s) => s.clip);
  const captions = useStudioStore((s) => s.captions);
  const currentTime = useStudioStore((s) => s.currentTime);
  const updateCaptionSettings = useStudioStore((s) => s.updateCaptionSettings);
  const addCaptionCue = useStudioStore((s) => s.addCaptionCue);
  const updateCaptionCue = useStudioStore((s) => s.updateCaptionCue);
  const removeCaptionCue = useStudioStore((s) => s.removeCaptionCue);
  const replaceCaptionCues = useStudioStore((s) => s.replaceCaptionCues);
  const setCurrentTime = useStudioStore((s) => s.setCurrentTime);

  // Text overlays
  const overlays = useStudioStore((s) => s.overlays);
  const addOverlay = useStudioStore((s) => s.addOverlay);
  const updateOverlay = useStudioStore((s) => s.updateOverlay);
  const removeOverlay = useStudioStore((s) => s.removeOverlay);

  // Webcam
  const webcam = useStudioStore((s) => s.webcam);
  const setWebcamClip = useStudioStore((s) => s.setWebcamClip);
  const updateWebcam = useStudioStore((s) => s.updateWebcam);
  const clearWebcam = useStudioStore((s) => s.clearWebcam);

  // Audio & BGM
  const muted = useStudioStore((s) => s.muted);
  const volume = useStudioStore((s) => s.volume);
  const bgmUrl = useStudioStore((s) => s.bgmUrl);
  const bgmName = useStudioStore((s) => s.bgmName);
  const bgmVolume = useStudioStore((s) => s.bgmVolume);
  const setMuted = useStudioStore((s) => s.setMuted);
  const setVolume = useStudioStore((s) => s.setVolume);
  const setBgmTrack = useStudioStore((s) => s.setBgmTrack);
  const setBgmVolume = useStudioStore((s) => s.setBgmVolume);
  const clearBgmTrack = useStudioStore((s) => s.clearBgmTrack);

  // Local Text-to-Speech (TTS) state
  const [ttsText, setTtsText] = useState('');
  const [ttsVoices, setTtsVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [ttsVoiceUri, setTtsVoiceUri] = useState('');
  const [ttsRate, setTtsRate] = useState(1.0);
  const [ttsPitch, setTtsPitch] = useState(1.0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const bgmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setTtsVoices(list);
      if (list.length > 0 && !ttsVoiceUri) {
        setTtsVoiceUri(list[0].voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [ttsVoiceUri]);

  const handleTtsSpeak = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      flash('Text-to-Speech unavailable in this browser.');
      return;
    }
    const text = ttsText.trim();
    if (!text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const chosen = ttsVoices.find((v) => v.voiceURI === ttsVoiceUri);
    if (chosen) utterance.voice = chosen;
    utterance.rate = ttsRate;
    utterance.pitch = ttsPitch;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleTtsStop = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleBgmFile = (file: File) => {
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|ogg|webm)$/i.test(file.name)) {
      flash('Please select a valid audio file.');
      return;
    }
    const url = URL.createObjectURL(file);
    setBgmTrack(url, file.name);
    flash('Background audio loaded.');
  };

  const [translateBox, setTranslateBox] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isDictating, setIsDictating] = useState(false);
  const [isRecordingCam, setIsRecordingCam] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const camRecorderRef = useRef<MediaRecorder | null>(null);
  const camStreamRef = useRef<MediaStream | null>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const camInputRef = useRef<HTMLInputElement>(null);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 2600);
  };

  const handleImportSrt = async (file: File) => {
    const text = await file.text();
    const parsed = parseSubtitleText(text);
    if (parsed.length === 0) {
      flash('No valid SRT/VTT cues found.');
      return;
    }
    replaceCaptionCues(parsed);
    flash(`Imported ${parsed.length} captions.`);
  };

  const handleExportSrt = () => {
    if (captions.cues.length === 0) return;
    const srt = serializeCuesToSrt(captions.cues, captions.showTranslation);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeDownloadFilename(
      clip?.fileName ?? 'captions',
      'srt',
      captions.showTranslation ? 'translated' : 'captions',
    );
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyForTranslation = async () => {
    const srt = serializeCuesToSrt(captions.cues, false);
    if (!srt) return;
    try {
      await navigator.clipboard.writeText(srt);
      flash('Copied SRT — paste translation below.');
    } catch {
      flash('Clipboard blocked; export SRT instead.');
    }
  };

  const handleApplyTranslation = () => {
    if (!translateBox.trim()) return;
    const updated = applyTranslatedLines(captions.cues, translateBox);
    replaceCaptionCues(updated);
    updateCaptionSettings({ showTranslation: true });
    setTranslateBox('');
    flash('Applied translated captions.');
  };

  const toggleLiveDictation = () => {
    if (isDictating) {
      recognitionRef.current?.stop();
      setIsDictating(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SpeechRec) {
      flash('Live dictation not supported in this browser.');
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = navigator.language || 'en-US';
    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        if (ev.results[i].isFinal) {
          const transcript = ev.results[i][0].transcript.trim();
          if (transcript) {
            addCaptionCue(transcript, useStudioStore.getState().currentTime);
          }
        }
      }
    };
    rec.onerror = () => setIsDictating(false);
    rec.onend = () => setIsDictating(false);

    recognitionRef.current = rec;
    rec.start();
    setIsDictating(true);
  };

  const handleWebcamRecordToggle = async () => {
    if (isRecordingCam) {
      camRecorderRef.current?.stop();
      setIsRecordingCam(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      flash('Webcam API unavailable in this browser.');
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      camStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      camRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        camStreamRef.current?.getTracks().forEach((t) => t.stop());
        camStreamRef.current = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          setWebcamClip(url, 'webcam-bubble.webm');
          flash('Webcam bubble attached.');
        }
      };
      recorder.start();
      setIsRecordingCam(true);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      flash('Webcam permission denied or unavailable.');
    }
  };

  const handleWebcamFile = async (file: File) => {
    const check = await validateVideoFile(file);
    if (!check.valid) {
      flash(check.error ?? 'Invalid video file.');
      return;
    }
    const url = URL.createObjectURL(file);
    setWebcamClip(url, file.name);
    flash('Webcam video loaded.');
  };

  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden border-t border-white/[0.07] bg-[#15171C] lg:w-[300px] lg:border-t-0 lg:border-l">
      {/* Compact Pro Tool Tab Bar */}
      <div className="grid shrink-0 grid-cols-6 border-b border-white/[0.07] bg-[#111318] p-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] font-medium transition ${
                active
                  ? 'bg-[#1E222B] text-[#60A5FA]'
                  : 'text-[#8E929B] hover:text-[#F4F4F6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {statusMsg && (
          <div className="rounded-lg border border-[#3B82F6]/30 bg-[#3B82F6]/10 px-2.5 py-1.5 text-[11px] text-[#93C5FD]">
            {statusMsg}
          </div>
        )}

        {activeTab === 'frame' && (
          <>
            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Aspect Ratio
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {ASPECT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspectRatio(opt.id)}
                    className={`flex cursor-pointer flex-col items-start rounded-lg border px-2.5 py-2 text-left transition ${
                      aspectRatio === opt.id
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F4F4F6]'
                        : 'border-white/[0.07] bg-[#0D0E11] text-[#8E929B] hover:border-white/[0.15] hover:text-[#F4F4F6]'
                    }`}
                  >
                    <span className="font-mono text-xs font-medium">{opt.label}</span>
                    <span className="text-[10px] opacity-80">{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Frame Style
              </p>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E929B]">Padding</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">{padding}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  step={2}
                  value={padding}
                  onChange={(e) => setPadding(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E929B]">Corner radius</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">{cornerRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={36}
                  step={1}
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8E929B]">Soft shadow</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={shadowEnabled}
                  onClick={() => setShadowEnabled(!shadowEnabled)}
                  className={`relative h-5 w-9 cursor-pointer rounded-full transition ${
                    shadowEnabled ? 'bg-[#3B82F6]' : 'bg-white/[0.12]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                      shadowEnabled ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-1">
                {CHROME_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setChromeStyle(opt.id)}
                    className={`cursor-pointer rounded-md py-1 text-[11px] font-medium transition ${
                      chromeStyle === opt.id
                        ? 'bg-[#1C1F26] text-[#F4F4F6]'
                        : 'text-[#8E929B] hover:text-[#F4F4F6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Backdrop
              </p>
              <div className="grid grid-cols-4 gap-2">
                {BACKDROP_PRESETS.filter((p) => p.id !== 'custom').map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.label}
                    onClick={() => setBackdropId(preset.id)}
                    className={`h-8 cursor-pointer rounded-md border transition ${
                      backdropId === preset.id
                        ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/35'
                        : 'border-white/[0.1] hover:border-white/[0.28]'
                    }`}
                    style={{ background: preset.css }}
                  />
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8E929B]">Custom color</span>
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-white/[0.1] bg-[#0D0E11] px-2 py-1">
                  <input
                    type="color"
                    value={customBackdropColor}
                    onChange={(e) => {
                      setCustomBackdropColor(e.target.value);
                      setBackdropId('custom');
                    }}
                    className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <span className="font-mono text-[11px] text-[#F4F4F6] uppercase">
                    {customBackdropColor}
                  </span>
                </label>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Zoom &amp; Pacing
              </p>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8E929B]">Default zoom</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {zoomStrength.toFixed(1)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={3.0}
                  step={0.1}
                  value={zoomStrength}
                  onChange={(e) => setZoomStrength(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-1">
                {EASING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEasingStyle(opt.id)}
                    className={`cursor-pointer rounded-md py-1 text-[11px] font-medium transition ${
                      easingStyle === opt.id
                        ? 'bg-[#1C1F26] text-[#F4F4F6]'
                        : 'text-[#8E929B] hover:text-[#F4F4F6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8E929B]">Idle speed-up</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={idleSpeedUpEnabled}
                  onClick={() => setIdleSpeedUpEnabled(!idleSpeedUpEnabled)}
                  className={`relative h-5 w-9 cursor-pointer rounded-full transition ${
                    idleSpeedUpEnabled ? 'bg-[#3B82F6]' : 'bg-white/[0.12]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                      idleSpeedUpEnabled ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
              {idleSpeedUpEnabled && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8E929B]">Pause speed</span>
                    <span className="font-mono text-[#F4F4F6] tabular-nums">
                      {idleSpeedMultiplier}×
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={1}
                    value={idleSpeedMultiplier}
                    onChange={(e) => setIdleSpeedMultiplier(Number(e.target.value))}
                    className="studio-slider"
                  />
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'fx' && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Color Presets
              </p>
              <button
                type="button"
                onClick={resetFx}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#8E929B] hover:text-[#F4F4F6]"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                Reset
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {FX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateFx({ preset: preset.id, ...preset.filter })}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                    fx.preset === preset.id
                      ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F4F4F6]'
                      : 'border-white/[0.07] bg-[#0D0E11] text-[#8E929B] hover:border-white/[0.16] hover:text-[#F4F4F6]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-3 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Adjustments
              </p>
              {(
                [
                  ['Brightness', 'brightness', 50, 150, '%'],
                  ['Contrast', 'contrast', 50, 150, '%'],
                  ['Saturation', 'saturation', 0, 200, '%'],
                  ['Blur', 'blur', 0, 8, 'px'],
                  ['Vignette', 'vignette', 0, 100, '%'],
                ] as const
              ).map(([label, key, min, max, unit]) => (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#8E929B]">{label}</span>
                    <span className="font-mono text-[#F4F4F6] tabular-nums">
                      {fx[key]}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={key === 'blur' ? 0.5 : 1}
                    value={fx[key]}
                    onChange={(e) => updateFx({ [key]: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Clip Speed
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {SPEED_PRESETS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => updateFx({ playbackRate: rate })}
                    className={`cursor-pointer rounded-md border py-1.5 font-mono text-[11px] transition ${
                      fx.playbackRate === rate
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F4F4F6]'
                        : 'border-white/[0.07] bg-[#0D0E11] text-[#8E929B] hover:text-[#F4F4F6]'
                    }`}
                  >
                    {rate}×
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Fade Transitions
              </p>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8E929B]">Fade In</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {fx.fadeIn.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={fx.fadeIn}
                  onChange={(e) => updateFx({ fadeIn: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8E929B]">Fade Out</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {fx.fadeOut.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={fx.fadeOut}
                  onChange={(e) => updateFx({ fadeOut: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            </div>
          </>
        )}

        {activeTab === 'captions' && (
          <>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Subtitles
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={captions.enabled}
                onClick={() => updateCaptionSettings({ enabled: !captions.enabled })}
                className={`relative h-5 w-9 cursor-pointer rounded-full transition ${
                  captions.enabled ? 'bg-[#3B82F6]' : 'bg-white/[0.12]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                    captions.enabled ? 'left-[18px]' : 'left-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => addCaptionCue('Your caption here', currentTime)}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#3B82F6] text-xs font-medium text-white hover:bg-[#2563EB]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                Add Cue
              </button>
              <button
                type="button"
                onClick={toggleLiveDictation}
                className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-lg border text-xs font-medium transition ${
                  isDictating
                    ? 'border-red-500/60 bg-red-500/15 text-red-300'
                    : 'border-white/[0.1] bg-[#0D0E11] text-[#F4F4F6] hover:border-white/[0.2]'
                }`}
              >
                {isDictating ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Stop Mic
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Dictate
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => srtInputRef.current?.click()}
                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#0D0E11] text-[11px] text-[#8E929B] hover:text-[#F4F4F6]"
              >
                <Upload className="h-3 w-3" strokeWidth={1.5} />
                Import SRT
              </button>
              <button
                type="button"
                disabled={captions.cues.length === 0}
                onClick={handleExportSrt}
                className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded-md border border-white/[0.08] bg-[#0D0E11] text-[11px] text-[#8E929B] hover:text-[#F4F4F6] disabled:opacity-40"
              >
                <Download className="h-3 w-3" strokeWidth={1.5} />
                Export SRT
              </button>
              <input
                ref={srtInputRef}
                type="file"
                accept=".srt,.vtt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportSrt(f);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Style & Position */}
            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-1">
                {(['pill', 'classic', 'bold', 'keynote'] as CaptionStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => updateCaptionSettings({ style })}
                    className={`cursor-pointer rounded py-1 text-[10px] font-medium capitalize ${
                      captions.style === style
                        ? 'bg-[#1C1F26] text-[#F4F4F6]'
                        : 'text-[#8E929B] hover:text-[#F4F4F6]'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-1">
                {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => updateCaptionSettings({ position: pos })}
                    className={`cursor-pointer rounded py-1 text-[10px] font-medium capitalize ${
                      captions.position === pos
                        ? 'bg-[#1C1F26] text-[#F4F4F6]'
                        : 'text-[#8E929B] hover:text-[#F4F4F6]'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8E929B]">Font size</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {captions.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={56}
                  value={captions.fontSize}
                  onChange={(e) => updateCaptionSettings({ fontSize: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>
            </div>

            {/* Translation track (100% offline/local — zero external API calls) */}
            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                  <Languages className="h-3 w-3" strokeWidth={1.5} />
                  Translate Track
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateCaptionSettings({ showTranslation: !captions.showTranslation })
                  }
                  className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    captions.showTranslation
                      ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                      : 'bg-white/[0.06] text-[#8E929B]'
                  }`}
                >
                  {captions.showTranslation ? 'Showing Translation' : 'Original'}
                </button>
              </div>
              <button
                type="button"
                disabled={captions.cues.length === 0}
                onClick={handleCopyForTranslation}
                className="inline-flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0D0E11] text-[11px] text-[#8E929B] hover:text-[#F4F4F6] disabled:opacity-40"
              >
                <Copy className="h-3 w-3" strokeWidth={1.5} />
                Copy SRT for Translation
              </button>
              <textarea
                rows={2}
                value={translateBox}
                onChange={(e) => setTranslateBox(e.target.value)}
                placeholder="Paste translated lines or SRT here (stays local)…"
                className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#0D0E11] px-2.5 py-1.5 text-[11px] text-[#F4F4F6] placeholder-[#8E929B]/60 outline-none focus:border-[#3B82F6]"
              />
              <button
                type="button"
                disabled={!translateBox.trim() || captions.cues.length === 0}
                onClick={handleApplyTranslation}
                className="h-7 w-full cursor-pointer rounded-md bg-[#1C1F26] text-[11px] font-medium text-[#F4F4F6] hover:bg-[#252A34] disabled:opacity-40"
              >
                Apply Translated Track
              </button>
            </div>

            {/* Editable Cue List */}
            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              {captions.cues.length === 0 ? (
                <p className="text-center text-[11px] text-[#8E929B]">
                  No captions yet. Add a cue, dictate, or import an `.srt`/`.vtt` file.
                </p>
              ) : (
                captions.cues.map((cue) => (
                  <div
                    key={cue.id}
                    className="space-y-1.5 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-2"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <button
                        type="button"
                        onClick={() => setCurrentTime(cue.startTime)}
                        className="cursor-pointer font-mono text-[#60A5FA] tabular-nums"
                      >
                        {formatTimecode(cue.startTime)} – {formatTimecode(cue.endTime)}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeCaptionCue(cue.id)}
                        className="cursor-pointer text-[#8E929B] hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={captions.showTranslation ? (cue.translatedText ?? '') : cue.text}
                      placeholder={captions.showTranslation ? 'Translation…' : 'Caption text…'}
                      onChange={(e) =>
                        updateCaptionCue(
                          cue.id,
                          captions.showTranslation
                            ? { translatedText: e.target.value }
                            : { text: e.target.value },
                        )
                      }
                      className="w-full rounded border border-white/[0.08] bg-[#15171C] px-2 py-1 text-xs text-[#F4F4F6] outline-none focus:border-[#3B82F6]"
                    />
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === 'text' && (
          <>
            <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
              Stickers &amp; Titles
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {STICKER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const id = addOverlay(preset.kind, preset.text);
                    updateOverlay(id, { color: preset.color });
                  }}
                  className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-white/[0.08] bg-[#0D0E11] px-2 text-xs font-medium text-[#F4F4F6] hover:border-[#3B82F6]/60"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-white/[0.07] pt-3">
              {overlays.length === 0 ? (
                <p className="text-center text-[11px] text-[#8E929B]">
                  Add a title, badge, or callout to highlight key moments.
                </p>
              ) : (
                overlays.map((ov) => (
                  <div
                    key={ov.id}
                    className="space-y-2 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-medium tracking-wider text-[#60A5FA] uppercase">
                        {ov.kind} · {formatTimecode(ov.startTime)}–{formatTimecode(ov.endTime)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeOverlay(ov.id)}
                        className="cursor-pointer text-[#8E929B] hover:text-red-400"
                      >
                        <Trash2 className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ov.text}
                      onChange={(e) => updateOverlay(ov.id, { text: e.target.value })}
                      className="w-full rounded border border-white/[0.08] bg-[#15171C] px-2 py-1 text-xs text-[#F4F4F6] outline-none focus:border-[#3B82F6]"
                    />
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-[#8E929B]">
                      <label className="space-y-1">
                        <span>X pos</span>
                        <input
                          type="range"
                          min={0.08}
                          max={0.92}
                          step={0.02}
                          value={ov.x}
                          onChange={(e) => updateOverlay(ov.id, { x: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </label>
                      <label className="space-y-1">
                        <span>Y pos</span>
                        <input
                          type="range"
                          min={0.08}
                          max={0.92}
                          step={0.02}
                          value={ov.y}
                          onChange={(e) => updateOverlay(ov.id, { y: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {activeTab === 'audio' && (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                  Source Audio
                </p>
                <button
                  type="button"
                  onClick={() => setMuted(!muted)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-white/[0.1] bg-[#0D0E11] px-2 py-0.5 text-[10px] text-[#F4F4F6]"
                >
                  {muted ? (
                    <>
                      <VolumeX className="h-3 w-3 text-[#F59E0B]" strokeWidth={1.5} />
                      Muted
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3 w-3 text-[#22C55E]" strokeWidth={1.5} />
                      Active
                    </>
                  )}
                </button>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8E929B]">Clip volume</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {Math.round(volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-3.5">
              <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                Background Music
              </p>
              <button
                type="button"
                onClick={() => bgmInputRef.current?.click()}
                className="inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0D0E11] text-xs font-medium text-[#F4F4F6] hover:border-white/[0.2]"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                {bgmName ? 'Replace Audio Track' : 'Add Audio Track'}
              </button>
              <input
                ref={bgmInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleBgmFile(f);
                  e.target.value = '';
                }}
              />
              {bgmUrl && (
                <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#0D0E11] p-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-[#86EFAC]">{bgmName}</span>
                    <button
                      type="button"
                      onClick={clearBgmTrack}
                      className="cursor-pointer text-[#8E929B] hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#8E929B]">Music volume</span>
                      <span className="font-mono text-[#F4F4F6] tabular-nums">
                        {Math.round(bgmVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={bgmVolume}
                      onChange={(e) => setBgmVolume(Number(e.target.value))}
                      className="studio-slider"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5 border-t border-white/[0.07] pt-3.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
                  Text-to-Speech
                </p>
                {captions.cues.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTtsText(captions.cues.map((c) => c.text).join(' '))}
                    className="cursor-pointer text-[10px] text-[#60A5FA] hover:underline"
                  >
                    Pull captions
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                value={ttsText}
                onChange={(e) => setTtsText(e.target.value)}
                placeholder="Type voiceover script to preview locally…"
                className="w-full resize-none rounded-lg border border-white/[0.08] bg-[#0D0E11] px-2.5 py-2 text-xs text-[#F4F4F6] placeholder-[#8E929B]/60 outline-none focus:border-[#3B82F6]"
              />
              {ttsVoices.length > 0 && (
                <select
                  value={ttsVoiceUri}
                  onChange={(e) => setTtsVoiceUri(e.target.value)}
                  className="h-8 w-full rounded-lg border border-white/[0.08] bg-[#0D0E11] px-2 text-xs text-[#F4F4F6] outline-none focus:border-[#3B82F6]"
                >
                  {ttsVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="space-y-1">
                  <div className="flex justify-between text-[#8E929B]">
                    <span>Rate</span>
                    <span className="font-mono text-[#F4F4F6]">{ttsRate.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.1}
                    value={ttsRate}
                    onChange={(e) => setTtsRate(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between text-[#8E929B]">
                    <span>Pitch</span>
                    <span className="font-mono text-[#F4F4F6]">{ttsPitch.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.1}
                    value={ttsPitch}
                    onChange={(e) => setTtsPitch(Number(e.target.value))}
                    className="studio-slider"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={!ttsText.trim()}
                  onClick={handleTtsSpeak}
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] text-xs font-medium text-white hover:bg-[#2563EB] disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {isSpeaking ? 'Restart' : 'Speak'}
                </button>
                <button
                  type="button"
                  disabled={!isSpeaking}
                  onClick={handleTtsStop}
                  className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0D0E11] text-xs font-medium text-[#F4F4F6] disabled:opacity-40"
                >
                  <Square className="h-3 w-3" strokeWidth={1.75} />
                  Stop
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-[#8E929B]">
                Uses your browser&apos;s local speech synthesizer (zero uploads, zero API keys).
              </p>
            </div>
          </>
        )}

        {activeTab === 'webcam' && (
          <>
            <p className="text-[11px] font-semibold tracking-wider text-[#8E929B] uppercase">
              Webcam Picture-in-Picture
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleWebcamRecordToggle}
                className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition ${
                  isRecordingCam
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-[#3B82F6] text-white hover:bg-[#2563EB]'
                }`}
              >
                <Camera className="h-3.5 w-3.5" strokeWidth={1.75} />
                {isRecordingCam ? 'Stop Cam' : 'Record Cam'}
              </button>
              <button
                type="button"
                onClick={() => camInputRef.current?.click()}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0D0E11] text-xs font-medium text-[#F4F4F6] hover:border-white/[0.2]"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                Upload Cam
              </button>
              <input
                ref={camInputRef}
                type="file"
                accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleWebcamFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            {webcam.objectUrl && (
              <div className="flex items-center justify-between rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-2 text-xs">
                <span className="truncate text-[#86EFAC]">{webcam.fileName}</span>
                <button
                  type="button"
                  onClick={clearWebcam}
                  className="cursor-pointer text-[#8E929B] hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}

            <div className="space-y-3 border-t border-white/[0.07] pt-3.5">
              <div className="space-y-1.5">
                <span className="text-xs text-[#8E929B]">Bubble shape</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/[0.07] bg-[#0D0E11] p-1">
                  {(['circle', 'rounded', 'pill'] as WebcamShape[]).map((shape) => (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => updateWebcam({ shape })}
                      className={`cursor-pointer rounded py-1 text-[11px] font-medium capitalize ${
                        webcam.shape === shape
                          ? 'bg-[#1C1F26] text-[#F4F4F6]'
                          : 'text-[#8E929B] hover:text-[#F4F4F6]'
                      }`}
                    >
                      {shape}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-[#8E929B]">Corner position</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['top-left', 'Top Left'],
                      ['top-right', 'Top Right'],
                      ['bottom-left', 'Bottom Left'],
                      ['bottom-right', 'Bottom Right'],
                    ] as Array<[WebcamCorner, string]>
                  ).map(([corner, label]) => (
                    <button
                      key={corner}
                      type="button"
                      onClick={() => updateWebcam({ corner })}
                      className={`cursor-pointer rounded-md border py-1.5 text-[11px] font-medium ${
                        webcam.corner === corner
                          ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#F4F4F6]'
                          : 'border-white/[0.07] bg-[#0D0E11] text-[#8E929B]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-[#8E929B]">Size</span>
                  <span className="font-mono text-[#F4F4F6] tabular-nums">
                    {Math.round(webcam.size * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.14}
                  max={0.34}
                  step={0.01}
                  value={webcam.size}
                  onChange={(e) => updateWebcam({ size: Number(e.target.value) })}
                  className="studio-slider"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-[#8E929B]">Mirror horizontally</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={webcam.mirror}
                  onClick={() => updateWebcam({ mirror: !webcam.mirror })}
                  className={`relative h-5 w-9 cursor-pointer rounded-full transition ${
                    webcam.mirror ? 'bg-[#3B82F6]' : 'bg-white/[0.12]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                      webcam.mirror ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
