import { useState } from 'react';
import { DURATION_PRESETS } from '@/types/domain';
import { formatHM } from '@/utils/date';

interface DurationPickerProps {
  value: number;
  onChange: (minutes: number) => void;
  compact?: boolean;
}

export function DurationPicker({
  value,
  onChange,
}: DurationPickerProps) {
  const [editingCustom, setEditingCustom] = useState(false);
  const [customText, setCustomText] = useState(String(value));

  const isPreset = (DURATION_PRESETS as readonly number[]).includes(value);

  const commitCustom = () => {
    const parsed = Number.parseInt(customText, 10);
    if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 480) {
      onChange(parsed);
    }
    setEditingCustom(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      {DURATION_PRESETS.map((preset) => {
        const active = value === preset && !editingCustom;
        return (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setEditingCustom(false);
              onChange(preset);
            }}
            className={`num h-7 px-2.5 rounded-[var(--radius-ctl)] text-caption font-medium transition-colors cursor-pointer ${
              active
                ? 'bg-ink text-canvas'
                : 'text-ink-2 hover:bg-sunken'
            }`}
          >
            {formatHM(preset)}
          </button>
        );
      })}

      {editingCustom ? (
        <span className="inline-flex items-center gap-1">
          <input
            type="number"
            min={5}
            max={480}
            step={5}
            autoFocus
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            onBlur={commitCustom}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitCustom();
              }
              if (e.key === 'Escape') {
                setEditingCustom(false);
              }
            }}
            aria-label="自定义分钟数"
            className="num w-14 h-7 rounded-[var(--radius-ctl)] bg-sunken px-2 text-caption text-ink outline-none focus:ring-1 focus:ring-accent"
          />
          <span className="text-caption text-ink-3">分</span>
        </span>
      ) : (
        <button
          type="button"
          onClick={() => {
            setCustomText(String(value));
            setEditingCustom(true);
          }}
          className={`num h-7 px-2.5 rounded-[var(--radius-ctl)] text-caption font-medium transition-colors cursor-pointer ${
            !isPreset
              ? 'bg-ink text-canvas'
              : 'text-ink-2 hover:bg-sunken'
          }`}
        >
          {!isPreset ? formatHM(value) : '自定义'}
        </button>
      )}
    </div>
  );
}
