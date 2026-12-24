import { useState } from 'react';
import { CalendarDays, Camera, Repeat, Utensils, X } from 'lucide-react';
import { PhotoPicker } from './PhotoPicker';
import { PhotoImg } from './PhotoImg';
import { useAppData } from '../hooks/useAppData';
import * as api from '../lib/api';
import type { Photo } from '../types';
import { defaultRating, RatingsEditor } from './RatingFields';
import type { DishInput, RatingDrafts } from '../lib/api';
import { formatDate, todayISO } from '../lib/format';

export interface VisitState {
  visit_date: string;
  ratings: RatingDrafts;
  dishes: DishInput[];
  files: File[];
}

/** A new visit: today, with your rating started. */
export const emptyVisit = (userId: string | null): VisitState => ({
  visit_date: todayISO(),
  ratings: userId ? { [userId]: defaultRating() } : {},
  dishes: [],
  files: [],
});

/** Compare forms by content (photos by name/size, since File objects differ each time). */
export function visitSnapshot(v: VisitState) {
  return JSON.stringify({ ...v, files: v.files.map((f) => `${f.name}:${f.size}`) });
}

/**
 * Date, everyone's ratings, dishes and photos.
 * With `asVisit` off (rating without a visit), only the ratings and photos are shown.
 */
export function VisitFields({ value, onChange, restaurantName = '', asVisit = true, alreadyRated, initialPerson, savedPhotos = [] }: {
  value: VisitState;
  onChange: (v: VisitState) => void;
  restaurantName?: string;
  asVisit?: boolean;
  alreadyRated?: Record<string, number>;
  initialPerson?: string | null;
  /** Photos already saved on this visit (editing). */
  savedPhotos?: Photo[];
}) {
  const { dishes, files } = value;
  const [open, setOpen] = useState<'dishes' | null>(null);
  const setDish = (i: number, patch: Partial<DishInput>) => onChange({ ...value, dishes: dishes.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const addDish = () => onChange({ ...value, dishes: [...dishes, { name: '', rating: null, would_order_again: null }] });
  const keepWords = [restaurantName, ...dishes.map((d) => d.name)];
  const toggle = (which: 'dishes') => {
    if (open === which) return setOpen(null);
    setOpen(which);
    if (dishes.length === 0) addDish();
  };
  const dishNames = dishes.map((d) => d.name.trim()).filter(Boolean);
  const isToday = value.visit_date === todayISO();

  return (
    <>
      {asVisit && (
        <div className="date-row">
          <span>When</span>
          <label className="date-pill">
            <span className="with-icon" aria-hidden><CalendarDays size={17} /> {isToday ? 'Today · ' : ''}{value.visit_date ? formatDate(value.visit_date) : 'Pick a date'}</span>
            <input type="date" aria-label="Date of visit" value={value.visit_date} onChange={(e) => onChange({ ...value, visit_date: e.target.value })} required />
          </label>
        </div>
      )}

      <RatingsEditor value={value.ratings} onChange={(ratings) => onChange({ ...value, ratings })} keepWords={keepWords} alreadyRated={alreadyRated} initialPerson={initialPerson} />

      <div className="extras">
        {asVisit && (
          <>
            <div className="extras-row">
              <Utensils size={20} className="extras-icon" aria-hidden />
              <div className="extras-text">
                <b>Dishes</b>
                <span className="muted small">{dishNames.length ? dishNames.join(', ') : 'None yet'}</span>
              </div>
              <button type="button" className="extras-btn" aria-expanded={open === 'dishes'} onClick={() => toggle('dishes')}>
                {open === 'dishes' ? 'Done' : dishes.length ? 'Edit' : 'Add'}
              </button>
            </div>
            {open === 'dishes' && (
              <div className="extras-body">
                {dishes.map((d, i) => (
                  <div key={i} className="dish-row">
                    <input placeholder="Dish name" value={d.name} onChange={(e) => setDish(i, { name: e.target.value })} aria-label="Dish name" />
                    <select value={d.rating ?? ''} onChange={(e) => setDish(i, { rating: e.target.value ? Number(e.target.value) : null })} aria-label="Dish rating">
                      <option value="">–/10</option>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}/10</option>)}
                    </select>
                    <button type="button" className={`chip ${d.would_order_again ? 'on' : ''}`} aria-pressed={!!d.would_order_again} onClick={() => setDish(i, { would_order_again: !d.would_order_again })} aria-label="Would order again" title="Would order again">
                      <Repeat size={16} />
                    </button>
                    <button type="button" className="icon-btn small" aria-label="Remove dish" onClick={() => onChange({ ...value, dishes: dishes.filter((_, j) => j !== i) })}><X size={18} /></button>
                  </div>
                ))}
                <button type="button" className="link-btn" onClick={addDish}>+ Add a dish</button>
                {dishes.length > 0 && <span className="muted small with-icon"><Repeat size={14} aria-hidden /> = would order again</span>}
              </div>
            )}
          </>
        )}
        <PhotosRow files={files} onChange={(f) => onChange({ ...value, files: f })} savedPhotos={savedPhotos} />
      </div>
    </>
  );
}

/** "Photos · 2 saved" row: tap View & add to see saved photos (delete your own) and add new ones. */
export function PhotosRow({ files, onChange, savedPhotos = [] }: { files: File[]; onChange: (f: File[]) => void; savedPhotos?: Photo[] }) {
  const { refresh, nameOf, userId } = useAppData();
  const [open, setOpen] = useState(false);
  const removeSaved = async (p: Photo) => {
    if (!confirm('Delete this photo?')) return;
    try {
      await api.deletePhoto(p);
      await refresh();
    } catch (e) {
      alert((e as Error).message);
    }
  };
  const count = savedPhotos.length + files.length;
  const summary = count === 0
    ? 'None yet'
    : [savedPhotos.length && `${savedPhotos.length} saved`, files.length && `${files.length} new`].filter(Boolean).join(' · ');

  return (
    <>
      <div className="extras-row">
        <Camera size={20} className="extras-icon" aria-hidden />
        <div className="extras-text">
          <b>Photos</b>
          <span className="muted small">{summary}</span>
        </div>
        <button type="button" className="extras-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Done' : count ? 'View & add' : 'Add'}
        </button>
      </div>
      {open && (
        <div className="extras-body">
          {savedPhotos.length > 0 && (
            <div className="thumbs saved-thumbs">
              {savedPhotos.map((p) => (
                <div key={p.id} className="thumb">
                  <PhotoImg photo={p} className="thumb-img" small alt={`Photo from ${nameOf(p.uploaded_by)}`} />
                  {/* Only the person who added a photo can delete it. */}
                  {!p.readOnly && p.uploaded_by === userId && <button type="button" className="thumb-remove" aria-label="Delete photo" onClick={() => removeSaved(p)}><X size={14} /></button>}
                </div>
              ))}
            </div>
          )}
          {savedPhotos.some((p) => p.uploaded_by !== userId) && <span className="muted small">You can only delete photos you added.</span>}
          <PhotoPicker files={files} onChange={onChange} />
        </div>
      )}
    </>
  );
}
