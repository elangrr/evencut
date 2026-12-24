import type { ReactNode } from "react";
import type { Task } from "./use-task.ts";

type ActionProps = { task: Task; busy: string; tone?: "is-ana" | "is-ben" | "is-quiet" | ""; off?: boolean; children: ReactNode };

/** A button that shows its own waiting state. It stays focusable while it waits. */
export function Action({ task, busy, tone = "", off = false, children }: ActionProps) {
  const working = task.status === "working";
  const unavailable = working || off;
  return (
    <button
      type="button"
      className={`button w-full sm:w-auto ${tone}`}
      aria-disabled={unavailable}
      onClick={() => !unavailable && task.run()}
    >
      {working && <span className="spinner" aria-hidden="true" />}
      {working ? busy : children}
    </button>
  );
}

export function Problem({ task }: { task: Task }) {
  if (task.status !== "failed") return null;
  return (
    <div role="alert" className="rounded-xl bg-white p-4 ring-2 ring-stop ring-inset">
      <p>{task.problem}</p>
      <button type="button" className="mt-1 font-bold underline underline-offset-4" onClick={task.run}>
        Try again
      </button>
    </div>
  );
}

export function Waiting({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-3">
      <span className="spinner" aria-hidden="true" />
      {children}
    </p>
  );
}
