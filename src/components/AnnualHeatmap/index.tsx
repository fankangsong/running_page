import React, { useMemo, useState, useEffect } from 'react';

export interface HeatmapData {
  date: string; // YYYY-MM-DD
  value: number;
}

interface AnnualHeatmapProps {
  year: number;
  data: HeatmapData[];
  onDayClick?: (date: string, value: number) => void;
  isDayClickable?: (date: string, value: number) => boolean; // Only clickable days show pointer cursor and trigger onDayClick
  isLoading?: boolean;
  animationKey?: string; // Used to trigger re-animation when year changes
  unit?: string; // Tooltip value unit (default 'km')
  thresholds?: number[]; // Legend bucket thresholds (default km thresholds)
  legendItems?: { label: string; title: string; colorClass: string }[];
  formatTooltip?: (value: number, date: string) => string[]; // Custom multi-line tooltip for encoded values
  renderDayPopup?: (date: string, value: number) => React.ReactNode | null; // Optional rich popup; overrides the plain tooltip when it returns a node
}

// Animation timing constants (kept in sync with the CSS @keyframes duration)
const ANIM_DURATION = 400; // ms, matches `heatmapFadeIn 0.4s`
const WEEK_DELAY = 12; // ms delay per week column (left-to-right wave)
const DAY_DELAY = 3; // ms delay per day row
const ANIM_BUFFER = 100; // ms safety buffer for browser timing jitter

const DEFAULT_THRESHOLDS = [5, 10, 15, 20, 25];

const DEFAULT_LEGEND_ITEMS = [
  { label: '< 5', title: '0 - 4.99 km', colorClass: 'bg-blue-400' },
  { label: '5 ~ 10', title: '5 - 9.99 km', colorClass: 'bg-emerald-400' },
  { label: '10 ~ 15', title: '10 - 14.99 km', colorClass: 'bg-yellow-400' },
  { label: '15 ~ 20', title: '15 - 19.99 km', colorClass: 'bg-orange-400' },
  { label: '20 ~ 25', title: '20 - 24.99 km', colorClass: 'bg-accent' },
  { label: '≥ 25', title: '≥ 25 km', colorClass: 'bg-purple-500' },
];

