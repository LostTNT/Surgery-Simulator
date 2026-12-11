import { useEffect, useRef, useState, type CSSProperties } from "react";
import { advance, cancelHold, duration, finished, newRound, press, release, sealEnd, sealStart, suctionTime, wave, type Instrument } from "../game/emergency";
import { Icon } from "./Icons";
import { Ecg } from "./Ecg";
import "./code-red.css";

const recordKey = "suture.code-red.v1";
function bestScore() {
  try { return Number(localStorage.getItem(recordKey)) || 0; } catch { return 0; }
}
type Phase = "ready" | "live" | "paused" | "end";
export function CodeRed({sound, onSound, onExit}: {sound: boolean; onSound(): void; onExit(): void}) {
  const [phase,setPhase] = useState<Phase>("ready");
  const [best,setBest] = useState(bestScore);
  const round = useRef(newRound());
  const [s,draw] = useState(round.current);
  const audio = useRef<AudioContext | null>(null);
  const pointer = useRef<number | null>(null);
  const audible = useRef(sound);
  audible.current = sound;
  function tone(hz:number, seconds = 0.09) {
    const ctx = audio.current;
    if (!audible.current || !ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.value = 0.045;
    gain.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime+seconds);
  }
  function unlock() {
    if (window.AudioContext) {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    }
  }
  function start() {
    if (phase !== "paused") round.current = newRound();
    if (sound) unlock();
    tone(660);
    draw({...round.current});
    setPhase("live");
  }
  function pause() {
    cancelHold(round.current);
    pointer.current = null;
    setPhase("paused");
  }
  function switchTool(tool:Instrument) {
    if (round.current.held !== null || phase !== "live") return;
    round.current.tool = tool;
    tone(tool === "seal" ? 560 : 360);
    draw({...round.current});
  }
  useEffect(() => () => { void audio.current?.close(); }, []);
  useEffect(() => {
    if (phase !== "live") return;
    const r = round.current;
    let frame = 0, last = performance.now(), beat = -1, painted = -1, notice = 0;
    function loop(now:number) {
      const before = r.hold;
      let dt = Math.max(0, (now-last)/1000);
      last = now;
      while (dt > 0 && !finished(r)) {
        advance(r, Math.min(dt,1/60));
        dt -= 1/60;
      }
      if (before < sealStart && r.hold >= sealStart && r.tool === "seal") tone(990);
      if (r.until !== notice) {
        tone(r.good ? 750 + Math.min(5,r.streak)*70 : 135,0.22);
        notice = r.until;
      }
      if (r.time >= beat) {
        tone(r.stability < 35 ? 470 : 320);
        beat = r.time + 60/(165-r.stability*0.86);
      }
      if (finished(r)) {
        cancelHold(r);
        pointer.current = null;
        draw({...r});
        setPhase("end");
        const high = Math.max(best,r.score);
        setBest(high);
        try { localStorage.setItem(recordKey,String(high)); } catch { /* Session only. */ }
        tone(r.stability ? 1040 : 110,0.7);
        return;
      }
      if (now-painted >= 30 || r.held !== null) {
        draw({...r});
        painted = now;
      }
      frame = requestAnimationFrame(loop);
    }
    function key(e:KeyboardEvent) {
      if (e.repeat) return;
      if (e.key === "1" || e.key === "2") switchTool(e.key === "1" ? "seal" : "suction");
      if (e.key === "Escape" || e.key.toLowerCase() === "p") pause();
    }
    const hidden = () => { if (document.hidden) pause(); };
    frame = requestAnimationFrame(loop);
    window.addEventListener("keydown",key);
    window.addEventListener("blur",pause);
    document.addEventListener("visibilitychange",hidden);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown",key);
      window.removeEventListener("blur",pause);
      document.removeEventListener("visibilitychange",hidden);
    };
  },[phase]);
  const live = phase === "live", end = phase === "end", critical = s.stability < 35;
  const left = Math.ceil(duration-s.time);
  const cue = s.held !== null ? s.tool === "suction" ? "Clearing…" : s.hold >= sealStart ? "Release now!" : "Hold…" :
    s.time < s.until ? s.message : s.sites.some(p=>p.tool===s.tool) ?
    s.tool === "suction" ? "Hold on blue until clear" : "Hold on red · release on green" :
    s.sites.length ? "Switch to " + s.sites[0].tool : "Watch for the next bleed";
  return <section className={'rush'+(critical?' critical':'')} aria-label="Code Red">
    <header>
      <button onClick={onExit}>‹ Main menu</button>
      <b>CODE <em>RED</em></b>
      <div><button onClick={()=>{if (!sound) unlock(); onSound()}} aria-label={sound?"Mute audio":"Enable audio"}><Icon name={sound?"sound":"mute"}/></button>
      {live && <button onClick={pause} aria-label="Pause"><Icon name="pause"/></button>}</div>
    </header>
    <div className="rush-board">
      <aside>
        <small>STABILITY</small><strong>{Math.ceil(s.stability)}%</strong>
        <i><b style={{width:s.stability+'%'}}/></i>
        <Ecg hr={165-s.stability*.86} level={critical?"critical":"stable"}/>
        <small>WAVE {wave(s)} / 3</small>
      </aside>
      <div className="rush-field">
        <div className="rush-tissue"/>
        {live && s.sites.map(p=>{
          const active = p.id === s.held;
          const progress = active ? s.hold / (s.tool==="seal"?sealEnd:suctionTime) : 0;
          return <button key={p.id} className={'rush-target '+p.tool+(active?' held':'')} aria-label={p.tool==="seal"?"Seal bleed":"Suction pool"}
            style={{left:p.x+'%',top:p.y+'%',"--fill":progress*360+"deg","--pool":Math.min(2.4,1+p.age*.22)} as CSSProperties}
            onPointerDown={e=>{
              if (e.button || pointer.current!==null) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              pointer.current = e.pointerId;
              press(round.current,p.id);
            }}
            onPointerUp={e=>{if(pointer.current===e.pointerId){release(round.current);pointer.current=null}}}
            onPointerCancel={()=>{cancelHold(round.current); pointer.current=null}}
            onContextMenu={e=>e.preventDefault()}>
            <span className={active && s.hold>=sealStart && p.tool==="seal"?"release":""}>{p.tool==="suction"?"2":active && s.hold>=sealStart?"✓":"1"}</span>
          </button>
        })}
        {live && <div className={'rush-cue'+(s.held!==null && s.tool==="seal" && s.hold>=sealStart?' go':'')}>{cue}</div>}
      </div>
      <aside>
        <small>TIME LEFT</small><strong className={left<=10?'urgent':''}>{left}s</strong>
        <small>SCORE</small><strong>{s.score}</strong>
        <small>COMBO ×{Math.min(5,Math.max(1,s.streak))}</small>
      </aside>
    </div>
    {live && <nav>{(["seal","suction"] as const).map((tool,i)=>
      <button key={tool} aria-pressed={s.tool===tool} className={tool} onClick={()=>switchTool(tool)}><kbd>{i+1}</kbd>{tool}</button>)}</nav>}
    {!live && <div className="rush-dialog" role="dialog" aria-label="Code Red round">
      <small>{end ? s.stability ? "PATIENT STABLE" : "SIGNAL LOST" : phase==="paused"?"ROUND PAUSED":"60 SECONDS  /  3 WAVES"}</small>
      <h1>{end ? s.score+" pts" : phase==="paused"?"On hold":"Code Red"}</h1>
      {end ? <p>{s.saves} bleeds sealed · Best streak {s.peak}<br/>{s.stability ? "You held the line for a full minute." : "Stability hit zero with "+left+"s left."}</p>
        : <><p>Keep the patient alive for one minute.</p>
        <p><b>1 · Seal</b> Hold a red target. Release when the ring turns green.</p>
        <p><b>2 · Suction</b> Hold a blue target until it clears. Switch back to seal the bleed.</p>
        <p>Chain saves for up to 5× points. Perfect timing restores extra stability.</p></>}
      <button onClick={start}>{end?"Try again":phase==="paused"?"Resume":"Start emergency"}<Icon name="arrow"/></button>
      <small>PERSONAL BEST · {best}</small>
    </div>}
  </section>
}
