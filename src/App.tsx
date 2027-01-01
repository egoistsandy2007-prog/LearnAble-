import { useEffect, useState, type CSSProperties } from "react";
import "./App.css";
import { buildQuestions, iconFor, qkey, type Question } from "./questions";

type Profile = {
  name: string; age: number; language: string; levels: Record<string, string>;
  voice: boolean; bigText: boolean; contrast: boolean; pin: string; avatar: string;
};
type RecordItem = { date: string; area: string; attempted: number; correct: number; accuracy: number; source: string; level: string; iso?: string; time?: string };
type View = "setup" | "home" | "activity" | "done" | "pin" | "teacher";

const AREAS = ["Numbers & Maths", "Communication", "Daily Living Skills", "Object Recognition"];
const AREA_ICON = ["🔢", "💬", "🧼", "🧸"];
const AREA_COLOR = ["#4f46e5", "#db2777", "#059669", "#d97706"];
const AREA_HINT = ["Count, add and shapes", "Words and feelings", "Safe, everyday skills", "Pictures and names"];
const LEVELS = ["Beginner", "Developing", "Independent"];
const PROFILE_KEY = "learnable-profile";
const HISTORY_KEY = "learnable-progress-history";
const SEEN_KEY = "learnable-seen";
const API = "http://127.0.0.1:8000";
// true = ask Ollama (qwen3) for questions; the built-in age-based generator fills in if Ollama fails or returns too few.
const USE_AI = true;
const EMO = /\p{Extended_Pictographic}\uFE0F?/gu;
const isEmojiOnly = (c: string) => !c.replace(EMO, "").replace(/[\uFE0F\u200D\s]/g, "").length;
const AVATARS = ["🦊", "🐼", "🦁", "🐯", "🐸", "🐧", "🦄", "🐙"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Older saved sessions have no ISO date, so try to read their text date.
const dayOf = (h: RecordItem) => { if (h.iso) return h.iso; const d = new Date(h.date); return isNaN(d.getTime()) ? "" : isoOf(d); };
const CHEERS = ["Well done!", "Great job!", "Super!", "Excellent!", "You did it!", "Fantastic!"];

const seenKeys = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); } catch { return []; } };
const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
const defaultProfile = (): Profile => ({
  name: "", age: 7, language: "English", levels: Object.fromEntries(AREAS.map(a => [a, "Beginner"])),
  voice: true, bigText: false, contrast: false, pin: "1234", avatar: "🦊",
});

// Fewer choices = less overload. Beginner gets 2 choices; others get 3. Emoji are moved out of the sentence.
function prepare(qs: Question[], level: string, area: string): Question[] {
  return qs.map(q => {
    const found = q.question.match(EMO) || [];
    const text = q.question.replace(EMO, "").replace(/\s+/g, " ").replace(/\s+([?.!,])/g, "$1").trim();
    let visual = q.visual || (found.length ? found.join(" ") : undefined);
    if (visual && /[A-Za-z0-9]/.test(visual)) visual = undefined;
    let noIcons = q.noIcons;
    // "What is this?" style questions must always show the object.
    if (area === "Object Recognition" && !visual && /\b(this|picture|see|shown|look)\b/i.test(q.question)) {
      const ic = q.icons?.[q.correct_answer] || iconFor(q.correct_answer);
      if (ic) { visual = ic; noIcons = true; }
    }
    let wrong = q.choices.filter(c => c !== q.correct_answer);
    if (level === "Beginner") wrong = shuffle(wrong).slice(0, 1);
    return { ...q, question: text || q.question, visual, noIcons, choices: shuffle([q.correct_answer, ...wrong]) };
  });
}

