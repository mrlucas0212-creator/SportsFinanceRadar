import { fanText } from "@/lib/fan-text";
import type { Locale } from "@/lib/i18n";
import { SITE_NAME } from "@/lib/site";
import type { FanChart } from "@/packages/mystic/sports/fan-chart";

export const CARD = { width: 1080, height: 1350 };
const LEFT = 90;

/** Vẽ thẻ ảnh ngay trong trình duyệt. Không ghi ngày sinh lên thẻ. */
export async function drawFanCard(canvas: HTMLCanvasElement, chart: FanChart, locale: Locale): Promise<void> {
  const text = fanText(locale);
  const trait = text.numbers[chart.number]!;
  const family = getComputedStyle(document.body).fontFamily;
  // Máy thiếu phông dự phòng (Android không có Arial) thì load() báo lỗi; vẫn vẽ tiếp.
  await Promise.allSettled([400, 700].map((w) => document.fonts.load(`${w} 40px ${family}`, "Đường ẵ 1")));
  const c = canvas.getContext("2d");
  if (!c) return;
  const write = (line: string, y: number, size: number, weight = 400, color = "#ffffff") => {
    c.font = `${weight} ${size}px ${family}`;
    c.fillStyle = color;
    c.fillText(line, LEFT, y);
  };
  /** Xuống dòng theo từ, trả toạ độ dòng kế tiếp. */
  const paragraph = (value: string, y: number, size: number, color: string) => {
    c.font = `400 ${size}px ${family}`;
    let line = "";
    for (const word of value.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > CARD.width - 2 * LEFT) {
        write(line, y, size, 400, color);
        y += size * 1.4;
        line = word;
      } else line = next;
    }
    write(line, y, size, 400, color);
    return y + size * 1.4;
  };

  c.fillStyle = "#171717";
  c.fillRect(0, 0, CARD.width, CARD.height);
  c.fillStyle = "#b91c1c";
  c.fillRect(0, 0, CARD.width, 18);
  write(text.title, 130, 40, 700, "#d4d4d4");
  write(String(chart.number), 420, 280, 700);
  write(trait.name, 530, 76, 700);
  write(`${text.signName(chart.sign.branch_index, chart.sign.stem, chart.sign.branch)} · ${text.napAm(chart.sign.nap_am, chart.sign.element)}`, 600, 36, 400, "#d4d4d4");
  let y = paragraph(trait.fit, 700, 40, "#ffffff");
  y = paragraph(trait.trip, y + 20, 40, "#d4d4d4");
  if (chart.in_step.length > 0) {
    write(text.inStep, y + 60, 34, 700, "#fca5a5");
    paragraph(chart.in_step.map((m) => m.athlete.name).join(", "), y + 118, 42, "#ffffff");
  }
  write(SITE_NAME, CARD.height - 70, 40, 700);
}
