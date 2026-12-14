import { useEffect, useState } from "react";
import type { OrderResult } from "@/agent/contracts";
import type { DemoFleet, Selection } from "@/mock/schema";
import { loadSession, orderKey, restoreOrders, storeSession } from "@/mock/session";
import type { DemoOrder } from "@/mock/simulation";
import { lineKey, lineStorageKey, type OrderLine, readLines, saveLines } from "@/mock/worklist";

const archiveKey = (id: string) => `${orderKey(id)}:archive`;
function readArchive(fleet: DemoFleet): DemoOrder[] {
  try {
    const entries = JSON.parse(localStorage.getItem(archiveKey(fleet.company_id)) ?? "[]");
    if (!Array.isArray(entries)) return [];
    return entries.slice(0, 500).flatMap((e) => restoreOrders(fleet, [e]));
  } catch {
    return [];
  }
}
async function lock<T>(id: string, work: () => Promise<T>): Promise<T> {
  return navigator.locks ? await navigator.locks.request(orderKey(id), work) : work();
}

export function useLedger(fleet: DemoFleet) {
  const id = fleet.company_id;
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [archived, setArchived] = useState<DemoOrder[]>([]);
  const [restored, setRestored] = useState(false);
  const [volatile, setVolatile] = useState(false);
  const [synced, setSynced] = useState<number | null>(null);

  useEffect(() => {
    const read = () => {
      setOrders(loadSession(fleet));
      setLines(readLines(fleet));
      setArchived(readArchive(fleet));
      setSynced(Date.now());
    };
    const sync = (e: StorageEvent) => {
      if (!e.key || [orderKey(id), lineStorageKey(id), archiveKey(id)].includes(e.key)) read();
    };
    try {
      localStorage.getItem(orderKey(id));
    } catch {
      setVolatile(true);
    }
    read();
    setRestored(true);
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [id, fleet]);

  const setItems = (items: OrderLine[]) => {
    setLines(items);
    if (!saveLines(id, items)) setVolatile(true);
  };
  const latestLines = () => (volatile ? lines : readLines(fleet));
  const without = (context: Selection, sku: string) =>
    latestLines().filter((item) => lineKey(item.context, item.sku) !== lineKey(context, sku));
  function addLine(line: OrderLine) {
    setItems([line, ...without(line.context, line.sku)]);
  }
  function removeLine(context: Selection, sku: string) {
    setItems(without(context, sku));
  }
  function save(next: DemoOrder[]) {
    setOrders(next);
    if (!storeSession(id, next)) setVolatile(true);
    setSynced(Date.now());
  }
  // Serialize each read-verify-write, including requests made in another same-origin tab.
  // A stale signed quote fails revalidation if a different tab took the last unit.
  async function change(operation: (current: DemoOrder[]) => Promise<OrderResult>) {
    return lock(id, async () => {
      const current = volatile ? orders : loadSession(fleet);
      const result = await operation(current);
      if (!volatile && JSON.stringify(loadSession(fleet)) !== JSON.stringify(current)) {
        setOrders(loadSession(fleet));
        throw new Error("Another tab updated this order. Check My orders and refresh the quote.");
      }
      save(result.orders);
      if (result.order.status !== "cancelled" && !result.order.received_at)
        removeLine(result.order, result.order.sku);
      return result;
    });
  }
  async function clear(keep: boolean) {
    return lock(id, async () => {
      const next = keep
        ? [
            ...(volatile ? orders : loadSession(fleet)),
            ...(volatile ? archived : readArchive(fleet)),
          ].slice(0, 500)
        : [];
      try {
        localStorage.setItem(archiveKey(id), JSON.stringify(next));
      } catch {
        if (keep && !volatile)
          throw new Error("This browser couldn’t save the archive. History has been kept.");
      }
      setArchived(next);
      save([]);
      if (!keep) setItems([]);
    });
  }
  return { orders, archived, lines, restored, volatile, synced, change, addLine, removeLine, clear };
}
