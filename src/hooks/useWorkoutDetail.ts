import workoutDetailData from '@/static/workout-detail.json';

/**
 * Shapes of the detail export produced by `run_page/open_gym_sync.py`.
 * This data is deliberately kept separate from `workout.json` (the source of
 * the existing heatmap) so the stored hot-spot data is never modified.
 */
export interface WorkoutSetDetail {
  index: number;
  w?: number | null;
  r?: number | null;
  sec?: number | null;
  done?: boolean;
}

export interface WorkoutEntryDetail {
  id: string;
  name: string;
  bodyPart?: string | null;
  equipment?: string | null;
  topWeight?: number | null;
  sets: WorkoutSetDetail[];
}

export interface WorkoutDetail {
  id: string;
  day: string;
  name: string;
  start?: number | null;
  end?: number | null;
  volume: number;
  unit: string;
  prs: string[];
  entries: WorkoutEntryDetail[];
}

export interface WorkoutDetailData {
  generatedAt: string;
  source: string;
  byDate: Record<string, WorkoutDetail[]>;
}

export interface UseWorkoutDetailResult {
  byDate: Map<string, WorkoutDetail[]>;
  generatedAt: string;
  source: string;
}

const data = workoutDetailData as unknown as WorkoutDetailData;

/**
 * Returns workout set-by-set details keyed by YYYY-MM-DD.
 * A plain hook (like useWorkouts) because the data is a build-time static JSON.
 */
const useWorkoutDetail = (): UseWorkoutDetailResult => {
  const byDate = new Map<string, WorkoutDetail[]>(
    Object.entries(data.byDate ?? {})
  );
  return { byDate, generatedAt: data.generatedAt, source: data.source };
};

export default useWorkoutDetail;
