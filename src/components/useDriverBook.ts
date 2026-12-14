import { useEffect, useRef, useState } from "react";
import {
  blankBook,
  bookKey,
  type DriverBook,
  restoreBook,
  unitRecord,
  type UnitRecord,
} from "@/mock/driver";
import type { DemoFleet, Truck } from "@/mock/schema";

// Keep simulated driver notes, trip plans and hub favorites out of order requests.
export function useDriverBook(fleet: DemoFleet) {
  const key = bookKey(fleet.company_id);
  const [book, setBook] = useState<DriverBook>(blankBook);
  const memory = useRef(book);
  const localOnly = useRef(false);
  const [volatile, setVolatile] = useState(false);

  function read(): DriverBook {
    if (localOnly.current) return memory.current;
    try {
      return restoreBook(fleet, JSON.parse(localStorage.getItem(key) ?? "null"));
    } catch {
      localOnly.current = true;
      setVolatile(true);
      return memory.current;
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: read always resolves the current fleet's storage key
  useEffect(() => {
    const sync = () => {
      memory.current = read();
      setBook(memory.current);
    };
    const update = (event: StorageEvent) => {
      if (!localOnly.current && (!event.key || event.key === key)) sync();
    };
    sync();
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, [fleet, key]);
  function save(next: DriverBook) {
    memory.current = next;
    setBook(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      localOnly.current = false;
      setVolatile(false);
    } catch {
      localOnly.current = true;
      setVolatile(true);
    }
  }
  function change(t: Truck, fn: (r: UnitRecord) => UnitRecord) {
    const latest = read();
    const record = fn(unitRecord(latest, t));
    save({ ...latest, units: { ...latest.units, [t.unit_number]: record } });
  }
  function star(id: string) {
    const latest = read();
    const favorites = latest.favorites.includes(id)
      ? latest.favorites.filter((h) => h !== id)
      : [id, ...latest.favorites];
    save({ ...latest, favorites });
  }
  return { book, volatile, star, change, reset: () => save(blankBook()) };
}
export type DriverTools = ReturnType<typeof useDriverBook>;
