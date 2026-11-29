import type { SceneTiming } from "@/lib/project-visual-timings";

const upload = 0;
const profile = 0.9;
const generate = profile + 1.68;
const check = generate + 1.74;
const grade = check + 2.1;

export const timing = {
  total: grade + 2.26,
  beats: [
    { label: "Upload", detail: "Students upload past exams and course notes.", at: upload },
    { label: "Profile", detail: "Exai reads the exam's language, task patterns, marks, format and difficulty.", at: profile },
    { label: "Generate", detail: "A new question uses the notes for content and cites a past exam question for style.", at: generate },
    { label: "Check", detail: "Exai rejects copied stems, duplicates and malformed questions before saving.", at: check },
    { label: "Grade", detail: "Graded feedback flags weak topics for follow‑up practice.", at: grade },
  ],
} satisfies SceneTiming;

export const phases = {
  materials: { at: upload, dur: 0.32, stagger: 0.24 },
  profile: { at: profile, dur: 0.38 },
  question: { at: generate, dur: 0.38 },
  candidate: { at: check, dur: 0 },
  passed: { at: check + 0.84, dur: 0 },
  checksExit: grade,
  placeholder: { at: grade, dur: 0.12 },
  answer: { at: grade + 0.13, dur: 0.04, stagger: 0.045 },
  result: { at: grade + 0.92, dur: 0.34 },
  followUp: { at: grade + 1.43, dur: 0.32 },
};
