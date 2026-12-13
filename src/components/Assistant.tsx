import { ArrowUpRight, ChevronDown, LayoutGrid, Send, SquarePen } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DemoFleet, Part, Selection } from "@/mock/schema";
import { truckDetails } from "@/mock/selection";
import { type DemoOrder, fitsTruck, inventory, money } from "@/mock/simulation";
import type { Turn } from "./api";
import { Dialog } from "./Dialogs";
import { QuoteCard, Receipt } from "./Orders";
import { AssistantIcon, PartPhoto } from "./Visuals";

function Welcome({
  fleet,
  selection,
  orders,
  onAsk,
  onBrowse,
}: {
  fleet: DemoFleet;
  selection: Selection;
  orders: DemoOrder[];
  onAsk: (text: string) => void;
  onBrowse: () => void;
}) {
  const { truck } = truckDetails(fleet, selection);
  const [showQuestions, setShowQuestions] = useState(false);
  return (
    <>
      <div className="welcome">
        <AssistantIcon />
        <div>
          <h1>What part do you need?</h1>
          <p>
            Check fit, stock and fleet coverage.{" "}
            <button
              type="button"
              className="try-question"
              aria-haspopup="dialog"
              onClick={() => setShowQuestions(true)}
            >
              Try a question <ArrowUpRight size={15} />
            </button>
          </p>
        </div>
      </div>
      {showQuestions && (
        <Dialog title="Try a question" onClose={() => setShowQuestions(false)}>
          <div className="stack question-list">
            <p>
              Check {fleet.name}’s catalog for unit #{truck.unit_number}.
            </p>
            {[
              "Which parts are fully covered?",
              "Which parts are in stock?",
              "Which parts require approval?",
              "Where can I pick up a battery?",
            ].map((question) => (
              <button
                type="button"
                className="secondary"
                key={question}
                onClick={() => {
                  setShowQuestions(false);
                  onAsk(question);
                }}
              >
                {question} <ArrowUpRight size={17} />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      <div className="section-head popular-head">
        <h2>Popular parts</h2>
        <button type="button" className="text-button" onClick={onBrowse} aria-haspopup="dialog">
          <LayoutGrid size={16} /> Browse all parts
        </button>
      </div>
      <div className="popular-parts">
        {fleet.parts.slice(0, 4).map((part) => {
          const stock = inventory(part, selection, orders).available;
          const fits = fitsTruck(part, truck);
          const detail = !fits ? "Doesn’t fit" : stock ? `${stock} in stock` : "Out of stock";
          return (
            <button key={part.sku} type="button" className="part-card" onClick={() => onAsk(part.name)}>
              <PartPhoto part={part} />
              <span className="tile-label">
                <strong>{part.name}</strong>
                <span className="tile-info">
                  <span>{money(part.price_cents)}</span>
                  <span className={stock && fits ? "good" : "warning"}>{detail}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function Choices({
  message,
  matches,
  onAsk,
  onBrowse,
}: {
  message: string;
  matches: Part[];
  onAsk: (text: string) => void;
  onBrowse: () => void;
}) {
  return (
    <div className="choices">
      <p>{message}</p>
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

export function Assistant({
  fleet,
  selection,
  turns,
  orders,
  onAsk,
  onBrowse,
  onEdit,
  onSwitchHub,
  onConfirm,
  onCheckout,
  onClear,
  status,
  error,
}: {
  fleet: DemoFleet;
  selection: Selection;
  turns: Turn[];
  orders: DemoOrder[];
  onAsk: (text: string) => void;
  onBrowse: () => void;
  onEdit: () => void;
  onSwitchHub: (hubId: string, sku: string) => void;
  onConfirm: (turn: Turn) => void;
  onCheckout: (order: DemoOrder) => void;
  onClear: () => void;
  error: string;
  status: string;
}) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const { truck, hub } = truckDetails(fleet, selection);
  const last = turns.at(-1);
  const currentQuote = last?.answer.quote;
  useEffect(() => {
    if (!last || !log.current) return;
    const latest = log.current.lastElementChild as HTMLElement;
    log.current.scrollTop = latest.offsetTop;
    if (log.current.scrollHeight === log.current.clientHeight && latest.offsetTop > 0) {
      latest.scrollIntoView({ block: "start" });
    } else {
      window.scrollTo(0, 0);
    }
  }, [last]);

  function submit(text: string) {
    if (!text.trim() || status) return;
    onAsk(text.trim());
    setDraft("");
    input.current?.blur();
  }

  return (
    <section className={`panel assistant${last ? " chatting" : ""}`} aria-label="Parts assistant">
      {!last ? (
        <Welcome fleet={fleet} selection={selection} orders={orders} onAsk={submit} onBrowse={onBrowse} />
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
              const order = orders.find((item) => item.id === turn.id);
              return (
                <div key={turn.id} className="exchange">
                  <div className="request">{turn.input}</div>
                  {order ? (
                    <Receipt fleet={fleet} order={order} onCheckout={onCheckout} />
                  ) : turn === last && currentQuote ? (
                    <QuoteCard
                      fleet={fleet}
                      quote={currentQuote}
                      orders={orders}
                      answer={turn.answer}
                      busy={Boolean(status)}
                      onRefresh={() => submit(currentQuote.part.sku)}
                      onSwitchHub={onSwitchHub}
                      onConfirm={() => onConfirm(turn)}
                      onEdit={onEdit}
                    />
                  ) : turn === last ? (
                    <Choices
                      message={turn.answer.message}
                      matches={fleet.parts.filter((p) => turn.answer.options.includes(p.sku))}
                      onAsk={submit}
                      onBrowse={onBrowse}
                    />
                  ) : (
                    <p className="past-turn">
                      {turn.answer.quote
                        ? `${turn.answer.quote.part.name} · ${turn.answer.quote.part.sku} · Quote closed`
                        : turn.answer.message}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {status && (
        <p className="request-status" role="status">
          {status}
        </p>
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
          type="submit"
          className="send"
          aria-label="Send message"
          disabled={!draft.trim() || !!status}
        >
          <Send size={21} strokeWidth={2.2} />
        </button>
      </form>
    </section>
  );
}
