// Arcade rules use seconds of active play. A hold ends on release, never on hover.
export type Instrument = "seal" | "suction";
export type Site = { id: number; x: number; y: number; tool: Instrument; age: number };
const sites = [[32,26],[62,20],[74,44],[50,46],[24,52],[36,74],[60,76],[78,64],[46,15],[17,36]];
export const duration = 60;
export const sealStart = 0.48, perfectStart = 0.67, sealEnd = 1.12, suctionTime = 0.62;
export function newRound() {
  return {
    time: 0, stability: 100, score: 0, streak: 0, peak: 0, saves: 0, serial: 0,
    tool: "seal" as Instrument, sites: [] as Site[], next: 0, lastSite: -1,
    held: null as number | null, hold: 0, message: "", until: 0, good: true,
  };
}
export type Round = ReturnType<typeof newRound>;
export const finished = (s: Round) => s.stability <= 0 || s.time >= duration;
export const wave = (s: Round) => Math.min(3, 1 + Math.floor(s.time / 20));

function notify(s: Round, message: string, good: boolean) {
  s.message = message;
  s.good = good;
  s.until = s.time + 1.35;
}
function miss(s: Round, reason: string) {
  s.streak = 0;
  s.stability = Math.max(0, s.stability - 7);
  notify(s, reason, false);
}
export function cancelHold(s: Round) {
  s.held = null;
  s.hold = 0;
}
export function press(s: Round, id: number) {
  const site = s.sites.find(p => p.id === id);
  if (!site || finished(s) || s.held !== null) return;
  if (site.tool !== s.tool) {
    miss(s, site.tool === "seal" ? "Switch to seal" : "Clear the pool with suction");
    return;
  }
  s.held = id;
  s.hold = 0;
}
export function release(s: Round) {
  const site = s.sites.find(p => p.id === s.held);
  const held = s.hold;
  cancelHold(s);
  if (!site || finished(s)) return;
  if (site.tool === "suction") {
    notify(s, "Keep holding to clear the pool", false);
    return;
  }
  if (held < sealStart) return miss(s, "Too soon · wait for green");
  if (held > sealEnd) return miss(s, "Overheated · release earlier");
  const perfect = held >= perfectStart && held <= 0.89;
  s.streak++;
  s.peak = Math.max(s.streak, s.peak);
  s.saves++;
  const points = (perfect ? 150 : 100) * Math.min(5, s.streak);
  s.score += points;
  s.stability = Math.min(100, s.stability + (perfect ? 8 : 3));
  s.sites = s.sites.filter(p => p !== site);
  notify(s, (perfect ? "Perfect" : "Sealed") + " +" + points, true);
  if (!s.sites.length) s.next = Math.min(s.next, s.time + 0.45);
}

export function advance(s: Round, dt: number, random = Math.random) {
  if (finished(s) || dt <= 0) return;
  const step = Math.min(duration - s.time, dt);
  s.time += step;
  const level = wave(s);
  for (const p of s.sites) {
    p.age += step;
    s.stability = Math.max(0, s.stability - step * (1.7 + Math.min(5, p.age * 0.7)));
  }
  if (finished(s)) return;
  if (s.held !== null) {
    s.hold += step;
    const site = s.sites.find(p => p.id === s.held);
    if (site?.tool === "suction" && s.hold >= suctionTime) {
      site.tool = "seal";
      site.age = 0;
      cancelHold(s);
      notify(s, "Clear · switch to seal", true);
    } else if (s.hold > sealEnd) release(s);
  }
  if (s.time >= s.next && s.time < duration - 1 && s.sites.length < 3) {
    const choices = sites.filter(([x,y],i) => i !== s.lastSite &&
      s.sites.every(p => Math.hypot(p.x-x,p.y-y) > 22));
    const point = choices[Math.floor(random()*choices.length)];
    if (!point) return;
    s.lastSite = sites.indexOf(point);
    const pool = s.serial >= 2 && s.serial % (level === 3 ? 3 : 4) === 2;
    s.sites.push({id: ++s.serial, x: point[0], y: point[1], age: 0, tool: pool ? "suction" : "seal"});
    s.next = s.time + [0, 3.8, 2.25, 1.48][level];
  }
}
