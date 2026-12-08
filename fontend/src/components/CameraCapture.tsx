import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import BigButton from "@/components/BigButton";

type Props = {
  // Called once with the photo the user just took
  onCapture: (file: File) => void;
  onClose: () => void;
};

// Opens the phone's camera inside the app, so the page never reloads
// (the old capture= handoff to the camera app was killing the form)
export default function CameraCapture({ onCapture, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "The camera could not be opened. Allow camera access (it needs https), or use From gallery instead.",
          );
      });

    // Free the camera when the overlay closes or the page unmounts
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const shoot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], "photo.jpg", { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center">
      <div className="glass w-full max-w-md space-y-4 !bg-white/95 p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Take photo</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-accent"
          >
            <X size={20} />
          </button>
        </div>

        {error ? (
          <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </p>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-64 w-full rounded-2xl bg-black object-cover"
            />
            <BigButton onClick={shoot}>
              <span className="flex items-center justify-center gap-2">
                <Camera size={20} /> Snap
              </span>
            </BigButton>
          </>
        )}

        <button
          onClick={onClose}
          className="w-full py-1 text-center text-sm text-muted-foreground"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
