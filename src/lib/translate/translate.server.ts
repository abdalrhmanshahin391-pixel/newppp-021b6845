/**
 * Translates texts of the site once and keeps them (translated_texts,
 * 20261228120000_translated_texts.sql). The learner who opens something first waits for the model a
 * moment; everyone after them reads what was kept. The learner's Emith requests are not touched.
 *
 *   take   what is kept already, and which of the missing texts this request is to translate: a
 *          text two learners open at once is given to one of them only, the other waits for it;
 *   ask    small groups side by side, on the provider's flexible tier, so calls and Emith keep
 *          their own room; every answer is checked (prompt.ts) and the ones that fail asked once more;
 *   save   the good ones with what they cost. A text that failed twice is not kept: the learner
 *          reads it in English or Arabic, and it is tried again another time.
 *
 * Only texts the server itself read from the site's tables may be given to it, never a visitor's.
 */
import { readModelUsage, type EmithUsage } from "../emith-usage.ts";
import type { SpokenLanguage } from "./languages.ts";
import { checkTranslations, readTranslations, translationRequest } from "./prompt.ts";
import type { Unit } from "./units.ts";

const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
/** Texts in one question to the model: few, so the first ones are back quickly. */
export const GROUP = 8;
/** Both tiers, twice, end before the claim on the texts does (a minute, translation_take). */
const ASK_MS = 12_000;
/** How long a request waits for texts another learner's request is translating. */
const WAIT_MS = 10_000;
const WAIT_STEP_MS = 400;

export type Rpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: unknown }>;

export type Stopped = "off" | "day" | "learner";

export type Translated = {
  /** Unit id to its translation, for every text that has one. */
  texts: Record<string, string>;
  /** How many texts still have none. */
  missing: number;
  /** Why nothing more is translated now: turned off, or a day's limit is reached. */
  stopped?: Stopped;
};

type Taken = {
  texts?: Record<string, string>;
  mine?: string[];
  busy?: string[];
  stopped?: Stopped | null;
};

export type TranslateDeps = {
  /** The server's own client: the functions refuse a learner's. */
  rpc: Rpc;
  key: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string, detail?: unknown) => void;
};

