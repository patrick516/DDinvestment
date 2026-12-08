// Decode a photo into a bitmap, falling back to an <img> for formats
// createImageBitmap cannot handle (e.g. HEIC from some galleries)
async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function sizeOf(source: ImageBitmap | HTMLImageElement) {
  if ("naturalWidth" in source) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  return { width: source.width, height: source.height };
}

async function encode(
  source: ImageBitmap | HTMLImageElement,
  maxSide: number,
  quality: number,
): Promise<Blob | null> {
  const { width, height } = sizeOf(source);
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

// Shrinks a photo until it fits inside targetBytes (~50 KB by default).
// Steps the quality down first, then the dimensions, so uploads stay tiny
// even on weak mobile data. Falls back to the original file if decoding fails.
export async function shrinkImage(
  file: File,
  targetBytes = 50 * 1024,
): Promise<File> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await decode(file);
  } catch {
    return file;
  }

  // Smallest result seen so far, used if nothing reaches the target
  let smallest: Blob | null = null;

  // Start at a size that still looks sharp for a 600px web display
  let maxSide = 800;
  const qualities = [0.75, 0.65, 0.55, 0.45, 0.35];

  for (let round = 0; round < 3; round++) {
    for (const quality of qualities) {
      const blob = await encode(source, maxSide, quality);
      if (!blob) continue;
      if (blob.size <= targetBytes) {
        return new File([blob], "photo.jpg", { type: "image/jpeg" });
      }
      if (!smallest || blob.size < smallest.size) smallest = blob;
    }
    // Still too big: try again with smaller dimensions
    maxSide = Math.round(maxSide * 0.75);
    if (maxSide < 400) break;
  }

  if (smallest) {
    return new File([smallest], "photo.jpg", { type: "image/jpeg" });
  }
  return file;
}
