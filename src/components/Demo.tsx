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
import { useEffect, useRef, useState } from "react";
import type { DemoFleet, FleetOption, Selection } from "@/mock/schema";
import { loadSession, storeSession } from "@/mock/session";
import type { DemoOrder } from "@/mock/simulation";
import { lineKey, type OrderLine, readLines, saveLines } from "@/mock/worklist";
import { Assistant } from "./Assistant";
import { askAssistant, type Turn, updateOrder } from "./api";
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
  const [lines, setLines] = useState<OrderLine[]>([]);
  const approvals = lines.filter((item) => item.action !== "saved").length;
  const count = lines.length + orders.filter((order) => order.status !== "cancelled").length;
  const [restored, setRestored] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const busy = useRef(false);
  const generation = useRef(0);
  const payment =
    overlay && typeof overlay === "object"
      ? orders.find((o) => o.id === overlay.checkoutId && o.status === "pending")
      : null;

  useEffect(() => {
    const saved = loadSession(fleet);
    setOrders(saved);
    setLines(readLines(fleet));
    const linked = window.location.hash.match(/^#checkout-([0-9A-F]{8})$/)?.[1];
    if (linked && saved.some((o) => o.id === linked && o.status === "pending")) {
      setView("orders");
      setOverlay({ checkoutId: linked });
    }
    setRestored(true);
  }, [fleet]);

  useEffect(() => {
    if (restored) storeSession(fleet.company_id, orders);
  }, [restored, fleet.company_id, orders]);
  useEffect(() => {
    if (restored) saveLines(fleet.company_id, lines);
  }, [restored, fleet.company_id, lines]);

  async function run(label: string, operation: () => Promise<void>) {
    if (busy.current || !restored) return;
    busy.current = true;
    setError("");
    setStatus(label);
    try {
      await operation();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the assistant. Please try again.");
    } finally {
      busy.current = false;
      setStatus("");
    }
  }

  function ask(input: string) {
    const version = generation.current;
    setOverlay(null);
    void run("Checking your fleet’s catalog and policy…", async () => {
      const next = await askAssistant(input, selection, orders, turns.at(-1)?.answer.quote?.part.sku);
      if (version === generation.current) setTurns((prev) => [...prev, next]);
    });
  }

  function clearChat() {
    generation.current++;
    setTurns([]);
    setError("");
  }

  function applyContext(next: Selection) {
    window.history.replaceState(null, "", `/?${new URLSearchParams(next)}`);
    setSelection(next);
    setOverlay(null);
    clearChat();
  }

  function loadQuestion(next: Selection, question: string, previousSku?: string) {
    if (next.company_id !== fleet.company_id || !fleet.hubs.some((h) => h.hub_id === next.hub_id)) return;
    const version = generation.current;
    void run("Checking pickup inventory…", async () => {
      const turn = await askAssistant(question, next, orders, previousSku);
      if (version !== generation.current) return;
      applyContext(next);
      setView("chat");
      setTurns([turn]);
    });
  }
  function switchHub(hubId: string, sku: string) {
    loadQuestion({ ...selection, hub_id: hubId }, sku);
  }

  function togglePriority() {
    if (busy.current) return;
    const next = { ...selection };
    if (next.priority) delete next.priority;
    else next.priority = "roadside";
    const last = turns.at(-1);
    const sku = last?.answer.quote?.part.sku;
    // Re-run the original question, including any hub constraints, under the new priority.
    if (view === "chat" && last && (sku || last.answer.listings) && !orders.some((o) => o.id === last.id)) {
      loadQuestion(next, last.input, sku);
    } else applyContext(next);
  }

  function removeLine(context: Selection, sku: string) {
    setLines((prev) => prev.filter((item) => lineKey(item.context, item.sku) !== lineKey(context, sku)));
  }
  function addLine(line: OrderLine) {
    if (busy.current) return;
    setLines((prev) => [
      line,
      ...prev.filter((item) => lineKey(item.context, item.sku) !== lineKey(line.context, line.sku)),
    ]);
  }

  function confirm(turn: Turn) {
    const proof = turn.answer.proof;
    if (turn !== turns.at(-1) || !proof || !turn.answer.quote?.canOrder) return;
    void run("Rechecking your quote…", async () => {
      const result = await updateOrder({
        action: "confirm",
        accepted: true,
        context: selection,
        orders,
        quote: proof,
      });
      setOrders(result.orders);
      removeLine(selection, result.order.sku);
      if (result.paymentLink && result.order.status === "pending") {
        window.history.replaceState(null, "", result.paymentLink.url);
        setOverlay({ checkoutId: result.order.id });
      }
    });
  }

  function close() {
    if (window.location.hash.startsWith("#checkout-")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setOverlay(null);
  }

  function settle(paid: boolean) {
    if (!payment) return;
    void run(paid ? "Completing the simulation…" : "Releasing the hold…", async () => {
      const result = await updateOrder(
        paid
          ? {
              action: "mock_payment",
              context: selection,
              orders,
              event: {
                type: "payment.completed",
                order_id: payment.id,
                amount_cents: payment.driver_cents,
                currency: payment.currency,
                company_id: fleet.company_id,
              },
            }
          : { action: "cancel", context: selection, orders, order_id: payment.id },
      );
      setOrders(result.orders);
      close();
      const last = turns.at(-1);
      const sku = last?.answer.quote?.part.sku;
      if (last && sku === payment.sku && !result.orders.some((o) => o.id === last.id)) {
        const refreshed = await askAssistant(sku, selection, result.orders);
        setTurns((previous) =>
          previous.at(-1) === last
            ? [...previous.slice(0, -1), { ...refreshed, input: last.input }]
            : previous,
        );
      }
    });
  }

  function checkout(order: DemoOrder) {
    if (busy.current) return;
    setError("");
    window.history.replaceState(null, "", `#checkout-${order.id}`);
    setOverlay({ checkoutId: order.id });
  }
  const edit = () => {
    if (!busy.current) setOverlay("truck");
  };
  return (
    <>
      {!restored && (
        <div className="sr-only" role="status">
          Loading this fleet’s saved orders…
        </div>
      )}
      <header className="site-header" inert={!restored}>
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
              aria-describedby="order-count"
              title={`${count} active items · ${approvals} awaiting review`}
              onClick={() => setView("orders")}
            >
              <Package size={20} />
              <span>My orders</span>
              <span aria-live="polite" className={`order-count${count ? " has-items" : ""}`}>
                {count}
              </span>
            </button>
            <span id="order-count" className="sr-only" aria-live="polite">
              {approvals} awaiting review
            </span>
          </nav>
          <ThemeButton />
          <button
            type="button"
            className="profile"
            aria-haspopup="dialog"
            disabled={!!status}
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

      <main className="shell" inert={!restored} aria-busy={!restored}>
        {(view === "orders" || turns.length === 0) && (
          <TruckBanner
            fleet={fleet}
            selection={selection}
            busy={!!status}
            onEdit={edit}
            onPriority={togglePriority}
          />
        )}
        {view === "chat" ? (
          <Assistant
            key={`${selection.company_id}/${selection.unit_number}/${selection.hub_id}`}
            fleet={fleet}
            selection={selection}
            turns={turns}
            orders={orders}
            lines={lines}
            onPriority={togglePriority}
            onAdd={addLine}
            onOrders={() => setView("orders")}
            onAsk={ask}
            onBrowse={() => {
              if (!busy.current) setOverlay("catalog");
            }}
            onEdit={edit}
            onSwitchHub={switchHub}
            onConfirm={confirm}
            onCheckout={checkout}
            onClear={clearChat}
            status={status}
            error={payment ? "" : error}
          />
        ) : (
          <OrderHistory
            fleet={fleet}
            orders={orders}
            lines={lines}
            onRemove={(item) => removeLine(item.context, item.sku)}
            onReview={(item) => loadQuestion(item.context, item.sku)}
            status={status}
            onCheckout={checkout}
            onFind={() => {
              clearChat();
              setView("chat");
            }}
          />
        )}
        {view === "orders" && !payment && error && (
          <p className="blocked" role="alert">
            {error}
          </p>
        )}
        <footer>
          <ShieldCheck size={15} /> Demo only. No real orders or payments.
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
              setLines([]);
              setView("chat");
              close();
            }}
          />
        </Dialog>
      )}
      {overlay === "truck" && (
        <Dialog title="Truck details" onClose={close}>
          <TruckForm directory={directory} selection={selection} onClose={close} onApply={applyContext} />
        </Dialog>
      )}
      {overlay === "catalog" && (
        <Dialog title="Parts catalog" onClose={close} drawer>
          <Catalog fleet={fleet} selection={selection} orders={orders} onSelect={(part) => ask(part.sku)} />
        </Dialog>
      )}
      {payment && (
        <Dialog title="Simulated checkout" onClose={close}>
          {error && (
            <p className="blocked" role="alert">
              {error}
            </p>
          )}
          {status && <p role="status">{status}</p>}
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
