/** Longest side, in pixels, of the full photo and of the small copy used in lists. */
const FULL = { maxSide: 1600, quality: 0.7 };
const THUMB = { maxSide: 480, quality: 0.7 };

/**
 * Shrink a photo before upload so we stay well inside Supabase's free storage.
 * Returns the full photo (max 1600px, usually 150–400 KB) and a small copy for lists (480px, about 30 KB).
 */
export async function compressImage(file: File): Promise<{ full: Blob; thumb: Blob }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that photo'));
      el.src = url;
    });
    const resize = ({ maxSide, quality }: typeof FULL) => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not compress photo'))), 'image/jpeg', quality),
      );
    };
    return { full: await resize(FULL), thumb: await resize(THUMB) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
