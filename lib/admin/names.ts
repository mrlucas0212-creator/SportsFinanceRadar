import { CUP_NAME } from "@/lib/cup-view";
import type { League } from "@/lib/football";
import { TERMS } from "@/lib/glossary";
import { leagueInfo } from "@/lib/leagues";

/** Tên riêng được phép trong bài: giải, đội (tên đầy đủ, tên ngắn), thuật ngữ. Biểu mẫu soạn bài và lượt kiểm bài đang đăng dùng chung. */
export const allowedNames = (leagues: readonly League[]): string[] =>
  [...new Set([CUP_NAME, ...leagues.flatMap((l) => [leagueInfo(l.key).name.vi, leagueInfo(l.key).name.en, ...l.teams.flatMap((t) => [t.name, t.short_name])]), ...TERMS.flatMap((t) => [t.vi.term, t.en.term])])];
