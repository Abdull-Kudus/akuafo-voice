import sample from "./sample_farmer_qa.json";

export type Source = { id: string; question: string; answer: string; category: string; score: number };
export type Answer = {
  question: string;
  question_english: string;
  answer_english: string;
  answer_local?: string | null;
  audio_base64?: string | null;
  language: string;
  mode: string;
  sources: Source[];
  glossary_terms?: string[];
  notes: string[];
};

export const LANGUAGES: Record<string, string> = {
  twi: "Twi (Asante)",
  dag: "Dagbani",
  eng: "English",
  ewe: "Ewe",
  gaa: "Ga",
  fat: "Fante",
};

const DEMO = import.meta.env.VITE_DEMO === "1";

/** True once the API answers. A free Render server can take ~50 s to wake, so keep trying. */
export async function backendAvailable(): Promise<boolean> {
  if (DEMO) return false;
  const deadline = Date.now() + 75_000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch("/api/health", { signal: AbortSignal.timeout(20_000) });
      if (r.ok) return true;
      if (r.status === 404) return false; // static host with no API
    } catch {
      /* server still waking up */
    }
    await new Promise((res) => setTimeout(res, 3000));
  }
  return false;
}

/** Earlier turns (in English) so follow-up questions have context. */
export type Turn = { q: string; a: string };

export async function askText(question: string, language: string, live: boolean, history: Turn[] = []): Promise<Answer> {
  if (!live) return demoAnswer(question, language);
  const r = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, language, speak: language !== "eng", history }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? `Server error ${r.status}`);
  return r.json();
}

export async function askVoice(audio: Blob, language: string, history: Turn[] = []): Promise<Answer> {
  const form = new FormData();
  form.append("audio", audio, "question.wav");
  form.append("language", language);
  form.append("history", JSON.stringify(history));
  const r = await fetch("/api/voice", { method: "POST", body: form });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail ?? `Server error ${r.status}`);
  return r.json();
}

/* ---------- demo mode: the same retrieve-then-answer idea, in the browser ---------- */

const STOP = new Set(
  "a an and are as at be but by do does for from has have how i if in into is it its me my of on or our so that the their them then there these they this to too was we what when where which while who why will with you your".split(" "),
);
const tokens = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(ing|es|s)$/, ""));

type Doc = { item: Source; tf: Map<string, number> };
const docs: Doc[] = (sample as Omit<Source, "score">[]).map((item) => {
  const tf = new Map<string, number>();
  for (const t of tokens(`${item.question} ${item.question} ${item.answer}`)) tf.set(t, (tf.get(t) ?? 0) + 1);
  return { item: { ...item, score: 0 }, tf };
});
const df = new Map<string, number>();
docs.forEach((d) => d.tf.forEach((_, t) => df.set(t, (df.get(t) ?? 0) + 1)));
const idf = (t: string) => Math.log((1 + docs.length) / (1 + (df.get(t) ?? 0))) + 1;
const weigh = (tf: Map<string, number>) => {
  const v = new Map<string, number>();
  tf.forEach((c, t) => v.set(t, (1 + Math.log(c)) * idf(t)));
  const n = Math.hypot(...v.values()) || 1;
  v.forEach((x, t) => v.set(t, x / n));
  return v;
};
const vectors = docs.map((d) => weigh(d.tf));

export function demoSearch(q: string, k = 3): Source[] {
  const tf = new Map<string, number>();
  tokens(q).forEach((t) => tf.set(t, (tf.get(t) ?? 0) + 1));
  const qv = weigh(tf);
  return vectors
    .map((v, i) => {
      let s = 0;
      qv.forEach((x, t) => (s += x * (v.get(t) ?? 0)));
      return { ...docs[i].item, score: Math.round(s * 1000) / 1000 };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

async function demoAnswer(question: string, language: string): Promise<Answer> {
  await new Promise((r) => setTimeout(r, 650));
  const sources = demoSearch(question);
  const ok = sources[0]?.score >= 0.12;
  const notes = language !== "eng" ? [`${LANGUAGES[language]} replies need the live server.`] : [];
  return {
    question,
    question_english: question,
    answer_english: ok
      ? sources[0].answer
      : "I am not sure about this one. Please ask your local agricultural extension officer for advice.",
    answer_local: null,
    audio_base64: null,
    language,
    mode: "demo",
    sources,
    notes,
  };
}

export const SUGGESTIONS = [
  "Why are there holes in my maize leaves with small caterpillars inside?",
  "Why do my yams rot in storage?",
  "My tomato flowers fall off before fruiting. Why?",
  "Why do young cocoa seedlings need shade?",
  "How can cowpeas help my soil?",
];
