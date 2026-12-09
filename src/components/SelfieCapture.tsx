"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onCapture: (dataUrl: string) => void;
  captured: string | null;
  onRetake: () => void;
};

const MAX_WIDTH = 640;
const JPEG_QUALITY = 0.72;
const MIN_FACE_SCORE = 0.65;
const MEDIAPIPE_VERSION = "1.2.3";
const WASM_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

type Detection = { categories?: Array<{ score?: number }> };
type FaceDetectorInstance = {
  detect: (image: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement) => { detections: Detection[] };
  close?: () => void;
};

function bestFaceScore(detections: Detection[]): number {
  let best = 0;
  for (const d of detections) {
    const score = d.categories?.[0]?.score ?? 0;
    if (score > best) best = score;
  }
  return best;
}

function frameToCanvas(video: HTMLVideoElement): HTMLCanvasElement | null {
  const width = video.videoWidth || 0;
  const height = video.videoHeight || 0;
  if (width < 16 || height < 16) return null;
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, MAX_WIDTH / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function createDetector(delegate: "GPU" | "CPU"): Promise<FaceDetectorInstance> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_CDN);
  const detector = await vision.FaceDetector.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate,
    },
    runningMode: "IMAGE",
    minDetectionConfidence: MIN_FACE_SCORE,
  });
  return detector as FaceDetectorInstance;
}

export function SelfieCapture({ onCapture, captured, onRetake }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const detectorRef = useRef<FaceDetectorInstance | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [modelError, setModelError] = useState("");
  const [modelReady, setModelReady] = useState(false);
  const [faceHint, setFaceHint] = useState<"loading" | "ok" | "missing">("loading");
  const [captureError, setCaptureError] = useState("");
  const [capturing, setCapturing] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (captured) return;
    let cancelled = false;

    async function initDetector() {
      try {
        const detector = await createDetector("GPU");
        if (cancelled) {
          detector.close?.();
          return;
        }
        detectorRef.current = detector;
        setModelReady(true);
        setModelError("");
      } catch {
        try {
          const detector = await createDetector("CPU");
          if (cancelled) {
            detector.close?.();
            return;
          }
          detectorRef.current = detector;
          setModelReady(true);
          setModelError("");
        } catch (err) {
          console.error("Face detector init failed", err);
          if (!cancelled) {
            setModelReady(false);
            setModelError(
              "Gagal memuat deteksi wajah. Periksa koneksi internet lalu refresh. Presensi tidak bisa lanjut tanpa deteksi muka."
            );
          }
        }
      }
    }

    void initDetector();
    return () => {
      cancelled = true;
      detectorRef.current?.close?.();
      detectorRef.current = null;
    };
  }, [captured]);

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
        if (videoRef.current) videoRef.current.srcObject = mediaStream;
      })
      .catch(() => {
        setCameraError("Tidak dapat mengakses kamera. Izinkan akses kamera di browser.");
      });

    return () => {
      active = false;
    };
  }, [captured, attempt]);

  useEffect(() => {
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  useEffect(() => {
    if (captured || cameraError || !stream || !modelReady) return;
    const video = videoRef.current;
    const detector = detectorRef.current;
    if (!video || !detector) return;

    let alive = true;
    let timer = 0;

    const tick = () => {
      if (!alive) return;
      try {
        if (video.readyState >= 2) {
          const canvas = frameToCanvas(video);
          if (canvas) {
            const result = detector.detect(canvas);
            const score = bestFaceScore(result.detections ?? []);
            setFaceHint(score >= MIN_FACE_SCORE ? "ok" : "missing");
          }
        }
      } catch {
        setFaceHint("missing");
      }
      timer = window.setTimeout(tick, 350);
    };

    tick();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [captured, cameraError, stream, modelReady]);

  function handleCapture() {
    const video = videoRef.current;
    const detector = detectorRef.current;
    if (!video || !detector || capturing || !modelReady) return;

    setCaptureError("");
    setCapturing(true);
    try {
      const canvas = frameToCanvas(video);
      if (!canvas) {
        setCaptureError("Kamera belum siap. Tunggu sebentar lalu coba lagi.");
        return;
      }

      const result = detector.detect(canvas);
      const score = bestFaceScore(result.detections ?? []);
      if (score < MIN_FACE_SCORE) {
        setCaptureError("Wajah tidak terdeteksi. Hadapkan muka ke kamera — foto laptop/layar/barang lain ditolak.");
        setFaceHint("missing");
        return;
      }

      stream?.getTracks().forEach((t) => t.stop());
      setStream(null);
      onCapture(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
    } finally {
      setCapturing(false);
    }
  }

  if (captured) {
    return (
      <div className="space-y-2">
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

  const blocked = !!cameraError || !!modelError || !stream || !modelReady || faceHint !== "ok" || capturing;

  return (
    <div className="space-y-3">
      {cameraError || modelError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>{cameraError ? "Kamera belum diizinkan. Izinkan akses kamera di browser." : modelError}</span>
          {cameraError && (
            <button
              type="button"
              onClick={() => {
                setCameraError("");
                setAttempt((n) => n + 1);
              }}
              className="shrink-0 font-semibold underline"
            >
              Coba lagi
            </button>
          )}
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-black aspect-[4/3]">
          <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover mirror" />
          <div
            className={`absolute left-3 right-3 bottom-3 rounded-xl px-3 py-2 text-center text-xs font-semibold ${
              !modelReady || faceHint === "loading"
                ? "bg-slate-800/80 text-slate-100"
                : faceHint === "ok"
                  ? "bg-emerald-500/90 text-white"
                  : "bg-amber-500/90 text-white"
            }`}
          >
            {!modelReady || faceHint === "loading"
              ? "Memuat deteksi wajah…"
              : faceHint === "ok"
                ? "Wajah terdeteksi — siap diambil"
                : "Wajah belum terlihat — hadapkan muka ke kamera"}
          </div>
        </div>
      )}

      {captureError && (
        <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl p-3">{captureError}</p>
      )}

      <button
        type="button"
        onClick={handleCapture}
        disabled={blocked}
        className="btn-secondary w-full gap-2 !py-3 text-sm font-semibold text-[#503200] disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]"
      >
        <span aria-hidden>📷</span>
        {capturing ? "Memeriksa wajah…" : "Ambil Foto Wajah"}
      </button>
    </div>
  );
}
