import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Info, Languages, Mic, Send, Sprout, Square, Volume2 } from "lucide-react";
import { GlowCard, MovingBorder, ShinyText, SpotlightSection, SplitText, TextGenerate, Thinking, useSeconds } from "./components/ui/fx";
import { askText, askVoice, backendAvailable, LANGUAGES, SUGGESTIONS, type Answer } from "./lib/api";
import { assistantAvatar, farmerAvatar } from "./lib/avatar";
import { cn } from "./lib/cn";
import { WavRecorder } from "./lib/wav";

type Turn = { id: number; question: string; voice: boolean; answer?: Answer; error?: string };

export default function App() {
  const [status, setStatus] = useState<"checking" | "live" | "demo">("checking");
  const live = status === "live";
  const [language, setLanguage] = useState("eng");
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorder = useRef<WavRecorder | null>(null);
  const seconds = useSeconds(recording);
  const bottom = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    backendAvailable().then((ok) => {
      setStatus(ok ? "live" : "demo");
      if (ok) setLanguage((l) => (l === "eng" ? "twi" : l)); // live server: start in Twi
    });
  }, []);
  useEffect(() => {
    if (turns.length) bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  const run = async (question: string, voice: boolean, job: () => Promise<Answer>) => {
    const id = nextId.current++;
    setTurns((t) => [...t, { id, question, voice }]);
    setBusy(true);
    try {
      const answer = await job();
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, question: voice ? answer.question : x.question, answer } : x)));
    } catch (e) {
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, error: (e as Error).message } : x)));
    } finally {
      setBusy(false);
    }
  };

  const ask = (q: string) => {
    const question = q.trim();
    if (question.length < 3 || busy) return;
    setInput("");
    run(question, false, () => askText(question, language, live));
  };

  const toggleMic = async () => {
    if (!live) return;
    if (!recording) {
      try {
        recorder.current = new WavRecorder();
        await recorder.current.start();
        setRecording(true);
      } catch {
        setTurns((t) => [...t, { id: nextId.current++, question: "(microphone)", voice: true, error: "Microphone permission was refused." }]);
      }
      return;
    }
    setRecording(false);
    const audio = await recorder.current!.stop();
    run("Listening to your question…", true, () => askVoice(audio, language));
  };

  return (
    <div className="min-h-screen bg-cream-50 text-soil-950">
      <div className="kente h-2" aria-hidden />
      <header className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <img src={assistantAvatar()} alt="" className="size-9 rounded-xl" />
          <div>
            <p className="font-display text-lg font-bold leading-none">Akuafo Voice</p>
            <p className="text-xs text-soil-600">Farming answers in your language</p>
          </div>
        </div>
        <label className="flex items-center gap-2 rounded-full border border-soil-600/20 bg-white px-3 py-1.5 text-sm">
          <Languages className="size-4 text-leaf-700" aria-hidden />
          <span className="sr-only">Language</span>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="bg-transparent font-medium outline-none">
            {Object.entries(LANGUAGES).map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </header>

      <main className="mx-auto max-w-4xl px-5 pb-44">
        {turns.length === 0 && (
          <SpotlightSection className="mt-2 rounded-3xl bg-leaf-900 px-6 py-12 text-cream-50 sm:px-10">
            <div className="mb-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs">
                <Sprout className="size-3.5" aria-hidden /> Voice and translation by Khaya AI
              </span>
            </div>
            <SplitText text="Ask about your farm in Twi or Dagbani. Hear the answer back." className="font-display text-3xl font-bold leading-tight sm:text-5xl" />
            <p className="mt-4 max-w-xl text-cream-100/85">
              Speak or type a question about crops, pests or soil. Answers come from thousands of real questions asked by Ghanaian
              farmers.
            </p>
            <ShinyText base="#f4ead2" className="mt-6 inline-block text-sm font-medium">Akuafo means "farmers" in Twi</ShinyText>
            <div className="mt-8 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="rounded-full border border-white/20 bg-white/5 px-3.5 py-2 text-left text-sm transition hover:bg-white/15"
                >
                  {s}
                </button>
              ))}
            </div>
          </SpotlightSection>
        )}

        {status === "checking" && (
          <p className="mt-5 flex items-center gap-2 text-sm text-soil-600">
            <Thinking /> Waking the server. This can take up to a minute.
          </p>
        )}
        {status === "demo" && (
          <p className="mt-5 flex items-start gap-2 rounded-2xl bg-sun-200/50 px-4 py-3 text-sm text-soil-800">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            Preview mode: English text only, from a 24-question sample.
          </p>
        )}

        <ol className="mt-6 space-y-6">
          <AnimatePresence initial={false}>
            {turns.map((t) => (
              <motion.li key={t.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
                <div className="flex items-start justify-end gap-3">
                  <p className="max-w-[80%] rounded-2xl rounded-tr-md bg-soil-800 px-4 py-2.5 text-cream-50">
                    {t.voice && <Mic className="mr-1.5 inline size-3.5 opacity-70" aria-label="Spoken question" />}
                    {t.question}
                  </p>
                  <img src={farmerAvatar(`farmer-${t.id % 7}`)} alt="" className="size-9 rounded-full bg-sun-200" />
                </div>
                <div className="flex items-start gap-3">
                  <img src={assistantAvatar()} alt="" className="size-9 rounded-full" />
                  <div className="min-w-0 flex-1">
                    {t.error ? (
                      <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{t.error}</p>
                    ) : t.answer ? (
                      <AnswerCard answer={t.answer} />
                    ) : (
                      <div className="inline-flex rounded-2xl border border-soil-600/10 bg-white px-4 py-3">
                        <Thinking />
                      </div>
                    )}
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        <div ref={bottom} />
      </main>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="fixed inset-x-0 bottom-0 border-t border-soil-600/10 bg-cream-50/90 backdrop-blur"
      >
        <div className="mx-auto flex max-w-4xl items-center gap-3 px-5 py-4">
          <MovingBorder active={recording}>
            <button
              type="button"
              onClick={toggleMic}
              disabled={!live || (busy && !recording)}
              title={live ? (recording ? "Stop and send" : "Tap, ask your question, tap again") : "Voice needs the live server"}
              className={cn(
                "grid size-12 place-items-center rounded-full text-white transition",
                recording ? "bg-red-700" : "bg-leaf-700 hover:bg-leaf-900",
                "disabled:cursor-not-allowed disabled:bg-soil-600/40",
              )}
            >
              {recording ? <Square className="size-5" aria-label="Stop recording" /> : <Mic className="size-5" aria-label="Record question" />}
            </button>
          </MovingBorder>
          {recording ? (
            <p className="flex-1 text-sm font-medium text-red-800">Recording… {seconds}s. Tap the square to send.</p>
          ) : (
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={language === "eng" ? "Type a farming question…" : `Type in ${LANGUAGES[language]} or English…`}
              className="min-w-0 flex-1 rounded-full border border-soil-600/20 bg-white px-4 py-3 outline-none focus:border-leaf-500"
            />
          )}
          <button
            type="submit"
            disabled={busy || recording || input.trim().length < 3}
            className="grid size-12 place-items-center rounded-full bg-sun-400 text-soil-950 transition hover:brightness-95 disabled:opacity-40"
          >
            <Send className="size-5" aria-label="Send" />
          </button>
        </div>
        <p className="mx-auto max-w-4xl px-5 pb-3 text-center text-[11px] text-soil-600">
          Speech and translation by{" "}
          <a href="https://khaya.ai" target="_blank" rel="noreferrer" className="font-medium text-leaf-700 underline-offset-2 hover:underline">
            Khaya AI
          </a>{" "}
          (GhanaNLP)<span className="hidden sm:inline"> · Data:{" "}
          <a
            href="https://huggingface.co/datasets/ghananlpcommunity/ghana-farmer-qa"
            target="_blank"
            rel="noreferrer"
            className="underline-offset-2 hover:underline"
          >
            Ghana Farmer Q&A
          </a>{" "}
          (CC BY-NC 4.0)</span> · Check chemicals and doses with your extension officer.
          <span className="mt-1 block">
            Developed by{" "}
            <a
              href="https://github.com/Abdull-Kudus"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-leaf-700 underline-offset-2 hover:underline"
            >
              Abdul Kudus
            </a>
          </span>
        </p>
      </form>
    </div>
  );
}

function AnswerCard({ answer }: { answer: Answer }) {
  const audio = answer.audio_base64 ? `data:audio/wav;base64,${answer.audio_base64}` : null;
  const translated = answer.language !== "eng" && answer.question_english && answer.question_english !== answer.question;
  return (
    <div className="space-y-3">
      <div className="rounded-2xl rounded-tl-md border border-soil-600/10 bg-white px-5 py-4">
        {translated && (
          <p className="mb-3 rounded-xl bg-cream-100 px-3 py-2 text-sm text-soil-800">
            <span className="font-semibold">What I understood:</span> {answer.question_english}
            {answer.glossary_terms?.length ? (
              <span className="block text-xs text-soil-600">Crop words from your question: {answer.glossary_terms.join(", ")}</span>
            ) : null}
          </p>
        )}
        {answer.answer_local && (
          <p className="mb-2 font-display text-lg font-semibold text-leaf-900" lang={answer.language}>
            {answer.answer_local}
          </p>
        )}
        <TextGenerate text={answer.answer_english} className={answer.answer_local ? "text-sm text-soil-600" : ""} />
        {audio && (
          <div className="mt-3 flex items-center gap-2">
            <Volume2 className="size-4 text-leaf-700" aria-hidden />
            <audio controls src={audio} className="h-9 w-full max-w-xs" />
          </div>
        )}
      </div>

      {answer.sources.length > 0 && (
        <details className="group">
          <summary className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-leaf-700">
            <BookOpen className="size-4" aria-hidden /> Where this came from ({answer.sources.length})
          </summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {answer.sources.map((s) => (
              <GlowCard key={s.id} className="p-3.5">
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-leaf-300/40 px-2 py-0.5 font-medium text-leaf-900">{s.category}</span>
                  <span className="tabular-nums text-soil-600">match {s.score.toFixed(2)}</span>
                </div>
                <p className="text-sm font-semibold">{s.question}</p>
                <p className="mt-1 line-clamp-3 text-sm text-soil-600">{s.answer}</p>
              </GlowCard>
            ))}
          </div>
        </details>
      )}
      {answer.notes.map((n) => (
        <p key={n} className="text-xs text-soil-600">
          {n}
        </p>
      ))}
    </div>
  );
}
