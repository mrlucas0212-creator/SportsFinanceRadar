import { llmsText } from "@/lib/llms";

export const dynamic = "force-static";

export const GET = () => new Response(llmsText("en"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
