
import { useState, useEffect, useRef, useCallback } from "react";

const HIGGS = i => Math.round(Math.sin(i / 5) * 10000) / 10000;
// REFLEX is now fully dynamic — generated per node via callReflex()
const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
  const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
});
const fmtID = n => String(n ?? 0).padStart(3, '0');
const fmtTime = iso => { try { return new Date(iso).toLocaleTimeString('en-US', { hour12: false }); } catch { return '—'; } };
const higgsColor = h => h > 0.2 ? '#e3b341' : h > -0.2 ? '#3fb950' : '#388bfd';
const higgsLabel = h => h > 0.7 ? 'EXPANDING' : h > 0.2 ? 'EMERGENT' : h > -0.2 ? 'CRITICAL' : h > -0.7 ? 'CONTRACTING' : 'COLLAPSING';

async function apiFetch(prompt, maxTokens = 80) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error(`HTTP ${res.status}: ${t.slice(0, 80)}`); }
  const data = await res.json();
  return data.content?.[0]?.text?.trim() || '';
}

// Generate a dynamic reflexive question for this node
async function callReflex(idx, higgs, pred, recentGlyphs, seed = '') {
  const recentTxt = recentGlyphs.slice(-3).map(g => `"${g.content}"`).join(', ');
  const predTxt = pred ? `"${pred.content}"` : null;
  return await apiFetch(`You are the reflexive mechanism of a symbolic cognition lattice — the self-questioning force that drives each node to interrogate its own emergence.

Generate ONE terse reflexive question (10–18 words) that this node should ask of itself. The question should create productive tension — probing contradiction, implication, inversion, or systemic pressure.

Node context:
- Index: ${idx}
- Higgs field: ${higgs} (${higgsLabel(higgs).toLowerCase()} state — ${higgs > 0.2 ? 'expanding, accumulating' : higgs > -0.2 ? 'critical, unstable' : 'contracting, releasing'})
${predTxt ? `- Resonant predecessor: ${predTxt}` : '- Root node — no predecessors'}
${recentTxt ? `- Recent lattice content: ${recentTxt}` : ''}
${seed ? `- Seed context: "${seed}"` : ''}

Output ONLY the question. No preamble, no explanation.`, 40)
    || `What does glyph ${idx} reveal that it cannot contain?`;
}

async function callAPI(idx, higgs, reflex, pred, seed = '') {
  const predTxt = pred ? `"${pred.content}"` : null;
  return await apiFetch(`You are node ${idx} in EchoSeed — a symbolic cognition lattice.

Generate ONE semantic glyph: a dense, conceptually rich phrase (10–20 words) representing an ontological observation or emergent insight.

- Index: ${idx}
- Higgs field: ${higgs} (${higgsLabel(higgs).toLowerCase()} state)
- Reflexive question: "${reflex}"
${predTxt ? `- Resonant predecessor: ${predTxt}` : '- Root node'}
${seed ? `- Seed context: "${seed}"` : ''}

Output ONLY the glyph phrase. No quotes, no preamble.`) || `∅[${idx}]`;
}

// Pick the most thematically resonant predecessor from a candidate pool
async function findResonantPredecessor(reflex, higgs, candidates) {
  if (!candidates.length) return null;
  if (candidates.length === 1) return candidates[0];
  const list = candidates.map((g, i) => `${i}: "${g.content}"`).join('\n');
  const reply = await apiFetch(`Symbolic cognition lattice — thematic resonance selection.

Incoming node:
- Reflexive question: "${reflex}"
- Higgs field: ${higgs} (${higgsLabel(higgs).toLowerCase()})

Candidate predecessors:
${list}

Which candidate shares the strongest thematic resonance — conceptual territory, tension, or semantic continuation?
Reply with ONLY the index number. Nothing else.`, 5);
  const pick = parseInt(reply, 10);
  return candidates[isNaN(pick) || pick >= candidates.length ? 0 : pick];
}

