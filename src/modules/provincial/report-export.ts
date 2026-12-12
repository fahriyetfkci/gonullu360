import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { ProvincialReport } from "./reports";

const teal = "#00A29B";
const lime = "#7FC200";
const ink = "#1A292B";
const muted = "#677778";
const light = "#F0F5F4";
const band = "#F3F8F7";
const numbers = new Intl.NumberFormat("tr-TR");
const timestamp = new Intl.DateTimeFormat("tr-TR", {
  timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const percentage = (registered: number, attended: number): number => registered ? Math.round(attended * 100 / registered) : 0;

type Value = string | number | null;
type Column = [label: string, width: number];
type Sheet = { name: string; columns: Column[]; rows: Value[][] };

function worksheets({ totals, province, periodLabel, monthly, events, mostActive }: ProvincialReport): Sheet[] {
  return [
    { name: "Özet", columns: [["Gösterge", 32], ["Değer", 16]], rows: [
      ["Kapsam", province], ["Dönem", periodLabel], ["Toplam gönüllü", totals.volunteers],
      ["Dönemde yeni gönüllü", totals.newVolunteers], ["Aktif gönüllü oranı (%)", totals.activeRate],
      ["Tamamlanan etkinlik", totals.events], ["Toplam katılım", totals.attended], ["Katılım oranı (%)", totals.rate],
      ["Gönüllülük saati", totals.hours],
    ] },
    { name: "Aylık", columns: [["Ay", 10], ["Yeni gönüllü", 14], ["Etkinlik", 10], ["Katılım", 10]],
      rows: monthly.map(row => [row.name, row.volunteers, row.events, row.attended]) },
    { name: "İller", columns: [["İl", 16], ["Gönüllü", 10]], rows: [[province, totals.volunteers]] },
    { name: "Etkinlikler", columns: [["Etkinlik", 34], ["Tarih", 12], ["İl", 12], ["Kayıtlı", 12], ["Katılan", 12], ["Oran (%)", 12], ["Harcama (₺)", 12]],
      rows: events.map(row => [row.name, row.date, province, row.registered, row.attended, percentage(row.registered, row.attended), row.expenses]) },
    { name: "En Aktif Gönüllüler", columns: [["Ad Soyad", 18], ["İl", 18], ["Katılım", 18], ["Saat", 18]],
      rows: mostActive.map(row => [row.name, province, row.attended, row.hours]) },
  ];
}

export async function exportWorkbook(report: ProvincialReport): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  for (const { name, columns, rows } of worksheets(report)) {
    const sheet = workbook.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    sheet.columns = columns.map(([header, width]) => ({ header, width }));
    sheet.getRow(1).eachCell(cell => {
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF00A29B" } };
    });
    sheet.addRows(rows);
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: sheet.rowCount, column: columns.length } };
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

type Document = InstanceType<typeof PDFDocument>;
type TextStyle = { size?: number; bold?: boolean; color?: string; width?: number; align?: "left" | "right" };
const margin = 36;

function write(doc: Document, value: Value, x: number, y: number, style: TextStyle = {}): void {
  const { size = 8, bold = false, color = ink, width, align = "left" } = style;
  doc.font(bold ? "Bold" : "Regular").fontSize(size).fillColor(color)
    .text(String(value ?? ""), x, y, { width, align, lineBreak: false, ellipsis: true });
}

function pageHeader(doc: Document, report: ProvincialReport): void {
  const { width } = doc.page;
  doc.rect(0, 0, width * .62, 5).fill(teal);
  doc.rect(width * .62, 0, width * .38, 5).fill(lime);
  doc.font("Bold").fontSize(13);
  const brandWidth = doc.widthOfString("Gönüllü ");
  write(doc, "Gönüllü", margin, 21, { size: 13, bold: true, color: teal });
  write(doc, "360", margin + brandWidth, 21, { size: 13, bold: true, color: lime });
  write(doc, report.organization, width * .6, 24, { size: 9, width: width * .4 - margin, align: "right", color: muted });
  doc.lineWidth(.7).moveTo(margin, 45).lineTo(width - margin, 45).stroke("#D7E0DF");
}

function drawSummary(doc: Document, report: ProvincialReport): void {
  const { totals } = report;
  write(doc, report.title, margin, 48, { size: 20, bold: true });
  write(doc, report.province + " · " + report.periodLabel, margin, 76, { size: 10, color: muted });
  const cardWidth = (doc.page.width - margin * 2 - 27) / 4;
  const kpis: [string, string | number][] = [
    ["Toplam gönüllü", totals.volunteers], ["Yeni gönüllü", totals.newVolunteers], ["Aktif oranı", "%" + totals.activeRate],
    ["Etkinlik", totals.events], ["Katılım", totals.attended], ["Katılım oranı", "%" + totals.rate],
    ["Gönüllülük saati", totals.hours], ["Pasif risk", totals.inactiveRisk],
  ];
  kpis.forEach(([label, value], index) => {
    const x = margin + index % 4 * (cardWidth + 9);
    const y = 110 + Math.floor(index / 4) * 64;
    doc.roundedRect(x, y, cardWidth, 55, 8).fill(light);
    write(doc, label, x + 9, y + 10, { size: 8.5, color: muted });
    write(doc, typeof value === "number" ? numbers.format(value) : value, x + 9, y + 25, { size: 18, bold: true, color: teal });
  });
  write(doc, "İllere göre gönüllü", margin, 235, { size: 13, bold: true });
  const barX = margin + 130;
  const available = doc.page.width - margin - barX - 45;
  write(doc, report.province, margin, 266, { size: 9, width: 125 });
  if (totals.volunteers > 0) doc.roundedRect(barX, 267, available, 9, 4.5).fill(teal);
  write(doc, numbers.format(totals.volunteers), doc.page.width - margin - 35, 266, { size: 9, width: 35, align: "right", bold: true });
}

function drawTable(doc: Document, report: ProvincialReport, title: string, columns: Column[], rows: Value[][], start: number): number {
  const width = doc.page.width - margin * 2;
  const units = columns.reduce((total, [, weight]) => total + weight, 0);
  const cellWidths = columns.map(([, weight]) => width * weight / units);
  let y = start;
  const header = (): void => {
    write(doc, title, margin, y, { size: 13, bold: true });
    y += 29;
    doc.roundedRect(margin, y, width, 20, 4).fill(teal);
    let x = margin;
    columns.forEach(([label], index) => {
      write(doc, label, x + 5, y + 5, { size: 8, bold: true, color: "#FFFFFF", width: cellWidths[index] - 10 });
      x += cellWidths[index];
    });
    y += 20;
  };
  const nextPage = (): void => { doc.addPage(); pageHeader(doc, report); y = 61; };
  if (y + 65 > doc.page.height - 55) nextPage();
  header();
  if (!rows.length) {
    write(doc, "Kayıt yok", margin + 5, y + 4, { color: muted });
    y += 17;
  }
  rows.forEach((row, index) => {
    if (y + 17 > doc.page.height - 55) { nextPage(); header(); }
    if (index % 2) doc.rect(margin, y, width, 17).fill(band);
    let x = margin;
    row.forEach((value, col) => {
      write(doc, value, x + 5, y + 4, { width: cellWidths[col] - 10 });
      x += cellWidths[col];
    });
    y += 17;
  });
  return y + 3;
}

export async function exportPdf(report: ProvincialReport): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 0, bufferPages: true, info: { Title: report.title, Author: "Gönüllü360" } });
  const output = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));
  });
  doc.registerFont("Regular", require.resolve("@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf"));
  doc.registerFont("Bold", require.resolve("@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf"));
  pageHeader(doc, report);
  drawSummary(doc, report);
  const next = drawTable(doc, report, "Etkinlikler", [["Etkinlik", 4], ["Tarih", 2], ["İl", 2], ["Katılan", 1], ["Oran", 1]],
    report.events.map(row => [row.name, row.date.split("-").reverse().join("."), report.province, row.attended, "%" + percentage(row.registered, row.attended)]), 282);
  drawTable(doc, report, "En aktif gönüllüler", [["Ad Soyad", 3], ["İl", 2], ["Katılım", 1], ["Saat", 1]],
    report.mostActive.map(row => [row.name, report.province, row.attended, row.hours]), next);
  const pages = doc.bufferedPageRange();
  for (let index = pages.start; index < pages.start + pages.count; index++) {
    doc.switchToPage(index);
    const y = doc.page.height - 29;
    write(doc, "Oluşturulma: " + timestamp.format(report.generatedAt) + " · Gönüllü360", margin, y, { size: 7.5, color: muted });
    write(doc, (index - pages.start + 1) + " / " + pages.count, doc.page.width - margin - 50, y,
      { size: 7.5, width: 50, align: "right", color: muted });
  }
  doc.end();
  return output;
}
