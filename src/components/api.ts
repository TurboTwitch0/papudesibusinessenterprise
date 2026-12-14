import type { AssistantAnswer, ChatInput, ChatResponse, OrderResult } from "@/agent/contracts";
import type { Selection } from "@/mock/schema";
import type { DemoOrder } from "@/mock/simulation";

async function request(body: ChatInput, cancel?: AbortSignal): Promise<ChatResponse> {
  let response: Response;
  try {
    const timeout = AbortSignal.timeout(12000);
    response = await fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: cancel && AbortSignal.any ? AbortSignal.any([cancel, timeout]) : timeout,
    });
  } catch {
    throw new Error("Connection interrupted. Reconnect and try again. No live order or payment was made.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(data?.error ?? "The assistant is temporarily unavailable. Try again.");
  return data;
}

// A small in-memory photo preview belongs to the UI only. It never enters the request or order history.
export type Turn = { id: string; input: string; answer: AssistantAnswer; photo?: string };

export async function askAssistant(
  input: string,
  context: Selection,
  orders: DemoOrder[],
  previous_sku?: string,
  cancel?: AbortSignal,
): Promise<Turn> {
  const answer = await request({ action: "ask", context, orders, message: input, previous_sku }, cancel);
  if (answer.kind !== "answer") throw new Error("The assistant returned an unexpected response.");
  const id =
    answer.proof?.id ??
    answer.reviewProof?.id ??
    `reply-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
  return { id, input, answer };
}

export async function updateOrder(input: Exclude<ChatInput, { action: "ask" }>): Promise<OrderResult> {
  const result = await request(input);
  if (result.kind !== "order") throw new Error("The demo order could not be updated.");
  return result;
}
