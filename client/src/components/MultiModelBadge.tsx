import type { CSSProperties } from 'react';

interface ModelChip {
  name: string;
  color: string;
}

const MODELS: ModelChip[] = [
  { name: 'DeepSeek', color: '#4D6BFE' },
  { name: 'Qwen', color: '#615CED' },
  { name: 'Kimi', color: '#1A1A1A' },
  { name: 'MiniMax', color: '#FF6A00' },
];

interface MultiModelBadgeProps {
  variant?: 'inline' | 'stacked';
}

export default function MultiModelBadge({ variant = 'inline' }: MultiModelBadgeProps) {
  if (variant === 'stacked') {
    return (
      <div className="multimodel-badge stacked">
        <span className="multimodel-label">多模型协同</span>
        <div className="multimodel-chips">
          {MODELS.map((m) => (
            <span key={m.name} className="multimodel-chip" style={{ '--chip-color': m.color } as CSSProperties}>
              {m.name}
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="multimodel-badge inline" title="DeepSeek · Qwen · Kimi · MiniMax 多模型协同">
      {MODELS.map((m) => (
        <span key={m.name} className="multimodel-dot" style={{ '--chip-color': m.color } as CSSProperties}>
          {m.name[0]}
        </span>
      ))}
    </div>
  );
}
