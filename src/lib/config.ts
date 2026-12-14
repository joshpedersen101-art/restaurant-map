export const config = {
  googleMapsKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined,
  googleMapId: (import.meta.env.VITE_GOOGLE_MAP_ID as string | undefined) || 'DEMO_MAP_ID',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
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
