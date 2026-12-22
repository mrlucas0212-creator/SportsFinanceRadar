import assert from "node:assert/strict";
import { test } from "node:test";
import { slugify } from "./slug.ts";

test("đường dẫn từ tên: bỏ dấu, giữ đủ chữ cái", () => {
  for (const [name, slug] of [["Nguyễn Quang Hải", "nguyen-quang-hai"], ["Đặng Văn Lâm", "dang-van-lam"], ["Martin Ødegaard", "martin-odegaard"],
    ["Iga Świątek", "iga-swiatek"], ["Łukasz Fabiański", "lukasz-fabianski"], ["Matt O'Riley", "matt-oriley"], ["Brighton & Hove Albion", "brighton-hove-albion"], ["三笘", ""]] as const) {
    assert.equal(slugify(name), slug);
  }
});
