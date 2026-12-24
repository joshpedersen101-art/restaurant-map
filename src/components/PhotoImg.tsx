import { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { useAppData } from '../hooks/useAppData';
import { thumbPath } from '../lib/photos';
import type { Photo } from '../types';

/** A saved photo. `small` uses the light copy made for lists, when the photo has one. */
export function PhotoImg({ photo, className, alt = '', small = false }: { photo: Photo; className?: string; alt?: string; small?: boolean }) {
  const { photoUrls, renewPhoto } = useAppData();
  const [smallFailed, setSmallFailed] = useState(false);
  const thumb = small && !smallFailed ? thumbPath(photo.storage_path) : null;
  const smallUrl = thumb ? photoUrls[thumb] : undefined;
  const url = smallUrl ?? photoUrls[photo.storage_path];
  if (!url) return <div className={`photo-placeholder ${className ?? ''}`} aria-hidden><ImageIcon size={22} /></div>;
  return (
    <img
      src={url}
      className={className}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => (smallUrl ? setSmallFailed(true) : renewPhoto(photo.storage_path))}
    />
  );
}
