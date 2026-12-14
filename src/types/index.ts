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

export interface Visit {
  id: string;
  restaurant_id: string;
  user_id: string;
  visit_date: string; // YYYY-MM-DD
  overall_rating: number;
  food_rating: number | null;
  service_rating: number | null;
  atmosphere_rating: number | null;
  value_rating: number | null;
  notes: string | null;
  created_at: string;
  dishes: Dish[];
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
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** A restaurant plus everything computed from its visits. */
export interface Restaurant extends RestaurantRow {
  visits: Visit[]; // newest first
  photos: Photo[]; // newest first
  /** Each person's most recent overall rating, keyed by user id. */
  ratingByUser: Record<string, number>;
  /** Average of each person's latest rating (what the map shows). */
  combinedRating: number | null;
  /** Average of every visit ever. */
  averageRating: number | null;
  lastVisitDate: string | null;
}

/** Fields that can be filled in from Google or by hand when adding a place. */
export type RestaurantDraft = Partial<Omit<RestaurantRow, 'id' | 'map_id' | 'created_by' | 'created_at' | 'updated_at'>>;
