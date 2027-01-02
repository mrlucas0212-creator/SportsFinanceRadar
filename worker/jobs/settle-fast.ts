/** Kết quả của `settle_fast()` (0076): mã các trận, và chỗ hai nguồn nói khác nhau. */
export type Settled = { settled: number[]; matched: number[]; differed: { id: number; fast: string; official: string }[]; held: number[] };

/** Chốt tạm theo nguồn nhanh khi nguồn chính im lâu, rồi đối chiếu khi nguồn chính về. Lỗi chỉ là cảnh báo: thiếu bước này thì kết quả chờ nguồn chính như trước. */
export async function settleFast({ settle, log = console.log }: { /** null: chưa có migration 0076. */ settle: () => Promise<Settled | null>; log?: (line: string) => void }): Promise<{ warnings: string[] }> {
  try {
    const r = await settle();
    if (!r) return { warnings: [] };
    if (r.settled.length > 0) log(`Chốt tạm theo nguồn nhanh: ${r.settled.length} trận (${r.settled.join(", ")})`);
    if (r.matched.length > 0) log(`Nguồn chính xác nhận: ${r.matched.length} trận chốt tạm đều đúng (${r.matched.join(", ")})`);
    return { warnings: [
      ...r.differed.map((d) => `settle-fast: trận ${d.id} chốt tạm ${d.fast}, nguồn chính ghi ${d.official}; đã theo nguồn chính, điểm dự đoán có bản chấm mới`),
      ...(r.held.length > 0 ? [`settle-fast: chưa chốt tạm ${r.held.length} trận (${r.held.join(", ")}) vì tỉ số và danh sách bàn thắng chưa khớp`] : []),
    ] };
  } catch (error) {
    return { warnings: [`settle-fast: ${error instanceof Error ? error.message : String(error)}`] };
  }
}
