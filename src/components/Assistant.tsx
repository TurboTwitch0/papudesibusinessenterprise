import {
  ArrowUpRight,
  Camera,
  ChevronDown,
  LayoutGrid,
  Send,
  SquarePen,
  Package,
  MapPin,
  Zap,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { DemoFleet, Part, Selection } from "@/mock/schema";
import { truckDetails } from "@/mock/selection";
import type { DemoOrder } from "@/mock/simulation";
import type { Turn } from "./api";
import { Dialog } from "./Dialogs";
import { Receipt } from "./Orders";
import { QuoteCard } from "./QuoteCard";
import { AssistantIcon, Roadside } from "./Visuals";
import { Scanner } from "./Scanner";
import { PopularParts, Starters, ListingChoices } from "./PartCards";
import type { DriverTopic, TripRequest } from "@/agent/contracts";
import type { OrderLine } from "@/mock/worklist";

const driverTopics: Record<DriverTopic, string> = {
  map: "Open hub map",
  garage: "Open garage",
  trip: "Open trip planner",
  check: "Start pre-trip check",
  service: "Open service log",
};
function Choices({
  matches,
  onAsk,
  onBrowse,
}: {
  matches: Part[];
  onAsk: (text: string) => void;
  onBrowse: () => void;
}) {
  return (
    <div className="choices">
      <div>
        {matches.map((part) => (
          <button type="button" className="secondary" key={part.sku} onClick={() => onAsk(part.sku)}>
            {part.name} · {part.sku}
          </button>
        ))}
        {!matches.length && (
          <button type="button" className="secondary" onClick={onBrowse}>
            <LayoutGrid size={17} /> Browse all parts
          </button>
        )}
      </div>
    </div>
  );
}

function CounterReply({ turn, stream }: { turn: Turn; stream: boolean }) {
  const { message, references } = turn.answer;
  const words = message.match(/(?:\S+\s*){1,3}/g) ?? [];
  let offset = 0;
  return (
    <div className="counter-reply">
      <div className="reply-label">
        <AssistantIcon />
        Orbit Assistant
      </div>
      <p>
        {stream ? (
          <>
            <span className="sr-only">{message}</span>
            <span aria-hidden="true">
              {words.map((chunk, i) => {
                offset += chunk.length;
                return (
                  <span className="stream-word" key={offset} style={{ animationDelay: `${i * 32}ms` }}>
                    {chunk}
                  </span>
                );
              })}
            </span>
          </>
        ) : (
          message
        )}
      </p>
      {references && references.length > 0 && (
        <div className="source-links">
          {references.map((s) => (
            <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
              {s.title}
              <ArrowUpRight size={13} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function Assistant({
  fleet,
  selection,
  turns,
  orders,
  lines,
  onAdd,
  onOrders,
  onPriority,
  onAsk,
  onBrowse,
  onEdit,
  onSwitchHub,
  onMap,
  onDriver,
  onReview,
  onQuick,
  onDocument,
  onCheckout,
  onClear,
  status,
  error,
}: {
  fleet: DemoFleet;
  selection: Selection;
  turns: Turn[];
  orders: DemoOrder[];
  lines: OrderLine[];
  onAdd: (line: OrderLine) => void;
  onOrders: () => void;
  onPriority: () => void;
  onAsk: (text: string, photo?: string) => void;
  onBrowse: () => void;
  onEdit: () => void;
  onSwitchHub: (hubId: string, sku: string) => void;
  onMap: (sku: string) => void;
  onDriver: (topic: DriverTopic, trip?: TripRequest) => void;
  onReview: (turn: Turn) => void;
  onQuick: (part: Part, details?: boolean) => void;
  onDocument: (order: DemoOrder, archived?: boolean) => void;
  onCheckout: (order: DemoOrder) => void;
  onClear: () => void;
  error: string;
  status: string;
}) {
  const [draft, setDraft] = useState("");
  const [scan, setScan] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const { truck, hub } = truckDetails(fleet, selection);
  const last = turns.at(-1);
  const currentQuote = last?.answer.quote;
  useEffect(() => {
    if (!last || !log.current) return;
    const latest = log.current.lastElementChild as HTMLElement;
    log.current.scrollTop = latest.offsetTop;
    if (
      log.current.scrollHeight === log.current.clientHeight &&
      (latest.offsetTop > 0 || latest.getBoundingClientRect().bottom > window.innerHeight - 64)
    ) {
      latest.scrollIntoView({ block: "start" });
    } else {
      window.scrollTo(0, 0);
    }
  }, [last]);

  function scanPart(code: string, photo?: string) {
    setScan(false);
    submit(
      `${photo ? "Photo lookup · " : ""}Will ${code} fit unit #${truck.unit_number}, and what will I pay?`,
      photo,
    );
  }

  function submit(text: string, photo?: string) {
    if (!text.trim() || status) return;
    onAsk(text.trim(), photo);
    setDraft("");
    input.current?.blur();
  }

  return (
    <section
      className={last ? "panel assistant chatting" : "assistant start-screen"}
      aria-label="Parts assistant"
    >
      {!last ? (
        <PopularParts
          fleet={fleet}
          selection={selection}
          orders={orders}
          onAsk={submit}
          onBrowse={onBrowse}
          onQuick={onQuick}
          busy={!!status}
        />
      ) : (
        <>
          <div className="section-head chat-header">
            <h1 className="sr-only">Parts assistant</h1>
            <button type="button" className="chat-truck" aria-haspopup="dialog" onClick={onEdit}>
              <AssistantIcon />
              <span>
                <strong>
                  {truck.year} {truck.make} {truck.model} <ChevronDown size={16} />
                </strong>
                <small>
                  Unit #{truck.unit_number} · {fleet.name} · {hub.name}
                </small>
              </span>
              <span className="sr-only">Change truck, fleet or pickup hub</span>
            </button>
            <Roadside active={!!selection.priority} onChange={onPriority} busy={!!status} />
            <button
              type="button"
              className="text-button"
              aria-label="New chat"
              title="New chat"
              onClick={() => {
                onClear();
                setDraft("");
              }}
            >
              <SquarePen size={18} /> <span className="new-chat-label">New chat</span>
            </button>
          </div>
          {/* biome-ignore lint/a11y/noNoninteractiveTabindex: A scrollable log needs keyboard focus for arrow-key scrolling. */}
          <div className="conversation" role="log" ref={log} tabIndex={0} aria-label="Conversation">
            {turns.map((turn) => {
              const order = orders.find((item) => item.id === (turn.answer.orderId ?? turn.id));
              const topic = turn.answer.topic;
              return (
                <div key={turn.id} className="exchange">
                  <div className="request">
                    {turn.photo && (
                      <Image
                        src={turn.photo}
                        alt="Selected part photo"
                        unoptimized
                        width={120}
                        height={72}
                      />
                    )}
                    {turn.input}
                  </div>
                  <CounterReply turn={turn} stream={last === turn} />
                  {order ? (
                    <Receipt
                      fleet={fleet}
                      order={order}
                      onCheckout={onCheckout}
                      onDocument={onDocument}
                      busy={!!status}
                    />
                  ) : turn === last && currentQuote ? (
                    <QuoteCard
                      fleet={fleet}
                      quote={currentQuote}
                      orders={orders}
                      lines={lines}
                      onAdd={onAdd}
                      onOrders={onOrders}
                      answer={turn.answer}
                      busy={Boolean(status)}
                      onRefresh={() => submit(currentQuote.part.sku)}
                      onSwitchHub={onSwitchHub}
                      onMap={onMap}
                      onReview={() => onReview(turn)}
                      onQuick={onQuick}
                      onEdit={onEdit}
                    />
                  ) : turn === last && turn.answer.listings?.length ? (
                    <ListingChoices
                      answer={turn.answer}
                      fleet={fleet}
                      onAsk={submit}
                      lines={lines}
                      onAdd={onAdd}
                      onOrders={onOrders}
                      busy={!!status}
                    />
                  ) : turn === last && !topic ? (
                    <Choices
                      matches={fleet.parts.filter((p) => turn.answer.options.includes(p.sku))}
                      onAsk={submit}
                      onBrowse={onBrowse}
                    />
                  ) : turn.answer.quote ? (
                    <button
                      type="button"
                      className="past-quote"
                      disabled={!!status}
                      onClick={() => submit(turn.answer.quote?.part.sku ?? "")}
                    >
                      {turn.answer.quote.part.name} · Refresh quote <ArrowUpRight size={15} />
                    </button>
                  ) : null}
                  {turn === last && topic && (
                    <div className="choices">
                      <div>
                        {topic in driverTopics && (
                          <button
                            type="button"
                            className="primary"
                            onClick={() => onDriver(topic as DriverTopic, turn.answer.trip)}
                          >
                            {driverTopics[topic as DriverTopic]} <ArrowUpRight size={17} />
                          </button>
                        )}
                        {topic === "orders" && (
                          <button type="button" className="secondary" onClick={onOrders}>
                            <Package size={16} />
                            View My orders
                          </button>
                        )}
                        {topic === "roadside" && !selection.priority && (
                          <button
                            type="button"
                            className="secondary"
                            disabled={!!status}
                            onClick={onPriority}
                          >
                            <Zap size={16} />
                            Switch to Roadside
                          </button>
                        )}
                        {topic === "limits" ? (
                          <button
                            type="button"
                            className="secondary"
                            onClick={() => submit("Which parts require approval?")}
                          >
                            <ShieldCheck size={16} />
                            Show parts requiring approval
                          </button>
                        ) : (
                          topic !== "orders" &&
                          !(topic in driverTopics) && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() =>
                                submit(`Check ${hub.name.split(",")[0]} hub pickup availability`)
                              }
                            >
                              <MapPin size={16} />
                              Check hub stock
                            </button>
                          )
                        )}
                        <button type="button" className="secondary" onClick={onBrowse}>
                          <LayoutGrid size={16} />
                          Browse all parts
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className={last ? "chat-input" : "assistant-dock panel"}>
        {!last && (
          <div className="guidance">
            <span className="guide-label">
              <AssistantIcon /> Ask the assistant
            </span>
            <Starters fleet={fleet} selection={selection} busy={!!status} onAsk={submit} />
          </div>
        )}
        {status && (
          <div className="assistant-busy" role="status">
            <span className="skeleton-box" />
            <span>
              {status}
              <span className="skeleton-bar" />
            </span>
          </div>
        )}
        {error && (
          <p role="alert" className="blocked">
            {error}
          </p>
        )}
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <button
            type="button"
            className="icon-button browse-button"
            aria-label="Browse catalog"
            title="Browse catalog"
            aria-haspopup="dialog"
            disabled={!!status}
            onClick={onBrowse}
          >
            <LayoutGrid size={21} />
          </button>
          <input
            aria-label="Ask about a part or SKU"
            ref={input}
            maxLength={240}
            autoComplete="off"
            readOnly={!!status}
            placeholder="Ask about a part or SKU…"
            enterKeyHint="send"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="button"
            className="icon-button camera-button"
            title="Scan a part label or choose a photo"
            aria-label="Scan a part or upload a photo"
            aria-haspopup="dialog"
            disabled={!!status}
            onClick={() => setScan(true)}
          >
            <Camera size={22} />
          </button>
          <button
            type="submit"
            className="send"
            aria-label="Send message"
            disabled={!draft.trim() || !!status}
          >
            <Send size={21} strokeWidth={2.2} />
          </button>
        </form>
      </div>
      {scan && (
        <Dialog title="Scan a part" onClose={() => setScan(false)}>
          <Scanner fleet={fleet} onSelect={scanPart} />
        </Dialog>
      )}
    </section>
  );
}