const AnnualHeatmap: React.FC<AnnualHeatmapProps> = ({
  year,
  data,
  onDayClick,
  isDayClickable,
  isLoading,
  animationKey,
  unit = 'km',
  thresholds = DEFAULT_THRESHOLDS,
  legendItems = DEFAULT_LEGEND_ITEMS,
  formatTooltip,
  renderDayPopup,
}) => {
  const [hoveredDay, setHoveredDay] = useState<{
    date: string;
    value: number;
    x: number;
    y: number;
    cellTop: number;
    cellBottom: number;
  } | null>(null);

  const [hoveredLegendIndex, setHoveredLegendIndex] = useState<number | null>(null);
  const [hiddenLegendIndices, setHiddenLegendIndices] = useState<number[]>([]);

  // Track whether animation has played for the current animationKey
  const [playedAnimationKey, setPlayedAnimationKey] = useState<string | undefined>(undefined);

  // Determine if we should animate: only when animationKey changes to a new value with data
  const shouldAnimate = animationKey !== undefined &&
                        animationKey !== playedAnimationKey &&
                        data.length > 0 &&
                        !isLoading;

  // Group data by date string for O(1) lookup
  const dataMap = useMemo(() => {
    const map = new Map<string, number>();
    data.forEach((d) => map.set(d.date, d.value));
    return map;
  }, [data]);

  const weeks = useMemo(() => {
    const firstDayOfYear = new Date(year, 0, 1);
    const lastDayOfYear = new Date(year, 11, 31);

    // Day of week: 0 (Sun) to 6 (Sat)
    const startDayOfWeek = firstDayOfYear.getDay();

    // Start generating from the first Sunday before or on Jan 1st
    const currentDate = new Date(firstDayOfYear);
    currentDate.setDate(currentDate.getDate() - startDayOfWeek);

    const weeksArray: {
      date: string | null;
      value: number;
      isCurrentYear: boolean;
    }[][] = [];

    while (currentDate <= lastDayOfYear || currentDate.getDay() !== 0) {
      if (currentDate.getDay() === 0) {
        weeksArray.push([]);
      }

      const dateString = `${currentDate.getFullYear()}-${String(
        currentDate.getMonth() + 1
      ).padStart(2, '0')}-${String(currentDate.getDate()).padStart(2, '0')}`;
      const isCurrentYear = currentDate.getFullYear() === year;

      weeksArray[weeksArray.length - 1].push({
        date: dateString,
        value: dataMap.get(dateString) || 0,
        isCurrentYear,
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    return weeksArray;
  }, [year, dataMap]);

  // Mark animation as played after it starts
  useEffect(() => {
    if (shouldAnimate && animationKey !== undefined) {
      // Dynamically compute the full animation span so that no cell is cut off.
      // The rightmost cell has the largest stagger delay; we must wait for its
      // animation to fully complete before removing the `.heatmap-cell-anim` class,
      // otherwise late cells snap to their final state (the "stiff ending" bug).
      const maxDelay = (weeks.length - 1) * WEEK_DELAY + 6 * DAY_DELAY;
      const totalDuration = maxDelay + ANIM_DURATION + ANIM_BUFFER;
      const timer = setTimeout(() => {
        setPlayedAnimationKey(animationKey);
      }, totalDuration);
      return () => clearTimeout(timer);
    }
  }, [shouldAnimate, animationKey, weeks.length]);

  const getLegendIndex = (value: number) => {
    if (value === 0) return -1;
    let idx = 0;
    for (let i = 0; i < thresholds.length; i++) {
      if (value >= thresholds[i]) idx = i + 1;
    }
    return idx;
  };

  const handleMouseEnter = (
    e: React.MouseEvent,
    date: string,
    value: number,
    isCurrentYear: boolean,
    isHidden: boolean
  ) => {
    if (!isCurrentYear || isLoading || value === 0 || isHidden) return;
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setHoveredDay({
      date,
      value,
      x: rect.left + rect.width / 2,
      y: rect.top - 8, // slightly above the cell
      cellTop: rect.top,
      cellBottom: rect.bottom,
    });
  };

  const handleMouseLeave = () => {
    setHoveredDay(null);
  };

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  // Calculate month labels positions based on the first occurrence of a month in the first day of the week
  const monthLabels = useMemo(() => {
    const labels: { month: string; colIndex: number }[] = [];
    let currentMonth = -1;

    weeks.forEach((week, index) => {
      const firstDayOfWeek = week.find((d) => d.isCurrentYear);
      if (firstDayOfWeek && firstDayOfWeek.date) {
        const month = parseInt(firstDayOfWeek.date.split('-')[1], 10) - 1;
        if (month !== currentMonth) {
          labels.push({ month: months[month], colIndex: index });
          currentMonth = month;
        }
      }
    });

    return labels;
  }, [weeks]);

  return (
    <div className="relative w-full overflow-x-auto overflow-y-hidden custom-scrollbar">
      <style>{`
        @keyframes heatmapFadeIn {
          from {
            opacity: 0;
            transform: scale(0.6);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        .heatmap-cell-anim {
          /* animation-fill-mode: backwards ensures the 'from' state is applied before animation starts */
          animation: heatmapFadeIn 0.4s cubic-bezier(0.22, 0.61, 0.36, 1) backwards;
        }
      `}</style>
      <div className="min-w-max inline-block">
        <div className="flex mb-2 h-6 relative">
          <div className="w-8"></div> {/* Spacer for day labels */}
          <div className="flex-1 relative">
            {monthLabels.map((label, i) => (
              <span
                key={i}
                className="absolute text-xs text-secondary font-medium"
                style={{ left: `${label.colIndex * 14}px` }}
              >
                {label.month}
              </span>
            ))}
          </div>
        </div>

        <div className="flex gap-1">
          {/* Day of week labels */}
          <div className="flex flex-col gap-1 text-[10px] font-medium text-right mr-1">
            {[
              { day: 'Sun', color: 'text-accent' },
              { day: 'Mon', color: 'text-orange-400' },
              { day: 'Tue', color: 'text-yellow-400' },
              { day: 'Wed', color: 'text-emerald-400' },
              { day: 'Thu', color: 'text-blue-400' },
              { day: 'Fri', color: 'text-indigo-400' },
              { day: 'Sat', color: 'text-purple-400' },
            ].map(({ day, color }) => (
              <span key={day} className={`h-2.5 flex items-center justify-end ${color}`}>
                {day}
              </span>
            ))}
          </div>

          {/* Grid */}
        <div className="flex gap-1">
          {weeks.map((week, weekIdx) => (
            <div key={`${year}-${weekIdx}`} className="flex flex-col gap-1">
              {week.map((day, dayIdx) => {
                const cellLegendIdx = getLegendIndex(day.value);
                const isHidden = hiddenLegendIndices.includes(cellLegendIdx);
                const isLegendHovered = hoveredLegendIndex !== null;
                const isCurrentLegendHovered = hoveredLegendIndex === cellLegendIdx;

                let cellClass = '';
                if (!day.isCurrentYear) {
                  cellClass = 'bg-transparent';
                } else if (isLoading) {
                  cellClass = 'bg-gray-800/70 animate-pulse';
                } else if (day.value === 0) {
                  cellClass = 'bg-card border border-gray-800';
                } else {
                  const baseColor =
                    legendItems[cellLegendIdx]?.colorClass ??
                    'bg-card border border-gray-800';
                  if (isCurrentLegendHovered) {
                    cellClass = `${baseColor} opacity-100 ring-1 ring-primary z-10`;
                  } else if (isHidden) {
                    cellClass = 'bg-card border border-gray-800';
                  } else if (isLegendHovered) {
                    cellClass = `${baseColor} opacity-20`;
                  } else if (shouldAnimate) {
                    // Only apply animation class when we want to animate (year change)
                    cellClass = `${baseColor} heatmap-cell-anim`;
                  } else {
                    // Static display for hover interactions
                    cellClass = baseColor;
                  }
                }

                const canClick =
                  day.isCurrentYear &&
                  !isLoading &&
                  day.value > 0 &&
                  (!isHidden || isCurrentLegendHovered) &&
                  (!isDayClickable || isDayClickable(day.date || '', day.value));

                const interactionClass = day.isCurrentYear && !isLoading && day.value > 0 && !isHidden
                  ? `${canClick ? 'cursor-pointer' : 'cursor-default'} hover:ring-1 hover:ring-primary hover:z-10`
                  : '';

                return (
                  <div
                    key={`${year}-${weekIdx}-${dayIdx}`}
                    className={`w-2.5 h-2.5 rounded-sm transition-all duration-200 relative ${cellClass} ${interactionClass}`}
                    style={
                      day.isCurrentYear && !isLoading && shouldAnimate
                        ? { animationDelay: `${weekIdx * WEEK_DELAY + dayIdx * DAY_DELAY}ms` }
                        : {}
                    }
                    onMouseEnter={(e) => {
                      if (isHidden && !isCurrentLegendHovered) return;
                      handleMouseEnter(
                        e,
                        day.date || '',
                        day.value,
                        day.isCurrentYear,
                        isHidden && !isCurrentLegendHovered
                      );
                    }}
                    onMouseLeave={handleMouseLeave}
                    onClick={() => {
                      if (canClick && day.date && onDayClick) {
                        onDayClick(day.date, day.value);
                      }
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
        </div>

        {/* Legend - swatches only; name floats in on hover to keep spacing uniform */}
        <div className="flex justify-end mt-6">
          <div className="flex items-center gap-1">
            {isLoading ? (
              [...Array(6)].map((_, i) => (
                <div key={i} className="w-8 h-2 rounded-sm bg-gray-800/70 animate-pulse"></div>
              ))
            ) : (
              <>
                {legendItems.map((item, i) => {
                  const isHidden = hiddenLegendIndices.includes(i);
                  const isHovered = hoveredLegendIndex === i;
                  const isOtherHovered = hoveredLegendIndex !== null && hoveredLegendIndex !== i;

                  return (
                    <div
                      key={i}
                      className={`relative cursor-pointer transition-opacity duration-200 ${isOtherHovered ? 'opacity-40' : 'opacity-100'}`}
                      onMouseEnter={() => setHoveredLegendIndex(i)}
                      onMouseLeave={() => setHoveredLegendIndex(null)}
                      onClick={() => {
                        setHiddenLegendIndices(prev =>
                          prev.includes(i) ? prev.filter(idx => idx !== i) : [...prev, i]
                        );
                      }}
                    >
                      {/* Floating name shown on hover only (absolute, no layout impact) */}
                      <span
                        className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-1.5 py-0.5 rounded-md bg-gray-900/95 border border-gray-800 text-[10px] font-medium text-primary whitespace-nowrap shadow-lg transition-opacity duration-200 pointer-events-none ${
                          isHovered ? 'opacity-100' : 'opacity-0'
                        }`}
                      >
                        {item.label}
                      </span>
                      <div
                        className={`w-8 h-2 rounded-sm transition-all duration-200 ${isHidden && !isHovered ? 'bg-card border border-gray-800' : item.colorClass} ${isHovered ? 'ring-1 ring-primary' : ''}`}
                        title={item.title}
                      ></div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Tooltip / rich popup */}
      {hoveredDay && !isLoading && (() => {
        const richNode =
          renderDayPopup && hoveredDay.value > 0
            ? renderDayPopup(hoveredDay.date, hoveredDay.value)
            : null;

        if (richNode) {
          // Clamp horizontally; flip below the cell when there isn't room above.
          const halfW = 170;
          const clampedX = Math.min(
            Math.max(hoveredDay.x, halfW + 8),
            (typeof window !== 'undefined' ? window.innerWidth : 1200) - halfW - 8
          );
          const placeBelow = hoveredDay.cellTop < 340;
          return (
            <div
              className="fixed z-[70] pointer-events-none transform -translate-x-1/2"
              style={{
                left: clampedX,
                ...(placeBelow
                  ? { top: hoveredDay.cellBottom + 10 }
                  : { top: hoveredDay.cellTop - 10, transform: 'translate(-50%, -100%)' }),
              }}
            >
              {richNode}
            </div>
          );
        }

        return (
          <div
            className="fixed z-50 px-3 py-2 text-xs text-primary bg-card border border-gray-800 rounded-md shadow-lg pointer-events-none transform -translate-x-1/2 -translate-y-full whitespace-nowrap"
            style={{
              left: hoveredDay.x,
              top: hoveredDay.y,
            }}
          >
            <div className="font-bold mb-1">{hoveredDay.date}</div>
            {hoveredDay.value > 0 ? (
              (formatTooltip
                ? formatTooltip(hoveredDay.value, hoveredDay.date)
                : [`${hoveredDay.value.toFixed(1)} ${unit}`]
              ).map((line, i) => (
                <div key={i} className={i > 0 ? 'mt-0.5 text-secondary' : ''}>
                  {line}
                </div>
              ))
            ) : (
              <div>No activity</div>
            )}
          </div>
        );
      })()}
    </div>
  );
};

export default AnnualHeatmap;
