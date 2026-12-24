import { useSyncExternalStore } from 'react';

export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const mq = matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    () => matchMedia(query).matches,
  );
}

/** Computer or tablet held sideways: menu on the left, and a list beside the map. Matches the width in styles.css. */
export const useWideScreen = () => useMediaQuery('(min-width: 900px) and (min-height: 500px)');
