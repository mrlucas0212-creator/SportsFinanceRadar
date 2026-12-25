import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyDraft, type Draft } from "./article.ts";
import { applyIdea, linkIdeas, numberIdeas, type LinkTarget } from "./weave.ts";

const draft = (text: string, facts: Draft["facts"] = []): Draft => ({ ...emptyDraft(), facts, sections: [{ layer: "data", heading: "A", text }] });
const targets: LinkTarget[] = [{ phrases: ["Radar Index"], href: "/vi/radar-index", what: "Thuật ngữ" }, { phrases: ["Arsenal", "Arsenal FC"], href: "/vi/doi/arsenal", what: "Đội" }];

test("gợi ý liên kết ở chỗ nhắc đầu tiên, làm xong thì hết gợi ý", () => {
  let d = draft("Arsenal đứng đầu. **Arsenal** có Radar Index cao.\n\n- Arsenalist không phải đội");
  assert.deepEqual(linkIdeas(d, targets).map((i) => i.found).sort(), ["Arsenal", "Radar Index"]);
  for (const idea of linkIdeas(d, targets)) d = applyIdea(d, idea);
  assert.equal(d.sections[0]!.text, "[Arsenal](/vi/doi/arsenal) đứng đầu. **Arsenal** có [Radar Index](/vi/radar-index) cao.\n\n- Arsenalist không phải đội");
  assert.deepEqual(linkIdeas(d, targets), []);
});

test("gắn số: chỉ khi trùng đúng một dòng và không nằm trong số khác", () => {
  const facts = [{ label: "Điểm", value: "42" }, { label: "Xác suất", value: "57%" }, { label: "A", value: "11" }, { label: "B", value: "11" }, { label: "Hạng", value: "1" }];
  const d = draft("Có 1.42 bàn, 42% cầm bóng, 42–40, ngày 42/5, 42:10, rồi 42 điểm; 57% thắng, 11 trận, hạng 1.", facts);
  const ideas = numberIdeas(d);
  assert.deepEqual(ideas.map((i) => i.what), ["Điểm", "Xác suất"]);
  const done = ideas.reduce(applyIdea, d);
  assert.equal(done.sections[0]!.text, "Có 1.42 bàn, 42% cầm bóng, 42–40, ngày 42/5, 42:10, rồi {{Điểm}} điểm; {{Xác suất}} thắng, 11 trận, hạng 1.");
  assert.deepEqual(numberIdeas(done), []);
});

test("gợi ý cũ, chữ đã đổi: giữ nguyên bài", () => {
  const idea = linkIdeas(draft("Arsenal thắng"), targets)[0]!;
  const d = draft("Chelsea thắng");
  assert.equal(applyIdea(d, idea), d);
});
