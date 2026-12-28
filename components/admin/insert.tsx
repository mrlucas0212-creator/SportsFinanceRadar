"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChartView, TableView, type FactRow } from "@/components/Rich";
import type { Photo } from "@/lib/admin/photo";
import type { LinkTarget } from "@/lib/admin/weave";
import { canTie, chartRows, imageUrl, measure, readTable, RIGHTS, safeHref, TABLE_MAX, youtubeId, type ChartFigure, type ImageFigure, type PageFigure, type QuoteFigure, type Rights, type TableFigure, type VideoFigure } from "@/lib/rich";

/** Các bảng con để chèn hoặc sửa một khối của bài. Không phụ thuộc trình soạn, nên ô Ảnh bìa dùng chung được. */
export type RichTools = { targets: LinkTarget[]; indicators: { slug: string; name: string }[]; imageBase: string; upload: (file: File) => Promise<Photo>; /** Ảnh đã dùng ở các bài, kèm mô tả và quyền đã khai. */ library: () => Promise<ImageFigure[]> };
export const field = "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base font-normal";
export const small = "min-h-11 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50 sm:min-h-9";
export const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
export const tieable = (facts: readonly FactRow[]) => facts.filter((f, i) => canTie(f.label) && f.value.trim() && facts.findIndex((g) => g.label.trim() === f.label.trim()) === i).map((f) => ({ key: f.label.trim(), text: f.label.trim(), side: f.value.trim() }));

