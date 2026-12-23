"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Portrait } from "./catalog-ui";
import { StandardCard } from "./standard-card";
import type { Player } from "./catalog-data";
import { orderSimulatorResults } from "../../lib/simulator/result-order.mjs";
import { createOpeningInput, OPENING_DURATION_MS, playOpening } from "../../lib/simulator/opening.mjs";
import { loadOpening } from "../../lib/simulator/opening-source.mjs";

type Visual = "loading" | "2d" | "3d";

export type DrawBatch = {
  id: string; commandId: string; roundId: string; roundNumber: number;
  count: number; coinCost: number; createdAt: string; acknowledged: boolean;
  results: ({ kind: "special"; cardId: string } | { kind: "standard" })[];
};

// Reveal the first card in the same display order and with the same artwork
// as the results grid, including the anonymous Standard in an all-Standard draw.
function resultArtwork({ player, result }: { player: Player | undefined; result: DrawBatch["results"][number] }) {
  if (player) return <Portrait player={player} featured />;
  return result.kind === "standard" ? <StandardCard /> : <div className="standard-card-fallback">특수 선수</div>;
}

// The clues move with the Standard card. The actual player's photo and
// name are mounted only in the saved results, never under the clues.
function TrendCard({ player }: { player: Player }) {
  return <>
    <StandardCard />
    <div className="portrait sim-trend-fields">
      <svg className="card-labels" viewBox="0 0 240 340" aria-hidden="true" focusable="false">
        <text className="card-overall" x="43" y="50" textAnchor="middle">{player.overallRating}</text>
        <text className="card-position" x="43" y="76" textAnchor="middle">{player.position}</text>
      </svg>
      <canvas data-trend-crest="" width="144" height="144" />
    </div>
  </>;
}

/** Only replays a committed batch. Skipping and replaying never call the engine. */
export function SimulatorResults({ batch, players, opening, packTitle, animate, busy, onContinue }: {
  batch: DrawBatch; players: Player[]; opening?: Record<string, unknown>; packTitle: string; animate: boolean; busy: boolean; onContinue: () => void;
}) {
  const [phase, setPhase] = useState<"opening" | "results">(animate ? "opening" : "results");
  // The parent keys this dialog by saved batch ID. A focus/storage refresh
  // may clone the same session while an animation is already playing.
  const [input] = useState(() => loadOpening ? createOpeningInput(batch, players, opening) : null);
  const initial = input ? "loading" : "2d";
  const [visual, setVisual] = useState<Visual>(initial);
  const run = useRef<ReturnType<typeof playOpening> | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const topNext = useRef<HTMLButtonElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    if (element && !element.open) element.showModal();
    return () => { element?.close(); previous?.focus(); };
  }, []);
  useEffect(() => {
    if (phase !== "opening") {
      if (batch.count === 10) {
        topNext.current?.focus({ preventScroll: true });
        if (dialog.current) dialog.current.scrollTop = 0;
      } else next.current?.focus();
      return;
    }
    skip.current?.focus({ preventScroll: true });
    const current = playOpening({
      input, load: loadOpening, canvas: canvas.current, layer: layer.current, env: window,
      onPhase: setVisual, onResults: () => setPhase("results"),
    });
    run.current = current;
    return () => { run.current = null; current.dispose(); };
  }, [phase, batch.count, input]);
  function reveal() {
    if (run.current) run.current.skip();
    else setPhase("results");
  }
  function replay() {
    setVisual(initial);
    setPhase("opening");
  }
  const orderedResults = orderSimulatorResults(batch.results, players);
  const leader = orderedResults[0];
  const trend = leader?.player?.playerType === 3 ? leader.player : null;
  return <dialog ref={dialog} className="sim-result-dialog" data-phase={phase}
    aria-label={phase === "opening" ? "카드 개봉" : undefined}
    aria-labelledby={phase === "results" ? "sim-result-heading" : undefined} onCancel={event => {
    event.preventDefault(); if (phase === "opening") reveal(); else if (!busy) onContinue();
  }}>
    {phase === "opening" ? <div className="sim-opening" data-visual={visual}>
      {visual === "2d" ? <div className="sim-opening-visual" aria-hidden="true" style={{ "--sim-opening-duration": `${OPENING_DURATION_MS}ms` } as CSSProperties}>
        {batch.count === 10 && leader?.result.kind === "standard" ?
          <div className="sim-sealed-card sim-standard-reveal">{resultArtwork(leader)}</div> :
          <div className="sim-sealed-card"><span>ef.</span><small>PLAYER COLLECTION</small></div>}
      </div> :
        <div className="sim-scene" aria-hidden="true">
          <canvas ref={canvas} />
          <div ref={layer} className="sim-scene-card sim-result-card" data-standard={!!trend || leader?.result.kind === "standard"} data-trend={!!trend}>
            {trend ? <TrendCard player={trend} /> : leader && resultArtwork(leader)}
          </div>
        </div>}
      <p role="status" className={visual === "loading" ? "sim-preparing" : "visually-hidden"}>
        {visual === "loading" ? "개봉 장면을 준비하고 있습니다." : "저장된 추첨 결과를 공개하고 있습니다."}
      </p>
      <button ref={skip} className="text-button" type="button" onClick={reveal}>건너뛰기</button>
    </div> : <>
      <div className="sim-result-header">
        <div>
          <p className="eyebrow">{batch.roundNumber}회차 · {batch.count}회 뽑기</p>
          <h2 id="sim-result-heading">획득한 선수</h2>
          <p>{packTitle}</p>
        </div>
        {batch.count === 10 ? <div className="sim-result-header-controls">
          <span className="sim-result-cost">{batch.coinCost.toLocaleString("ko-KR")} 코인</span>
          <button ref={topNext} type="button" className="primary-button sim-result-top-continue" disabled={busy} onClick={onContinue}>{busy ? "확인 중" : "계속하기"} →</button>
        </div> : <span className="sim-result-cost">{batch.coinCost.toLocaleString("ko-KR")} 코인</span>}
      </div>
      <div className={`sim-results-grid ${batch.count === 1 ? "single" : "multiple"}`} aria-label={`획득한 선수 ${batch.count}명`}>
        {orderedResults.map(row => <div className="sim-result-card" key={`${batch.id}-${row.acquisitionIndex}`}>
          {resultArtwork(row)}
        </div>)}
      </div>
      <div className="sim-result-actions"><button type="button" className="text-button" disabled={busy} onClick={replay}>연출 다시 보기</button><button ref={next} type="button" className="primary-button" disabled={busy} onClick={onContinue}>{busy ? "확인 중" : "계속하기"} →</button></div>
    </>}
  </dialog>;
}
