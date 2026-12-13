import React from 'react';
import type { WorkoutDetail, WorkoutSetDetail } from '@/hooks/useWorkoutDetail';

interface WorkoutDetailPopupProps {
  date: string;
  workouts: WorkoutDetail[];
}

const titleCase = (value?: string | null): string => {
  if (!value) return '';
  return value
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const formatSet = (set: WorkoutSetDetail, unit: string): string => {
  const weight = set.w;
  const reps = set.r;
  const seconds = set.sec;
  const parts: string[] = [];
  if (seconds && seconds > 0) {
    parts.push(`${Math.round(seconds)}s`);
  } else {
    if (weight && weight > 0) parts.push(`${weight}${unit}`);
    if (reps && reps > 0) parts.push(`${reps} reps`);
  }
  return parts.length > 0 ? parts.join(' × ') : '—';
};

/**
 * Rich hover popup for the workout heatmap. Rendered in a fixed-position
 * container by AnnualHeatmap; shows each exercise with its logged sets
 * (weight / reps / duration) coming from the openGym API.
 */
const WorkoutDetailPopup: React.FC<WorkoutDetailPopupProps> = ({
  date,
  workouts,
}) => {
  const totalSets = workouts.reduce(
    (sum, w) =>
      sum + w.entries.reduce((s, e) => s + e.sets.filter((x) => x.done !== false).length, 0),
    0
  );

  return (
    <div className="w-[300px] md:w-[340px] max-h-[70vh] overflow-y-auto rounded-card border border-gray-700/70 bg-card/95 backdrop-blur-md shadow-2xl custom-scrollbar">
      {/* Header */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-r from-violet-500/15 to-purple-500/5 border-b border-gray-700/60 rounded-t-card">
        <div className="flex flex-col">
          <span className="text-sm font-bold text-primary tracking-wide">{date}</span>
          <span className="text-[10px] font-medium text-secondary uppercase tracking-wider">
            {workouts.length} session{workouts.length > 1 ? 's' : ''} · {totalSets} sets
          </span>
        </div>
        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold text-violet-300 bg-violet-500/15 border border-violet-500/30">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
          openGym
        </span>
      </div>

      <div className="p-3 flex flex-col gap-3">
        {workouts.map((workout) => (
          <div key={workout.id} className="flex flex-col gap-2">
            {/* Session title + volume */}
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-bold text-primary truncate">
                {workout.name}
              </span>
              <span className="text-[11px] font-condensed font-bold text-violet-300 whitespace-nowrap">
                {workout.volume.toLocaleString()} {workout.unit}
              </span>
            </div>

            {workout.entries.length === 0 && (
              <div className="text-[11px] text-secondary italic">
                No exercises logged
              </div>
            )}

            {workout.entries.map((entry, idx) => {
              const doneSets = entry.sets.filter((s) => s.done !== false);
              const topWeight = entry.topWeight ?? Math.max(
                0,
                ...doneSets.map((s) => s.w ?? 0)
              );
              const isPr = workout.prs.includes(entry.id);
              return (
                <div
                  key={`${entry.id}-${idx}`}
                  className="rounded-lg bg-black/30 border border-gray-800/60 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[10px] font-mono text-secondary shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[11px] font-bold text-primary truncate">
                        {titleCase(entry.name || entry.id)}
                      </span>
                      {isPr && (
                        <span
                          className="px-1 py-0.5 rounded text-[8px] font-black text-accent bg-accent/15 shrink-0"
                          title="Personal record"
                        >
                          PR
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-condensed font-bold text-violet-300 whitespace-nowrap shrink-0">
                      {topWeight > 0 ? `${topWeight}${workout.unit}` : 'BW'}
                    </span>
                  </div>
                  {(entry.bodyPart || entry.equipment) && (
                    <div className="text-[9px] text-secondary mb-1.5 uppercase tracking-wide">
                      {[entry.bodyPart, entry.equipment].filter(Boolean).map(titleCase).join(' · ')}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {doneSets.length === 0 && (
                      <span className="text-[10px] text-secondary">No completed sets</span>
                    )}
                    {doneSets.map((set) => (
                      <span
                        key={set.index}
                        className="px-1.5 py-0.5 rounded-md bg-gray-800/70 border border-gray-700/50 text-[10px] font-condensed font-bold text-primary/90 whitespace-nowrap"
                      >
                        {formatSet(set, workout.unit)}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default WorkoutDetailPopup;