/** Danh sách chọn có ô tìm, gõ không dấu cũng được. */
export function Pick({ title, list, empty, pick, close }: { title: string; list: { key: string; text: string; /** Tên khác chỉ dùng để tìm. */ also?: string[]; note?: string; side?: string }[]; empty: string; pick: (key: string) => void; close: () => void }) {
  const [q, setQ] = useState("");
  const shown = list.filter((x) => [x.text, ...(x.also ?? [])].some((s) => plain(s).includes(plain(q.trim())))).slice(0, 40);
  return (
    <div>
      <div className="flex gap-2"><input autoFocus type="search" aria-label={`Tìm: ${title}`} placeholder={title} className={field} value={q} onChange={(e) => setQ(e.target.value)} /><button type="button" className={small} onClick={close}>Đóng</button></div>
      <ul className="mt-2 max-h-56 overflow-y-auto overscroll-contain">
        {shown.map((x) => <li key={x.key}><button type="button" onClick={() => pick(x.key)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded px-2 py-1 text-left text-sm hover:bg-neutral-100 sm:min-h-8"><span className="min-w-0">{x.text}{x.note && <span className="ml-2 text-neutral-600">{x.note}</span>}</span>{x.side && <strong className="shrink-0 tabular-nums">{x.side}</strong>}</button></li>)}
      </ul>
      {shown.length === 0 && <p className="text-sm text-neutral-600">{list.length === 0 ? empty : "Không có mục nào khớp."}</p>}
    </div>
  );
}

export function ChartPanel({ facts, lang, start, done, close }: { facts: readonly FactRow[]; lang: "vi" | "en"; start: ChartFigure; done: (f: ChartFigure) => void; close: () => void }) {
  const [title, setTitle] = useState(start.title), [picked, setPicked] = useState<string[]>(start.facts), id = useId();
  const list = tieable(facts).filter((f) => measure(f.side, lang));
  const unit = picked.length > 0 ? measure(list.find((f) => f.key === picked[0])?.side ?? "", lang)?.unit : undefined;
  const drawn = chartRows(picked, facts, lang);
  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold">Tiêu đề: điều biểu đồ cho thấy
        <input autoFocus className={field} value={title} placeholder="Ví dụ: Arsenal ghi gấp đôi số bàn của Fulham" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <fieldset className="max-h-56 overflow-y-auto overscroll-contain"><legend className="text-sm font-semibold">Chọn 2–8 dữ kiện cùng đơn vị</legend>
        {list.map((f, i) => {
          const off = unit !== undefined && measure(f.side, lang)!.unit !== unit;
          return <label key={f.key} htmlFor={`${id}-${i}`} className={`flex min-h-11 items-center gap-2 text-sm sm:min-h-8 ${off ? "opacity-40" : ""}`}><input id={`${id}-${i}`} type="checkbox" disabled={off} checked={picked.includes(f.key)} onChange={(e) => setPicked((old) => (e.target.checked ? [...old, f.key] : old.filter((x) => x !== f.key)))} /><span className="min-w-0 flex-1">{f.text}</span><strong className="tabular-nums">{f.side}</strong></label>;
        })}
      </fieldset>
      {"rows" in drawn && <ChartView figure={{ kind: "chart", title: title || "(Chưa có tiêu đề)", facts: picked }} facts={facts} locale={lang} />}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={small} disabled={"problem" in drawn || title.trim().length < 10} onClick={() => done({ kind: "chart", title: title.trim(), facts: picked })}>{start.facts.length > 0 ? "Lưu biểu đồ" : "Chèn biểu đồ"}</button>
        <button type="button" className={small} onClick={close}>Đóng</button>
        {"problem" in drawn && picked.length > 0 && <span className="text-sm text-neutral-600">{drawn.problem}</span>}
      </div>
    </div>
  );
}

const RIGHTS_ASK: Record<Rights, string> = { own: "Ảnh do mình chụp hoặc vẽ", licensed: "Được chủ ảnh cho phép, có giấy phép", cc: "Creative Commons", public: "Phạm vi công cộng" };
type ImageProps = { tools: Pick<RichTools, "imageBase" | "upload" | "library">; start: ImageFigure | null; /** Tệp vừa kéo vào hoặc dán vào ô soạn. */ dropped?: File; cover?: boolean; done: (f: ImageFigure) => void; close: () => void };
export function ImagePanel({ tools, start, dropped, cover = false, done, close }: ImageProps) {
  const [photo, setPhoto] = useState<Photo | null>(start), [state, setState] = useState<{ busy: boolean; error: string }>({ busy: dropped !== undefined, error: "" });
  const [f, setF] = useState({ alt: start?.alt ?? "", caption: start?.caption ?? "", credit: start?.credit ?? "", rights: (start?.rights ?? "") as Rights | "", source: start?.source ?? "" });
  const [stock, setStock] = useState<ImageFigure[] | "busy" | "failed" | null>(null);
  const text = (key: "alt" | "caption" | "credit" | "source", name: string, hint: string) => <label className="block text-sm font-semibold">{name}<input className={field} value={f[key]} placeholder={hint} onChange={(e) => setF((old) => ({ ...old, [key]: e.target.value }))} /></label>;
  const { upload } = tools, latest = useRef(0);
  const send = (file: File) => {
    const turn = (latest.current += 1);
    // Chọn ảnh khác trong lúc ảnh trước còn đang tải: chỉ nhận kết quả của lần chọn sau cùng.
    upload(file).then((p) => { if (turn === latest.current) { setPhoto(p); setState({ busy: false, error: "" }); } }, (e: unknown) => { if (turn === latest.current) setState({ busy: false, error: e instanceof Error ? e.message : "Không tải được ảnh." }); });
  };
  const first = useRef(send);
  useEffect(() => { if (dropped) first.current(dropped); }, [dropped]);
  const choose = (file: File | undefined) => { if (file) { setState({ busy: true, error: "" }); send(file); } };
  const missing = !photo ? "Chọn ảnh trước." : f.alt.trim().length < 10 ? "Mô tả ảnh cần ít nhất 10 ký tự." : !f.rights ? "Chọn quyền dùng ảnh." : !f.credit.trim() ? "Ghi người chụp hoặc nơi giữ quyền." : f.rights !== "own" && !safeHref(f.source) ? "Cần đường dẫn https:// tới nơi ghi giấy phép." : "";
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-600">{cover && "Ảnh ngang 16:9, rộng từ 1200 điểm ảnh. "}Ảnh được nén ngay trên máy này và bỏ vị trí chụp trước khi gửi đi. Ảnh trận đấu trên báo và mạng xã hội gần như luôn có bản quyền: không chắc quyền thì đừng dùng.</p>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); choose([...e.dataTransfer.files].find((x) => x.type.startsWith("image/"))); }}>
        <label className="block text-sm font-semibold">Tệp ảnh (chọn, hoặc kéo thả vào đây)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={state.busy} className={`${field} border-dashed py-4 file:mr-3 file:rounded file:border-0 file:bg-neutral-200 file:px-2 file:py-1`} onChange={(e) => choose(e.target.files?.[0])} /></label>
      </div>
      <details onToggle={(e) => { if (e.currentTarget.open && stock === null) { setStock("busy"); tools.library().then(setStock, () => setStock("failed")); } }}>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold sm:min-h-8">Dùng lại ảnh đã có trong các bài</summary>
        {stock === "busy" ? <p role="status" className="text-sm">Đang tìm…</p> : stock === "failed" ? <p role="alert" className="text-sm text-red-700">Không lấy được danh sách ảnh.</p> : stock?.length === 0 ? <p className="text-sm text-neutral-600">Chưa bài nào có ảnh.</p> : (
          <ul className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto overscroll-contain sm:grid-cols-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {stock?.map((x) => <li key={x.file}><button type="button" className="w-full rounded-lg border border-neutral-200 p-1 text-left text-xs hover:border-neutral-900" onClick={() => { latest.current += 1; setPhoto(x); setF({ alt: x.alt, caption: x.caption, credit: x.credit, rights: x.rights, source: x.source }); setState({ busy: false, error: "" }); }}><img src={imageUrl(tools.imageBase, x.file, 800)} alt="" loading="lazy" className="aspect-video w-full rounded object-cover" /><span className="mt-1 line-clamp-2">{x.alt}</span></button></li>)}
          </ul>
        )}
      </details>
      {state.busy && <p role="status" className="text-sm">Đang nén và tải lên…</p>}
      {state.error && <p role="alert" className="text-sm font-semibold text-red-700">{state.error}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo && <img src={imageUrl(tools.imageBase, photo.file)} alt="" width={photo.w} height={photo.h} className="h-auto max-h-48 w-auto rounded-lg" />}
      {cover && photo && (photo.w < 1200 || photo.w / photo.h < 1.4) && <p className="text-sm text-amber-800">{photo.w < 1200 ? `Ảnh chỉ rộng ${photo.w} điểm ảnh, thẻ chia sẻ có thể hiện nhỏ.` : "Ảnh gần vuông hoặc dọc sẽ bị cắt trên và dưới trong thẻ tin."}</p>}
      {text("alt", "Mô tả ảnh cho người không nhìn thấy", "Ví dụ: Khán đài sân Emirates kín chỗ trước giờ bóng lăn")}
      {text("caption", "Chú thích (không bắt buộc)", "Điều ảnh muốn nói với người đọc")}
      <label className="block text-sm font-semibold">Quyền dùng ảnh
        <select className={field} value={f.rights} onChange={(e) => setF((old) => ({ ...old, rights: e.target.value as Rights }))}><option value="">Chọn</option>{(Object.keys(RIGHTS) as Rights[]).map((r) => <option key={r} value={r}>{RIGHTS_ASK[r]}</option>)}</select>
      </label>
      {text("credit", "Người chụp hoặc nơi giữ quyền", "Tên hiện dưới ảnh")}
      {f.rights && f.rights !== "own" && text("source", "Đường dẫn tới nơi ghi giấy phép", "https://…")}
      <Actions name={cover ? "Dùng làm ảnh bìa" : start ? "Lưu ảnh" : "Chèn ảnh"} missing={missing} off={state.busy} close={close} act={() => done({ kind: "image", file: photo!.file, w: photo!.w, h: photo!.h, alt: f.alt.trim(), caption: f.caption.trim(), credit: f.credit.trim(), rights: f.rights as Rights, source: f.rights === "own" ? "" : f.source.trim() })} />
    </div>
  );
}

function Actions({ name, missing, off = false, act, close }: { name: string; missing: string; off?: boolean; act: () => void; close: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={small} disabled={missing !== "" || off} onClick={act}>{name}</button>
      <button type="button" className={small} onClick={close}>Đóng</button>
      {missing && <span className="text-sm text-neutral-600">{missing}</span>}
    </div>
  );
}
function Line({ name, hint, value, set, focus = false }: { name: string; hint: string; value: string; set: (v: string) => void; focus?: boolean }) {
  return <label className="block text-sm font-semibold">{name}<input autoFocus={focus} className={field} value={value} placeholder={hint} onChange={(e) => set(e.target.value)} /></label>;
}

export function QuotePanel({ start, done, close }: { start: QuoteFigure | null; done: (f: QuoteFigure) => void; close: () => void }) {
  const [text, setText] = useState(start?.text ?? ""), [who, setWho] = useState(start?.who ?? ""), [source, setSource] = useState(start?.source ?? "");
  const missing = text.trim().length < 10 ? "Chép nguyên văn lời trích." : !who.trim() ? "Ghi tên người nói." : !safeHref(source) ? "Cần đường dẫn https:// tới nơi đã đăng lời này." : "";
  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold">Lời trích nguyên văn (không cần dấu ngoặc kép)<textarea autoFocus rows={3} className={field} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <Line name="Người nói, chức danh" hint="Ví dụ: Mikel Arteta, huấn luyện viên Arsenal" value={who} set={setWho} />
      <Line name="Đường dẫn tới nơi đã đăng" hint="https://…" value={source} set={setSource} />
      <Actions name={start ? "Lưu trích dẫn" : "Chèn trích dẫn"} missing={missing} close={close} act={() => done({ kind: "quote", text: text.trim().replace(/\s+/g, " ").replace(/^["“‘]|["”’]$/g, ""), who: who.trim(), source: source.trim() })} />
    </div>
  );
}

