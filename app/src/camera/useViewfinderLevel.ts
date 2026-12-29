import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { parseViewfinderLevel, type ViewfinderLevel } from './viewfinderExperience';

const STORAGE_KEY = 'obtura.viewfinder.level.v1';

export function useViewfinderLevel() {
  const [level, setLevel] = useState<ViewfinderLevel>('essential');
  const selectedDuringMount = useRef(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (mounted && !selectedDuringMount.current) {
          setLevel(parseViewfinderLevel(stored));
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  function selectLevel(next: ViewfinderLevel) {
    selectedDuringMount.current = true;
    setLevel(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }

  return [level, selectLevel] as const;
}
