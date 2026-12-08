import { useState } from 'react';
import { DURATION_PRESETS } from '@/types/domain';
import { formatMinutes } from '@/utils/date';

interface DurationPickerProps {
  value: number;
  onChange: (minutes: number) => void;
  compact?: boolean;
}

export function DurationPicker({
  value,
  onChange,
  compact = false,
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
    <div className="flex flex-wrap items-center gap-1.5">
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
            className={`font-numeric rounded-full border transition-colors cursor-pointer ${
              compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
            }`}
            style={{
              backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface-subtle)',
              borderColor: active ? 'var(--accent-primary)' : 'var(--border-hairline)',
              color: active ? 'var(--accent-ink)' : 'var(--ink-secondary)',
            }}
          >
            {formatMinutes(preset)}
          </button>
        );
      })}

      {editingCustom ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            commitCustom();
          }}
          className="inline-flex items-center gap-1"
        >
          <input
            type="number"
            min={5}
            max={480}
            step={5}
            autoFocus
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            onBlur={commitCustom}
            aria-label="自定义分钟数"
            className="font-numeric w-16 rounded-full border px-2 py-0.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--ink-primary)',
            }}
          />
          <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            分
          </span>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setCustomText(String(value));
            setEditingCustom(true);
          }}
          className={`font-numeric rounded-full border transition-colors cursor-pointer ${
            compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
          }`}
          style={{
            backgroundColor: !isPreset ? 'var(--accent-soft)' : 'transparent',
            borderColor: !isPreset ? 'var(--accent-primary)' : 'var(--border-hairline)',
            color: !isPreset ? 'var(--accent-primary)' : 'var(--ink-muted)',
          }}
        >
          {!isPreset ? formatMinutes(value) : '自定义'}
        </button>
      )}
    </div>
  );
}