export function VideoPanel({ start, url: given = "", done, close }: { start: VideoFigure | null; url?: string; done: (f: VideoFigure) => void; close: () => void }) {
  const [url, setUrl] = useState(start ? `https://youtu.be/${start.id}` : given), [title, setTitle] = useState(start?.title ?? ""), id = youtubeId(url);
  return (
    <div className="space-y-3">
      <Line focus={!given} name="Đường dẫn YouTube" hint="https://www.youtube.com/watch?v=…" value={url} set={setUrl} />
      <Line focus={!!given} name="Video nói về điều gì" hint="Ví dụ: Tóm tắt trận Arsenal gặp Fulham, kênh Premier League" value={title} set={setTitle} />
      <p className="text-sm text-neutral-600">Chỉ dùng video từ kênh chính thức. Trang không tải gì từ YouTube cho tới khi người đọc bấm phát.</p>
      <Actions name={start ? "Lưu video" : "Chèn video"} missing={!id ? "Dán đường dẫn một video YouTube." : title.trim().length < 10 ? "Tên video cần ít nhất 10 ký tự." : ""} close={close} act={() => done({ kind: "video", id: id!, title: title.trim() })} />
    </div>
  );
}

export function PagePanel({ targets, start, done, close }: { targets: LinkTarget[]; start: PageFigure | null; done: (f: PageFigure) => void; close: () => void }) {
  const [page, setPage] = useState<{ href: string; title: string } | null>(start), [note, setNote] = useState(start?.note ?? "");
  if (!page) return <Pick title="Dẫn tới trang nào?" list={targets.map((t) => ({ key: t.href, text: `${t.phrases[0]} (${t.what})`, also: t.also }))} empty="Chưa có trang nào." pick={(href) => setPage({ href, title: targets.find((t) => t.href === href)!.phrases[0]! })} close={close} />;
  return (
    <div className="space-y-3">
      <Line name="Chữ trên thẻ" hint="Tên trang" value={page.title} set={(title) => setPage({ ...page, title })} />
      <Line focus name="Người đọc được gì khi mở (không bắt buộc)" hint="Ví dụ: Xác suất cả mùa, cập nhật sau mỗi vòng" value={note} set={setNote} />
      <Actions name={start ? "Lưu thẻ" : "Chèn thẻ"} missing={page.title.trim() ? "" : "Thẻ cần có chữ."} close={close} act={() => done({ kind: "page", href: page.href, title: page.title.trim(), note: note.trim() })} />
    </div>
  );
}

