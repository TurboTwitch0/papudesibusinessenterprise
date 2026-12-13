import "server-only";
import { data } from "../mock/data";
import { mockEnabled, selectDemo } from "../mock/fixtures";
import { requestSchema } from "./contracts";
import { DemoError, orchestrate } from "./orchestrator";
import { type ProviderEnv, providerConfig } from "./provider";
import { sessionFor } from "./session";

export type AppEnv = ProviderEnv & { USE_MOCK_DATA?: string; MOCK_SIGNING_SECRET?: string };
const limit = 64 * 1024;

async function readRequest(request: Request) {
  if (Number(request.headers.get("content-length")) > limit) throw new DemoError("Request too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new DemoError("Missing request body.", 400);
  const buffer = new Uint8Array(limit);
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value.length + size > limit) {
      await reader.cancel();
      throw new DemoError("Request too large.", 413);
    }
    buffer.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, size)));
  } catch {
    throw new DemoError("Expected a valid JSON request.", 400);
  }
}

export async function handleChat(request: Request, env: AppEnv = {}): Promise<Response> {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
  if (!mockEnabled(env.USE_MOCK_DATA)) return fail("Demo mode is disabled.", 503);
  if (request.method !== "POST") {
    headers.set("Allow", "POST");
    return fail("Use POST.", 405);
  }
  if (request.headers.get("sec-fetch-site") === "cross-site")
    return fail("Open the demo before sending a request.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return fail("Use application/json.", 415);
  try {
    const parsed = requestSchema.safeParse(await readRequest(request));
    if (!parsed.success) return fail("Check the action, fleet, unit, pickup hub and required fields.", 400);
    const demo = selectDemo(data, parsed.data.context);
    if (!demo) return fail("Select a valid fleet, truck and pickup hub.", 400);
    const session = await sessionFor(request, env.MOCK_SIGNING_SECRET);
    const response = await orchestrate(parsed.data, demo.fleet, session, providerConfig(env));
    if (session.cookie) headers.set("Set-Cookie", session.cookie);
    return Response.json(response, { headers });
  } catch (error) {
    if (error instanceof DemoError) return fail(error.message, error.status);
    return fail("The demo could not process this request. Please try again.", 500);
  }
}
