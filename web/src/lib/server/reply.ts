import { ChainError } from "../stellar/errors.ts";
import type { ErrorReply } from "../demo/story.ts";

/** A refusal the visitor should see, with a message written for them. */
export class Refusal extends Error {
  readonly code: string;
  readonly status: number;
  readonly extra: { setup?: string };

  constructor(code: string, message: string, status = 400, extra: { setup?: string } = {}) {
    super(message);
    this.name = "Refusal";
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

const MAX_BODY = 32_000;

/** Reads a JSON object from a request, without trusting its size or shape. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refusal("too_large", "That request is too large.", 413);
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // Falls through to the same refusal.
  }
  throw new Refusal("bad_request", "The site sent something the server couldn't read.");
}

/** Wraps a route so every outcome is the same shape and nothing secret is logged. */
export function route(handler: (request: Request) => Promise<object>) {
  return async (request: Request): Promise<Response> => {
    try {
      return Response.json({ ok: true, ...(await handler(request)) });
    } catch (error) {
      const { status, body } = explain(error);
      const detail = error instanceof ChainError ? error.message.slice(0, 160) : "";
      console.warn("request refused", new URL(request.url).pathname, body.code, detail);
      return Response.json(body, { status, headers: status === 429 ? { "Retry-After": "30" } : {} });
    }
  };
}

function explain(error: unknown): { status: number; body: ErrorReply } {
  if (error instanceof Refusal) {
    const { code, message, status, extra } = error;
    return { status, body: { ok: false, code, message, ...extra } };
  }
  if (error instanceof ChainError) {
    const status = error.code === "refused" || error.code === "failed" ? 409 : 503;
    return { status, body: { ok: false, code: error.code, message: error.plain } };
  }
  const setup = error instanceof Error && error.message.includes("setup-testnet");
  return {
    status: 500,
    body: {
      ok: false,
      code: setup ? "not_set_up" : "server_error",
      message: setup
        ? "This copy of the demo hasn't been connected to the test network yet."
        : "Something went wrong on our side. Nothing was moved. Try again.",
    },
  };
}