export function TablePanel({ start, facts, done, close }: { start: TableFigure | null; facts: readonly FactRow[]; done: (f: TableFigure) => void; close: () => void }) {
  const [title, setTitle] = useState(start?.title ?? ""), [grid, setGrid] = useState<string[][]>(start ? [start.head, ...start.rows] : [["", "", ""], ["", "", ""], ["", "", ""]]);
  const wide = grid[0]!.length, cell = (r: number, c: number, v: string) => setGrid((g) => g.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)));
  const kept = grid.filter((r, i) => i === 0 || r.some((c) => c.trim()));
  const figure: TableFigure = { kind: "table", title: title.trim(), head: kept[0]!.map((c) => c.trim()), rows: kept.slice(1).map((r) => r.map((c) => c.trim())) };
  const missing = title.trim().length < 10 ? "Tiêu đề bảng cần ít nhất 10 ký tự." : figure.head.slice(1).some((c) => !c) ? "Mỗi cột cần tên ở hàng đầu." : figure.rows.length === 0 ? "Bảng cần ít nhất một hàng." : "";
  return (
    <div className="space-y-3">
      <Line focus name="Tiêu đề: bảng cho thấy điều gì" hint="Ví dụ: Sân nhà của hai đội sau 17 vòng" value={title} set={setTitle} />
      <p className="text-sm text-neutral-600">Dán thẳng một vùng chép từ Excel hay Google Sheets vào ô bất kỳ. Ô viết <code>{"{{Nhãn dữ kiện}}"}</code> thì lấy số từ bảng dữ kiện và tự đổi theo.</p>
      <div className="overflow-x-auto" onPaste={(e) => { const t = e.clipboardData.getData("text/plain"), read = t.includes("\t") ? readTable(t) : null; if (read) { e.preventDefault(); setGrid([read.head, ...read.rows]); } }}>
        <table className="w-full min-w-96"><tbody>{grid.map((row, r) => (
          <tr key={r}>{row.map((c, i) => <td key={i} className="p-0.5"><input aria-label={r === 0 ? `Tên cột ${i + 1}` : `Hàng ${r}, cột ${i + 1}`} placeholder={r === 0 ? `Cột ${i + 1}` : ""} className={`${field} px-2 text-sm ${r === 0 ? "font-semibold" : ""}`} value={c} onChange={(e) => cell(r, i, e.target.value)} /></td>)}
            <td className="p-0.5">{r > 0 && grid.length > 2 && <button type="button" className={small} aria-label={`Bỏ hàng ${r}`} onClick={() => setGrid((g) => g.filter((_, i) => i !== r))}>Bỏ</button>}</td></tr>
        ))}</tbody></table>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={small} disabled={grid.length > TABLE_MAX.rows} onClick={() => setGrid((g) => [...g, Array<string>(wide).fill("")])}>Thêm hàng</button>
        <button type="button" className={small} disabled={wide >= TABLE_MAX.columns} onClick={() => setGrid((g) => g.map((r) => [...r, ""]))}>Thêm cột</button>
        <button type="button" className={small} disabled={wide <= 2} onClick={() => setGrid((g) => g.map((r) => r.slice(0, -1)))}>Bỏ cột cuối</button>
      </div>
      {figure.rows.length > 0 && <TableView figure={{ ...figure, title: figure.title || "(Chưa có tiêu đề)" }} facts={facts} />}
      <Actions name={start ? "Lưu bảng" : "Chèn bảng"} missing={missing} close={close} act={() => done(figure)} />
    </div>
  );
}
