import assert from "node:assert/strict";
import { test } from "node:test";
import { currentUrl, SITE_URL } from "./site.ts";

test("nguồn lưu theo địa chỉ cũ của trang được đổi sang địa chỉ đang dùng; nguồn ngoài giữ nguyên", () => {
  assert.equal(currentUrl("https://lucas-sport.radarss.workers.dev/vi/cach-tinh?a=1#b"), `${SITE_URL}/vi/cach-tinh?a=1#b`);
  for (const url of ["https://www.football-data.org/", "https://lucas-sport.radarss.workers.dev.vi-du.com/", "không phải địa chỉ"]) assert.equal(currentUrl(url), url);
});
