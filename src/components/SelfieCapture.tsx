"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onCapture: (dataUrl: string) => void;
  captured: string | null;
  onRetake: () => void;
};

const MAX_WIDTH = 640;
const JPEG_QUALITY = 0.72;

type FaceDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox?: DOMRectReadOnly }>>;
};

declare global {
  interface Window {
    FaceDetector?: new (options?: { maxDetectedFaces?: number; fastMode?: boolean }) => FaceDetectorLike;
  }
}

function compressDataUrl(source: CanvasImageSource, width: number, height: number): string | null {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, MAX_WIDTH / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
}

function getFaceDetector(): FaceDetectorLike | null {
  if (typeof window === "undefined" || typeof window.FaceDetector !== "function") return null;
  try {
    return new window.FaceDetector({ maxDetectedFaces: 1, fastMode: true });
  } catch {
    return null;
  }
}

async function frameHasFace(video: HTMLVideoElement, detector: FaceDetectorLike | null): Promise<boolean | null> {
  if (!detector) return null;
  try {
    const faces = await detector.detect(video);
    return faces.length > 0;
  } catch {
    return null;
  }
}

export function SelfieCapture({ onCapture, captured, onRetake }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const detectorRef = useRef<FaceDetectorLike | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [faceHint, setFaceHint] = useState<"checking" | "ok" | "missing" | "unsupported">("checking");
  const [captureError, setCaptureError] = useState("");
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    if (captured) return;

    if (!window.isSecureContext) {
      setCameraError("Presensi selfie hanya bisa via kamera live. Akses aplikasi lewat HTTPS (https://appsbci.com).");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Perangkat tidak mendukung kamera. Gunakan browser terbaru di HP/laptop.");
      return;
    }

    detectorRef.current = getFaceDetector();
    setFaceHint(detectorRef.current ? "checking" : "unsupported");

    let active = true;
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: "user" },
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      })
      .then((mediaStream) => {
        if (!active) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        setStream(mediaStream);
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      })
      .catch(() => {
        setCameraError("Tidak dapat mengakses kamera. Izinkan akses kamera di browser.");
      });

    return () => {
      active = false;
    };
  }, [captured]);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  // Live face hint (Chrome/Android). Safari/iOS: tetap kamera depan live saja.
  useEffect(() => {
    if (captured || cameraError || !stream) return;
    const detector = detectorRef.current;
    if (!detector) return;

    let cancelled = false;
    const tick = async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;
      const hasFace = await frameHasFace(video, detector);
      if (cancelled || hasFace == null) return;
      setFaceHint(hasFace ? "ok" : "missing");
    };

    const id = window.setInterval(() => {
      void tick();
    }, 700);
    void tick();
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [captured, cameraError, stream]);

  async function handleCapture() {
    const video = videoRef.current;
    if (!video || capturing) return;
    setCaptureError("");
    setCapturing(true);

    try {
      const hasFace = await frameHasFace(video, detectorRef.current);
      if (hasFace === false) {
        setCaptureError("Wajah tidak terdeteksi. Arahkan kamera ke muka Anda, lalu ambil lagi.");
        setFaceHint("missing");
        return;
      }

      const dataUrl = compressDataUrl(video, video.videoWidth || 640, video.videoHeight || 480);
      if (!dataUrl) return;

      stream?.getTracks().forEach((t) => t.stop());
      setStream(null);
      onCapture(dataUrl);
    } finally {
      setCapturing(false);
    }
  }

  if (captured) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-700">Foto selfie wajah</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={captured}
          alt="Selfie wajah"
          className="w-full rounded-2xl border border-slate-200 aspect-[4/3] object-cover"
        />
        <button
          type="button"
          onClick={onRetake}
          className="w-full py-1.5 text-sm font-medium text-slate-500 hover:text-slate-700"
        >
          Ambil ulang foto
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium text-slate-700">
          Foto selfie wajah <span className="text-red-500">*</span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Hanya kamera depan live. Upload galeri / foto selain wajah tidak diizinkan.
        </p>
      </div>

      {cameraError ? (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{cameraError}</p>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-black aspect-[4/3]">
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover mirror" />
          {stream && faceHint !== "unsupported" && (
            <div
              className={`absolute left-3 right-3 bottom-3 rounded-xl px-3 py-2 text-center text-xs font-semibold ${
                faceHint === "ok"
                  ? "bg-emerald-500/90 text-white"
                  : faceHint === "missing"
                    ? "bg-amber-500/90 text-white"
                    : "bg-slate-800/80 text-slate-100"
              }`}
            >
              {faceHint === "ok"
                ? "Wajah terdeteksi — siap diambil"
                : faceHint === "missing"
                  ? "Wajah belum terlihat — dekatkan muka ke kamera"
                  : "Mengecek wajah…"}
            </div>
          )}
        </div>
      )}

      {captureError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{captureError}</p>
      )}

      <button
        type="button"
        onClick={() => void handleCapture()}
        disabled={!!cameraError || !stream || capturing || faceHint === "missing"}
        className="btn-primary w-full !py-4 text-base active:scale-[0.98]"
      >
        {capturing ? "Memeriksa…" : "Ambil Foto Wajah"}
      </button>
    </div>
  );
}
