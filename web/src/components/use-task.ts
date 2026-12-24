import { useCallback, useRef, useState } from "react";

export type Task = {
  status: "idle" | "working" | "done" | "failed";
  /** Why it failed, in words for the visitor. */
  problem: string;
  /** Starts it, or starts it again after a failure. Does nothing while it runs. */
  run: () => void;
};

/** Tracks one piece of work so the page can show it waiting, finished or failed. */
export function useTask(work: () => Promise<void>, then?: () => void): Task {
  const [status, setStatus] = useState<Task["status"]>("idle");
  const [problem, setProblem] = useState("");
  const working = useRef(false);
  const latest = useRef({ work, then });
  latest.current = { work, then };

  const run = useCallback(() => {
    if (working.current) return;
    working.current = true;
    setStatus("working");
    latest.current.work().then(
      () => {
        working.current = false;
        setStatus("done");
        latest.current.then?.();
      },
      async (error: unknown) => {
        const { explain } = await import("@/lib/demo/visitor.ts");
        working.current = false;
        setProblem(explain(error));
        setStatus("failed");
      },
    );
  }, []);

  return { status, problem, run };
}
