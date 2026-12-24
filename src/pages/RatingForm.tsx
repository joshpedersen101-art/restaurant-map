import { useEffect, useRef, useState } from 'react';
import { Link2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Header } from '../components/Header';
import { PhotoPicker } from '../components/PhotoPicker';
import { PhotoImg } from '../components/PhotoImg';
import { RatingPanel } from '../components/RatingFields';
import { UnsavedChangesPrompt } from '../components/UnsavedChangesPrompt';
import { useAppData, useRestaurant } from '../hooks/useAppData';
import { PlaceMissing } from '../components/LoadState';
import * as api from '../lib/api';
import { formatDate } from '../lib/format';
import { finishTo } from '../lib/history';

/** Edit a rating that isn't part of a visit: score, stars, notes and photos. */
export function RatingForm() {
  const { id, ratingId } = useParams();
  const r = useRestaurant(id);
  const { map, refresh, nameOf, userId } = useAppData();
  const navigate = useNavigate();
  const rating = r?.ratings.find((x) => x.id === ratingId) ?? null;
  const [draft, setDraft] = useState<api.RatingInput | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const original = useRef<string | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    if (rating && !draft) {
      const { overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes } = rating;
      const d = { overall_rating, food_rating, service_rating, atmosphere_rating, value_rating, notes: notes ?? '' };
      original.current = JSON.stringify(d);
      setDraft(d);
    }
  }, [rating, draft]);

  if (!r || !map) return <PlaceMissing title="Rating" />;
  if (!rating) return <div className="page"><Header title="Rating" /><div className="content">This rating was deleted.</div></div>;
  if (rating.readOnly) {
    return (
      <div className="page">
        <Header title="Rating" />
        <div className="content"><p><Link2 size={16} className="inline-icon" aria-hidden /> This rating is on <b>{r.linkedFrom?.name ?? 'a partner map'}</b>, so it can only be changed there.</p></div>
      </div>
    );
  }

  const dirty = !leaving.current && draft != null && (JSON.stringify(draft) !== original.current || files.length > 0);
  const photos = r.photos.filter((p) => !p.visit_id && p.restaurant_id === rating.restaurant_id && p.uploaded_by === rating.user_id);
  const isMe = rating.user_id === userId;

  const done = async () => {
    await refresh();
    leaving.current = true;
    finishTo(navigate, `/restaurant/${r.id}`);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      await api.updateRating(rating.id, { ...draft, notes: draft.notes?.trim() ? draft.notes.trim() : null });
      if (files.length) await api.uploadPhotos(map.id, rating.restaurant_id, null, files);
      await done();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm('Delete this rating?')) return;
    await api.deleteRating(rating.id);
    await done();
  };

  return (
    <div className="page">
      <Header title={`${isMe ? 'Your' : `${nameOf(rating.user_id)}'s`} rating`} />
      <UnsavedChangesPrompt when={dirty} what="rating" leaving={leaving} />
      <form className="content form" onSubmit={save}>
        <p className="muted small">{r.name} · {formatDate(rating.date)} · not a visit</p>
        {draft && (
          <RatingPanel
            value={draft}
            onChange={setDraft}
            name={nameOf(rating.user_id)}
            isMe={isMe}
            onRemove={remove}
            removeLabel="Delete this rating"
            keepWords={[r.name]}
          />
        )}
        <div className="field">
          <span>Photos</span>
          {photos.length > 0 && <div className="thumbs">{photos.map((p) => <PhotoImg key={p.id} photo={p} className="thumb-img" small />)}</div>}
          <PhotoPicker files={files} onChange={setFiles} />
        </div>
        <div className="sticky-save">
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn block" disabled={saving}>{saving ? 'Saving…' : 'Save rating'}</button>
        </div>
      </form>
    </div>
  );
}
