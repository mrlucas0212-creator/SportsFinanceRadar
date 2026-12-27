import "server-only";
import { cache } from "react";
import { db, fail } from "./db";
import type { Revision } from "./corrections-view";

export const CORRECTIONS_LIMIT = 200;
/** Sổ đính chính, mới nhất trước. Rỗng khi cơ sở dữ liệu chưa mở sổ cho người ngoài đọc (trước migration 0062). */
export const getCorrections = cache(async (): Promise<Revision[]> => {
  if (!db) return [];
  const { data, error } = await db
    .from("match_revisions")
    .select("id,match_id,kind,changed_at,old_status,new_status,old_home_score,old_away_score,new_home_score,new_away_score,old_kickoff_at,new_kickoff_at")
    .order("changed_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(CORRECTIONS_LIMIT)
    .overrideTypes<Revision[], { merge: false }>();
  if (error?.code === "42501") return [];
  if (error) fail("sổ đính chính", error.message);
  return data;
});
