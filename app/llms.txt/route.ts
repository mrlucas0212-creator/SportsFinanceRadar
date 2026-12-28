import { llmsText } from "@/lib/llms";
import { getSportLeagues } from "@/lib/sports-data";

export const dynamic = "force-static";

export const GET = async () => new Response(llmsText("vi", (await getSportLeagues()).length > 0), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
