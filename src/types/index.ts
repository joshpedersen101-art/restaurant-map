export type Status = 'visited' | 'want_to_try';

export interface Profile {
  id: string;
  display_name: string;
}

export interface FoodMap {
  id: string;
  name: string;
  invite_code: string;
  created_by: string | null;
  price_breaks: [number, number, number];
}

export interface Dish {
  id: string;
  visit_id: string;
  name: string;
  rating: number | null;
  would_order_again: boolean | null;
}

export interface Photo {
  id: string;
  restaurant_id: string;
  visit_id: string | null;
  storage_path: string;
  uploaded_by: string | null;
  created_at: string;
}

/** One person's rating. Either part of a visit, or on its own ("rated it" without counting a visit). */
export interface Rating {
  id: string;
  restaurant_id: string;
  visit_id: string | null;
  user_id: string; // whose rating
  created_by: string | null; // who typed it in
  overall_rating: number;
  food_rating: number | null;
  service_rating: number | null;
  atmosphere_rating: number | null;
  value_rating: number | null;
  notes: string | null;
  rated_on: string; // YYYY-MM-DD (used when there's no visit)
  created_at: string;
  updated_at: string;
  /** The visit's date, or rated_on for a rating without a visit. */
  date: string;
}

/** One meal out together: a date, dishes and photos, plus a rating from each person who was there. */
export interface Visit {
  id: string;
  restaurant_id: string;
  user_id: string; // who logged it
  visit_date: string; // YYYY-MM-DD
  created_at: string;
  dishes: Dish[];
  ratings: Rating[];
}

export interface RestaurantRow {
  id: string;
  map_id: string;
  google_place_id: string | null;
  name: string;
  address: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  lat: number;
  lng: number;
  cuisine: string | null;
  tags: string[];
  price_level: number | null;
  phone: string | null;
  website: string | null;
  is_favorite: boolean;
  status: Status;
  notes: string | null; // about the place itself, e.g. why it's on the want-to-try list
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** A restaurant plus everything computed from its visits and ratings. */
export interface Restaurant extends RestaurantRow {
  visits: Visit[]; // newest first
  ratings: Rating[]; // every rating (with or without a visit), newest first
  photos: Photo[]; // newest first
  /** Each person's most recent rating, keyed by user id. */
  latestByUser: Record<string, Rating>;
  /** Each person's most recent overall score, keyed by user id. */
  ratingByUser: Record<string, number>;
  /** Average of each person's latest rating (what the map shows). */
  combinedRating: number | null;
  /** Average of every rating ever. */
  averageRating: number | null;
  lastVisitDate: string | null;
}

/** Fields that can be filled in from Google or by hand when adding a place. */
export type RestaurantDraft = Partial<Omit<RestaurantRow, 'id' | 'map_id' | 'created_by' | 'created_at' | 'updated_at'>>;

/** Google's per-person price range for a place, e.g. { start: 10, end: 20, currency: 'USD' }. */
export interface PriceHint {
  start: number;
  end: number | null; // null for "$100+"
  currency: string;
}

/** A place picked from Google, before it's saved. price_hint is only used to pick a default price. */
export type PlaceDraft = RestaurantDraft & { price_hint?: PriceHint | null };
