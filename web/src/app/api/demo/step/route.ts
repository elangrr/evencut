import { STEPS, type Step, type StepReply } from "@/lib/demo/story.ts";
import { config } from "@/lib/server/config.ts";
import { limit } from "@/lib/server/limits.ts";
import { readBody, Refusal, route } from "@/lib/server/reply.ts";
import { openSession } from "@/lib/server/session.ts";
import { Stage } from "@/lib/server/steps.ts";

export const maxDuration = 120;

export const POST = route(async (request): Promise<Omit<StepReply, "ok">> => {
  limit(request, "step");
  const { session, step, xdr } = await readBody(request);
  if (!STEPS.includes(step as Step)) throw new Refusal("bad_request", "There is no such step.");
  const settings = config();
  const stage = new Stage(settings, openSession(settings.demoSecret, session));
  const result = await stage.run(step as Step, xdr);
  return { ...result, retries: stage.network.retries };
});
