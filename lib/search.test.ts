import assert from "node:assert/strict";
import { test } from "node:test";
import { leagueAliases, teamAliases } from "./aliases.ts";
import { fold, searchItems, searchPath, type SearchItem } from "./search.ts";

const items: SearchItem[] = [
  { kind: "team", name: "Arsenal FC", aliases: ["ARS", "Arsenal"], href: "/a" },
  { kind: "team", name: "Aston Villa FC", aliases: ["AVL", "Aston Villa"], href: "/b" },
  { kind: "league", name: "Bồ Đào Nha – Primeira Liga", href: "/c" },
  { kind: "term", name: "Điểm Brier", href: "/d" },
  { kind: "team", name: "Paris Saint-Germain FC", aliases: ["PSG", "Paris SG"], href: "/e" },
];

test("bỏ dấu tiếng Việt, kể cả chữ đ", () => {
  assert.equal(fold("  Bồ Đào Nha "), "bo dao nha");
});

test("dưới hai chữ thì chưa tìm", () => {
  assert.deepEqual(searchItems(items, "a"), []);
});

test("khớp đầu tên xếp trước khớp giữa tên; gõ không dấu vẫn ra", () => {
  assert.deepEqual(searchItems(items, "ar").map((i) => i.href), ["/a", "/e"]); // "Paris" chỉ chứa "ar" nên xếp sau
  assert.deepEqual(searchItems(items, "bo dao").map((i) => i.href), ["/c"]);
  assert.deepEqual(searchItems(items, "brier").map((i) => i.href), ["/d"]);
});

test("tìm theo mã ba chữ và theo từ ở giữa tên", () => {
  assert.deepEqual(searchItems(items, "psg").map((i) => i.href), ["/e"]);
  assert.deepEqual(searchItems(items, "villa").map((i) => i.href), ["/b"]);
  assert.deepEqual(searchItems(items, "germain").map((i) => i.href), ["/e"]);
});

test("giới hạn số kết quả và mỗi ngôn ngữ một đường dẫn", () => {
  assert.equal(searchItems(items, "fc", 2).length, 2);
  assert.notEqual(searchPath("vi"), searchPath("en"));
});

test("tìm trong nội dung và theo nhiều từ rời nhau; khớp tên luôn xếp trước khớp nội dung", () => {
  const list: SearchItem[] = [
    { kind: "term", name: "Chỉ số Index", text: "Chênh lệch Index cộng lợi thế sân nhà cho ra bàn kỳ vọng.", href: "/t" },
    { kind: "article", name: "Aston Villa – Leeds United 26/12: dự đoán tỉ số", text: "Leeds thủng lưới ít thứ hai giải.", href: "/b" },
    { kind: "term", name: "Lợi thế sân nhà", href: "/s" },
    { kind: "team", name: "Leeds United", href: "/l" },
  ];
  assert.deepEqual(searchItems(list, "san nha").map((i) => i.href), ["/s", "/t"]);
  assert.deepEqual(searchItems(list, "villa leeds").map((i) => i.href), ["/b"]);
  assert.deepEqual(searchItems(list, "leeds").map((i) => i.href), ["/l", "/b"]);
  assert.deepEqual(searchItems(list, "thung luoi").map((i) => i.href), ["/b"]);
  assert.deepEqual(searchItems(list, "khong co"), []);
  const loose: SearchItem[] = [{ kind: "term", name: "Độ biến động", text: "Sản lượng giảm khi nhà đầu tư rút vốn. Thị trường thuê nhà sàn.", href: "/x" }];
  assert.deepEqual(searchItems(loose, "san nha"), [], "từ rời nhau trong nội dung không tính là khớp");
  assert.deepEqual(searchItems(loose, "nha dau").map((i) => i.href), ["/x"]);
});

test("biệt danh và tên tắt ra đúng đội, kể cả gõ không dấu; trùng hẳn thì đứng trên tên chỉ bắt đầu giống", () => {
  const list: SearchItem[] = [
    { kind: "team", name: "Mura", href: "/mura" },
    { kind: "team", name: "FC Bayern München", aliases: ["FCB", ...teamAliases("fc-bayern-munchen")], href: "/bay" },
    { kind: "team", name: "Manchester United", aliases: ["MUN", ...teamAliases("manchester-united")], href: "/mu" },
    { kind: "team", name: "Arsenal", aliases: teamAliases("arsenal"), href: "/ars" },
    { kind: "team", name: "Chelsea", aliases: teamAliases("chelsea"), href: "/che" },
    { kind: "team", name: "Birmingham City", aliases: teamAliases("birmingham-city"), href: "/bir" },
    { kind: "league", name: "Champions League", aliases: leagueAliases("champions-league"), href: "/c1" },
  ];
  const first = (q: string) => searchItems(list, q)[0]?.href;
  assert.equal(first("mu"), "/mu");
  assert.equal(first("quy do"), "/mu");
  assert.equal(first("gunners"), "/ars");
  assert.equal(first("hum xam"), "/bay");
  assert.equal(first("cup c1"), "/c1");
  assert.deepEqual(searchItems(list, "the blues").map((i) => i.href), ["/bir", "/che"]);
});