/** The name a text is kept under: the language taught, the Arabic text and what it is about. */
export async function textKey(taught: string, unit: Unit): Promise<string> {
  const bytes = new TextEncoder().encode(`${taught}\u0003${unit.id}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const add = (sum: EmithUsage, usage: EmithUsage | null): EmithUsage =>
  usage
    ? {
        input: sum.input + usage.input,
        cached: sum.cached + usage.cached,
        output: sum.output + usage.output,
        reasoning: sum.reasoning + usage.reasoning,
      }
    : sum;
const NOTHING: EmithUsage = { input: 0, cached: 0, output: 0, reasoning: 0 };

/** One question to the model: the flexible tier first, the ordinary one when that has no room. */
async function ask(
  units: readonly Unit[],
  target: SpokenLanguage,
  taught: string,
  again: boolean,
  deps: TranslateDeps,
): Promise<{ answers: (string | undefined)[]; usage: EmithUsage | null }> {
  const request = translationRequest(units, target, taught, again);
  const send = deps.fetch ?? ((input, init) => fetch(input, init));
  for (const tier of ["flex", "on_demand"] as const) {
    try {
      const response = await send(CHAT_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${deps.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...request, service_tier: tier }),
        signal: AbortSignal.timeout(ASK_MS),
      });
      if (!response.ok) {
        deps.log?.("Translation: the model refused", `${tier} ${response.status}`);
        continue;
      }
      const json = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const text = String(json.choices?.[0]?.message?.content ?? "");
      return { answers: readTranslations(text, units.length), usage: readModelUsage(json) };
    } catch (cause) {
      deps.log?.("Translation: no answer", `${tier} ${String((cause as Error)?.name)}`);
    }
  }
  return { answers: units.map(() => undefined), usage: null };
}

/** The translations of a group that pass the checks (null for a text that failed twice). */
export async function translateGroup(
  units: readonly Unit[],
  target: SpokenLanguage,
  taught: string,
  deps: TranslateDeps,
): Promise<{ texts: (string | null)[]; usage: EmithUsage; answered: boolean }> {
  const first = await ask(units, target, taught, false, deps);
  const { texts, problems } = checkTranslations(units, first.answers, target);
  let usage = add(NOTHING, first.usage);
  const failed = units.map((_, i) => i).filter((i) => problems[i]);
  const answered = Boolean(first.usage);
  if (!failed.length || !answered) return { texts, usage, answered };
  // An answer to a question is only different from the others beside them: ask for all of them.
  const choices = new Set(failed.map((i) => units[i].choice).filter((c) => c !== undefined));
  const again = units
    .map((_, i) => i)
    .filter((i) => problems[i] || (units[i].choice !== undefined && choices.has(units[i].choice)));
  const second = await ask(
    again.map((i) => units[i]),
    target,
    taught,
    true,
    deps,
  );
  usage = add(usage, second.usage);
  const checked = checkTranslations(
    again.map((i) => units[i]),
    second.answers,
    target,
  );
  again.forEach((at, i) => {
    // Given back as it is twice, and short: it is the same in both languages ("Hallo, Anna!").
    const same = checked.problems[i] === "copied" && second.answers[i]!.split(" ").length <= 4;
    const text = same ? second.answers[i] : checked.texts[i];
    if (text) texts[at] = text;
  });
  if (texts.some((text) => !text))
    deps.log?.(
      "Translation: texts not kept",
      `${target.code} ${checked.problems.filter(Boolean).join(",")}`,
    );
  return { texts, usage, answered };
}

/**
 * Every text's translation: kept ones at once, and with `translate` the missing ones too. Never
 * throws for the model's sake: what could not be translated is counted in `missing`.
 */
export async function translateUnits(
  units: readonly Unit[],
  options: { target: SpokenLanguage; taught: string; userId: string; translate: boolean },
  deps: TranslateDeps,
): Promise<Translated> {
  // The lesson's own English copy is what an English reader gets: nothing to translate there.
  const wanted = options.target.code === "en" ? units.filter((unit) => !unit.en) : [...units];
  if (!wanted.length) return { texts: {}, missing: 0 };
  const keys = await Promise.all(wanted.map((unit) => textKey(options.taught, unit)));
  const byKey = new Map(keys.map((key, i) => [key, wanted[i]]));
  const texts: Record<string, string> = {};
  const keep = (found: Record<string, string> | undefined) => {
    for (const [key, text] of Object.entries(found ?? {})) {
      const unit = byKey.get(key);
      if (unit) texts[unit.id] = text;
    }
  };
  const take = async (asked: string[], translate: boolean): Promise<Taken> => {
    const { data, error } = await deps.rpc("translation_take", {
      p_lang: options.target.code,
      p_keys: asked,
      p_user: options.userId,
      p_translate: translate,
    });
    if (error) throw new Error(String((error as { message?: unknown }).message ?? error));
    return (data ?? {}) as Taken;
  };
  const taken = await take([...byKey.keys()], options.translate);
  keep(taken.texts);
  const mine = (taken.mine ?? []).filter((key) => byKey.has(key));
  const mineFirst = [...byKey.keys()].filter((key) => mine.includes(key));
  const groups: string[][] = [];
  mineFirst.forEach((key, i) => {
    const group = groups.at(-1);
    // The answers of one question go together, so they are told apart.
    const { choice } = byKey.get(key)!;
    const joined = choice !== undefined && byKey.get(mineFirst[i - 1])?.choice === choice;
    if (group && (group.length < GROUP || joined)) group.push(key);
    else groups.push([key]);
  });
  await Promise.all(
    groups.map(async (group) => {
      const own = group.map((key) => byKey.get(key)!);
      const done = await translateGroup(own, options.target, options.taught, deps);
      const saved: Record<string, string> = {};
      const failed: string[] = [];
      group.forEach((key, i) => {
        const text = done.texts[i];
        if (text) saved[key] = text;
        else failed.push(key);
      });
      keep(saved);
      const { error } = await deps.rpc("translation_save", {
        p_lang: options.target.code,
        p_texts: saved,
        p_failed: done.answered ? failed : [],
        p_unanswered: done.answered ? [] : failed,
        p_input: done.usage.input,
        p_cached: done.usage.cached,
        p_output: done.usage.output,
      });
      // The learner still reads it; the next one pays for it again.
      if (error)
        deps.log?.("Translation: not saved", String((error as { message?: unknown }).message));
    }),
  );

  // Texts another request is translating at this moment.
  let busy = options.translate ? (taken.busy ?? []) : [];
  const sleep = deps.sleep ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  for (let waited = 0; busy.length && waited < WAIT_MS; waited += WAIT_STEP_MS) {
    await sleep(WAIT_STEP_MS);
    const now = await take(busy, false);
    keep(now.texts);
    busy = now.busy ?? [];
  }
  const missing = wanted.filter((unit) => !texts[unit.id]).length;
  return { texts, missing, ...(missing && taken.stopped ? { stopped: taken.stopped } : {}) };
}
