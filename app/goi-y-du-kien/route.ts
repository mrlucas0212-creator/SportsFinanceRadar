import { matchNumbers } from "@/lib/article-audit";
import { getExtras, getForecast, siteAfter, siteBefore, siteTeam } from "@/lib/fact-source";
import { getLeagues, getPastMeetings, getTeamSlug } from "@/lib/football";
import { liveChoices } from "@/lib/live-facts";
import { getLiveSite } from "@/lib/live-source";
import { LEAGUES } from "@/lib/leagues";
import { before } from "@/lib/match-view";

// Gợi ý "Bảng dữ kiện" cho biểu mẫu soạn bài. Chỉ trả các con số đã công khai trên trang trận và trang đội, nên không cần đăng nhập.
export const dynamic = "force-dynamic";

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const locale = query.get("lang") === "en" ? "en" : "vi";
  const id = (key: string) => { const v = Number(query.get(key)); return Number.isInteger(v) && v > 0 ? v : null; };
  const matchId = id("match"), teamId = id("team");
  // Số sống cho bài giải thích: giá trị hiện tại kèm mã tham chiếu. Không cần gắn đội; có đội thì thêm số của đội đó.
  if (query.get("live") === "1") {
    // Không gọi `getLeagues()` ở đây: chín giải cộng các chỉ số vượt 50 lượt hỏi mỗi yêu cầu của gói miễn phí.
    const slug = teamId === null ? null : await getTeamSlug(teamId);
    return reply({ live: liveChoices(locale, await getLiveSite({ indicators: true, radar: true, teams: slug ? [slug] : [] })) });
  }
  if (matchId === null && teamId === null) return reply({ error: "Thiếu trận hoặc đội." }, 400);
  const leagues = await getLeagues();
  // `rules`: tên giải, là thẻ riêng của mục điều lệ xếp hạng của giải đó trong kho (thẻ kho dùng tên tiếng Việt); CMS luôn đưa mục này lên đầu.
  const rulesOf = (key: string) => LEAGUES.find((l) => l.key === key)!.name[locale];

  if (matchId !== null) {
    const league = leagues.find((l) => l.matches.some((m) => m.id === matchId));
    const match = league?.matches.find((m) => m.id === matchId);
    if (!league || !match) return reply({ facts: [], note: "Trận này không thuộc giải nào có bảng xếp hạng trên trang (ví dụ trận cúp), nên chưa có gợi ý." });
    const forecast = await getForecast(matchId), prior = before(league.matches, match); // chỉ dùng các trận trước trận này, đúng như trang trận
    // `numbers`: số thô ở các thời điểm bài này được phép nói tới, để biểu mẫu đọc hiểu cả nhãn người viết tự đặt.
    if (query.get("after") === "1") {
      const site = await siteAfter(locale, league, match, forecast);
      if (!site) return reply({ facts: [], note: "Trận chưa có kết quả trên trang nên chưa có số sau trận." });
      return reply({ facts: site.facts, numbers: [site.numbers, matchNumbers(league, prior, match, forecast, true, await getPastMeetings(match.home_team_id, match.away_team_id))], topics: ["Radar AI", "Brier"], rules: rulesOf(league.key) });
    }
    const site = await siteBefore(locale, league, match, prior, forecast, await getExtras(league, match, forecast));
    // Bài về một trận luôn liên quan tới cách đọc con số của mô hình; các chủ đề còn lại đến từ điều đáng nói của hai đội.
    return reply({ facts: site.facts, numbers: [site.numbers], topics: [...new Set([...site.topics, "Radar AI", "hoà"])], rules: rulesOf(league.key) });
  }

  const league = leagues.find((l) => l.teams.some((t) => t.id === teamId));
  if (!league) return reply({ facts: [], note: "Đội này không thuộc giải nào có bảng xếp hạng trên trang, nên chưa có gợi ý." });
  const site = await siteTeam(locale, league, teamId!, league.matches.filter((m) => m.status === "finished"), new Date().toISOString());
  return reply({ facts: site.facts, numbers: [site.numbers], topics: site.topics });
}
