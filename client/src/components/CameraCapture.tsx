import { useEffect, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff, X } from "lucide-react";
import { useLocale } from "../i18n";
import { CAMERA_DARK_BRIGHTNESS, measureVideoBrightness } from "../lib/photo";

interface CameraCaptureProps {
  onCapture: (blob: Blob) => void;
  onClose: () => void;
  onPickFile: () => void;
}

type TrackWithTorch = MediaStreamTrack & {
  getCapabilities?: () => { torch?: boolean };
  applyConstraints?: (constraints: unknown) => Promise<void>;
};

/**
 * Live camera capture with low-light help: a brightness meter warns
 * before the shot when the scene is too dark, a torch toggle appears
 * when the device supports it, and tapping the preview tries to focus
 * at that point. Everything degrades gracefully when a capability is
 * missing; the file picker stays available as a fallback.
 */
export default function CameraCapture({
  onCapture,
  onClose,
  onPickFile,
}: CameraCaptureProps) {
  const { t } = useLocale();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState(false);
  const [tooDark, setTooDark] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [focusHint, setFocusHint] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let sampler: ReturnType<typeof setInterval> | undefined;
    async function start(): Promise<void> {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] as
          | TrackWithTorch
          | undefined;
        const capabilities = track?.getCapabilities?.() as
          | { torch?: boolean }
          | undefined;
        setTorchSupported(Boolean(capabilities?.torch));
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        sampler = setInterval(() => {
          if (videoRef.current) {
            const brightness = measureVideoBrightness(videoRef.current);
            setTooDark(brightness >= 0 && brightness < CAMERA_DARK_BRIGHTNESS);
          }
        }, 600);
      } catch {
        if (!cancelled) {
          setError(true);
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      if (sampler) {
        clearInterval(sampler);
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  async function toggleTorch(): Promise<void> {
    const track = streamRef.current?.getVideoTracks()[0] as
      | TrackWithTorch
      | undefined;
    if (!track?.applyConstraints) {
      return;
    }
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // Torch control unsupported on this device: leave the toggle off.
    }
  }

  async function focusAt(event: React.MouseEvent<HTMLVideoElement>): Promise<void> {
    const track = streamRef.current?.getVideoTracks()[0] as
      | TrackWithTorch
      | undefined;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (!track?.applyConstraints) {
      return;
    }
    try {
      await track.applyConstraints({
        advanced: [
          { focusMode: "single-shot", pointsOfInterest: { x, y } },
        ],
      });
      setFocusHint(true);
      setTimeout(() => setFocusHint(false), 1200);
    } catch {
      // Focus control unsupported: ignore, the shot still works.
    }
  }

  function capture(): void {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      return;
    }
    const maxSide = 1920;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCapture(blob);
        }
      },
      "image/jpeg",
      0.92,
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center justify-between px-4 py-3 text-white">
        <h2 className="font-semibold">{t("cameraTitle")}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("cameraClose")}
          className="rounded-full p-1 hover:bg-white/20"
        >
          <X size={22} />
        </button>
      </div>

      {error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-white">{t("cameraUnavailable")}</p>
          <button
            type="button"
            onClick={onPickFile}
            className="rounded-lg bg-white px-4 py-2.5 font-medium text-slate-900"
          >
            {t("cameraUsePhotoInstead")}
          </button>
        </div>
      ) : (
        <>
          <div className="relative flex-1 overflow-hidden">
            <video
              ref={videoRef}
              playsInline
              muted
              onClick={(event) => void focusAt(event)}
              className="h-full w-full object-cover"
            />
            <p className="pointer-events-none absolute inset-x-4 top-3 rounded-lg bg-black/55 px-3 py-2 text-center text-sm text-white">
              {t("cameraGuidance")}
            </p>
            {focusHint && (
              <p className="pointer-events-none absolute inset-x-4 bottom-3 rounded-lg bg-black/55 px-3 py-2 text-center text-sm text-white">
                {t("cameraTapToFocus")}
              </p>
            )}
          </div>

          {tooDark && (
            <p className="bg-amber-500 px-4 py-2 text-center text-sm font-medium text-slate-900">
              {t("cameraTooDark")}
            </p>
          )}

          <div className="flex items-center justify-center gap-6 px-4 py-4">
            {torchSupported && (
              <button
                type="button"
                onClick={() => void toggleTorch()}
                aria-label={torchOn ? t("cameraTorchOff") : t("cameraTorchOn")}
                className="rounded-full bg-white/20 p-3 text-white"
              >
                {torchOn ? <Flashlight size={22} /> : <FlashlightOff size={22} />}
              </button>
            )}
            <button
              type="button"
              onClick={capture}
              aria-label={t("cameraCapture")}
              className="rounded-full bg-white p-4 text-slate-900"
            >
              <Camera size={28} />
            </button>
            <button
              type="button"
              onClick={onPickFile}
              className="rounded-lg bg-white/20 px-3 py-2 text-sm font-medium text-white"
            >
              {t("choosePhoto")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
