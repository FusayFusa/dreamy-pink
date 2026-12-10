import { useEffect, useRef, useState } from "react";
import CONFIG from "./config.js";
import * as bow from "./bow.js";
import "./styles.css";
import "./dream.css"; // must stay after styles.css

const rnd = (i, n) => (((i * 9301 + 49297) % 233280) / 233280) * n;

/* tap, or grab the ribbon and pull */
export function Cover({ onOpen, opening }) {
  const start = useRef(null);
  const [pull, setPull] = useState(0);
  const down = (e) => { start.current = [e.clientX, e.clientY]; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => start.current && setPull(Math.min(60, Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1])));
  const up = () => { start.current = null; setPull(0); onOpen(); };
  return (
    <div className={`dc ${opening ? "go" : ""}`} style={{ "--p": pull / 60 }}>
      <div className="door l"><div className="paper-bg" /></div>
      <div className="door r"><div className="paper-bg" /></div>
      <div className="halo" />
      <div className="bow" aria-hidden="true">
        {["tl", "tr", "ll", "lr", "kn"].map((k) => <img key={k} className={k} src={bow[k]} alt="" draggable="false" />)}
      </div>
      {Array.from({ length: 26 }, (_, i) => (
        <i key={i} className="spark" style={{ left: `${rnd(i + 2, 96)}%`, top: `${rnd(i * 7 + 5, 96)}%`, animationDelay: `-${rnd(i + 9, 4)}s` }} />
      ))}
      <div className="glow" />
      <p className="hint2">{CONFIG.cover.hint}</p>
      <button className="hit" onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onClick={(e) => e.detail === 0 && onOpen()} disabled={opening} aria-label={CONFIG.cover.hint} />
    </div>
  );
}

/* sky that changes with scroll, drifting petals, flowers that glide */
export function Atmosphere() {
  useEffect(() => {
    const on = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      document.documentElement.style.setProperty("--s", max > 0 ? scrollY / max : 0);
    };
    on(); addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);
  return (
    <div className="atmo" aria-hidden="true">
      <div className="sky lilac" /><div className="sky dusk" />
      <img className="float one" src="/art/bouquet.jpg" alt="" /><img className="float two" src="/art/bouquet.jpg" alt="" />
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} className="petal" style={{ left: `${rnd(i + 3, 100)}%`, animationDelay: `-${rnd(i + 7, 14)}s`, animationDuration: `${10 + rnd(i + 1, 8)}s` }} />
      ))}
    </div>
  );
}