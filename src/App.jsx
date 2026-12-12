import { Fragment, useEffect, useRef, useState } from "react";
import CONFIG from "./config.js";

const C = CONFIG;

/* ---------- small helpers ---------- */
function useReveal() {
  const [el, setEl] = useState(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  return [setEl, seen];
}

/* The section owns its background (always visible, so the colour blend never flickers);
   only the inner content fades in. `decor` = background layers (castle, columns, garland). */
function Section({ className = "", decor = null, children }) {
  const [ref, seen] = useReveal();
  return (
    <section ref={ref} className={`sec ${className}`}>
      {decor}
      <div className={`inner reveal ${seen ? "in" : ""}`}>{children}</div>
    </section>
  );
}
function Head({ eyebrow, title }) {
  return (
    <header className="head">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="gold">{title}</h2>
      <Orn />
    </header>
  );
}
function Bidi({ text }) {
  return text.split(/(\([\d:]+\))/).map((t, i) => (/^\([\d:]+\)$/.test(t) ? <bdi key={i} dir="ltr">{t}</bdi> : t));
}
/* Pass a name with its extension ("book.jpg"), or without ("cloud") and it tries png → jpg → jpeg → webp. */
const EXTS = ["png", "jpg", "jpeg", "webp"];
function Deco({ file, className = "" }) {
  const hasExt = /\.\w+$/.test(file);
  const [i, setI] = useState(0);
  if (!hasExt && i >= EXTS.length) return null;
  const src = hasExt ? `/art/${file}` : `/art/${file}.${EXTS[i]}`;
  return <img className={`deco ${className}`} src={src} alt="" aria-hidden="true" onError={() => !hasExt && setI(i + 1)} />;
}
function Orn() {
  return <span className="rule" aria-hidden="true" />;
}
function Garland({ className = "" }) {
  return <Deco file="garland.png" className={`garland ${className}`} />;
}

/* ---------- music: file if provided, otherwise a dreamy generated pad + music-box ---------- */
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
// D major, slow and suspended: Dmaj7 · Bm11 · Gmaj13 · A6/9
const CHORDS = [
  [50, 57, 61, 66, 69],
  [47, 54, 57, 61, 64],
  [43, 50, 54, 59, 64],
  [45, 52, 57, 61, 66],
];
const BELLS = [74, 76, 78, 81, 83, 85, 86, 90];
const CHORD_LEN = 8;

function useMusic() {
  const [on, setOn] = useState(false);
  const ref = useRef({});

  const stop = () => {
    const r = ref.current;
    clearInterval(r.timer);
    r.audio?.pause();
    if (r.ctx) {
      const { ctx, master } = r;
      try {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.2);
      } catch (e) { }
      setTimeout(() => ctx.close?.(), 1400);
    }
    ref.current = {};
  };

  const start = () => {
    if (C.musicFile) {
      const a = new Audio(C.musicFile); a.loop = true; a.volume = 0.5;
      a.play().catch(() => { }); ref.current = { audio: a }; return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0, now);
    master.gain.linearRampToValueAtTime(0.55, now + 5); // slow fade-in
    master.connect(ctx.destination);

    // cathedral-sized reverb from synthetic noise
    const len = ctx.sampleRate * 6;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const verb = ctx.createConvolver(); verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.75;
    const dry = ctx.createGain(); dry.gain.value = 0.5;
    const bus = ctx.createGain();
    bus.connect(dry); dry.connect(master);
    bus.connect(verb); verb.connect(wet); wet.connect(master);

    // soft pad filter and a gentle echo for the bells
    const padFilter = ctx.createBiquadFilter(); padFilter.type = "lowpass"; padFilter.frequency.value = 1500; padFilter.Q.value = 0.4;
    padFilter.connect(bus);
    const echo = ctx.createDelay(1.5); echo.delayTime.value = 0.62;
    const fb = ctx.createGain(); fb.gain.value = 0.4;
    echo.connect(fb); fb.connect(echo); echo.connect(bus);
    const bellIn = ctx.createGain(); bellIn.connect(bus); bellIn.connect(echo);

    const playChord = (notes, t) => {
      notes.forEach((n, idx) => {
        [-7, 7].forEach((cents, k) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = k ? "triangle" : "sine";
          o.frequency.value = hz(n); o.detune.value = cents;
          const v = (idx === 0 ? 0.05 : 0.03) * (k ? 0.5 : 1);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(v, t + 2.8);
          g.gain.linearRampToValueAtTime(v * 0.75, t + 6);
          g.gain.linearRampToValueAtTime(0, t + CHORD_LEN + 2.6);
          o.connect(g); g.connect(padFilter);
          o.start(t); o.stop(t + CHORD_LEN + 2.7);
        });
      });
    };
    const bell = (n, t) => {
      const out = ctx.createGain();
      const pan = ctx.createStereoPanner?.();
      if (pan) { pan.pan.value = Math.random() * 1.2 - 0.6; out.connect(pan); pan.connect(bellIn); } else out.connect(bellIn);
      [[1, 0.1], [2.76, 0.025]].forEach(([m, v]) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = hz(n) * m;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 3.5);
      });
    };

    let ci = 0, nextChord = now + 0.1, nextBell = now + 3.5;
    const tick = () => {
      const t = ctx.currentTime;
      while (nextChord < t + 1) { playChord(CHORDS[ci++ % CHORDS.length], nextChord); nextChord += CHORD_LEN; }
      while (nextBell < t + 1) {
        bell(BELLS[Math.floor(Math.random() * BELLS.length)], nextBell);
        nextBell += 1.3 + Math.random() * 2.4;
      }
    };
    tick();
    ref.current = { ctx, master, timer: setInterval(tick, 250) };
  };

  const toggle = () => { if (on) { stop(); setOn(false); } else { start(); setOn(true); } };
  const begin = () => { if (!on) { start(); setOn(true); } };
  useEffect(() => stop, []);
  return { on, toggle, begin };
}

