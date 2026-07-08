import { useState, useRef, useEffect, useCallback } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Loader2, Play, Pause, VolumeX } from "lucide-react";

// Duration enforcement is UI-only — there is no server-side counterpart.
// Listing creation uploads directly to Supabase Storage from the browser with no
// edge function in the path, so there is nowhere server-side to re-validate duration.
// See supabase/migrations/20260619000000_document_storage_buckets.sql for the full
// rationale and a concrete path to harden this if it becomes a requirement.
const MAX_SECONDS = 20;
const CORE_VERSION = "0.12.6";
const CORE_BASE = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/umd`;

interface Props {
  file: File;
  onConfirm: (processed: File) => void;
  onCancel: () => void;
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

export default function VideoTrimmer({ file, onConfirm, onCancel }: Props) {
  const [duration, setDuration] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [phase, setPhase] = useState<"idle" | "loading-ffmpeg" | "processing">("idle");
  const [progress, setProgress] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const ffmpegRef = useRef<FFmpeg | null>(null);
  const dragging = useRef<"start" | "end" | null>(null);
  const [objectUrl, setObjectUrl] = useState<string>("");

  // Create object URL for preview — must be state, not a ref: the <video> element
  // needs to re-render once the URL is available, and ref writes don't do that.
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleLoadedMetadata = () => {
    const dur = videoRef.current?.duration ?? 0;
    setDuration(dur);
    setStartTime(0);
    setEndTime(Math.min(MAX_SECONDS, dur));
  };

  // Keep playback inside selected range
  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v || !isPlaying) return;
    if (v.currentTime >= endTime) {
      v.currentTime = startTime;
    }
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) {
      v.pause();
      setIsPlaying(false);
    } else {
      v.currentTime = startTime;
      v.play();
      setIsPlaying(true);
    }
  };

  // Pointer-based timeline dragging
  const timeToPercent = (t: number) => (duration > 0 ? (t / duration) * 100 : 0);

  const percentFromEvent = useCallback((e: PointerEvent) => {
    const rect = timelineRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  }, []);

  const onPointerMove = useCallback((e: PointerEvent) => {
    if (!dragging.current || duration === 0) return;
    const t = percentFromEvent(e) * duration;
    const v = videoRef.current;

    if (dragging.current === "start") {
      const next = Math.max(0, Math.min(t, endTime - 0.5));
      setStartTime(next);
      if (endTime - next > MAX_SECONDS) setEndTime(next + MAX_SECONDS);
      if (v) v.currentTime = next;
    } else {
      const next = Math.min(duration, Math.max(t, startTime + 0.5));
      setEndTime(next);
      if (next - startTime > MAX_SECONDS) setStartTime(next - MAX_SECONDS);
      if (v) v.currentTime = next;
    }
  }, [duration, startTime, endTime, percentFromEvent]);

  const onPointerUp = useCallback(() => { dragging.current = null; }, []);

  useEffect(() => {
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [onPointerMove, onPointerUp]);

  const handleProcess = async () => {
    try {
      setPhase("loading-ffmpeg");
      setProgress(0);

      if (!ffmpegRef.current) {
        const ff = new FFmpeg();
        await ff.load({
          coreURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript"),
          wasmURL: await toBlobURL(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm"),
        });
        ff.on("progress", ({ progress: p }) => setProgress(Math.round(p * 100)));
        ffmpegRef.current = ff;
      }

      setPhase("processing");
      const ff = ffmpegRef.current;
      const clipDuration = endTime - startTime;

      await ff.writeFile("input.mp4", await fetchFile(file));
      await ff.exec([
        "-i", "input.mp4",
        "-ss", startTime.toFixed(3),
        "-t",  clipDuration.toFixed(3),
        "-an",                              // strip audio
        "-vf", "scale=min(1920\\,iw):-2",  // cap at 1080p width, maintain ratio, never upscale
        "-c:v", "libx264",
        "-preset", "ultrafast",
        "-crf", "23",
        "output.mp4",
      ]);

      const data = await ff.readFile("output.mp4") as Uint8Array;
      const blob = new Blob([data], { type: "video/mp4" });
      const outName = file.name.replace(/\.[^.]+$/, "") + "_clip.mp4";
      onConfirm(new File([blob], outName, { type: "video/mp4" }));
    } catch (err) {
      console.error("Video processing error:", err);
      // Fallback: pass original through unchanged
      onConfirm(file);
    }
  };

  const needsTrim = duration > MAX_SECONDS;
  const selectionDuration = endTime - startTime;
  const leftPct = timeToPercent(startTime);
  const widthPct = timeToPercent(endTime) - leftPct;
  const isWorking = phase !== "idle";

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !isWorking) onCancel(); }}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {needsTrim ? "Trim Your Video" : "Confirm Video"}
          </DialogTitle>
          <DialogDescription>
            {needsTrim
              ? "Drag the handles to select a clip up to 20 seconds. Audio is always removed."
              : "Audio will be removed before upload. You can also trim the clip if you'd like."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Video preview */}
          <div className="relative bg-black rounded-lg overflow-hidden aspect-video">
            <video
              ref={videoRef}
              src={objectUrl}
              className="w-full h-full object-contain"
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={handleTimeUpdate}
              onEnded={() => setIsPlaying(false)}
            />
            <button
              type="button"
              onClick={togglePlay}
              disabled={isWorking}
              className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors disabled:pointer-events-none"
            >
              {isPlaying
                ? <Pause size={48} className="text-white drop-shadow" />
                : <Play  size={48} className="text-white drop-shadow" />}
            </button>
          </div>

          {/* Timeline — only shown once duration is known */}
          {duration > 0 && (
            <div className="space-y-2">
              <div
                ref={timelineRef}
                className="relative h-10 bg-gray-200 rounded-lg select-none"
              >
                {/* Selected region highlight */}
                <div
                  className="absolute top-0 h-full bg-[#4A90A4]/30 border-y-2 border-[#4A90A4] pointer-events-none rounded"
                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                />

                {/* Start handle */}
                <div
                  className="absolute top-0 h-full flex items-center justify-center w-5 -translate-x-1/2 cursor-ew-resize z-10"
                  style={{ left: `${leftPct}%` }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    dragging.current = "start";
                    if (videoRef.current) { videoRef.current.pause(); setIsPlaying(false); }
                  }}
                >
                  <div className="w-3 h-8 bg-[#4A90A4] rounded shadow-md flex flex-col items-center justify-center gap-[3px]">
                    {[0,1,2].map(i => <div key={i} className="w-1 h-1 bg-white rounded-full" />)}
                  </div>
                </div>

                {/* End handle */}
                <div
                  className="absolute top-0 h-full flex items-center justify-center w-5 -translate-x-1/2 cursor-ew-resize z-10"
                  style={{ left: `${leftPct + widthPct}%` }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    dragging.current = "end";
                    if (videoRef.current) { videoRef.current.pause(); setIsPlaying(false); }
                  }}
                >
                  <div className="w-3 h-8 bg-[#4A90A4] rounded shadow-md flex flex-col items-center justify-center gap-[3px]">
                    {[0,1,2].map(i => <div key={i} className="w-1 h-1 bg-white rounded-full" />)}
                  </div>
                </div>
              </div>

              {/* Time readout */}
              <div className="flex justify-between text-xs text-gray-500">
                <span>0:00</span>
                <span className="font-medium text-[#4A90A4]">
                  {fmt(startTime)} → {fmt(endTime)} &nbsp;({fmt(selectionDuration)})
                </span>
                <span>{fmt(duration)}</span>
              </div>
            </div>
          )}

          {/* Audio strip note */}
          <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
            <VolumeX size={14} className="flex-shrink-0 text-gray-400" />
            Audio is automatically removed — product videos are stored without sound.
          </div>

          {/* Progress bar */}
          {isWorking && (
            <div className="space-y-1">
              <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#4A90A4] transition-all duration-300"
                  style={{ width: phase === "loading-ffmpeg" ? "15%" : `${Math.max(15, progress)}%` }}
                />
              </div>
              <p className="text-xs text-center text-gray-500">
                {phase === "loading-ffmpeg" ? "Loading video processor…" : `Processing… ${progress}%`}
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 justify-end pt-1">
            <Button variant="outline" onClick={onCancel} disabled={isWorking}>
              Cancel
            </Button>
            <Button
              className="bg-[#4A90A4] hover:bg-[#4A90A4]/90 text-white"
              onClick={handleProcess}
              disabled={isWorking || duration === 0}
            >
              {isWorking
                ? <><Loader2 size={14} className="animate-spin mr-1.5" />Processing…</>
                : "Use This Clip"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
