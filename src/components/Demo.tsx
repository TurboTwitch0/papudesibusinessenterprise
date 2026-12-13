"use client";

import {
  ChevronDown,
  FlaskConical,
  MessageSquareText,
  Moon,
  Package,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { DemoFleet, FleetOption, Selection } from "@/mock/schema";
import { loadSession, storeSession } from "@/mock/session";
import {
  cancelDraft,
  confirmOrder,
  type DemoOrder,
  type DemoQuote,
  finishPayment,
} from "@/mock/simulation";
import { Assistant, lookup, type Turn } from "./Assistant";
import { Catalog, DemoSettings, Dialog, MockCheckout, TruckForm } from "./Dialogs";
import { OrderHistory } from "./Orders";
import { TruckBanner, Wordmark } from "./Visuals";

type DemoProps = { fleet: DemoFleet; selection: Selection; directory: FleetOption[] };
type Overlay = "settings" | "truck" | "catalog" | { checkoutId: string } | null;

function ThemeButton() {
  const [night, setNight] = useState(false);

  useEffect(() => {
    let dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    try {
      const saved = localStorage.getItem("orbittrucks:theme");
      if (saved) dark = saved === "dark";
    } catch {
      // Use the device setting if storage is blocked.
    }
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    setNight(dark);
  }, []);

  function toggle() {
    const theme = night ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setNight(!night);
    try {
      localStorage.setItem("orbittrucks:theme", theme);
    } catch {
      // The toggle still works for this page.
    }
  }

  return (
    <button
      className="icon-button theme-button"
      type="button"
      onClick={toggle}
      aria-label="Night mode"
      aria-pressed={night}
      title={night ? "Switch to day mode" : "Switch to night mode"}
    >
      {night ? <Sun size={21} /> : <Moon size={20} />}
    </button>
  );
}

export function Demo({ directory, fleet, selection: initialSelection }: DemoProps) {
  const [selection, setSelection] = useState(initialSelection);
  const [view, setView] = useState<"chat" | "orders">("chat");
  const [overlay, setOverlay] = useState<Overlay>(null);
  // Render identical stock on the server and the first browser pass. Restore this tab before writing.
  const [orders, setOrders] = useState<DemoOrder[]>([]);
  const [restored, setRestored] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState("");
  const payment =
    overlay && typeof overlay === "object"
      ? orders.find((o) => o.id === overlay.checkoutId && o.status === "pending")
      : null;

  useEffect(() => {
    setOrders(loadSession(fleet));
    setRestored(true);
  }, [fleet]);

  useEffect(() => {
    if (restored) storeSession(fleet.company_id, orders);
  }, [restored, fleet.company_id, orders]);

  function ask(input: string) {
    const next = lookup(fleet, input);
    setTurns((previous) => [...previous, next]);
    setOverlay(null);
    setError("");
  }

  function clearChat() {
    setTurns([]);
    setError("");
  }

  function switchHub(hubId: string, sku: string) {
    if (!fleet.hubs.some((h) => h.hub_id === hubId)) return;
    const next = { ...selection, hub_id: hubId };
    window.history.replaceState(null, "", `/?${new URLSearchParams(next)}`);
    setSelection(next);
    setTurns([lookup(fleet, sku)]);
    setError("");
  }

  function confirm(turn: Turn, quote: DemoQuote) {
    if (turn !== turns.at(-1) || turn.matches[0]?.sku !== quote.part.sku) return;
    try {
      const result = confirmOrder(fleet, selection, orders, quote, turn.id);
      setOrders(result);
      if (quote.due) setOverlay({ checkoutId: turn.id });
    } catch {
      setError("That quote changed. Look up the part again to see the latest sample stock and price.");
    }
  }

  function settle(paid: boolean) {
    if (!payment) return;
    setOrders((previous) =>
      paid
        ? finishPayment(previous, {
            type: "payment.completed",
            order_id: payment.id,
            amount_cents: payment.driver_cents,
            currency: payment.currency,
            company_id: fleet.company_id,
          })
        : cancelDraft(previous, fleet.company_id, payment.id),
    );
    setOverlay(null);
  }

  const close = () => setOverlay(null);
  const edit = () => setOverlay("truck");
  const checkout = (order: DemoOrder) => setOverlay({ checkoutId: order.id });

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand"
            aria-label="OrbitTrucks home"
            onClick={() => {
              setView("chat");
              clearChat();
            }}
          >
            <Wordmark />
          </button>
          <nav aria-label="Main navigation">
            <button
              type="button"
              aria-current={view === "chat" ? "page" : undefined}
              onClick={() => setView("chat")}
            >
              <MessageSquareText size={19} /> Assistant
            </button>
            <button
              type="button"
              aria-current={view === "orders" ? "page" : undefined}
              onClick={() => setView("orders")}
            >
              <Package size={20} /> My orders
            </button>
          </nav>
          <ThemeButton />
          <button
            type="button"
            className="profile"
            aria-haspopup="dialog"
            onClick={() => setOverlay("settings")}
          >
            <span className="mode">
              <FlaskConical size={15} /> Demo
            </span>
            <span className="avatar">JD</span>
            <span className="sr-only">Open settings for Jordan Davis</span>
            <ChevronDown size={16} strokeWidth={2.25} />
          </button>
        </div>
      </header>

      <main className="shell">
        {(view === "orders" || turns.length === 0) && (
          <TruckBanner fleet={fleet} selection={selection} onEdit={edit} />
        )}
        {view === "chat" ? (
          <Assistant
            fleet={fleet}
            selection={selection}
            turns={turns}
            orders={orders}
            onAsk={ask}
            onBrowse={() => setOverlay("catalog")}
            onEdit={edit}
            onSwitchHub={switchHub}
            onConfirm={confirm}
            onCheckout={checkout}
            onClear={clearChat}
            error={error}
          />
        ) : (
          <OrderHistory
            fleet={fleet}
            orders={orders}
            onCheckout={checkout}
            onFind={() => {
              clearChat();
              setView("chat");
            }}
          />
        )}
        <footer>
          <ShieldCheck size={16} /> Demo only. No real orders or payments.
        </footer>
      </main>

      {overlay === "settings" && (
        <Dialog title="OrbitTrucks demo" onClose={close}>
          <DemoSettings
            fleet={fleet}
            onEdit={edit}
            onReset={() => {
              clearChat();
              setOrders([]);
              setView("chat");
              close();
            }}
          />
        </Dialog>
      )}
      {overlay === "truck" && (
        <Dialog title="Truck details" onClose={close}>
          <TruckForm directory={directory} selection={selection} onClose={close} />
        </Dialog>
      )}
      {overlay === "catalog" && (
        <Dialog title="Parts catalog" onClose={close}>
          <Catalog
            fleet={fleet}
            selection={selection}
            orders={orders}
            onSelect={(part) => ask(part.name)}
          />
        </Dialog>
      )}
      {payment && (
        <Dialog title="Simulated checkout" onClose={close}>
          <MockCheckout
            fleet={fleet}
            order={payment}
            onPay={() => settle(true)}
            onCancel={() => settle(false)}
          />
        </Dialog>
      )}
    </>
  );
}
