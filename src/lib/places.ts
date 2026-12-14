import { FOOD_TYPES } from './config';
import type { PlaceDraft, PriceHint, RestaurantDraft } from '../types';

/**
 * Google Places helpers. Cost-saving rules:
 *  - Autocomplete uses a session token, so typing + picking a place is billed as one session.
 *  - We only ask Google for the fields we actually use (field mask).
 *  - Once a place is saved, we read it from our own database, never from Google again.
 */

export const DETAIL_FIELDS = [
  'id', 'displayName', 'formattedAddress', 'location', 'addressComponents',
  'nationalPhoneNumber', 'websiteURI', 'priceLevel', 'priceRange', 'primaryType',
];

const PRICE: Record<string, number> = { FREE: 0, INEXPENSIVE: 1, MODERATE: 2, EXPENSIVE: 3, VERY_EXPENSIVE: 4 };

/** Turn Google's "primaryType" (e.g. "sushi_restaurant") into a cuisine label ("Sushi"). */
export function cuisineFromType(type: string | null | undefined): string | null {
  if (!type) return null;
  const map: Record<string, string> = {
    cafe: 'Cafe', coffee_shop: 'Cafe', bar: 'Bar', bakery: 'Bakery', meal_takeaway: 'Takeout',
    hamburger_restaurant: 'Burgers', pizza_restaurant: 'Pizza', fast_food_restaurant: 'Fast food',
    breakfast_restaurant: 'Breakfast', brunch_restaurant: 'Breakfast', steak_house: 'Steakhouse',
    barbecue_restaurant: 'BBQ', ice_cream_shop: 'Dessert', dessert_shop: 'Dessert',
  };
  if (map[type]) return map[type];
  if (type.endsWith('_restaurant')) {
    const word = type.replace(/_restaurant$/, '').replace(/_/g, ' ');
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return null;
}

/** Google's per-person price range for a place (e.g. $10–20), if it has one. */
function priceHint(p: google.maps.places.Place): PriceHint | null {
  try {
    const range = p.priceRange;
    if (!range?.startPrice) return null;
    const money = (m: google.maps.places.Money | null | undefined) => (m ? Number(m.units) + (m.nanos ?? 0) / 1e9 : null);
    const start = money(range.startPrice);
    if (start == null || Number.isNaN(start)) return null;
    return { start, end: money(range.endPrice), currency: range.startPrice.currencyCode || 'USD' };
  } catch {
    return null;
  }
}

export function placeToDraft(p: google.maps.places.Place): PlaceDraft {
  const comp = (type: string, short = false) => {
    const c = p.addressComponents?.find((x) => x.types.includes(type));
    return (short ? c?.shortText : c?.longText) ?? null;
  };
  return {
    google_place_id: p.id,
    name: p.displayName ?? 'Unnamed place',
    address: p.formattedAddress ?? null,
    city: comp('locality') ?? comp('postal_town') ?? comp('administrative_area_level_2'),
    region: comp('administrative_area_level_1'),
    country: comp('country'),
    lat: p.location?.lat() ?? 0,
    lng: p.location?.lng() ?? 0,
    phone: p.nationalPhoneNumber ?? null,
    website: p.websiteURI ?? null,
    price_level: p.priceLevel ? PRICE[p.priceLevel] ?? null : null,
    cuisine: cuisineFromType(p.primaryType),
    price_hint: priceHint(p),
  };
}

/** Reverse-geocode a dropped pin so manual places still get city / country for rankings. */
export async function reverseGeocode(geocoding: google.maps.GeocodingLibrary, lat: number, lng: number): Promise<RestaurantDraft> {
  try {
    const { results } = await new geocoding.Geocoder().geocode({ location: { lat, lng } });
    const r = results[0];
    if (!r) return {};
    const comp = (type: string) => r.address_components.find((c) => c.types.includes(type))?.long_name ?? null;
    return {
      address: r.formatted_address,
      city: comp('locality') ?? comp('postal_town') ?? comp('administrative_area_level_2'),
      region: comp('administrative_area_level_1'),
      country: comp('country'),
    };
  } catch {
    return {};
  }
}

export async function nearbyFood(places: google.maps.PlacesLibrary, center: { lat: number; lng: number }, radius = 1500) {
  const { places: results } = await places.Place.searchNearby({
    fields: ['id', 'displayName', 'formattedAddress', 'location', 'primaryType'],
    locationRestriction: { center, radius },
    includedTypes: FOOD_TYPES,
    maxResultCount: 20,
    rankPreference: places.SearchNearbyRankPreference.DISTANCE,
  });
  return results;
}
