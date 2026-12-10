import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, Info, Mic, Send, Sprout, Square, Volume2 } from "lucide-react";
import { GlowCard, MovingBorder, SplitText, TextGenerate, Thinking, useSeconds } from "./components/ui/fx";
import { AkuafoFace } from "./components/ui/akuafo-face";
import { LanguagePicker } from "./components/ui/language-picker";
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

  // Last three answered turns, in English, for follow-up questions.
  const history = () =>
    turns
      .filter((t) => t.answer)
      .slice(-3)
      .map((t) => ({ q: t.answer!.question_english || t.answer!.question, a: t.answer!.answer_english }));

  const ask = (q: string) => {
    const question = q.trim();
    if (question.length < 3 || busy) return;
    setInput("");
    run(question, false, () => askText(question, language, live, history()));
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
    run("Listening to your question…", true, () => askVoice(audio, language, history()));
  };

  return (
    <div className="min-h-screen bg-cream-50 text-soil-950">
      <div className="kente h-2" aria-hidden />
      <header className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <img src={assistantAvatar()} alt="" className="size-9 rounded-xl" />
          <p className="font-display text-xl font-bold leading-none">Akuafo Voice</p>
        </div>
        <LanguagePicker value={language} onChange={setLanguage} />
      </header>

      <main className="mx-auto max-w-4xl px-5 pb-44">
        {turns.length === 0 && (
          <section className="flex flex-col items-center pt-6 text-center sm:pt-10">
            <AkuafoFace mood={recording ? "listening" : busy ? "thinking" : "idle"} size={150} />
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.55, type: "spring", stiffness: 260, damping: 20 }}
              className="relative mt-3 rounded-2xl border border-soil-600/10 bg-white px-5 py-3"
            >
              <span className="absolute -top-2 left-1/2 size-4 -translate-x-1/2 rotate-45 border-l border-t border-soil-600/10 bg-white" aria-hidden />
              <SplitText
                text={recording ? "I'm listening…" : "Akwaaba! Ask me about your farm."}
                className="font-display text-2xl font-bold leading-snug text-leaf-900 sm:text-3xl"
              />
            </motion.div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.1 }}
              className="mt-3 text-soil-600"
            >
              Speak or type in <span className="font-semibold text-leaf-700">Twi</span> or{" "}
              <span className="font-semibold text-leaf-700">Dagbani</span>. I'll answer out loud.
            </motion.p>
            <motion.div
              className="mt-7 flex max-w-2xl flex-wrap justify-center gap-2"
              initial="hidden"
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 1.3 } } }}
            >
              {SUGGESTIONS.map((s) => (
                <motion.button
                  key={s}
                  variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } }}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => ask(s)}
                  className="inline-flex items-center gap-2 rounded-full border border-leaf-700/15 bg-white px-4 py-2 text-left text-sm text-soil-800 transition-colors hover:border-leaf-500/50 hover:bg-leaf-300/15"
                >
                  <Sprout className="size-3.5 shrink-0 text-leaf-500" aria-hidden />
                  {s}
                </motion.button>
              ))}
            </motion.div>
          </section>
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
  const translated = answer.mode !== "greeting" && answer.language !== "eng" && answer.question_english && answer.question_english !== answer.question;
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
