// Supabase's project URL and *publishable* key are meant to be public (every visitor's
// browser receives them); Row Level Security in the database protects the data.
// Never put the secret / service_role key here.
const SUPABASE_URL = 'https://muashyjajvfqmeeebxdz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_C9yb52mMcA-sZsOVbCMrIw_5ytMEg7J';

// Google Maps browser key. Browser keys are always visible to visitors; this one is
// locked to our GitHub Pages site + the three map APIs, with low daily limits.
const GOOGLE_MAPS_KEY = 'AIzaSyDSVbqibZUhM6m1PoakOXzq-82dfTWJhlg';

export const config = {
  googleMapsKey: (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || GOOGLE_MAPS_KEY,
  googleMapId: (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || 'DEMO_MAP_ID',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) || SUPABASE_URL,
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_PUBLISHABLE_KEY,
};

export const missingConfig = [
  !config.googleMapsKey && 'VITE_GOOGLE_MAPS_API_KEY',
  !config.supabaseUrl && 'VITE_SUPABASE_URL',
  !config.supabaseAnonKey && 'VITE_SUPABASE_ANON_KEY',
].filter(Boolean) as string[];

/** Where the map opens if location is off: Salt Lake City, Utah. */
export const DEFAULT_CENTER = { lat: 40.7608, lng: -111.891 };

/** Google place types we treat as "food places". (Max 5 per Google request.) */
export const FOOD_TYPES = ['restaurant', 'cafe', 'bar', 'bakery', 'meal_takeaway'];

export const CUISINES = [
  'American', 'Bakery', 'Bar', 'BBQ', 'Breakfast', 'Burgers', 'Cafe', 'Chinese', 'Dessert', 'Fast food',
  'French', 'Greek', 'Hawaiian', 'Indian', 'Italian', 'Japanese', 'Korean', 'Mediterranean', 'Mexican',
  'Middle Eastern', 'Pizza', 'Ramen', 'Seafood', 'Steakhouse', 'Sushi', 'Thai', 'Vegetarian', 'Vietnamese',
];
