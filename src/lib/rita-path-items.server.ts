// Reading the exercise / resources stops of a lesson path (rita_path_items). Server only.
import { EXERCISE_MODES, mergePath, type ExerciseMode, type PathItem } from "./rita-path-layout";

const NOT_APPLIED = /could not find|does not exist|schema cache|PGRST20[0-9]|42P01/i;

/**
 * The stops placed on a language's path, with how many files and links each holds. Before the
 * migration is applied there are none, and the path works as before.
 */
export async function pathItemsFor(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  language: string | null,
): Promise<PathItem[]> {
  try {
    const { data, error } = await db
      .from("rita_path_items")
      .select("*")
      .eq("language", language ?? "en")
      .order("path_order");
    if (error) {
      if (!NOT_APPLIED.test(`${error.code ?? ""} ${error.message ?? ""}`))
        console.warn("Path items unavailable", error.message);
      return [];
    }
    const rows = (data ?? []) as {
      id: string;
      kind: string;
      title: string;
      path_order: number;
      map_level?: PathItem["map_level"] | null;
      quiz_count?: number;
      film_lines?: number[];
      clip_ids?: string[] | null;
      gif_lines?: number[];
      exercise_mode?: string | null;
      clip_exercises?: string[] | null;
      word_count?: number | null;
    }[];
    const counts: Record<string, number> = {};
    const resourceIds = rows.filter((row) => row.kind === "resources").map((row) => row.id);
    if (resourceIds.length) {
      const { data: resources } = await db
        .from("rita_path_item_resources")
        .select("item_id")
        .in("item_id", resourceIds);
      for (const row of (resources ?? []) as { item_id: string }[])
        counts[row.item_id] = (counts[row.item_id] ?? 0) + 1;
    }
    return rows.map((row) => ({
      id: row.id,
      kind:
        row.kind === "resources" || row.kind === "finish" || row.kind === "unit"
          ? row.kind
          : "exercises",
      title: row.title,
      path_order: Number(row.path_order),
      map_level: row.map_level ?? undefined,
      film_lines: row.film_lines ?? [],
      ...(Array.isArray(row.clip_ids) ? { clip_ids: row.clip_ids } : {}),
      gif_lines: row.gif_lines ?? [],
      quiz_count: row.quiz_count ?? 0,
      exercise_mode: EXERCISE_MODES.includes(row.exercise_mode as ExerciseMode)
        ? (row.exercise_mode as ExerciseMode)
        : null,
      clip_exercises: Array.isArray(row.clip_exercises) ? row.clip_exercises : null,
      word_count: Number(row.word_count ?? 0),
      resource_count: counts[row.id] ?? 0,
    }));
  } catch (cause) {
    console.warn("Path items unavailable", cause);
    return [];
  }
}

/**
 * The words stops this learner finished (rita_path_item_progress), or null when that cannot be read
 * (before its migration, or a failed read): the path then locks no words stop.
 */
export async function doneItemsFor(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  userId: string,
): Promise<Set<string> | null> {
  try {
    const { data, error } = await db
      .from("rita_path_item_progress")
      .select("item_id")
      .eq("user_id", userId);
    if (error) {
      if (!NOT_APPLIED.test(`${error.code ?? ""} ${error.message ?? ""}`))
        console.warn("Finished words stops unavailable", error.message);
      return null;
    }
    return new Set(((data ?? []) as { item_id: string }[]).map((row) => row.item_id));
  } catch (cause) {
    console.warn("Finished words stops unavailable", cause);
    return null;
  }
}

/** Marks each words stop finished or not; other stops, and an unknown answer, are left as they are. */
export function withDoneItems(items: PathItem[], done: Set<string> | null): PathItem[] {
  if (!done) return items;
  return items.map((item) =>
    item.exercise_mode === "words" ? { ...item, done: done.has(item.id) } : item,
  );
}

export type PathNode = { type: "lesson" | "item"; id: string; title: string; kind?: string };

/**
 * The path of one language as the admin sees it (lessons that are not archived and the stops
 * between them), in order, with titles. Errors are returned for the caller to report.
 */
export async function adminPathNodes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  language: string,
): Promise<{ nodes: PathNode[]; error: { message?: string; code?: string } | null }> {
  const [lessonResult, itemResult] = await Promise.all([
    db
      .from("rita_lessons")
      .select("id, title, title_ar, path_order, curriculum:rita_curricula!inner(target_language)")
      .neq("status", "archived")
      .eq("curriculum.target_language", language)
      .order("path_order"),
    db
      .from("rita_path_items")
      .select("id, kind, title, path_order")
      .eq("language", language)
      .order("path_order"),
  ]);
  const error = lessonResult.error ?? itemResult.error ?? null;
  if (error) return { nodes: [], error };
  const lessons = (
    (lessonResult.data ?? []) as {
      id: string;
      title: string;
      title_ar: string | null;
      path_order: number | null;
    }[]
  ).filter((row) => row.path_order != null);
  const items = (
    (itemResult.data ?? []) as {
      id: string;
      kind: string;
      title: string;
      path_order: number;
    }[]
  ).map((row) => ({
    ...row,
    kind: (row.kind === "resources" || row.kind === "finish" || row.kind === "unit"
      ? row.kind
      : "exercises") as PathItem["kind"],
    resource_count: 0,
  }));
  return {
    nodes: mergePath(lessons, items).map((node) =>
      node.type === "lesson"
        ? {
            type: "lesson" as const,
            id: node.lesson.id,
            title: node.lesson.title_ar || node.lesson.title,
          }
        : { type: "item" as const, id: node.item.id, title: node.item.title, kind: node.item.kind },
    ),
    error: null,
  };
}
