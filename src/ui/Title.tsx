import { CASES, type CaseId } from "../game/simulation";
import { Icon } from "./Icons";

import { rounds } from "../game/shift";

export function Title({ emergency, completed, daily, won, begin, practice, challenge, explore, guide, settings, sound, audio, expand }: {
  completed: number; daily: CaseId; won: boolean; sound: boolean;
  emergency():void; begin():void; practice():void; challenge():void; explore():void; guide():void;
  settings():void; audio():void; expand():void;
}) {
  return <section className="night" aria-label="Main menu">
    <header>
      <button onClick={begin} aria-label="Suture case files" className="unit">
        <svg viewBox="0 0 60 36" width="54" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round">
          <path d="M0 19h13l5-7 6 13L31 2l5 31 6-18 4 4h14"/>
        </svg>
        <span>Neurosurgery</span>
      </button>
      <nav>
        <button onClick={audio} aria-label={sound ? "Mute audio" : "Enable audio"}><Icon name={sound?"sound":"mute"}/></button>
        <button onClick={expand} aria-label="Toggle fullscreen"><Icon name="expand"/></button>
        <button onClick={settings} aria-label="Settings"><svg width="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M1 6h4m4 0h10M1 14h10m4 0h4"/><circle cx="7" cy="6" r="2"/><circle cx="13" cy="14" r="2"/></svg>Settings</button>
      </nav>
    </header>
    <div className="night-main">
      <div className="shift-label">Night shift</div>
      <h1>SUTURE</h1>
      <p>Six patients. One surgeon. Every second counts.</p>
      <div className="night-actions">
        <button onClick={begin}>Begin shift <Icon name="arrow" size={23}/></button>
        <button className="rush-link" onClick={emergency}><strong>Code Red</strong><small>60s emergency</small><Icon name="arrow"/></button>
        <button onClick={practice}>Instrument lab <Icon name="arrow"/></button>
        <button onClick={explore}>Walk the operating room <Icon name="arrow"/></button>
        <button onClick={guide}>How to play <Icon name="help"/></button>
      </div>
    </div>
    <button className="daily" onClick={challenge}>
      <small>{won ? "✓ Daily challenge complete" : "Daily challenge"}</small>
      <strong>{CASES[daily].name} <Icon name="arrow"/></strong>
      <span>Earn A or better on Attending or Chief</span>
    </button>
    <footer><div>{rounds.map((id,i)=><i key={id} className={i<completed?"done":""}/>)}{completed} / 6 cases cleared</div>
    <span>Fictional game · Not medical training</span></footer>
  </section>
}
