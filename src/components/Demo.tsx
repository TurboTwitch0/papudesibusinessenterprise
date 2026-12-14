"use client";
import {
  ChevronDown,
  Clock3,
  Map as MapIcon,
  MapPin,
  Warehouse,
  MessageSquareText,
  Moon,
  Package,
  ShieldCheck,
  Sun,
  Truck,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DemoFleet, FleetOption, Selection, Part, Truck as Rig } from "@/mock/schema";
import { requiredRecord, truckDetails } from "@/mock/selection";
import { type DemoOrder, type OrderDetails, quotePart } from "@/mock/simulation";
import { city, type OrderLine } from "@/mock/worklist";
import { Assistant } from "./Assistant";
import { askAssistant, type Turn, updateOrder } from "./api";
import { Catalog, DemoSettings, Dialog, MockCheckout, TruckForm } from "./Dialogs";
import { Garage, RoadTools, type LogTab } from "./Garage";
import { HubNetwork, type HubView } from "./HubNetwork";
import { useDriverBook } from "./useDriverBook";
import { UnitLog } from "./UnitLog";
import type { DriverTopic, TripRequest } from "@/agent/contracts";
import { OrderDrawer } from "./OrderDrawer";
import { OrderDocument, OrderHistory } from "./Orders";
import { useLedger } from "./useLedger";
import { TruckBanner, Wordmark } from "./Visuals";

type DemoProps = { fleet: DemoFleet; selection: Selection; directory: FleetOption[] };
type View = "chat" | "orders" | "garage" | HubView;
function linkedView(): View {
  switch (window.location.hash) {
    case "#orders":
      return "orders";
    case "#garage":
      return "garage";
    case "#hubs":
      return "hubs";
    case "#trip":
      return "trip";
    default:
      return "chat";
  }
}
type Quick = { kind: "quick"; sku: string; turn?: Turn; expanded: boolean };
type Overlay =
  | "settings"
  | "truck"
  | "catalog"
  | "hub"
  | Quick
  | { kind: "payment" | "document"; id: string; archived?: boolean }
  | null;
