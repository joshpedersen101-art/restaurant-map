import { useAppData } from '../hooks/useAppData';
import type { Photo } from '../types';

export function PhotoImg({ photo, className, alt = '' }: { photo: Photo; className?: string; alt?: string }) {
  const { photoUrls } = useAppData();
  const url = photoUrls[photo.storage_path];
  if (!url) return <div className={`photo-placeholder ${className ?? ''}`} aria-hidden>📷</div>;
  return <img src={url} className={className} alt={alt} loading="lazy" decoding="async" />;
}
