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

/* ---- Notes, profile, reading: every name and number here is a sample ---- */
import { NotesView } from "@/components/study/room/NotesView";
import { ProfileView } from "@/components/study/room/ProfileView";
import { ReadView } from "@/components/study/room/ReadView";
import { SaveNoteDialog } from "@/components/SaveNoteDialog";
import { useState } from "react";

const td = 'style="background:#fff;padding:10px 12px;border:1px solid #e4e4e7"', th = 'style="background:#0a0a0a;color:#fff;padding:10px 12px"';
const notes: any[] = [
  { id: "n1", courseId: "c2", course: "Human Anatomy", topicId: "t1", topic: "Upper limb", at: "2026-12-28T10:00:00Z",
    html: `<p style="color:#0a0a0a;margin:6px 0">The <strong style="font-weight:700">radial nerve</strong> runs in the spiral groove of the humerus. A fracture of the shaft there can injure it, and the patient cannot extend the wrist: <strong>wrist drop</strong>. Triceps is usually spared, because its branches leave above the groove.</p>`,
    mine: "Mid shaft = radial.\nSurgical neck = axillary.\nMedial epicondyle = ulnar." },
  { id: "n2", courseId: "c2", course: "Human Anatomy", topicId: "t1", topic: "Upper limb", at: "2026-12-26T10:00:00Z",
    html: `<table style="width:100%"><thead><tr><th ${th}>Nerve</th><th ${th}>Sign</th></tr></thead><tbody><tr><td ${td}>Radial</td><td ${td}>Wrist drop</td></tr><tr><td ${td}>Ulnar</td><td ${td}>Claw hand, worst in the 4th and 5th fingers</td></tr><tr><td ${td}>Median</td><td ${td}>Loss of thumb opposition</td></tr></tbody></table>`,
    mine: "" },
  { id: "n3", courseId: "c6", course: "Physiology", topicId: "t2", topic: "Cardiac cycle", at: "2026-12-20T10:00:00Z",
    html: `<p>During <strong>isovolumetric contraction</strong> all four valves are closed. Pressure in the left ventricle rises while its volume stays the same, until it passes the pressure in the aorta and the aortic valve opens.</p><ul><li>S1: mitral and tricuspid valves close.</li><li>S2: aortic and pulmonary valves close.</li></ul>`,
    mine: "Asked in the 2025 midterm. Volume does not change here, only pressure." },
];
const NotesPage = ({ list }: { list: any[] }) => {
  const [all, set] = useState(list);
  return (
    <RoomShell place="notes">
      <NotesView notes={all}
        onWrite={async (id, w) => set((l) => l.map((n) => (n.id === id ? { ...n, mine: w } : n)))}
        onDelete={async (id) => set((l) => l.filter((n) => n.id !== id))} />
    </RoomShell>
  );
};
const Push = () => {
  const [on, set] = useState(true);
  return (
    <>
      <div className="pf-push">
        <div id="l"><b>Phone notifications</b><small>Announcements and events, on this device.</small></div>
        <button type="button" role="switch" aria-checked={on} aria-labelledby="l" className="pf-switch" onClick={() => set(!on)} />
      </div>
      <p className="pf-small">This device is registered. 2 registered devices on your account.</p>
      <button type="button" className="sr-link">Send a test</button>
    </>
  );
};
const wait = async () => ({ ok: true, words: "Saved." });
const Profile = ({ role = "student", roleText }: any) => (
  <RoomShell place="profile">
    <ProfileView email="sara@example.com" first={{ fullName: "Sara Haddad", username: "sara.h", phone: "0790000000" }} role={role} roleText={roleText}
      since="2026-10-04T09:00:00Z" notifications={<Push />} onSave={wait}
      onPassword={async () => ({ ok: false, words: "The current password is not right." })}
      onReset={async () => ({ ok: true, words: "We sent a reset link to sara@example.com. Check your inbox." })} onBilling={async () => null} />
  </RoomShell>
);
const topics = (names: [string, number][]) => names.map(([name, questions], i) => ({ id: name, name, label: i === 1 ? "Midterm" : null, questions }));
const groups = [
  { id: "g1", name: "Limbs", topics: topics([["Upper limb", 64], ["Lower limb", 58], ["Joints and movements", 31]]) },
  { id: "g2", name: "Trunk", topics: topics([["Thorax and heart", 72], ["Abdominal wall and inguinal canal", 40], ["Pelvis and perineum", 45], ["Back and vertebral column", 28]]) },
];
const o = (id: string, right: number, ...text: string[]) => text.map((t, i) => ({ id: `${id}${i}`, label: "ABCDE"[i]!, origLabel: "ABCDE"[i]!, text: t, right: i === right }));
const paper: any[] = [
  { id: "q1", subjectId: "Upper limb", stem: "A 24-year-old man breaks the middle of the shaft of his humerus. He can no longer extend his wrist. Which nerve is injured?", image: null, multiple: false,
    options: o("a", 2, "Axillary nerve", "Median nerve", "Radial nerve", "Ulnar nerve"),
    explanation: "Concept: The radial nerve runs in the spiral groove, on the back of the shaft of the humerus.\n\nWhy the correct answer is right: A fracture of the middle of the shaft injures the radial nerve in its groove. The extensors of the wrist lose their supply, and the wrist drops.\n\nWhy the other options are wrong:\n- **Axillary nerve:** injured at the surgical neck.\n- **Median nerve:** injured above the elbow, in a supracondylar fracture.\n- **Ulnar nerve:** injured behind the medial epicondyle.\n\nSummary:\n| Nerve | Where | Sign |\n|---|---|---|\n| Radial | Spiral groove | Wrist drop ✓ |\n| Ulnar | Medial epicondyle | Claw hand |\n| Median | Supracondylar | Hand of benediction |" },
  { id: "q2", subjectId: "Upper limb", stem: "Which muscle starts the abduction of the arm, from 0 to 15 degrees?", image: null, multiple: false, options: o("b", 1, "Deltoid", "Supraspinatus", "Infraspinatus", "Teres minor"), explanation: "Supraspinatus starts abduction." },
  { id: "q3", subjectId: "Upper limb", stem: "Which bones form the proximal row of the carpus?", image: null, multiple: true, options: [...o("c", 0, "Scaphoid", "Capitate", "Lunate", "Hamate", "Triquetrum")].map((x, i) => ({ ...x, right: i % 2 === 0 })), explanation: "Scaphoid, lunate, triquetrum and pisiform." },
  { id: "q4", subjectId: "Upper limb", stem: "The cubital fossa holds the brachial artery. What lies just medial to the artery?", image: null, multiple: false, options: o("d", 3, "Tendon of biceps", "Radial nerve", "Ulnar nerve", "Median nerve"), explanation: null },
];
const Read = ({ cover = false, dialog = false }: any) => {
  const [covered, setCovered] = useState(cover);
  const [topic, setTopic] = useState("Upper limb");
  return (
    <RoomShell place="read" course={{ id: "c2", title: "Human Anatomy" }}>
      <ReadView course={{ id: "c2", title: "Human Anatomy" }} groups={groups} kept={new Set(["Pelvis and perineum"])}
        topic={groups.flatMap((g) => g.topics).find((t) => t.id === topic)!} questions={paper} failed={false} flags={new Set(["q2"])} covered={covered} canEdit={false}
        onTopic={setTopic} onCover={setCovered} onFlag={() => {}} onNote={() => {}} onRetry={() => {}} />
      <SaveNoteDialog open={dialog} userId="x" onClose={() => {}} onSaved={() => {}}
        payload={{ courseId: "c2", subjectId: "t", questionId: "q", snippetText: "", snippetHtml: notes[0].html }} />
    </RoomShell>
  );
};
Object.assign(pages, {
  notes: () => <NotesPage list={notes} />,
  "notes-empty": () => <NotesPage list={[]} />,
  profile: () => <Profile />,
  golden: () => <Profile role="golden" roleText="All courses and lectures are included." />,
  read: () => <Read />,
  covered: () => <Read cover />,
  "save-note": () => <Read dialog />,
});
