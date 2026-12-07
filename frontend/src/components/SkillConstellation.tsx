import { useMemo, useState } from 'react';
import type { SkillDnaDimension } from '@ats/shared';
import { Badge } from './ui';

export interface MissingConstellationNode {
  skill: string;
  dimension: SkillDnaDimension;
  searchPhrase: string;
}

export interface SkillConstellationProps {
  dimensions: Array<{
    dimension: SkillDnaDimension;
    score: number;
    benchmark: number;
    matchedSkills: string[];
  }>;
  missingTargetSkills?: MissingConstellationNode[];
}

interface StarNode {
  id: string;
  label: string;
  dimension: SkillDnaDimension;
  owned: boolean;
  searchPhrase?: string;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  textAnchor: 'start' | 'middle' | 'end';
  hubX: number;
  hubY: number;
}

/**
 * Interactive SVG skill constellation grouping owned (lit) and target-role missing (dim) skills around DNA hubs.
 */
export default function SkillConstellation({
  dimensions,
  missingTargetSkills = [],
}: SkillConstellationProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { hubs, nodes } = useMemo(() => {
    const cx = 360;
    const cy = 215;
    const hubRadius = 114;

    const hubEntries = dimensions.map((dim, idx) => {
      const angle = (Math.PI * 2 * idx) / Math.max(1, dimensions.length) - Math.PI / 2;
      return {
        dimension: dim.dimension,
        score: dim.score,
        x: Math.round(cx + Math.cos(angle) * hubRadius),
        y: Math.round(cy + Math.sin(angle) * hubRadius),
        baseAngle: angle,
        ownedSkills: dim.matchedSkills.slice(0, 4),
      };
    });

    const missingByDim = new Map<SkillDnaDimension, MissingConstellationNode[]>();
    for (const m of missingTargetSkills) {
      const arr = missingByDim.get(m.dimension) ?? [];
      arr.push(m);
      missingByDim.set(m.dimension, arr);
    }

    const starNodes: StarNode[] = [];
    for (const hub of hubEntries) {
      const owned = hub.ownedSkills.map((skill) => ({
        skill,
        owned: true as const,
        searchPhrase: undefined,
      }));
      const missing = (missingByDim.get(hub.dimension) ?? [])
        .filter((m) => !owned.some((o) => o.skill.toLowerCase() === m.skill.toLowerCase()))
        .slice(0, 3)
        .map((m) => ({
          skill: m.skill,
          owned: false as const,
          searchPhrase: m.searchPhrase,
        }));

      const combined = [...owned, ...missing].slice(0, 5);
      combined.forEach((entry, starIdx) => {
        const spread = (starIdx - (combined.length - 1) / 2) * 0.58;
        const starAngle = hub.baseAngle + spread;
        const dist = (entry.owned ? 50 : 64) + (starIdx % 2 === 1 ? 18 : 0);
        const sx = Math.max(64, Math.min(656, Math.round(hub.x + Math.cos(starAngle) * dist)));
        const sy = Math.max(36, Math.min(394, Math.round(hub.y + Math.sin(starAngle) * dist)));
        const cosA = Math.cos(starAngle);
        const sinA = Math.sin(starAngle);
        const textAnchor: 'start' | 'middle' | 'end' =
          cosA > 0.32 ? 'start' : cosA < -0.32 ? 'end' : 'middle';
        const labelX = Math.max(16, Math.min(704, Math.round(sx + cosA * 14)));
        const labelY = Math.max(16, Math.min(410, Math.round(sy + sinA * 14 + (sinA >= 0 ? 4 : -2))));
        starNodes.push({
          id: `${hub.dimension}-${entry.skill}-${entry.owned ? 'owned' : 'missing'}`,
          label: entry.skill,
          dimension: hub.dimension,
          owned: entry.owned,
          searchPhrase: entry.searchPhrase,
          x: sx,
          y: sy,
          labelX,
          labelY,
          textAnchor,
          hubX: hub.x,
          hubY: hub.y,
        });
      });
    }

    return { hubs: hubEntries, nodes: starNodes };
  }, [dimensions, missingTargetSkills]);

  const activeNode = nodes.find((n) => n.id === selectedId) ?? nodes[0] ?? null;

  return (
    <div data-testid="skill-constellation" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--color-text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#2457D6]" aria-hidden="true" />
            Listed skill
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-3 w-3 rounded-full border border-dashed border-[var(--color-text-muted)] bg-[var(--color-canvas)]"
              aria-hidden="true"
            />
            Target role missing skill
          </span>
        </div>
        <span>Hover or focus any star node to inspect</span>
      </div>

      <div className="rounded-[12px] border border-[var(--color-border)] bg-[var(--color-canvas)] p-2 overflow-hidden">
        <svg
          viewBox="0 0 720 420"
          aria-hidden="true"
          className="w-full h-auto max-h-[380px]"
        >
          {/* Spoke lines from center to 6 skill groups */}
          {hubs.map((hub) => (
            <line
              key={`spoke-${hub.dimension}`}
              x1={360}
              y1={215}
              x2={hub.x}
              y2={hub.y}
              stroke="var(--color-border)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
          ))}

          {/* Edges from group hub to each skill star */}
          {nodes.map((node) => (
            <line
              key={`edge-${node.id}`}
              x1={node.hubX}
              y1={node.hubY}
              x2={node.x}
              y2={node.y}
              stroke={node.owned ? '#2457D6' : 'var(--color-border)'}
              strokeWidth={node.owned ? '1.8' : '1.2'}
              strokeDasharray={node.owned ? undefined : '4 3'}
              strokeOpacity={node.owned ? 0.55 : 0.75}
            />
          ))}

          {/* Central node */}
          <circle cx={360} cy={215} r={22} fill="#1B2A63" />
          <text
            x={360}
            y={219}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="600"
          >
            Skills
          </text>

          {/* 6 dimension hubs */}
          {hubs.map((hub) => (
            <g key={`hub-${hub.dimension}`}>
              <circle
                cx={hub.x}
                cy={hub.y}
                r={16}
                fill="var(--color-surface)"
                stroke="#5B3FD0"
                strokeWidth="2"
              />
              <text
                x={hub.x}
                y={hub.y + 3.5}
                textAnchor="middle"
                fill="var(--color-text)"
                fontSize="9"
                fontWeight="600"
              >
                {hub.score}
              </text>
              <text
                x={hub.x}
                y={hub.y + 27}
                textAnchor="middle"
                fill="var(--color-text-muted)"
                fontSize="9.5"
                fontWeight="500"
              >
                {hub.dimension.split(' ')[0]}
              </text>
            </g>
          ))}

          {/* Visual skill nodes */}
          {nodes.map((node) => {
            const isSelected = activeNode?.id === node.id;
            return (
              <g
                key={node.id}
                onMouseEnter={() => setSelectedId(node.id)}
                onClick={() => setSelectedId(node.id)}
                className="cursor-pointer"
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={isSelected ? 10 : 7.5}
                  fill={node.owned ? '#2457D6' : 'var(--color-surface)'}
                  stroke={isSelected ? '#111A33' : node.owned ? '#1D5FA8' : 'var(--color-text-muted)'}
                  strokeWidth={isSelected ? '2.4' : '1.5'}
                  strokeDasharray={node.owned ? undefined : '2.5 2'}
                />
                <text
                  x={node.labelX}
                  y={node.labelY}
                  textAnchor={node.textAnchor}
                  fill={node.owned ? 'var(--color-text)' : 'var(--color-text-muted)'}
                  fontSize="10"
                  fontWeight={node.owned ? '600' : '400'}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Keyboard-accessible node selector controls (synchronized with SVG canvas) */}
      <div
        role="group"
        aria-label="Inspect constellation skill nodes"
        className="flex flex-wrap gap-1.5"
      >
        {nodes.map((node) => {
          const isSelected = activeNode?.id === node.id;
          return (
            <button
              key={`btn-${node.id}`}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedId(node.id)}
              onFocus={() => setSelectedId(node.id)}
              className={`inline-flex min-h-[36px] items-center rounded-full border px-3 text-[12px] font-medium cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] ${
                isSelected
                  ? 'border-[var(--color-primary)] bg-[var(--color-accent-soft)] text-[var(--color-primary)]'
                  : node.owned
                    ? 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--color-primary)]'
                    : 'border-dashed border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-muted)] hover:border-[var(--color-primary)]'
              }`}
            >
              {node.label}
            </button>
          );
        })}
      </div>

      {activeNode && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-[12px]"
        >
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--color-text)]">{activeNode.label}</span>
              <Badge tone={activeNode.owned ? 'success' : 'warning'}>
                {activeNode.owned ? 'Listed on profile' : 'Missing target skill'}
              </Badge>
            </div>
            <p className="text-[var(--color-text-muted)]">
              Skill group: {activeNode.dimension}
              {activeNode.searchPhrase ? ` · ${activeNode.searchPhrase}` : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