export default function App() {
  const [profile, setProfile] = useState<Profile>(() => {
    try { return { ...defaultProfile(), ...(JSON.parse(localStorage.getItem(PROFILE_KEY) || "null") || {}) }; }
    catch { return defaultProfile(); }
  });
  const [view, setView] = useState<View>(() => (localStorage.getItem(PROFILE_KEY) ? "home" : "setup"));
  const [area, setArea] = useState(AREAS[0]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qi, setQi] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [firstTry, setFirstTry] = useState(0);
  const [source, setSource] = useState("local");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [onBreak, setOnBreak] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [calMonth, setCalMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selDay, setSelDay] = useState(() => isoOf(new Date()));
  const [history, setHistory] = useState<RecordItem[]>(() => {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
  });

  useEffect(() => { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); }, [profile]);
  useEffect(() => { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }, [history]);

  // Voice: speaks words only (emoji are removed). queue=true waits for the previous sentence.
  const say = (text: string, queue = false) => {
    if (!profile.voice || !("speechSynthesis" in window)) return;
    const clean = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/\s+/g, " ").trim();
    if (!clean) return;
    if (!queue) window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = USE_AI ? (profile.language === "Kannada" ? "kn-IN" : profile.language === "Hindi" ? "hi-IN" : "en-IN") : "en-IN";
    u.rate = 0.85;
    window.speechSynthesis.speak(u);
  };
  const readQuestion = (x: Question) => {
    say(x.question);
    x.choices.forEach(c => say(c, true));
  };
  const q = questions[qi];
  const stars = history.reduce((s, h) => s + h.correct, 0);
  const choiceIcon = (x: Question, c: string) => (isEmojiOnly(c) || x.noIcons ? "" : x.icons?.[c] || iconFor(c));

  const startActivity = async (chosen: string) => {
    const level = profile.levels[chosen] || "Beginner";
    setArea(chosen); setBusy(true); setOnBreak(false); setFeedback(""); setWrong([]); setDone(false); setFirstTry(0); setQi(0); setNotice("");
    let loaded: Question[] = []; let from = "local";
    const seen = seenKeys();
    if (USE_AI) try {
      const res = await fetch(`${API}/questions`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: chosen, age: profile.age, level, language: profile.language, count: 5, avoid: seen.slice(0, 25) }),
      });
      if (res.ok) { const d = await res.json(); if (d.source === "ollama" && d.questions?.length) { loaded = d.questions; from = "ollama"; } }
    } catch { /* offline: use built-in questions */ }
    loaded = loaded.filter(x => !seen.includes(x.question));
    if (loaded.length < 5) loaded = [...loaded, ...buildQuestions(chosen, profile.age, level, 5 - loaded.length, seen)];
    loaded = prepare(loaded, level, chosen);
    localStorage.setItem(SEEN_KEY, JSON.stringify([...loaded.map(qkey), ...seen].slice(0, 150)));
    setQuestions(loaded); setSource(from); setBusy(false); setView("activity");
    readQuestion(loaded[0]);
  };

  const answer = (choice: string) => {
    if (done || wrong.includes(choice) || !q) return;
    say(choice); // say the word that was touched
    if (choice === q.correct_answer) {
      if (wrong.length === 0) setFirstTry(c => c + 1);
      const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
      setDone(true); setFeedback(`${cheer} ⭐`); say(cheer, true);
    } else if (wrong.length === 0 && q.choices.length > 2) {
      setWrong([choice]); setFeedback("Nice try. Have another go 💙"); say("Nice try. Have another go.", true);
    } else {
      setWrong(w => [...w, choice]); setDone(true);
      setFeedback(`The answer is ${q.correct_answer} 💙`); say(`The answer is ${q.correct_answer}.`, true);
    }
  };

  const next = () => {
    if (qi + 1 < questions.length) {
      setQi(qi + 1); setWrong([]); setDone(false); setFeedback("");
      readQuestion(questions[qi + 1]);
      return;
    }
    const level = profile.levels[area] || "Beginner";
    const acc = Math.round((firstTry / questions.length) * 100);
    setHistory(h => [{ date: new Date().toLocaleDateString(), iso: isoOf(new Date()), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), area, attempted: questions.length, correct: firstTry, accuracy: acc, source, level }, ...h].slice(0, 300));
    // Simple adaptive level: move up after a strong session, down after a hard one.
    const i = LEVELS.indexOf(level); let ni = i;
    if (acc >= 80 && i < LEVELS.length - 1) ni = i + 1;
    if (acc <= 20 && i > 0) ni = i - 1;
    if (ni !== i) {
      setProfile(p => ({ ...p, levels: { ...p.levels, [area]: LEVELS[ni] } }));
      setNotice(ni > i ? `Great progress! ${area} moved up to ${LEVELS[ni]}.` : `${area} moved to ${LEVELS[ni]} to make it easier.`);
    }
    setView("done");
    say(`All done! You got ${firstTry} stars.`);
  };

  // After a correct answer (or after the answer is shown), move on by itself: no Next button.
  useEffect(() => {
    if (!done || view !== "activity") return;
    const t = setTimeout(next, wrong.length ? 3600 : 2400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, view]);

  const goHome = () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); setView("home"); };
  const takeBreak = () => { goHome(); setOnBreak(true); };

  const saveProfile = () => {
    if (!profile.name.trim()) setProfile(p => ({ ...p, name: "Student" }));
    setView("home"); setTimeout(() => say(`Hello ${profile.name || "friend"}. Let's learn together.`), 250);
  };
  const unlock = () => {
    if (pinInput === profile.pin) { setPinInput(""); setView("teacher"); }
    else { setPinInput(""); alert("Wrong PIN"); }
  };
  const exportCsv = () => {
    const rows = [["Date", "Area", "Level", "Score", "Out of", "Accuracy %", "Source"], ...history.map(h => [h.date, h.area, h.level, h.correct, h.attempted, h.accuracy, h.source])];
    const blob = new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `${profile.name || "student"}-progress.csv`; a.click();
  };
  const stat = (a: string) => {
    const h = history.filter(x => x.area === a);
    return { n: h.length, avg: h.length ? Math.round(h.reduce((s, x) => s + x.accuracy, 0) / h.length) : 0 };
  };
  const byDay = history.reduce<Record<string, RecordItem[]>>((m, h) => { const k = dayOf(h); if (k) (m[k] = m[k] || []).push(h); return m; }, {});
  const todayIso = isoOf(new Date());
  const avgAll = history.length ? Math.round(history.reduce((t, h) => t + h.accuracy, 0) / history.length) : 0;
  let streak = 0; { const dd = new Date(); if (!byDay[isoOf(dd)]) dd.setDate(dd.getDate() - 1); while (byDay[isoOf(dd)]) { streak++; dd.setDate(dd.getDate() - 1); } }
  const calStart = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1 - ((calMonth.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => new Date(calStart.getFullYear(), calStart.getMonth(), calStart.getDate() + i));
  const dayList = byDay[selDay] || [];
  const dayStars = dayList.reduce((t, h) => t + h.correct, 0);
  const dayAcc = dayList.length ? Math.round(dayList.reduce((t, h) => t + h.accuracy, 0) / dayList.length) : 0;
  const selDate = new Date(selDay + "T00:00:00");
  const diff = Math.round((selDate.getTime() - new Date(todayIso + "T00:00:00").getTime()) / 86400000);
  const rel = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff === -1 ? "Yesterday" : diff < 0 ? `${-diff} days ago` : `In ${diff} days`;
  const color = AREA_COLOR[Math.max(0, AREAS.indexOf(area))];

  return (
    <div className={`learnable ${profile.bigText ? "big" : ""} ${profile.contrast ? "hc" : ""}`}>
      <header className="topbar">
        <button className="logo" onClick={goHome}><span className="logoMark">🌈</span><span>LearnAble<small>Learn at your own pace</small></span></button>
        <nav>
          {view !== "setup" && <span className="starPill" aria-label={`${stars} stars`}>⭐ {stars}</span>}
          {view !== "setup" && <span className="avatarChip" aria-hidden="true">{profile.avatar}</span>}
          {view !== "home" && <button className="ghost" onClick={goHome}>🏠 Home</button>}
          <button className="ghost" onClick={() => { setPinInput(""); setView("pin"); }}>👩‍🏫 Teacher</button>
        </nav>
      </header>

      {view === "setup" && <main className="card narrow">
        <h1>Welcome to LearnAble 👋</h1>
        <p className="muted">A parent or teacher can set this up in one minute.</p>
        <div className="profileBanner"><div className="avatar big">{profile.avatar}</div><div><strong>{profile.name || "Student profile"}</strong><span className="muted">Age {profile.age} · {profile.language}</span></div></div>
        <div className="avatarPick" role="group" aria-label="Choose an avatar">{AVATARS.map(a => <button type="button" key={a} className={`avatarOpt ${profile.avatar === a ? "on" : ""}`} onClick={() => setProfile(p => ({ ...p, avatar: a }))} aria-label={`Avatar ${a}`}>{a}</button>)}</div>
        <label>Student name<input value={profile.name} onChange={e => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Name or nickname" /></label>
        <label>Age<input type="number" min="3" max="100" value={profile.age} onChange={e => setProfile(p => ({ ...p, age: Number(e.target.value) }))} /></label>
        <label>Language<select value={profile.language} onChange={e => setProfile(p => ({ ...p, language: e.target.value }))}><option>English</option><option>Kannada</option><option>Hindi</option></select></label>
        <h2>Comfort settings</h2>
        <label className="check"><input type="checkbox" checked={profile.voice} onChange={e => setProfile(p => ({ ...p, voice: e.target.checked }))} /> Voice help (reads words and cheers)</label>
        <label className="check"><input type="checkbox" checked={profile.bigText} onChange={e => setProfile(p => ({ ...p, bigText: e.target.checked }))} /> Extra large text</label>
        <label className="check"><input type="checkbox" checked={profile.contrast} onChange={e => setProfile(p => ({ ...p, contrast: e.target.checked }))} /> High contrast colours</label>
        <h2>Learning level for each area</h2>
        <p className="muted">Levels adjust automatically as the student improves. Beginner shows only 2 choices.</p>
        {AREAS.map(a => <label key={a}>{a}<select value={profile.levels[a] || "Beginner"} onChange={e => setProfile(p => ({ ...p, levels: { ...p.levels, [a]: e.target.value } }))}>{LEVELS.map(l => <option key={l}>{l}</option>)}</select></label>)}
        <label>Teacher PIN (4 digits)<input inputMode="numeric" maxLength={4} value={profile.pin} onChange={e => setProfile(p => ({ ...p, pin: e.target.value.replace(/\D/g, "") }))} /></label>
        <button className="primary wide" onClick={saveProfile}>Save and start</button>
      </main>}

      {view === "home" && <main>
        <section className="hero">
          <div>
            <h1>Hello {profile.name || "friend"} 👋</h1>
            <p>{onBreak ? "Break time ☕ Come back whenever you are ready." : "What would you like to learn today?"}</p>
          </div>
          <div className="heroArt" aria-hidden="true">🚀</div>
        </section>
        <section className="profileCard">
          <div className="avatar big">{profile.avatar}</div>
          <div className="pInfo"><strong>{profile.name || "Student"}</strong><span className="muted">Age {profile.age} · {profile.language}</span><button className="ghost small" onClick={() => setView("setup")}>✏️ Edit profile</button></div>
          <div className="statGrid compact">
            <div className="statTile"><b>⭐ {stars}</b><span>Stars</span></div>
            <div className="statTile"><b>📚 {history.length}</b><span>Sessions</span></div>
            <div className="statTile"><b>🎯 {history.length ? avgAll + "%" : "–"}</b><span>Accuracy</span></div>
            <div className="statTile"><b>🔥 {streak}</b><span>Day streak</span></div>
          </div>
        </section>
        <h2 className="sectionTitle">Choose an activity</h2>
        <div className="areaGrid">{AREAS.map((a, i) =>
          <button className="areaCard" style={{ "--c": AREA_COLOR[i] } as CSSProperties} key={a} disabled={busy} onClick={() => startActivity(a)}>
            <span className="areaIcon">{AREA_ICON[i]}</span>
            <span className="areaName">{a}</span>
            <span className="muted">{AREA_HINT[i]}</span>
            <span className="levelTag">{busy && area === a ? "Getting ready…" : profile.levels[a] || "Beginner"}</span>
          </button>)}
        </div>
        <div className="row center"><button className="ghost" onClick={() => setView("setup")}>⚙️ Settings</button></div>
      </main>}

      {view === "activity" && q && <main className="card activity" style={{ "--c": color } as CSSProperties}>
        <div className="activityTop">
          <button className="breakBtn" onClick={takeBreak}>☕ Break</button>
          <span className="areaTitle">{area}</span>
          {profile.voice ? <button className="ghost small" onClick={() => readQuestion(q)}>🔊</button> : <span />}
        </div>
        <div className="progress" aria-label={`Question ${qi + 1} of ${questions.length}`}><i style={{ width: `${((qi + (done ? 1 : 0)) / questions.length) * 100}%` }} /></div>
        <h1 className="question">{q.question}</h1>
        {q.visual && <div className="visual" aria-hidden="true">{q.visual}</div>}
        <div className="choices">{q.choices.map(c => {
          const cls = wrong.includes(c) ? "tried" : done && c === q.correct_answer ? "right" : "";
          const ic = choiceIcon(q, c);
          return <button key={c} className={cls} disabled={wrong.includes(c) || (done && c !== q.correct_answer)} onClick={() => answer(c)}>
            {isEmojiOnly(c) ? <span className="cIcon big">{c}</span> : <>{ic && <span className="cIcon">{ic}</span>}<span className="cWord">{c}</span></>}
          </button>;
        })}</div>
        <div className={`feedback ${done && wrong.length === 0 ? "good" : ""}`} aria-live="polite">{feedback || "\u00A0"}</div>
      </main>}

      {view === "done" && <main className="card narrow center">
        <div className="confetti" aria-hidden="true">🎉 ⭐ 🎊 ⭐ 🎉</div>
        <h1>All done, {profile.name || "friend"}!</h1>
        <div className="bigStars">{"⭐".repeat(firstTry) || "💙"}</div>
        <p>You got {firstTry} star{firstTry === 1 ? "" : "s"}. Thank you for trying!</p>
        {notice && <div className="feedback good">{notice}</div>}
        <button className="primary wide" onClick={() => startActivity(area)}>▶️ Play again</button>
        <button className="ghost wide" onClick={goHome}>🏠 Home</button>
      </main>}

      {view === "pin" && <main className="card narrow center">
        <button className="ghost backBtn" onClick={goHome}>← Back to Home</button>
        <h1>Teacher area 🔒</h1><p className="muted">Enter the 4-digit PIN (default 1234).</p>
        <input type="password" inputMode="numeric" maxLength={4} value={pinInput} onChange={e => setPinInput(e.target.value)} onKeyDown={e => e.key === "Enter" && unlock()} />
        <button className="primary wide" onClick={unlock}>Open</button>
      </main>}

      {view === "teacher" && <main className="card">
        <button className="ghost backBtn" onClick={goHome}>← Back to Home</button>
        <h1>Teacher progress</h1>
        <p><strong>Student:</strong> {profile.name || "Student"} · Age {profile.age} · {profile.language}</p>
        <div className="statGrid">
          <div className="statTile"><b>📚 {history.length}</b><span>Sessions</span></div>
          <div className="statTile"><b>⭐ {stars}</b><span>Stars earned</span></div>
          <div className="statTile"><b>🎯 {history.length ? avgAll + "%" : "–"}</b><span>Average score</span></div>
          <div className="statTile"><b>📅 {Object.keys(byDay).length}</b><span>Active days</span></div>
        </div>
        <h2>Daily progress</h2>
        <p className="muted">Pick any day on the calendar to see what the student did. Dots show the days with activity.</p>
        <div className="teacherGrid">
          <section className="calendar" aria-label="Progress calendar">
            <div className="calHead">
              <button className="calNav" aria-label="Previous month" onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))}>‹</button>
              <div><strong>{MONTHS[calMonth.getMonth()]}</strong><span>{calMonth.getFullYear()}</span></div>
              <button className="calNav" aria-label="Next month" onClick={() => setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))}>›</button>
            </div>
            <div className="calGrid">
              {DOW.map(d => <span key={d} className="calDow">{d}</span>)}
              {cells.map(d => {
                const k = isoOf(d); const dots = Array.from(new Set((byDay[k] || []).map((h: RecordItem): number => AREAS.indexOf(h.area)))).slice(0, 3) as number[];
                return <button key={k} className={`calDay ${d.getMonth() !== calMonth.getMonth() ? "out" : ""} ${k === todayIso ? "today" : ""} ${k === selDay ? "sel" : ""}`}
                  onClick={() => { setSelDay(k); if (d.getMonth() !== calMonth.getMonth()) setCalMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} aria-label={`${d.toDateString()}${byDay[k] ? `, ${byDay[k].length} sessions` : ""}`}>
                  <span>{d.getDate()}</span>
                  <span className="dots">{dots.map((ai: number, j: number) => <i key={j} style={{ background: AREA_COLOR[Math.max(0, ai)] }} />)}</span>
                </button>;
              })}
            </div>
            <button className="ghost small todayBtn" onClick={() => { const n = new Date(); setSelDay(isoOf(n)); setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1)); }}>Jump to today</button>
          </section>
          <section className="dayPanel" aria-live="polite">
            <div className="dayTitle"><span className="relTag">{rel}</span><h3>{selDate.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</h3></div>
            {dayList.length === 0 ? <div className="emptyDay">{diff > 0 ? "This day has not come yet." : "No sessions on this day."}</div> : <>
              <div className="daySummary"><span>📚 {dayList.length} session{dayList.length === 1 ? "" : "s"}</span><span>⭐ {dayStars} stars</span><span>🎯 {dayAcc}% average</span></div>
              {dayList.map((h, i) => <div className="sessionCard" key={i} style={{ "--c": AREA_COLOR[Math.max(0, AREAS.indexOf(h.area))] } as CSSProperties}>
                <div className="sTime">{h.time || "–"}</div>
                <div className="sBody"><strong>{h.area}</strong><span className="muted">Level: {h.level || "-"} · Questions from {h.source}</span><div className="miniBar"><i style={{ width: `${h.accuracy}%` }} /></div></div>
                <div className="sScore">{h.correct}/{h.attempted}<small>{h.accuracy}%</small></div>
              </div>)}
            </>}
          </section>
        </div>
        <h2>Progress by area</h2>
        <div className="tableWrap"><table><thead><tr><th>Area</th><th>Current level</th><th>Sessions</th><th>Average score</th></tr></thead>
          <tbody>{AREAS.map(a => { const s = stat(a); return <tr key={a}><td>{a}</td><td>{profile.levels[a]}</td><td>{s.n}</td><td>{s.n ? s.avg + "%" : "–"}</td></tr>; })}</tbody></table></div>
        <p className="muted">Score = questions answered correctly on the first try. Data stays in this browser.</p>
        <h2>All sessions</h2>
        {history.length === 0 ? <p>No completed sessions yet.</p> : <div className="tableWrap"><table><thead><tr><th>Date</th><th>Area</th><th>Level</th><th>Score</th><th>Questions from</th></tr></thead>
          <tbody>{history.map((h, i) => <tr key={i}><td>{h.date}</td><td>{h.area}</td><td>{h.level || "-"}</td><td>{h.correct}/{h.attempted}</td><td>{h.source}</td></tr>)}</tbody></table></div>}
        <div className="row">
          <button className="ghost" onClick={() => setView("setup")}>⚙️ Edit levels & settings</button>
          <button className="ghost" disabled={!history.length} onClick={exportCsv}>⬇️ Download CSV</button>
          <button className="ghost" onClick={() => { if (confirm("Clear all saved progress?")) { setHistory([]); localStorage.removeItem(HISTORY_KEY); localStorage.removeItem(SEEN_KEY); } }}>🗑️ Clear</button>
        </div>
      </main>}

      <footer>LearnAble prototype · No timers · No pressure</footer>
    </div>
  );
}