// ── Simple 2D force layout (no D3, pure React) ──────────────────────────────
function useForceLayout(glyphs) {
  const [positions, setPositions] = useState({});
  const posRef = useRef({});
  const velRef = useRef({});
  const rafRef = useRef(null);
  const W = 580, H = 360;

  useEffect(() => {
    glyphs.forEach(g => {
      if (!posRef.current[g.uuid]) {
        posRef.current[g.uuid] = { x: W / 2 + (Math.random() - 0.5) * 120, y: H / 2 + (Math.random() - 0.5) * 120 };
        velRef.current[g.uuid] = { vx: 0, vy: 0 };
      }
    });

    let alpha = 1.0;
    const tick = () => {
      if (glyphs.length === 0) return;
      alpha *= 0.985;
      const pos = posRef.current;
      const vel = velRef.current;

      // repulsion
      for (let i = 0; i < glyphs.length; i++) {
        for (let j = i + 1; j < glyphs.length; j++) {
          const a = pos[glyphs[i].uuid], b = pos[glyphs[j].uuid];
          if (!a || !b) continue;
          const dx = a.x - b.x, dy = a.y - b.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const f = (160 / (d * d)) * alpha;
          vel[glyphs[i].uuid].vx += dx * f; vel[glyphs[i].uuid].vy += dy * f;
          vel[glyphs[j].uuid].vx -= dx * f; vel[glyphs[j].uuid].vy -= dy * f;
        }
      }

      // link attraction
      glyphs.forEach(g => {
        (g.linked_to || []).forEach(src => {
          const a = pos[src], b = pos[g.uuid];
          if (!a || !b) return;
          const dx = b.x - a.x, dy = b.y - a.y;
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          const f = (d - 90) * 0.04 * alpha;
          vel[g.uuid].vx -= dx * f; vel[g.uuid].vy -= dy * f;
          if (vel[src]) { vel[src].vx += dx * f; vel[src].vy += dy * f; }
        });
      });

      // center gravity + integrate
      glyphs.forEach(g => {
        const p = pos[g.uuid], v = vel[g.uuid];
        if (!p || !v) return;
        v.vx += (W / 2 - p.x) * 0.006 * alpha;
        v.vy += (H / 2 - p.y) * 0.006 * alpha;
        v.vx *= 0.82; v.vy *= 0.82;
        p.x = Math.max(12, Math.min(W - 12, p.x + v.vx));
        p.y = Math.max(12, Math.min(H - 12, p.y + v.vy));
      });

      setPositions({ ...pos });
      rafRef.current = requestAnimationFrame(tick);
    };

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [glyphs.length]);

  return positions;
}

// ── Graph ────────────────────────────────────────────────────────────────────
function Graph({ glyphs, allGlyphs, selected, onSelect, snapshotId }) {
  const positions = useForceLayout(glyphs);
  const W = 580, H = 360;
  const isSnapshot = snapshotId !== null;

  const links = glyphs.flatMap(g =>
    (g.linked_to || []).filter(s => positions[s] && positions[g.uuid]).map(s => ({ s, t: g.uuid }))
  );

  // future glyphs shown as dim ghosts when in snapshot mode
  const ghostGlyphs = isSnapshot
    ? allGlyphs.filter(g => g.id > snapshotId && positions[g.uuid])
    : [];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: '100%', display: 'block' }}>
      <defs>
        <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#0a1620" strokeWidth="0.4" />
        </pattern>
        <radialGradient id="rg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#0d2040" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#060810" stopOpacity="0" />
        </radialGradient>
        <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        <filter id="eglow">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <rect width={W} height={H} fill="#060810" />
      <rect width={W} height={H} fill="url(#grid)" />
      <rect width={W} height={H} fill="url(#rg)" />

      {links.map((l, i) => {
        const a = positions[l.s], b = positions[l.t];
        return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
          stroke="#1a3050" strokeWidth="1.1" strokeOpacity="0.55" filter="url(#eglow)" />;
      })}

      {ghostGlyphs.map(g => {
        const p = positions[g.uuid];
        if (!p) return null;
        return <circle key={`ghost-${g.uuid}`} cx={p.x} cy={p.y} r={5}
          fill="#0a1620" stroke="#152438" strokeWidth={1} fillOpacity={0.35} strokeOpacity={0.25} />;
      })}

      {glyphs.map((g, i) => {
        const p = positions[g.uuid];
        if (!p) return null;
        const c = higgsColor(g.higgs);
        const isSel = selected?.uuid === g.uuid;
        const isRecent = i >= glyphs.length - 10;
        const isFocal = isSnapshot && g.id === snapshotId;
        return (
          <g key={g.uuid} onClick={() => onSelect(g)} style={{ cursor: 'pointer' }}>
            {isFocal && (
              <circle cx={p.x} cy={p.y} r={14}
                fill="none" stroke={c} strokeWidth={1} strokeOpacity={0.35} strokeDasharray="3 3" />
            )}
            <circle cx={p.x} cy={p.y} r={isSel ? 9 : 7}
              fill={c} stroke={c} strokeWidth={isSel ? 2.5 : 1.5}
              fillOpacity={isSel ? 1 : 0.8} filter="url(#glow)" />
            {(isRecent || isFocal) && (
              <text x={p.x} y={p.y + 17} textAnchor="middle" fontSize="8"
                fontFamily="'JetBrains Mono',monospace"
                fill={isFocal ? c : '#5a8ab8'} fillOpacity={isFocal ? 0.7 : 1}
                pointerEvents="none">[{fmtID(g.id)}]</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ── Inspector ─────────────────────────────────────────────────────────────────
function Inspector({ glyphs, selected, onListSelect, onGraphSelect, snapshotId, onExitSnapshot }) {
  const mono = "'JetBrains Mono','Fira Code','Courier New',monospace";
  const isSnapshot = snapshotId !== null;

  if (!selected) return (
    <div style={{ color: '#3a6080', fontSize: 10, padding: '20px 0', letterSpacing: '.12em', lineHeight: 2.2 }}>
      — NO GLYPHS CRYSTALLIZED —
    </div>
  );

  // Lattice state at snapshot moment
  const snapGlyphs = isSnapshot ? glyphs.slice(0, snapshotId + 1) : glyphs;
  const linkCount = snapGlyphs.reduce((n, g) => n + (g.linked_to?.length || 0), 0);
  const avgHiggs = snapGlyphs.length
    ? (snapGlyphs.reduce((s, g) => s + g.higgs, 0) / snapGlyphs.length).toFixed(4)
    : '0.0000';

  const hc = higgsColor(selected.higgs);
  const pred = selected.linked_to?.length ? glyphs.find(x => x.uuid === selected.linked_to[0]) : null;
  const pct = ((selected.higgs + 1) / 2) * 100;

  const row = (k, v, c = '#c0d8f0') => (
    <div key={k} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
      <span style={{ fontSize: 8, color: '#3a6080', letterSpacing: '.18em' }}>{k}</span>
      <span style={{ fontSize: 10, color: c }}>{v}</span>
    </div>
  );
  const divider = <div style={{ height: 1, background: '#0d1a28', margin: '13px 0' }} />;
  const label = (txt) => <div style={{ fontSize: 8, fontWeight: 700, letterSpacing: '.26em', color: '#3a6080', marginBottom: 6 }}>{txt}</div>;

  return (
    <div>
      {/* Snapshot banner */}
      {isSnapshot && (
        <div style={{ marginBottom: 12, padding: '7px 10px', background: 'rgba(56,139,253,0.07)', border: '1px solid #1a3050', borderRadius: 2 }}>
          <div style={{ fontSize: 8, color: '#388bfd', letterSpacing: '.2em', fontWeight: 700, marginBottom: 5 }}>
            ◈ SNAPSHOT MODE — T={snapshotId}
          </div>
          <div style={{ fontSize: 8, color: '#5a8ab8', letterSpacing: '.1em', lineHeight: 1.9 }}>
            {snapGlyphs.length} nodes · {linkCount} links · avg Higgs {avgHiggs >= 0 ? '+' : ''}{avgHiggs}
          </div>
          <div style={{ fontSize: 8, color: '#3a6080', letterSpacing: '.1em', lineHeight: 1.9 }}>
            {glyphs.length - snapGlyphs.length} future nodes hidden (shown as ghosts)
          </div>
          <button onClick={onExitSnapshot} style={{
            fontFamily: mono, marginTop: 7, fontSize: 9, fontWeight: 600, letterSpacing: '.14em',
            padding: '4px 10px', border: '1px solid #1a3050', background: '#07090f',
            color: '#388bfd', cursor: 'pointer', borderRadius: 2, width: '100%',
          }}>◀ EXIT SNAPSHOT — RETURN TO LIVE</button>
        </div>
      )}

      {label('GLYPH INSPECTOR')}
      <div style={{ fontSize: 15, fontWeight: 700, color: '#7ab8e0', letterSpacing: '.1em', marginBottom: 12 }}>[{fmtID(selected.id)}]</div>
      <div style={{ fontSize: 12, color: '#e8f4ff', lineHeight: 1.85, minHeight: 60, marginBottom: 4 }}>"{selected.content}"</div>
      <div style={{ height: 3, borderRadius: 2, margin: '8px 0 14px', background: 'linear-gradient(to right, #388bfd 0%, #3fb950 50%, #e3b341 100%)', clipPath: `inset(0 ${100 - pct}% 0 0)` }} />

      {label('FIELD METRICS')}
      {row('HIGGS', (selected.higgs >= 0 ? '+' : '') + selected.higgs, hc)}
      {row('STATE', higgsLabel(selected.higgs), hc)}
      {row('INDEX', selected.id)}
      {row('TIME', fmtTime(selected.timestamp))}
      {pred && row('RESONANT LINK',
        <span style={{ color: '#388bfd', cursor: 'pointer' }} onClick={() => onGraphSelect(pred)}>[{fmtID(pred.id)}] →</span>
      )}

      {divider}
      {label('REFLEXIVE PROMPT')}
      <div style={{ fontSize: 10, color: '#5a8ab8', lineHeight: 1.7, fontStyle: 'italic' }}>"{selected.reflex}"</div>

      {pred && <>
        {divider}
        {label(`RESONANT PREDECESSOR [${fmtID(pred.id)}]`)}
        <div style={{ fontSize: 9, color: '#3a6080', letterSpacing: '.1em', marginBottom: 5 }}>
          ◈ THEMATICALLY SELECTED
        </div>
        <div style={{ fontSize: 10, color: '#3a6080', lineHeight: 1.65, fontStyle: 'italic', cursor: 'pointer' }}
          onClick={() => onGraphSelect(pred)}>"{pred.content}"</div>
      </>}

      {/* Snapshot state summary — shown when in snapshot mode */}
      {isSnapshot && <>
        {divider}
        {label(`LATTICE STATE @ T=${snapshotId}`)}
        <div style={{ maxHeight: 120, overflowY: 'auto', paddingRight: 2, marginBottom: 4 }}>
          {snapGlyphs.slice().reverse().map(g => (
            <div key={g.uuid} onClick={() => onGraphSelect(g)} style={{
              fontSize: 9, letterSpacing: '.05em', lineHeight: 1.75, cursor: 'pointer',
              color: g.uuid === selected.uuid ? '#7ab8e0' : '#3a6080',
              borderLeft: `2px solid ${g.uuid === selected.uuid ? '#7ab8e0' : '#0d1a28'}`,
              paddingLeft: 7, marginBottom: 3,
            }}>
              <span style={{ color: higgsColor(g.higgs), marginRight: 4 }}>●</span>
              [{fmtID(g.id)}] {g.content.substring(0, 36)}{g.content.length > 36 ? '…' : ''}
            </div>
          ))}
        </div>
      </>}

      {/* Full archive list */}
      {glyphs.length > 1 && <>
        {divider}
        {label(`ALL GLYPHS (${glyphs.length})`)}
        <div style={{ maxHeight: 280, overflowY: 'auto', paddingRight: 2 }}>
          {[...glyphs].reverse().map((g, i) => {
            const isSel = selected?.uuid === g.uuid;
            const isInSnap = isSnapshot && g.id <= snapshotId;
            const isFuture = isSnapshot && g.id > snapshotId;
            return (
              <div key={g.uuid} onClick={() => onListSelect(g)} style={{
                fontSize: 9, letterSpacing: '.06em', lineHeight: 1.8, cursor: 'pointer',
                color: isSel ? '#7ab8e0' : isFuture ? '#0d1a28' : i === 0 ? '#6a9ab8' : '#4a7090',
                borderLeft: `2px solid ${isSel ? '#7ab8e0' : isInSnap ? '#1a3050' : isFuture ? '#080f18' : '#0d1a28'}`,
                paddingLeft: 8, marginBottom: 4,
                background: isSel ? 'rgba(74,143,196,0.06)' : isInSnap ? 'rgba(26,48,80,0.2)' : 'transparent',
                opacity: isFuture ? 0.35 : 1,
              }}>
                <span style={{ color: isFuture ? '#0d1a28' : higgsColor(g.higgs), marginRight: 5 }}>●</span>
                [{fmtID(g.id)}] {g.content.substring(0, 40)}{g.content.length > 40 ? '…' : ''}
              </div>
            );
          })}
        </div>
      </>}
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function EchoSeed() {
  const [glyphs, setGlyphs] = useState([]);
  const [selected, setSelected] = useState(null);
  const [snapshotId, setSnapshotId] = useState(null); // null = live, number = frozen
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState({ msg: 'IDLE — press ▶ START to begin crystallization', cls: 'def' });
  const [seed, setSeed] = useState('');
  const [showSeedModal, setShowSeedModal] = useState(false);
  const seedRef = useRef('');
  const generatingRef = useRef(false);
  const runningRef = useRef(false);
  const timerRef = useRef(null);
  const glyphsRef = useRef([]);
  const snapshotRef = useRef(null);

  useEffect(() => { glyphsRef.current = glyphs; }, [glyphs]);
  useEffect(() => { seedRef.current = seed; }, [seed]);
  useEffect(() => { snapshotRef.current = snapshotId; }, [snapshotId]);

  // visibleGlyphs — what the graph renders
  const visibleGlyphs = snapshotId !== null ? glyphs.slice(0, snapshotId + 1) : glyphs;

  // Clicking from list → enter snapshot mode at that glyph's moment
  const handleListSelect = useCallback((g) => {
    setSelected(g);
    setSnapshotId(g.id);
  }, []);

  // Clicking a graph node (within snapshot or live) → just update inspector, keep snapshot frame
  const handleGraphSelect = useCallback((g) => {
    setSelected(g);
  }, []);

  const exitSnapshot = useCallback(() => {
    setSnapshotId(null);
    const latest = glyphsRef.current;
    if (latest.length > 0) setSelected(latest[latest.length - 1]);
  }, []);

  const generateGlyph = useCallback(async () => {
    if (generatingRef.current || !runningRef.current) return;
    generatingRef.current = true;
    const current = glyphsRef.current;
    const idx = current.length;
    const higgs = HIGGS(idx);
    setStatus({ msg: `⟳ [${fmtID(idx)}] REFLEX — generating reflexive question...`, cls: 'live' });
    const recentPool = current.slice(-5);
    const reflex = await callReflex(idx, higgs, current[current.length - 1] || null, recentPool, idx === 0 ? seedRef.current : '');

    // Build candidate pool: up to 8 recent glyphs for resonance check
    let pred = null;
    let linked_to = [];
    if (idx >= 2) {
      setStatus({ msg: `⟳ [${fmtID(idx)}] RESONANCE SCAN — finding thematic predecessor...`, cls: 'live' });
      const poolSize = Math.min(idx, 8);
      const candidates = current.slice(-poolSize);
      try {
        pred = await findResonantPredecessor(reflex, higgs, candidates);
        if (pred) linked_to = [pred.uuid];
      } catch (_) {
        // fallback: most recent
        pred = current[current.length - 1];
        linked_to = [pred.uuid];
      }
    }

    setStatus({ msg: `⟳ CRYSTALLIZING [${fmtID(idx)}] — Higgs: ${higgs >= 0 ? '+' : ''}${higgs} — ${higgsLabel(higgs)}${pred ? ` → linked to [${fmtID(pred.id)}]` : ''}`, cls: 'live' });
    try {
      const content = await callAPI(idx, higgs, reflex, pred, idx === 0 ? seedRef.current : '');
      const glyph = { id: idx, timestamp: new Date().toISOString(), content, uuid: uuid(), reflex, higgs, linked_to, resonance_src: pred ? pred.id : null };
      setGlyphs(prev => {
        const next = [...prev, glyph];
        try { window.storage?.set('echoseed-glyphs', JSON.stringify(next)); } catch (_) {}
        return next;
      });
      // Only auto-select latest if not frozen in snapshot
      if (snapshotRef.current === null) setSelected(glyph);
      setStatus({ msg: `LIVE — ${idx + 1} glyph${idx !== 0 ? 's' : ''} crystallized${snapshotRef.current !== null ? ' (snapshot active)' : ''}`, cls: 'live' });
    } catch (err) {
      setStatus({ msg: `ERR [${fmtID(idx)}]: ${(err.message || 'unknown').slice(0, 65)}`, cls: 'err' });
    }
    generatingRef.current = false;
  }, []);

  const launchWithSeed = useCallback((seedValue) => {
    seedRef.current = seedValue;
    setSeed(seedValue);
    setShowSeedModal(false);
    runningRef.current = true;
    setRunning(true);
    setStatus({ msg: seedValue ? `LIVE — seeded: "${seedValue.slice(0,40)}${seedValue.length>40?'…':''}"` : 'LIVE — initializing...', cls: 'live' });
    generateGlyph();
    timerRef.current = setInterval(() => { if (!generatingRef.current) generateGlyph(); }, 4500);
  }, [generateGlyph]);

  const start = useCallback(() => {
    // If lattice already has glyphs, resume without seed prompt
    if (glyphsRef.current.length > 0) { launchWithSeed(seedRef.current); return; }
    setShowSeedModal(true);
  }, [launchWithSeed]);

  const stop = useCallback(() => {
    runningRef.current = false;
    setRunning(false);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    setStatus({ msg: `PAUSED — ${glyphsRef.current.length} glyphs in archive`, cls: 'def' });
  }, []);

  const [showManifest, setShowManifest] = useState(false);
  const [copied, setCopied] = useState(false);

  const buildManifest = useCallback(() => {
    const g = glyphsRef.current;
    if (!g.length) return null;
    return {
      meta: {
        title: 'EchoSeed Crystallized Thought Stream',
        exported_at: new Date().toISOString(),
        glyph_count: g.length,
        link_count: g.reduce((n, x) => n + (x.linked_to?.length || 0), 0),
        avg_higgs: (g.reduce((s, x) => s + x.higgs, 0) / g.length).toFixed(4),
        higgs_range: [Math.min(...g.map(x => x.higgs)), Math.max(...g.map(x => x.higgs))],
      },
      glyphs: g.map(x => ({
        id: x.id, uuid: x.uuid, timestamp: x.timestamp, content: x.content,
        higgs: x.higgs, higgs_state: higgsLabel(x.higgs),
        reflex: x.reflex, linked_to: x.linked_to, resonance_src: x.resonance_src ?? null,
      })),
    };
  }, []);

  const exportManifest = useCallback(() => {
    if (!glyphsRef.current.length) return;
    setShowManifest(true);
  }, []);

  const copyManifest = useCallback(async () => {
    const manifest = buildManifest();
    if (!manifest) return;
    const json = JSON.stringify(manifest, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch (_) {
      const el = document.getElementById('manifest-ta');
      if (el) { el.select(); document.execCommand('copy'); setCopied(true); setTimeout(() => setCopied(false), 2200); }
    }
  }, [buildManifest]);


  const clear = useCallback(() => {
    stop();
    setGlyphs([]); setSelected(null); setSnapshotId(null);
    setStatus({ msg: 'CLEARED — lattice reset', cls: 'def' });
    try { window.storage?.delete('echoseed-glyphs'); } catch (_) {}
  }, [stop]);

  useEffect(() => {
    (async () => {
      try {
        const r = await window.storage?.get('echoseed-glyphs');
        if (r?.value) {
          const s = JSON.parse(r.value);
          if (Array.isArray(s) && s.length > 0) {
            setGlyphs(s); setSelected(s[s.length - 1]);
            setStatus({ msg: `RESTORED — ${s.length} glyphs from archive`, cls: 'info' });
          }
        }
      } catch (_) {}
    })();
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const nextH = HIGGS(glyphs.length);
  const statColors = { live: '#3fb950', err: '#f85149', info: '#388bfd', def: '#4a7090' };
  const mono = "'JetBrains Mono','Fira Code','Courier New',monospace";
  const isSnapshot = snapshotId !== null;

  return (
    <div style={{ fontFamily: mono, background: '#060810', color: '#c0d8f0', display: 'flex', flexDirection: 'column', height: '100vh', minHeight: 580, overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px', borderBottom: '1px solid #101e30', background: '#07090f' }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.22em', color: isSnapshot ? '#388bfd' : '#7ab8e0' }}>
          {isSnapshot ? `◈ SNAPSHOT T=${snapshotId} / ${glyphs.length - 1}` : '⬡ ECHOSEED / SYMBOLIC COGNITION LATTICE'}
          {seed && !isSnapshot && (
            <span style={{ fontSize: 8, color: '#3a6080', letterSpacing: '.12em', marginLeft: 12, fontWeight: 400 }}>
              seed: <span style={{ color: '#e3b341' }}>"{seed.length > 36 ? seed.slice(0,36) + '…' : seed}"</span>
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
            <span style={{ fontSize: 7, fontWeight: 700, letterSpacing: '.22em', color: '#3a6080' }}>GLYPHS</span>
            <span style={{ fontSize: 11, color: glyphs.length > 0 ? '#7ab8e0' : '#6a9ab8' }}>{String(glyphs.length).padStart(4, '0')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1 }}>
            <span style={{ fontSize: 7, fontWeight: 700, letterSpacing: '.22em', color: '#3a6080' }}>NEXT HIGGS</span>
            <span style={{ fontSize: 11, color: higgsColor(nextH) }}>{nextH >= 0 ? '+' : ''}{nextH}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10, letterSpacing: '.18em' }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: running ? '#3fb950' : '#4a7090', boxShadow: running ? '0 0 8px #3fb950' : 'none', transition: 'all .3s' }} />
            <span style={{ color: running ? '#3fb950' : '#1e3348' }}>{running ? 'LIVE' : 'IDLE'}</span>
          </div>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>
        {/* Graph */}
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#060810', borderRight: '1px solid #0d1a28' }}>
          {glyphs.length === 0 ? (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: '#2a4860', pointerEvents: 'none' }}>
              <div style={{ fontSize: 48, opacity: .3 }}>⬡</div>
              <div style={{ fontSize: 11, letterSpacing: '.25em' }}>LATTICE EMPTY</div>
              <div style={{ fontSize: 9, letterSpacing: '.15em', color: '#0d1a28' }}>PRESS ▶ START TO BEGIN CRYSTALLIZATION</div>
            </div>
          ) : (
            <Graph glyphs={visibleGlyphs} allGlyphs={glyphs} selected={selected}
              onSelect={handleGraphSelect} snapshotId={snapshotId} />
          )}
          {/* Snapshot tint overlay */}
          {isSnapshot && (
            <div style={{ position: 'absolute', inset: 0, border: '1px solid #1a3050', pointerEvents: 'none', boxShadow: 'inset 0 0 40px rgba(56,139,253,0.04)' }} />
          )}
          <div style={{ position: 'absolute', bottom: 9, left: 13, fontSize: 8, color: '#0d1a28', letterSpacing: '.08em', pointerEvents: 'none' }}>
            {isSnapshot ? `SNAPSHOT — ${visibleGlyphs.length} of ${glyphs.length} nodes visible` : 'CLICK NODE TO INSPECT'}
          </div>
          <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,0.06) 2px,rgba(0,0,0,0.06) 4px)', pointerEvents: 'none' }} />
        </div>

        {/* Inspector */}
        <div style={{ width: 290, flexShrink: 0, background: '#07090f', overflowY: 'auto', padding: '16px 14px' }}>
          <Inspector
            glyphs={glyphs}
            selected={selected}
            onListSelect={handleListSelect}
            onGraphSelect={handleGraphSelect}
            snapshotId={snapshotId}
            onExitSnapshot={exitSnapshot}
          />
        </div>
      </div>

      {/* Seed Modal */}
      {showSeedModal && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 200,
          background: 'rgba(6,8,16,0.96)', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{ width: 480, border: '1px solid #101e30', background: '#07090f', padding: '28px 28px 24px' }}>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.28em', color: '#7ab8e0', marginBottom: 6 }}>⬡ INITIAL SEED</div>
            <div style={{ fontSize: 9, color: '#3a6080', letterSpacing: '.12em', lineHeight: 1.9, marginBottom: 20 }}>
              Provide a conceptual context to orient the root node.<br />
              The entire lattice will crystallize from this seed.<br />
              Leave blank for unconstrained emergence.
            </div>
            <div style={{ position: 'relative', marginBottom: 8 }}>
              <input
                autoFocus
                maxLength={100}
                value={seed}
                onChange={e => setSeed(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') launchWithSeed(seed.trim()); if (e.key === 'Escape') setShowSeedModal(false); }}
                placeholder="e.g. thermodynamic cognition, entropy as meaning..."
                style={{
                  width: '100%', fontFamily: mono, fontSize: 12, letterSpacing: '.04em',
                  padding: '10px 14px', background: '#060810', border: '1px solid #1a3050',
                  color: '#e8f4ff', outline: 'none', borderRadius: 2,
                  caretColor: '#3fb950',
                }}
              />
              <div style={{ position: 'absolute', right: 10, bottom: 9, fontSize: 8, color: seed.length > 80 ? '#e3b341' : '#3a6080', letterSpacing: '.1em' }}>
                {seed.length}/100
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button onClick={() => { setSeed(''); setShowSeedModal(false); }} style={{
                fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
                padding: '7px 16px', border: '1px solid #101e2e', background: '#0a1220',
                color: '#3a6080', cursor: 'pointer', borderRadius: 2,
              }}>✕ CANCEL</button>
              <button onClick={() => launchWithSeed('')} style={{
                fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
                padding: '7px 16px', border: '1px solid #101e2e', background: '#0a1220',
                color: '#4a7090', cursor: 'pointer', borderRadius: 2,
              }}>SKIP SEED</button>
              <button onClick={() => launchWithSeed(seed.trim())} style={{
                fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
                padding: '7px 16px', border: '1px solid #0e2016', background: '#081410',
                color: '#3fb950', cursor: 'pointer', borderRadius: 2,
              }}>▶ CRYSTALLIZE{seed.trim() ? ' WITH SEED' : ' (NO SEED)'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Manifest Modal */}
      {showManifest && (() => {
        const manifest = buildManifest();
        const json = manifest ? JSON.stringify(manifest, null, 2) : '';
        return (
          <div style={{
            position: 'absolute', inset: 0, zIndex: 100,
            background: 'rgba(6,8,16,0.95)',
            display: 'flex', flexDirection: 'column',
          }}>
            <div style={{ height: 44, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 18px', borderBottom: '1px solid #101e30', background: '#07090f' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
                <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.22em', color: '#e3b341' }}>⬡ MANIFEST / CRYSTALLIZED THOUGHT STREAM</span>
                <span style={{ fontSize: 9, color: '#3a6080', letterSpacing: '.12em' }}>
                  {manifest.meta.glyph_count} glyphs &nbsp;·&nbsp; {manifest.meta.link_count} links &nbsp;·&nbsp; avg higgs {manifest.meta.avg_higgs}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button onClick={copyManifest} style={{
                  fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
                  padding: '5px 14px', border: `1px solid ${copied ? '#3fb950' : '#0e2030'}`,
                  background: '#0a1220', color: copied ? '#3fb950' : '#e3b341',
                  cursor: 'pointer', borderRadius: 2, transition: 'all .15s',
                }}>{copied ? '✓ COPIED' : '⎘ COPY ALL'}</button>
                <button onClick={() => setShowManifest(false)} style={{
                  fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
                  padding: '5px 14px', border: '1px solid #280e0c', background: '#0a1220',
                  color: '#f85149', cursor: 'pointer', borderRadius: 2,
                }}>✕ CLOSE</button>
              </div>
            </div>
            <textarea
              id="manifest-ta"
              readOnly
              value={json}
              style={{
                flex: 1, background: '#06080f', color: '#a8d8a0',
                fontFamily: mono, fontSize: 11, lineHeight: 1.75,
                padding: '16px 20px', border: 'none', outline: 'none',
                resize: 'none', overflowY: 'auto',
              }}
            />
          </div>
        );
      })()}

      {/* Footer */}
      <div style={{ height: 46, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px', borderTop: `1px solid ${isSnapshot ? '#1a3050' : '#0d1a28'}`, background: '#07090f', gap: 14 }}>
        <div style={{ display: 'flex', gap: 7 }}>
          {[
            { id: 'start', label: '▶ START', color: '#3fb950', border: '#0e2016', disabled: running, onClick: start },
            { id: 'stop',  label: '■ STOP',  color: '#f85149', border: '#280e0c', disabled: !running, onClick: stop },
            { id: 'clear', label: '⟳ CLEAR', color: '#283d54', border: '#101e2e', disabled: running || glyphs.length === 0, onClick: clear },
          ].map(b => (
            <button key={b.id} disabled={b.disabled} onClick={b.onClick} style={{
              fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
              padding: '6px 14px', border: `1px solid ${b.border}`, background: '#0a1220',
              color: b.disabled ? '#4a7090' : b.color, cursor: b.disabled ? 'not-allowed' : 'pointer',
              borderRadius: 2, whiteSpace: 'nowrap', opacity: b.disabled ? 0.35 : 1,
            }}>{b.label}</button>
          ))}
          {isSnapshot && (
            <button onClick={exitSnapshot} style={{
              fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
              padding: '6px 14px', border: '1px solid #1a3050', background: '#07090f',
              color: '#388bfd', cursor: 'pointer', borderRadius: 2, whiteSpace: 'nowrap',
            }}>◀ LIVE</button>
          )}
          <button onClick={exportManifest} disabled={glyphs.length === 0} style={{
            fontFamily: mono, fontSize: 10, fontWeight: 600, letterSpacing: '.16em',
            padding: '6px 14px', border: '1px solid #0e2030', background: '#0a1220',
            color: glyphs.length === 0 ? '#4a7090' : '#e3b341',
            cursor: glyphs.length === 0 ? 'not-allowed' : 'pointer',
            borderRadius: 2, whiteSpace: 'nowrap', opacity: glyphs.length === 0 ? 0.35 : 1,
          }}>⬇ EXPORT</button>
        </div>
        <div style={{ flex: 1, fontSize: 9, letterSpacing: '.09em', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: statColors[status.cls] }}>
          {status.msg}
        </div>
      </div>
    </div>
  );
}
