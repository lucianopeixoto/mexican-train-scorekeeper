// Client-side low-light handling for tile photos.
//
// Photos taken at the table are often dark. Before a photo is uploaded we
// measure its average brightness on a small canvas. Dark photos are
// auto-enhanced (gamma + brightness + contrast) and the enhanced version
// is what gets sent to the vision service. Every step is best-effort: if
// canvas processing fails, the original file is used unchanged so the
// flow never breaks because of enhancement.

export type EnhanceStrength = "mild" | "strong";

export interface PreparedPhoto {
  /** The blob to upload (enhanced version, or the original file). */
  blob: Blob;
  /** True when the returned blob is an enhanced version. */
  enhanced: boolean;
  /** Average luminance 0-255, or -1 when it could not be measured. */
  brightness: number;
}

/** Below this average luminance a photo counts as dark. */
export const DARK_BRIGHTNESS = 90;
/** Below this average luminance the live camera view warns the user. */
export const CAMERA_DARK_BRIGHTNESS = 60;

const ENHANCE_SETTINGS: Record<
  EnhanceStrength,
  { gamma: number; brightness: number; contrast: number }
> = {
  mild: { gamma: 0.8, brightness: 1.25, contrast: 1.15 },
  strong: { gamma: 0.62, brightness: 1.55, contrast: 1.3 },
};

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image"));
    };
    img.src = url;
  });
}

function averageLuminance(
  img: HTMLImageElement | HTMLVideoElement,
  size: number,
): number {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return -1;
  }
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return sum / (data.length / 4);
}

/** Average luminance of a photo file, or -1 when it cannot be measured. */
export async function measurePhotoBrightness(blob: Blob): Promise<number> {
  try {
    const img = await loadImage(blob);
    return averageLuminance(img, 64);
  } catch {
    return -1;
  }
}

/** Average luminance of the current live camera frame, or -1. */
export function measureVideoBrightness(
  video: HTMLVideoElement,
): number {
  try {
    if (video.readyState < 2 || video.videoWidth === 0) {
      return -1;
    }
    return averageLuminance(video, 48);
  } catch {
    return -1;
  }
}

function enhance(
  img: HTMLImageElement,
  strength: EnhanceStrength,
): Promise<Blob> {
  const settings = ENHANCE_SETTINGS[strength];
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return Promise.reject(new Error("Canvas unavailable"));
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const { gamma, brightness, contrast } = settings;
  for (let i = 0; i < data.length; i += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      let value = data[i + channel] / 255;
      value = Math.pow(value, gamma) * brightness;
      value = (value - 0.5) * contrast + 0.5;
      data[i + channel] = Math.max(0, Math.min(255, Math.round(value * 255)));
    }
  }
  ctx.putImageData(imageData, 0, 0);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Could not encode the enhanced image"));
        }
      },
      "image/jpeg",
      0.9,
    );
  });
}

/**
 * Prepare a photo for scanning. Dark photos are enhanced automatically;
 * a forced strength (used for the retry pass) always enhances. Any
 * failure falls back to the original file.
 */
export async function preparePhotoForScan(
  file: Blob,
  forceStrength?: EnhanceStrength,
): Promise<PreparedPhoto> {
  try {
    const img = await loadImage(file);
    const brightness = averageLuminance(img, 64);
    const strength = forceStrength ?? (brightness >= 0 && brightness < DARK_BRIGHTNESS ? "mild" : null);
    if (!strength) {
      return { blob: file, enhanced: false, brightness };
    }
    const blob = await enhance(img, strength);
    return { blob, enhanced: true, brightness };
  } catch {
    return { blob: file, enhanced: false, brightness: -1 };
  }
}
