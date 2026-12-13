import { useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import Layout from '@/components/Layout';
import useWorkoutDetail, {
  WorkoutDetail as WorkoutDetailModel,
  WorkoutSetDetail,
} from '@/hooks/useWorkoutDetail';

const titleCase = (value?: string | null): string => {
  if (!value) return '';
  return value
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};

const isDone = (set: WorkoutSetDetail): boolean => set.done !== false;

const setCount = (workout: WorkoutDetailModel): number =>
  workout.entries.reduce(
    (sum, entry) => sum + entry.sets.filter(isDone).length,
    0
  );

const WorkoutDetail = () => {
  const { date } = useParams();
  const navigate = useNavigate();
  const { byDate } = useWorkoutDetail();

  const workouts = useMemo(
    () => (date ? byDate.get(date) ?? [] : []),
    [byDate, date]
  );

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }, []);

  const totalSets = workouts.reduce((sum, w) => sum + setCount(w), 0);
  const totalVolume = workouts.reduce((sum, w) => sum + (w.volume || 0), 0);
  const unit = workouts[0]?.unit || 'kg';
  const totalExercises = workouts.reduce((sum, w) => sum + w.entries.length, 0);
  const prCount = workouts.reduce(
    (sum, w) =>
      sum +
      w.entries.filter((e) => w.prs.includes(e.id)).length,
    0
  );

  return (
    <Layout>
      <Helmet>
        <title>{date ? `Workout · ${date}` : 'Workout Detail'}</title>
      </Helmet>

      <div className="max-w-[720px] mx-auto flex flex-col gap-5">
        {/* Back navigation */}
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-gray-800 bg-card/60 text-xs font-bold text-secondary uppercase tracking-wider transition-all duration-300 hover:text-primary hover:border-violet-500/50 hover:bg-violet-500/10"
        >
          <span className="text-base leading-none">←</span>
          Back
        </button>

        {workouts.length === 0 ? (
          <div className="bg-card rounded-card border border-gray-800/50 p-10 text-center">
            <div className="text-2xl font-black italic uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-500">
              No details
            </div>
            <p className="mt-3 text-sm text-secondary">
              No workout details available for {date || 'this date'}.
            </p>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="relative bg-card rounded-card border border-gray-800/50 p-6 md:p-8 overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1/2 bg-gradient-to-b from-violet-500/10 to-transparent pointer-events-none" />
              <div className="relative flex flex-col gap-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] md:text-xs font-bold text-secondary uppercase tracking-wider">
                      Training log
                    </span>
                    <h1 className="text-3xl md:text-4xl font-condensed font-black tracking-tight leading-none text-primary">
                      {date}
                    </h1>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold text-violet-300 bg-violet-500/15 border border-violet-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                    openGym
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-gray-800/60">
                  <Stat label="Sessions" value={String(workouts.length)} />
                  <Stat label="Exercises" value={String(totalExercises)} />
                  <Stat label="Sets" value={String(totalSets)} />
                  <Stat
                    label="Volume"
                    value={totalVolume.toLocaleString()}
                    unit={unit}
                    highlight
                  />
                </div>
              </div>
            </div>

            {/* Sessions */}
            {workouts.map((workout) => (
              <div
                key={workout.id}
                className="bg-card rounded-card border border-gray-800/50 p-5 md:p-6 flex flex-col gap-4"
              >
                <div className="flex items-baseline justify-between gap-3 border-b border-gray-800/60 pb-3">
                  <h2 className="text-base md:text-lg font-black text-primary truncate">
                    {workout.name}
                  </h2>
                  <span className="text-sm font-condensed font-bold text-violet-300 whitespace-nowrap">
                    {workout.volume.toLocaleString()} {workout.unit}
                  </span>
                </div>

                {workout.entries.length === 0 && (
                  <div className="text-sm text-secondary italic py-2">
                    No exercises logged for this session.
                  </div>
                )}

                <div className="flex flex-col gap-4">
                  {workout.entries.map((entry, idx) => {
                    const doneSets = entry.sets.filter(isDone);
                    const topWeight =
                      entry.topWeight ??
                      Math.max(0, ...doneSets.map((s) => s.w ?? 0));
                    const isPr = workout.prs.includes(entry.id);

                    return (
                      <div
                        key={`${entry.id}-${idx}`}
                        className="rounded-lg bg-black/30 border border-gray-800/60 p-4 flex flex-col gap-3"
                      >
                        <div className="flex items-start justify-between gap-3 flex-wrap">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-mono text-secondary shrink-0">
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-bold text-primary">
                                  {titleCase(entry.name || entry.id)}
                                </span>
                                {isPr && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[9px] font-black text-accent bg-accent/15"
                                    title="Personal record"
                                  >
                                    PR
                                  </span>
                                )}
                              </div>
                              {(entry.bodyPart || entry.equipment) && (
                                <span className="text-[10px] text-secondary uppercase tracking-wide">
                                  {[entry.bodyPart, entry.equipment]
                                    .filter(Boolean)
                                    .map(titleCase)
                                    .join(' · ')}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="text-sm font-condensed font-bold text-violet-300 whitespace-nowrap">
                            {topWeight > 0 ? `Top ${topWeight}${workout.unit}` : 'BW'}
                          </span>
                        </div>

                        {doneSets.length === 0 ? (
                          <div className="text-xs text-secondary">No completed sets</div>
                        ) : (
                          <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="text-[10px] font-bold text-secondary uppercase tracking-wider text-left">
                                  <th className="py-1.5 pr-3 w-12">Set</th>
                                  <th className="py-1.5 pr-3">Weight</th>
                                  <th className="py-1.5 pr-3">Reps</th>
                                  <th className="py-1.5">Time</th>
                                </tr>
                              </thead>
                              <tbody>
                                {doneSets.map((set, setIdx) => {
                                  const timed = !!set.sec && set.sec > 0;
                                  return (
                                    <tr
                                      key={set.index}
                                      className="border-t border-gray-800/50 font-condensed text-primary/90"
                                    >
                                      <td className="py-1.5 pr-3 text-secondary font-mono">
                                        {String(setIdx + 1).padStart(2, '0')}
                                      </td>
                                      <td className="py-1.5 pr-3">
                                        {timed ? '—' : set.w ? `${set.w}${workout.unit}` : 'BW'}
                                      </td>
                                      <td className="py-1.5 pr-3">
                                        {timed ? '—' : set.r ? `${set.r}` : '—'}
                                      </td>
                                      <td className="py-1.5">
                                        {timed ? `${Math.round(set.sec!)}s` : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {prCount > 0 && (
              <div className="text-center text-[10px] font-medium text-secondary uppercase tracking-wider">
                ★ {prCount} personal record{prCount > 1 ? 's' : ''} on this day
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
};

const Stat = ({
  label,
  value,
  unit,
  highlight = false,
}: {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}) => (
  <div className="flex flex-col gap-1">
    <span className="text-[10px] font-bold text-secondary uppercase tracking-wider">
      {label}
    </span>
    <div className="flex items-baseline gap-1">
      <span
        className={`text-2xl md:text-3xl font-condensed font-black tracking-tight leading-none ${
          highlight ? 'text-accent' : 'text-primary'
        }`}
      >
        {value}
      </span>
      {unit && <span className="text-xs font-medium text-secondary">{unit}</span>}
    </div>
  </div>
);

export default WorkoutDetail;
