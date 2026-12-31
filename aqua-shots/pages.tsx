import type { ComponentType } from "react";
import { ExamRecall } from "@/components/ExamRecallModal";
import { FrontBar } from "@/components/home/front/FrontBar";
import { byYear } from "@/components/study/room/catalogue";
import { CoursesView } from "@/components/study/room/CoursesView";
import { RoomShell } from "@/components/study/room/RoomShell";
import { FALLBACK_COURSE_OPTIONS } from "@/lib/course-options";
import "@/components/home/front/front.css";

const P = "/photos/years/";
const rows: any[] = [
  ["Chemistry", 7, null, "major", P + "zero.webp", 0, 612, 14, {}],
  ["Medical Biology", 7, null, "major", P + "2.webp", 0, 540, 11, {}],
  ["Human Anatomy", 1, 1, "major", P + "1.webp", 0, 1840, 22, { badge: "Most wanted", badge_color: "#f59e0b" }],
  ["Histology", 1, 1, "major", P + "3.webp", 0, 920, 16, {}],
  ["Biophysics", 1, 1, "minor", null, 0, 310, 8, {}],
  ["Human Anatomy, head and neck", 1, 2, "major", P + "1.webp", 10, 1120, 12, {}],
  ["Physiology", 2, 1, "major", P + "2.webp", 10, 1530, 19, { compare_at_price: 20, discount_active: true, discount_ends_at: "2027-01-12T00:00:00Z" }],
  ["Biochemistry", 2, 1, "major", P + "zero.webp", 0, 1210, 17, {}],
  ["Microbiology", 2, 2, "major", P + "3.webp", 10, 980, 15, {}],
  ["Pathology", 3, 1, "major", P + "3.webp", 10, 1760, 21, {}],
  ["Pharmacology", 3, 1, "major", P + "4.webp", 0, 1405, 18, { badge: "New", badge_color: "#58cc02" }],
  ["Pathophysiology", 3, 2, "major", null, 0, 640, 9, {}],
  ["Internal Medicine", 4, null, "major", P + "4.webp", 15, 1320, 16, {}],
  ["General Surgery", 4, null, "major", P + "6.webp", 15, 870, 12, { coming_soon: true }],
  ["Ophthalmology", 5, 1, "minor", P + "5.webp", 0, 420, 7, {}],
  ["Pediatrics", 5, 1, "major", null, 0, 760, 11, {}],
  ["Emergency Medicine", 6, null, "major", P + "6.webp", 0, 0, 0, { coming_soon: true }],
  ["Medical Latin", 0, null, "minor", null, 0, 260, 6, {}],
].map(([title, year, semester, category, image_url, price, q, t, more]: any, i) => ({
  id: `c${i}`, title, year, semester, category, image_url, price, currency: "USD", subjects_count: t,
  questions_count_mid: q, questions_count_final: 0, ...more,
}));
const years = byYear(rows, FALLBACK_COURSE_OPTIONS, Date.parse("2026-12-31T12:00:00Z"));
const mine = new Map([["c0", { done: 98 }], ["c2", { done: 612 }], ["c3", { done: 0 }], ["c6", { done: 240 }]]);
const recall = <ExamRecall groups={years.map((y) => ({ year: y.year, label: y.name, courses: y.courses }))} />;
const view = (own: typeof mine, q = "") => (
  <CoursesView
    title="Every course, organized for exams."
    text="Browse the full question bank by year. Midterms, finals, every subject — searchable, explained, and updated weekly."
    years={years} mine={own} isAdmin={false} firstSearch={q} recall={recall}
  />
);

export const pages: Record<string, ComponentType> = {
  courses: () => <RoomShell place="courses">{view(mine)}</RoomShell>,
  search: () => <RoomShell place="courses">{view(mine, "patho")}</RoomShell>,
  visitor: () => (
    <>
      <div className="fp"><FrontBar /></div>
      <div className="sr cs-visitor"><main className="sr-main">{view(new Map())}</main></div>
    </>
  ),
};
