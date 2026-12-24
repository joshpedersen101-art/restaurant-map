import { useEffect, useMemo, useRef } from 'react';
import { Camera, Images, X } from 'lucide-react';

/** Pick photos from the camera or library. Shows previews; uploading happens on save. */
export function PhotoPicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const add = (list: FileList | null) => {
    if (list?.length) onChange([...files, ...Array.from(list)]);
  };

  return (
    <div className="photo-picker">
      <div className="row gap">
        <button type="button" className="btn secondary" onClick={() => cameraRef.current?.click()}><Camera size={18} /> Take photo</button>
        <button type="button" className="btn secondary" onClick={() => libraryRef.current?.click()}><Images size={18} /> Choose photos</button>
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <input ref={libraryRef} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      {files.length > 0 && (
        <div className="thumbs">
          {previews.map((src, i) => (
            <div key={src} className="thumb">
              <img src={src} alt={`New photo ${i + 1}`} />
              <button type="button" className="thumb-remove" aria-label="Remove photo" onClick={() => onChange(files.filter((_, j) => j !== i))}><X size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
