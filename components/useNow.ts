"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
const subscribe = (notify: () => void) => { const id = setInterval(notify, 15_000); return () => clearInterval(id); };

/** Giờ của máy người xem, làm tròn xuống phút. `null` ở máy chủ và lần vẽ đầu: trang dựng sẵn từ vài giờ trước nên không biết bây giờ là mấy giờ. */
export const useNow = () => useSyncExternalStore<number | null>(subscribe, () => Math.floor(Date.now() / MINUTE) * MINUTE, () => null);
