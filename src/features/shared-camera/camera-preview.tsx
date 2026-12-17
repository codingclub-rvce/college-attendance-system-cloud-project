"use client";

import { forwardRef, type VideoHTMLAttributes } from "react";

export const CameraPreview = forwardRef<
  HTMLVideoElement,
  Omit<VideoHTMLAttributes<HTMLVideoElement>, "autoPlay" | "playsInline" | "muted">
>(function CameraPreview(props, ref) {
  return <video {...props} ref={ref} playsInline muted autoPlay />;
});