function contextOf({ company_id, unit_number, hub_id, priority }: Selection): Selection {
  return { company_id, unit_number, hub_id, ...(priority ? { priority } : {}) };
}
function priorityFor(current: Selection) {
  const next = { ...current };
  if (next.priority) delete next.priority;
  else next.priority = "roadside";
  return next;
}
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
  const [view, setView] = useState<View>("chat");
  const [log, setLog] = useState<{ truck: Rig; tab: LogTab } | null>(null);
  const [sku, setSku] = useState("");
  const [requestedTrip, setTrip] = useState<TripRequest>();
  const [mapKey, setMapKey] = useState(0);
  const tools = useDriverBook(fleet);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const ledger = useLedger(fleet);
  const { orders, lines, archived, restored } = ledger;
  const { truck, hub } = truckDetails(fleet, selection);
  const approvals =
    lines.filter((l) => l.action !== "saved").length + orders.filter((o) => o.status === "review").length;
  const count = lines.length + orders.filter((o) => o.status !== "cancelled" && !o.received_at).length;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const busy = useRef<{ preview?: AbortController } | null>(null);
  // A dismissed lookup must not block a different unit or clear its next request.
  // Order mutations always finish, even if the user navigates away.
  const cancelPreview = useCallback(() => {
    const preview = busy.current?.preview;
    if (!preview) return;
    preview.abort();
    busy.current = null;
    setStatus("");
  }, []);
  const generation = useRef(0);
  const object = overlay && typeof overlay === "object" ? overlay : null;
  const quick = object?.kind === "quick" ? object : null;
  const current =
    object && object.kind !== "quick"
      ? (object.archived ? archived : orders).find((o) => o.id === object.id)
      : null;
  const payment = object?.kind === "payment" && current?.status === "pending" ? current : null;
  const doc = current && object?.kind === "document" ? current : null;
  const opened = useRef(false);

  useEffect(() => {
    if (!restored || opened.current) return;
    opened.current = true;
    const id = window.location.hash.match(/^#checkout-([0-9A-F]{8})$/)?.[1];
    if (id && orders.some((o) => o.id === id && o.status === "pending")) {
      setView("orders");
      setOverlay({ kind: "payment", id });
    } else setView(linkedView());
  }, [restored, orders]);

  useEffect(() => {
    const open = () => {
      if (window.location.hash.startsWith("#checkout-")) return;
      cancelPreview();
      setOverlay(null);
      setLog(null);
      setSku("");
      setTrip(undefined);
      setView(linkedView());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [cancelPreview]);
  function navigate(page: View) {
    const hash = page === "chat" ? "" : `#${page}`;
    if (window.location.hash !== hash && !window.location.hash.startsWith("#checkout-"))
      window.history.replaceState(null, "", window.location.pathname + window.location.search + hash);
    setView(page);
    window.scrollTo(0, 0);
  }
  function openMap(mode: HubView = "hubs", part = "", pair?: TripRequest) {
    if (busy.current) return;
    close();
    setSku(part);
    setTrip(pair);
    setMapKey((k) => k + 1);
    navigate(mode);
  }
  function openLog(t: Rig, tab: LogTab) {
    if (busy.current) return;
    close();
    setLog({ truck: t, tab });
  }
  function changeUnit(t: Rig): Selection {
    return t.unit_number === selection.unit_number
      ? selection
      : { ...selection, unit_number: t.unit_number, hub_id: t.home_hub };
  }
  function driverAction(topic: DriverTopic, pair?: TripRequest) {
    if (topic === "garage") navigate("garage");
    else if (topic === "check" || topic === "service") openLog(truck, topic);
    else openMap(topic === "map" ? "hubs" : "trip", "", pair);
  }

  const close = () => {
    cancelPreview();
    if (window.location.hash.startsWith("#checkout-")) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    setOverlay(null);
    setError("");
  };
  useEffect(() => {
    if (object?.kind === "payment" && !payment && !status) {
      if (window.location.hash.startsWith("#checkout-"))
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setOverlay(current ? { kind: "document", id: current.id } : null);
    } else if (object?.kind === "document" && !doc && !status) setOverlay(null);
  }, [object?.kind, payment, doc, status, current]);

  async function run(label: string, operation: () => Promise<void>, preview?: AbortController) {
    if (busy.current || !restored) return;
    const task = { preview };
    busy.current = task;
    setError("");
    setStatus(label);
    try {
      await operation();
    } catch (e) {
      if (busy.current === task)
        setError(e instanceof Error ? e.message : "Could not reach the assistant. Please try again.");
    } finally {
      if (busy.current === task) {
        busy.current = null;
        setStatus("");
      }
    }
  }

  function ask(input: string, photo?: string) {
    if (busy.current) return;
    const version = generation.current;
    close();
    navigate("chat");
    void run("Checking your fleet’s catalog and policy…", async () => {
      const previous = turns.findLast((turn) => !!turn.answer.quote)?.answer.quote?.part.sku;
      const next = await askAssistant(input, selection, orders, previous);
      if (version === generation.current) setTurns((prev) => [...prev, photo ? { ...next, photo } : next]);
    });
  }
  function clearChat() {
    generation.current++;
    setTurns([]);
    setError("");
  }
  function applyContext(next: Selection) {
    window.history.replaceState(
      null,
      "",
      `/?${new URLSearchParams(next)}${view === "chat" ? "" : `#${view}`}`,
    );
    setSelection(next);
    setOverlay(null);
    clearChat();
  }
  function loadQuestion(next: Selection, question: string, previousSku?: string) {
    if (next.company_id !== fleet.company_id || !fleet.hubs.some((h) => h.hub_id === next.hub_id)) return;
    const version = generation.current;
    void run("Checking hub inventory…", async () => {
      const turn = await askAssistant(question, next, orders, previousSku);
      if (version !== generation.current) return;
      applyContext(next);
      navigate("chat");
      setTurns([turn]);
    });
  }
  function togglePriority() {
    if (busy.current) return;
    const next = priorityFor(selection);
    const last = turns.at(-1);
    const sku = last?.answer.quote?.part.sku;
    if (
      view === "chat" &&
      last &&
      (sku || last.answer.listings || last.answer.topic === "roadside") &&
      !orders.some((o) => o.id === last.id)
    )
      loadQuestion(next, last.input, sku);
    else applyContext(next);
  }
  function quickOrder(part: Part, expanded = false, next = selection, turn?: Turn) {
    if (busy.current) return;
    if (next !== selection) applyContext(next);
    const sheet: Quick = { kind: "quick", sku: part.sku, expanded, turn };
    setOverlay(sheet);
    setError("");
    if (turn) return;
    const preview = new AbortController();
    void run(
      "Checking fit, price and stock…",
      async () => {
        const fresh = await askAssistant(part.sku, next, orders, undefined, preview.signal);
        if (fresh.answer.quote?.part.sku !== part.sku)
          throw new Error("Unable to verify this part. Check the truck and SKU.");
        setOverlay((active) => (active === sheet ? { ...sheet, turn: fresh } : active));
      },
      preview,
    );
  }
  function savedLine(line: OrderLine) {
    const part = requiredRecord(fleet.parts.find((p) => p.sku === line.sku));
    if (line.action === "vin") loadQuestion(line.context, part.sku);
    else quickOrder(part, false, line.context);
  }
  function showOrders() {
    close();
    navigate("orders");
  }
  function documentFor(order: DemoOrder, archived = false) {
    close();
    setOverlay({ kind: "document", id: order.id, archived });
  }
  function confirm(turn: Turn, details: OrderDetails) {
    const proof = details.mode === "order" ? turn.answer.proof : turn.answer.reviewProof;
    if (!proof || quick?.turn !== turn || !turn.answer.quote) return;
    void run(details.mode === "order" ? "Rechecking your quote…" : "Submitting the request…", async () => {
      const result = await ledger.change((current) =>
        updateOrder({
          action: "confirm",
          accepted: true,
          context: selection,
          orders: current,
          quote: proof,
          ...details,
        }),
      );
      if (result.paymentLink && result.order.status === "pending") {
        window.history.replaceState(null, "", result.paymentLink.url);
        setOverlay({ kind: "payment", id: result.order.id });
      } else documentFor(result.order);
    });
  }
  function settle(order: DemoOrder, paid: boolean) {
    const amount = order.driver_cents;
    if (paid && amount === null) return;
    void run(paid ? "Completing the simulation…" : "Updating the order…", async () => {
      const context = contextOf(order);
      const result = await ledger.change((current) =>
        updateOrder(
          paid && amount !== null
            ? {
                action: "mock_payment",
                context,
                orders: current,
                event: {
                  type: "payment.completed",
                  order_id: order.id,
                  amount_cents: amount,
                  currency: order.currency,
                  company_id: fleet.company_id,
                },
              }
            : { action: "cancel", context, orders: current, order_id: order.id },
        ),
      );
      documentFor(result.order);
    });
  }
  function reorder(order: DemoOrder) {
    if (busy.current || order.status !== "confirmed") return;
    const part = requiredRecord(fleet.parts.find((p) => p.sku === order.sku));
    quickOrder(part, false, contextOf(order));
  }
  function receive(order: DemoOrder, code?: string) {
    if (busy.current || order.status !== "confirmed" || order.received_at) return;
    void run("Recording receipt…", async () => {
      const result = await ledger.change((current) =>
        updateOrder({
          action: "receive",
          accepted: true,
          order_id: order.id,
          context: contextOf(order),
          orders: current,
          ...(code ? { pickup_code: code } : {}),
        }),
      );
      documentFor(result.order);
    });
  }
  function checkout(order: DemoOrder) {
    if (busy.current || order.status !== "pending") return;
    setError("");
    window.history.replaceState(null, "", `#checkout-${order.id}`);
    setOverlay({ kind: "payment", id: order.id });
  }
  const edit = () => {
    if (!busy.current) setOverlay("truck");
  };
  function reset(keep: boolean) {
    void run("Updating your local session…", async () => {
      await ledger.clear(keep);
      clearChat();
      if (!keep) tools.reset();
      navigate(keep ? "orders" : "chat");
      close();
    });
  }
  const q = quick && requiredRecord(quotePart(fleet, selection, quick.sku, orders));
  const syncLabel = !restored ? "Syncing" : ledger.volatile ? "Local" : "Live";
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
              navigate("chat");
              clearChat();
            }}
          >
            <Wordmark />
          </button>
          <nav aria-label="Main navigation">
            <button
              type="button"
              aria-current={view === "chat" ? "page" : undefined}
              onClick={() => navigate("chat")}
            >
              <MessageSquareText size={19} /> Assistant
            </button>
            <button
              type="button"
              aria-current={view === "garage" ? "page" : undefined}
              disabled={!!status}
              onClick={() => navigate("garage")}
            >
              <Warehouse size={19} /> Garage
            </button>
            <button
              type="button"
              aria-current={view === "hubs" || view === "trip" ? "page" : undefined}
              disabled={!!status}
              onClick={() => openMap()}
            >
              <MapIcon size={19} /> Hub map
            </button>
            <button
              type="button"
              aria-current={view === "orders" ? "page" : undefined}
              aria-describedby="order-count"
              title={`${count} active items · ${approvals} awaiting review`}
              onClick={showOrders}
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
            className="mode hub-live"
            data-live={syncLabel === "Live"}
            aria-haspopup="dialog"
            title="View hub details and local inventory sync"
            disabled={!!status}
            onClick={() => setOverlay("hub")}
          >
            <span className="live-dot" />
            {city(hub)} Hub · {syncLabel}
          </button>
          <button
            type="button"
            className="profile"
            aria-haspopup="dialog"
            aria-expanded={overlay === "settings"}
            disabled={!!status}
            onClick={() => setOverlay("settings")}
          >
            <span className="avatar">JD</span>
            <span className="sr-only">Open settings for Jordan Davis</span>
            <ChevronDown size={16} strokeWidth={2.25} />
          </button>
        </div>
      </header>
      <main className="shell" inert={!restored} aria-busy={!restored}>
        {(ledger.volatile || tools.volatile) && (
          <p role="status" className="blocked">
            Browser storage is unavailable. Changes will last only until this page is closed or refreshed.
          </p>
        )}
        {(view === "orders" || (view === "chat" && turns.length === 0)) && (
          <TruckBanner
            fleet={fleet}
            selection={selection}
            busy={!!status}
            onEdit={edit}
            onHub={() => setOverlay("hub")}
            onPriority={togglePriority}
          />
        )}
        {view === "garage" ? (
          <Garage
            fleet={fleet}
            selection={selection}
            book={tools.book}
            onEdit={edit}
            onLog={openLog}
            onUse={(t) => {
              applyContext(changeUnit(t));
              navigate("chat");
            }}
          />
        ) : view === "hubs" || view === "trip" ? (
          <HubNetwork
            requestedTrip={requestedTrip}
            key={mapKey}
            mode={view}
            fleet={fleet}
            selection={selection}
            orders={orders}
            tools={tools}
            sku={sku}
            busy={!!status}
            onEdit={edit}
            onMode={(mode, part) => {
              setSku(part);
              navigate(mode);
            }}
            onUse={(h, part) => {
              const next = { ...selection, hub_id: h.hub_id };
              if (part) quickOrder(part, false, next);
              else {
                applyContext(next);
                navigate("chat");
              }
            }}
          />
        ) : view === "chat" ? (
          <Assistant
            key={`${selection.company_id}/${selection.unit_number}/${selection.hub_id}`}
            fleet={fleet}
            selection={selection}
            turns={turns}
            orders={orders}
            lines={lines}
            onPriority={togglePriority}
            onAdd={ledger.addLine}
            onOrders={showOrders}
            onAsk={ask}
            onBrowse={() => {
              if (!busy.current) setOverlay("catalog");
            }}
            onEdit={edit}
            onDriver={driverAction}
            onMap={(part) => openMap("hubs", part)}
            onSwitchHub={(id, sku) => loadQuestion({ ...selection, hub_id: id }, sku)}
            onReview={(turn) => {
              if (turn.answer.quote) quickOrder(turn.answer.quote.part, false, selection, turn);
            }}
            onQuick={quickOrder}
            onDocument={documentFor}
            onCheckout={checkout}
            onClear={clearChat}
            status={overlay ? "" : status}
            error={overlay ? "" : error}
          />
        ) : (
          <OrderHistory
            onReorder={reorder}
            fleet={fleet}
            orders={orders}
            archived={archived}
            lines={lines}
            onRemove={(item) => ledger.removeLine(item.context, item.sku)}
            onReview={savedLine}
            status={overlay ? "" : status}
            onCheckout={checkout}
            onDocument={documentFor}
            onFind={() => {
              clearChat();
              navigate("chat");
            }}
          />
        )}
        {view === "orders" && !overlay && error && (
          <p className="blocked" role="alert">
            {error}
          </p>
        )}
        {view === "chat" && !turns.length && (
          <RoadTools
            fleet={fleet}
            selection={selection}
            book={tools.book}
            onLog={openLog}
            onPlan={() => openMap("trip")}
          />
        )}
        <footer>
          <ShieldCheck size={15} />
          Fleet simulation · Local stock only. No real orders, charges or dispatch.
        </footer>
      </main>

      {log && (
        <UnitLog
          truck={log.truck}
          initial={log.tab}
          fleet={fleet}
          tools={tools}
          onClose={() => setLog(null)}
          onPart={(t, p) => {
            setLog(null);
            quickOrder(p, true, changeUnit(t));
          }}
        />
      )}
      {overlay === "settings" && (
        <Dialog title="Driver profile" onClose={close} variant="profile-menu" locked={!!status}>
          {error && (
            <p className="blocked" role="alert">
              {error}
            </p>
          )}
          <DemoSettings
            fleet={fleet}
            onEdit={edit}
            canArchive={!!orders.length}
            onArchive={() => reset(true)}
            onReset={() => reset(false)}
          />
        </Dialog>
      )}
      {overlay === "hub" && (
        <Dialog title={`${city(hub)} Distribution Hub`} onClose={close} variant="hub-popover">
          <div className="stack">
            <p className="hub-info">
              <MapPin size={17} />
              {hub.address} · {hub.name}
            </p>
            <p className="hub-info">
              <Clock3 size={17} />
              {hub.pickup_minutes} min pickup · {hub.express_minutes} min courier
            </p>
            <p>{hub.instructions}</p>
            <div className="unit-summary">
              <strong>{ledger.volatile ? "Local session" : "Live sync on this device"}</strong>
              <small>
                Sample inventory refreshes after orders, holds and cancellations
                {ledger.volatile ? "." : " across browser tabs."} No external warehouse feed.
              </small>
              {ledger.synced && (
                <small>Last checked {new Date(ledger.synced).toLocaleTimeString("en-US")}</small>
              )}
            </div>
            <button type="button" className="primary" onClick={edit}>
              <Truck size={17} />
              Change truck or hub
            </button>
            <button type="button" className="secondary" onClick={() => openMap()}>
              <MapIcon size={17} />
              Open hub map
            </button>
          </div>
        </Dialog>
      )}
      {overlay === "truck" && (
        <Dialog title="Truck details" onClose={close}>
          <TruckForm
            directory={directory}
            selection={selection}
            onClose={close}
            onApply={(next) => {
              applyContext(next);
              if (view !== "orders") navigate("chat");
            }}
          />
        </Dialog>
      )}
      {overlay === "catalog" && (
        <Dialog title="Parts catalog" onClose={close} drawer>
          <Catalog
            fleet={fleet}
            selection={selection}
            orders={orders}
            onSelect={(part, reference) => ask(reference ?? part.sku)}
          />
        </Dialog>
      )}
      {quick && q && (
        <Dialog
          title={q.fits ? "Quick Order" : "Check fitment"}
          onClose={close}
          drawer
          variant="order-drawer"
          locked={!!status && !!quick.turn}
        >
          <OrderDrawer
            fleet={fleet}
            orders={orders}
            q={q}
            expanded={quick.expanded}
            turn={quick.turn}
            status={status}
            error={error}
            busy={!!status}
            onReview={(part) => quickOrder(part, quick.expanded)}
            onRoadside={() => quickOrder(q.part, quick.expanded, priorityFor(selection))}
            onAsk={() =>
              ask(`Check ${q.part.sku} for unit #${q.unit_number}. Does it fit and what will I pay?`)
            }
            onMap={() => openMap("hubs", q.part.sku)}
            onSwitchHub={(hub_id) => quickOrder(q.part, quick.expanded, { ...selection, hub_id })}
            onSubmit={confirm}
            onOrders={showOrders}
            onEdit={edit}
          />
        </Dialog>
      )}
      {payment && (
        <Dialog title="Simulated checkout" onClose={close} locked={!!status}>
          {error && (
            <p className="blocked" role="alert">
              {error}
            </p>
          )}
          {status && <p role="status">{status}</p>}
          <MockCheckout
            fleet={fleet}
            order={payment}
            onPay={() => settle(payment, true)}
            onCancel={() => settle(payment, false)}
          />
        </Dialog>
      )}
      {doc && object?.kind === "document" && (
        <Dialog
          key={doc.received_at ?? doc.status}
          title={
            doc.received_at
              ? "Order completed"
              : doc.status === "confirmed"
                ? "Order confirmed"
                : doc.status === "review"
                  ? "Request submitted"
                  : "Order details"
          }
          onClose={close}
          drawer
          variant="order-drawer printable"
          locked={!!status}
        >
          <OrderDocument
            onReorder={reorder}
            onReceive={receive}
            fleet={fleet}
            order={doc}
            archived={object.archived}
            busy={!!status}
            onWithdraw={(o) => settle(o, false)}
            onOrders={showOrders}
            onCheckout={checkout}
            error={error}
          />
        </Dialog>
      )}
    </>
  );
}
