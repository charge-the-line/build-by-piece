import type { HallTreeDesign, PlanResult } from '../engine/types';
import { incrementTicks } from '../engine/units';
import { colorOf, fmt } from './format';
import { IssueList } from './IssueList';
import { LengthField } from './LengthField';
import { withSize } from './project';

interface Props {
  readonly design: HallTreeDesign;
  readonly plan: PlanResult;
  readonly onChange: (design: HallTreeDesign) => void;
}

const mark = incrementTicks('1/16in');
const u = (ticks: number) => ticks / mark;

/**
 * The hall tree from the front, to scale, drawn from the engine's positions.
 * Farther pieces first, so the seat and cubbies sit in front of the back.
 */
export function HallTreeFront({ plan }: { plan: PlanResult }) {
  const facts = plan.hallTree;
  if (!facts || !plan.canGeneratePlan) return null;
  const partOf = new Map(plan.parts.map((p) => [p.id, p]));
  const width = u(facts.width);
  const height = u(facts.height);
  const pad = width * 0.2;
  const font = width / 26;
  const ordered = [...plan.placements].sort((a, b) => a.z + a.sizeZ - (b.z + b.sizeZ));
  const top = (y: number, size: number) => height - u(y + size);
  return (
    <figure className="frontView">
      <figcaption>Front of the hall tree, to scale</figcaption>
      <svg viewBox={`${-pad} ${-pad / 2} ${width + 1.6 * pad} ${height + pad}`} role="img" aria-label={`Hall tree ${fmt(facts.width)} wide and ${fmt(facts.height)} high, seat ${fmt(facts.seatHeight)} high, cubbies ${fmt(facts.bayWidth)} wide.`}>
        {ordered.map((p) => {
          const part = partOf.get(p.partId)!;
          const color = colorOf(part.colorRole);
          const w = u(p.sizeX);
          const h = u(p.sizeY);
          const showLabel = w * h > width * width * 0.004 && Math.min(w, h) > font * 1.2;
          return (
            <g key={`${p.partId}#${p.copy}`}>
              <rect x={u(p.x)} y={top(p.y, p.sizeY)} width={w} height={h} fill={color.hex} stroke="#000000" strokeWidth={width / 400} />
              {showLabel && (
                <text x={u(p.x) + w / 2} y={top(p.y, p.sizeY) + h / 2} textAnchor="middle" dominantBaseline="central" fontSize={font} fontWeight={700} fill={color.textHex} transform={h > w * 2 ? `rotate(-90 ${u(p.x) + w / 2} ${top(p.y, p.sizeY) + h / 2})` : undefined}>
                  {p.partId}
                </text>
              )}
            </g>
          );
        })}
        {/* Sizes, every one from the plan. */}
        <g className="dims" fontSize={font} fontWeight={700}>
          <line x1={0} y1={height + pad * 0.2} x2={width} y2={height + pad * 0.2} stroke="#000000" strokeWidth={width / 300} />
          <text x={width / 2} y={height + pad * 0.42} textAnchor="middle">
            {fmt(facts.width)} wide
          </text>
          <line x1={width + pad * 0.15} y1={0} x2={width + pad * 0.15} y2={height} stroke="#000000" strokeWidth={width / 300} />
          <text x={width + pad * 0.25} y={font} dominantBaseline="hanging">
            {fmt(facts.height)}
          </text>
          <text x={width + pad * 0.25} y={top(facts.seatHeight, 0)} dominantBaseline="central">
            Seat {fmt(facts.seatHeight)}
          </text>
          <text x={width + pad * 0.25} y={top(facts.railBottom, 0)} dominantBaseline="central">
            Rail {fmt(facts.railBottom)}
          </text>
          <text x={width + pad * 0.25} y={top(facts.shelfTop, 0)} dominantBaseline="central">
            Shelf {fmt(facts.shelfTop)}
          </text>
        </g>
      </svg>
    </figure>
  );
}

export function HallTreeTab({ design, plan, onChange }: Props) {
  const facts = plan.hallTree;
  return (
    <>
      <section>
        <h2>Three numbers are all you enter</h2>
        <p>The app works out every piece, cut and screw, and shows you each choice so you can change it.</p>
        <LengthField label="Width" value={design.width.entered} hint="End to end" onValid={(v) => onChange(withSize(design, 'width', v))} />
        <LengthField label="Depth" value={design.depth.entered} hint="The bench seat, front edge to back edge" onValid={(v) => onChange(withSize(design, 'depth', v))} />
        <LengthField label="Height" value={design.height.entered} hint="Floor to the top board, without the glides" onValid={(v) => onChange(withSize(design, 'height', v))} />
      </section>

      <IssueList issues={plan.issues} />

      {facts && plan.canGeneratePlan && (
        <section>
          <h2>What you get</h2>
          <HallTreeFront plan={plan} />
          <dl className="facts">
            <dt>Boot cubbies</dt>
            <dd>
              {facts.hookCentres.length} across, each {fmt(facts.bayWidth)} wide
            </dd>
            <dt>Top cubbies</dt>
            <dd>{fmt(facts.upperBayWidth)} wide</dd>
            <dt>Coat hooks</dt>
            <dd>
              {facts.hookCentres.length}, one over each top cubby. The first is {fmt(facts.hookCentres[0]!)} from the left end.
            </dd>
          </dl>
          <p className="hint">Seat height, cubby height and the hook rail are on the Choices screen if you want them different.</p>
        </section>
      )}
    </>
  );
}