/* ---------- ribbon cover: tap the bow and it opens ---------- */
function Cover({ onOpen, opening }) {
  return (
    <div className={`cover ${opening ? "opening" : ""}`}>
      <div className="half l" />
      <div className="half r" />
      <i className="knot" aria-hidden="true" />
      <p className="hint">{C.cover.hint}</p>
      <button className="cover-hit" onClick={onOpen} disabled={opening} aria-label={C.cover.hint} />
    </div>
  );
}

/* ---------- printed card: open book + families ---------- */
function PrintedCard() {
  const p = C.printedCard;

  return (
    <div className="family">
      <p className="intro">{p.intro}</p>

      <div className="book-wrap">
        <img src="/art/book.jpg" alt="" />
      </div>

      <div className="family-names">
        <div className="family-side">
          {p.groomParents.map((l, i) => (
            <p key={l} className={i === 0 ? "long-name" : ""}>{l}</p>
          ))}
        </div>
        <div className="family-side">
          {p.brideParents.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      </div>

      <p className="invite-line">لدعوتكم لحضور حفل زفاف ابنيهما</p>
    </div>
  );
}

function useCountdown(target) {
  const calc = () => {
    const d = Math.max(0, +target - Date.now());
    return [Math.floor(d / 864e5), Math.floor(d / 36e5) % 24, Math.floor(d / 6e4) % 60, Math.floor(d / 1e3) % 60];
  };
  const [t, setT] = useState(calc);
  useEffect(() => { const id = setInterval(() => setT(calc()), 1000); return () => clearInterval(id); }, []);
  return t;
}

export default function App() {
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const [d, h, m, s] = useCountdown(C.date);
  const music = useMusic();
  const H = C.hero;

  const open = () => {
    setOpening(true); music.begin(); window.scrollTo(0, 0);
    setTimeout(() => setOpened(true), 1700);
  };
  const replay = () => { setOpening(false); setOpened(false); window.scrollTo(0, 0); };
  useEffect(() => { document.body.style.overflow = opened ? "" : "hidden"; }, [opened]);

  return (
    <>
      {!opened && <Cover onOpen={open} opening={opening} />}
      <main className={`invite ${opening ? "visible" : ""}`}>
        <button className="music" onClick={music.toggle} aria-label="الموسيقى" aria-pressed={music.on}>{music.on ? "♪" : "♪̸"}</button>

        {/* 1 · blush sky — names in the mirror */}
        <header className="royal">
          <div className="arch-wrap">
            <Deco file="arch.jpg" className="arch" />
            <p className="bism">{C.printedCard.bismillah}</p>
          </div>
          <div className="mirror">
            <img src="/art/mirror.jpg" alt="" />
            <div className="mirror-text">
              <h1><span>{C.bride}</span><em>و</em><span>{C.groom}</span></h1>
            </div>
          </div>
          <p className="cue" dir="ltr" aria-hidden="true"><i />{H.scroll}</p>
        </header>

        {/* 2 · blush → sage mint — the open window, the book, the families */}
        <Section className="fam-sec t-mint">
          <Deco file="window.png" className="window" />
          <PrintedCard />
        </Section>

        {/* 3 · sage mint → rose — the pink door opens on the letter */}
        <Section className="letter t-rose">
          <Deco file="door.png" className="door" />
          <Head eyebrow={C.welcomeLetter.eyebrow} title={C.welcomeLetter.title} />
          {C.welcomeLetter.paragraphs.map((t) => <p key={t}>{t}</p>)}
        </Section>

        {/* 4 · rose → lilac dusk — columns, candle, the details */}
        <Section
          className="reception t-dusk"
        >
          <Deco file="candelabra" className="candelabra" />
          <Head eyebrow={C.reception.eyebrow} title={C.reception.title} />
          <dl className="facts">
            {[[C.reception.dateLabel, C.reception.dateValue], [C.reception.timeLabel, C.reception.timeValue], [C.reception.venueLabel, C.reception.venueValue]].map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd><Bidi text={v} /></dd></div>
            ))}
          </dl>
        </Section>

        {/* 5 · lilac → misty sky → pink cloud — the castle and the countdown */}
        <Section className="count-sec t-sky" decor={<Deco file="carriage.jpg" className="carriage-bg" />}>
          <Head eyebrow={C.countdown.eyebrow} title={C.countdown.title} />
          <div className="count">
            {[d, h, m, s].map((v, i) => (
              <Fragment key={i}>
                {i > 0 && <span className="sep" aria-hidden="true">:</span>}
                <div><b>{String(v).padStart(2, "0")}</b><small>{C.countdown.labels[i]}</small></div>
              </Fragment>
            ))}
          </div>
        </Section>

        {/* 6 · pink cloud → cream — farewell */}
        <footer className="foot">
          <Deco file="bouquet.jpg" className="bouquet" />
          <p className="bless gold">{C.footer.blessing}</p>
          <Garland className="end" />
          <button className="btn ghost" onClick={replay}>{C.footer.replay}</button>
        </footer>
      </main>
    </>
  );
}