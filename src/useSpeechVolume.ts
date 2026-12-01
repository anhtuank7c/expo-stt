import { useEffect, useState } from 'react';

import { addListener } from './controller';

/** Loudness from 0 to 1. Renders often: use it in a small component of its own. */
export function useSpeechVolume(): number {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const subscriptions = [
      addListener('volume', (event) => setLevel(event.level)),
      addListener('end', () => setLevel(0)),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return level;
}
