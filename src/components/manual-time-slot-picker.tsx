'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { ComponentProps } from 'react';
import { format, startOfWeek, endOfWeek, addDays } from 'date-fns';
import DateRangePicker, { DateRangeSettings } from './date-range-picker';
import { TimeSlot } from '@/lib/utils';
import { useDeviceDetect } from '@/hooks/useDeviceDetect';
import useSelectionDragController from '@/hooks/useSelectionDragController';
import useHapticsFeedback from '@/hooks/useHapticsFeedback';
import WeekNavigationBar from './week-navigation-bar';

/**
 * カレンダーで手動選択するコンポーネントのプロパティ
 */
interface ManualTimeSlotPickerProps {
  /** 選択中のマス一覧を親コンポーネントへ通知する */
  onTimeSlotsChange: (slots: TimeSlot[]) => void;
  /** 期間や時間帯の設定変更を親へ通知する */
  onSettingsChange?: (settings: DateRangeSettings) => void;
  /** 期間・時間帯の設定UIを表示するか */
  showDateRangePicker?: boolean;
  /** 初期選択済みマス */
  initialSlots?: TimeSlot[];
  /** 選択不可セルのキー（YYYY-MM-DD_HH:mm-HH:mm形式） */
  disabledSlotKeys?: string[];
  /** 時間間隔を固定したい場合の分指定 */
  forcedIntervalMinutes?: number | null;
  /** DateRangePicker の初期開始日 */
  initialStartDate?: Date | null;
  /** DateRangePicker の初期終了日 */
  initialEndDate?: Date | null;
  /** 初期の基本開始時刻 */
  initialDefaultStartTime?: string;
  /** 初期の基本終了時刻 */
  initialDefaultEndTime?: string;
  /** 初期の時間間隔（分） */
  initialIntervalUnit?: string;
}

/**
 * 期間を設定後、表形式（ヒートマップ風）で候補日時を手動選択できるコンポーネント
 */
export default function ManualTimeSlotPicker({
  onTimeSlotsChange,
  onSettingsChange,
  showDateRangePicker = true,
  initialSlots = [],
  disabledSlotKeys = [],
  forcedIntervalMinutes = null,
  initialStartDate,
  initialEndDate,
  initialDefaultStartTime,
  initialDefaultEndTime,
  initialIntervalUnit,
}: ManualTimeSlotPickerProps) {
  const [allSlots, setAllSlots] = useState<TimeSlot[]>([]);
  // ★ ソースオブトゥルースは「選択されたキー集合」
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => new Set(initialSlots.map(slotKey)),
  );
  const { isMobile } = useDeviceDetect();
  const { notifyDragStart, notifyDragEnd, notifySelectionChange } = useHapticsFeedback();

  /**
   * TimeSlot から一意なキー文字列を生成する
   */
  function slotKey(slot: TimeSlot) {
    const dateKey = format(slot.date, 'yyyy-MM-dd');
    return `${dateKey}_${slot.startTime}-${slot.endTime}`;
  }

  /**
   * DateRangePicker から生成された全マスを保持
   * ※ 参照が安定するように useCallback
   */
  const handleSlotsGenerate = useCallback((slots: TimeSlot[]) => {
    setAllSlots(slots);
  }, []);

  /**
   * initialSlots の変更を selectedKeys に一度だけ（内容が変わったときだけ）反映
   * JSON でハッシュ化して依存を安定化
   */
  const syncFromPropRef = useRef(false);
  const lastInitialHashRef = useRef<string | null>(null);
  useEffect(() => {
    const incomingSet = new Set(initialSlots.map(slotKey));
    const incomingHash = JSON.stringify(Array.from(incomingSet).sort());
    if (lastInitialHashRef.current === incomingHash) {
      return;
    }
    lastInitialHashRef.current = incomingHash;

    setSelectedKeys((prev) => {
      const prevHash = JSON.stringify(Array.from(prev).sort());
      if (prevHash === incomingHash) {
        return prev;
      }
      syncFromPropRef.current = true;
      return incomingSet;
    });
  }, [initialSlots]);

  /**
   * ★ 派生状態：selectedMap は state にせず useMemo で導出
   */
  const selectedMap = useMemo<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const s of allSlots) {
      map[slotKey(s)] = selectedKeys.has(slotKey(s));
    }
    return map;
  }, [allSlots, selectedKeys]);

  const disabledKeySet = useMemo(() => new Set(disabledSlotKeys), [disabledSlotKeys]);

  const applySelection = useCallback(
    (keys: string[], value: boolean) => {
      const changedKeys: string[] = [];
      setSelectedKeys((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const key of keys) {
          if (disabledKeySet.has(key)) {
            continue;
          }
          if (value) {
            if (!next.has(key)) {
              next.add(key);
              changed = true;
              changedKeys.push(key);
            }
          } else if (next.has(key)) {
            next.delete(key);
            changed = true;
            changedKeys.push(key);
          }
        }
        return changed ? next : prev;
      });
      if (changedKeys.length > 0) {
        notifySelectionChange();
      }
    },
    [disabledKeySet, notifySelectionChange],
  );

  /**
   * 親への通知は派生配列をメモ化してから effect で一回通知
   */
  const selectedSlots = useMemo<TimeSlot[]>(
    () => allSlots.filter((slot) => selectedKeys.has(slotKey(slot))),
    [allSlots, selectedKeys],
  );

  useEffect(() => {
    if (allSlots.length === 0) {
      return;
    }
    if (syncFromPropRef.current) {
      syncFromPropRef.current = false;
      return;
    }
    onTimeSlotsChange(selectedSlots);
  }, [allSlots.length, onTimeSlotsChange, selectedSlots]);

  const dateKeys = useMemo(
    () => Array.from(new Set(allSlots.map((s) => format(s.date, 'yyyy-MM-dd')))).sort(),
    [allSlots],
  );
  // 週（Mon-Sun）ごとの起点（月曜日）配列を作成（PC/モバイル共通）
  const weekAnchors = useMemo(() => {
    const anchors: string[] = [];
    if (dateKeys.length === 0) return anchors;
    const first = startOfWeek(new Date(dateKeys[0] + 'T00:00:00'), {
      weekStartsOn: 1,
    });
    const last = endOfWeek(new Date(dateKeys[dateKeys.length - 1] + 'T00:00:00'), {
      weekStartsOn: 1,
    });
    let cur = new Date(first);
    while (cur <= last) {
      anchors.push(format(cur, 'yyyy-MM-dd'));
      cur = addDays(cur, 7);
    }
    return anchors;
  }, [dateKeys]);
  const [weekIndex, setWeekIndex] = useState(0);

  const timeKeys = useMemo(
    () => Array.from(new Set(allSlots.map((s) => `${s.startTime}-${s.endTime}`))).sort(),
    [allSlots],
  );

  const visibleDates = useMemo(() => {
    if (weekAnchors.length === 0) return [] as string[];
    const mondayStr = weekAnchors[Math.min(weekIndex, weekAnchors.length - 1)];
    const monday = new Date(mondayStr + 'T00:00:00');
    return Array.from({ length: 7 }, (_, i) => format(addDays(monday, i), 'yyyy-MM-dd'));
  }, [weekAnchors, weekIndex]);

  const weekLabel = useMemo(() => {
    if (visibleDates.length === 0) return '';
    const first = new Date(`${visibleDates[0]}T00:00:00`).toLocaleDateString('ja-JP', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const last = new Date(`${visibleDates[visibleDates.length - 1]}T00:00:00`).toLocaleDateString(
      'ja-JP',
      {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      },
    );
    return `${first} 〜 ${last}`;
  }, [visibleDates]);

  const isTest = typeof process !== 'undefined' && process.env.NODE_ENV === 'test';

  const dateRangeProps = useMemo(() => {
    const props: Partial<ComponentProps<typeof DateRangePicker>> = {
      allowPastDates: true,
      forcedIntervalMinutes,
      onSettingsChange,
    };

    if (initialStartDate !== undefined) {
      props.initialStartDate = initialStartDate;
    } else if (!isTest) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      props.initialStartDate = d;
    }

    if (initialEndDate !== undefined) {
      props.initialEndDate = initialEndDate;
    } else if (!isTest) {
      const d = new Date();
      d.setDate(d.getDate() + 6);
      d.setHours(0, 0, 0, 0);
      props.initialEndDate = d;
    }

    if (initialDefaultStartTime !== undefined) {
      props.initialDefaultStartTime = initialDefaultStartTime;
    } else if (!isTest) {
      // ユーザーが候補枠を作成しやすい 8:00 を初期値とする
      props.initialDefaultStartTime = '08:00';
    }

    if (initialDefaultEndTime !== undefined) {
      props.initialDefaultEndTime = initialDefaultEndTime;
    } else if (!isTest) {
      props.initialDefaultEndTime = '18:00';
    }

    if (initialIntervalUnit !== undefined) {
      props.initialIntervalUnit = initialIntervalUnit;
    } else if (!isTest) {
      props.initialIntervalUnit = '60';
    }

    return props;
  }, [
    forcedIntervalMinutes,
    initialStartDate,
    initialEndDate,
    initialDefaultStartTime,
    initialDefaultEndTime,
    initialIntervalUnit,
    isTest,
    onSettingsChange,
  ]);

  const selectionController = useSelectionDragController({
    isSelected: (key) => selectedKeys.has(key),
    applySelection,
    rangeResolver: ({ targetKey }) => (targetKey ? [targetKey] : []),
    disableBodyScroll: true,
    enableKeyboard: false,
    shouldIgnorePointerDown: (_, key) => disabledKeySet.has(key),
    shouldIgnorePointerEnter: (_, key) => disabledKeySet.has(key),
    onDragStart: notifyDragStart,
    onDragEnd: notifyDragEnd,
  });

  // カレンダーヘッダーで月・年の表示を抑制しつつ境界では明示する
  const getHeaderDisplayParts = useCallback((dateStr: string, prevDateStr: string | null) => {
    const current = new Date(`${dateStr}T00:00:00`);
    const prev = prevDateStr ? new Date(`${prevDateStr}T00:00:00`) : null;

    const year = current.getFullYear();
    const month = current.getMonth() + 1;
    const day = current.getDate();

    const weekday = current.toLocaleDateString('ja-JP', { weekday: 'short' });

    const label = (() => {
      if (!prev) {
        return `${month}/${day}`;
      }
      const prevYear = prev.getFullYear();
      const prevMonth = prev.getMonth() + 1;
      if (year !== prevYear) {
        return `${year}/${month}/${day}`;
      }
      if (month !== prevMonth) {
        return `${month}/${day}`;
      }
      return String(day);
    })();

    return { label, weekday };
  }, []);

  return (
    <div className="space-y-4">
      <DateRangePicker
        onTimeSlotsChange={handleSlotsGenerate}
        hideUi={!showDateRangePicker}
        {...dateRangeProps}
      />

      {allSlots.length > 0 && (
        <div className={`-mx-2 sm:-mx-4 md:-mx-6 ${isMobile ? 'touch-none' : ''}`}>
          {/* 週送り */}
          {weekAnchors.length > 0 && (
            <div className="mb-2 px-4" aria-live="polite">
              <WeekNavigationBar
                periodLabel={weekLabel}
                periodPrefix="表示:"
                trailingNote="月曜はじまり"
                currentPage={weekIndex}
                totalPages={weekAnchors.length}
                onPageChange={setWeekIndex}
              />
            </div>
          )}
          <table className="table-xs border-base-300 table w-full min-w-0 table-fixed border-collapse border text-center">
            <thead>
              <tr>
                <th
                  className={`bg-base-200 sticky left-0 top-0 z-20 text-left ${
                    isMobile ? 'w-12 p-1 text-[10px]' : 'w-12 p-1 text-[11px]'
                  }`}
                >
                  時間
                </th>
                {visibleDates.map((d, index) => {
                  const prevDate = index > 0 ? visibleDates[index - 1] : null;
                  const parts = getHeaderDisplayParts(d, prevDate);
                  return (
                    <th
                      key={d}
                      className={`bg-base-200 sticky top-0 z-10 whitespace-nowrap text-center align-middle ${
                        isMobile
                          ? 'p-0.5 text-[10px] leading-tight'
                          : 'p-0.5 text-[11px] leading-tight'
                      }`}
                    >
                      <div className="flex flex-col items-center justify-center gap-[2px]">
                        <span className="whitespace-nowrap leading-none">{parts.label}</span>
                        <span className="text-base-content/70 whitespace-nowrap text-[10px] leading-none">
                          ({parts.weekday})
                        </span>
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th
                  className={`bg-base-100 sticky left-0 z-10 h-3 ${isMobile ? 'p-0' : 'p-0'}`}
                ></th>
                {visibleDates.map((date) => (
                  <td key={`${date}-spacer`} className="h-3"></td>
                ))}
              </tr>
              {timeKeys.map((time) => (
                <tr key={time}>
                  <th
                    className={`bg-base-100 sticky left-0 z-10 whitespace-nowrap pr-2 text-right ${
                      isMobile ? 'px-2 py-0 text-[10px]' : 'px-2 py-0 text-[11px]'
                    }`}
                  >
                    <span
                      className="text-base-content/80 absolute left-2 text-xs font-medium leading-none"
                      style={{ top: 0 }}
                    >
                      {time.split('-')[0].replace(/^0/, '')}
                    </span>
                  </th>
                  {visibleDates.map((date) => {
                    const key = `${date}_${time}`;
                    const exists = key in selectedMap;
                    const active = exists ? selectedMap[key] : false;
                    const disabled = disabledKeySet.has(key);
                    return (
                      <td
                        key={key}
                        className={`border-base-300 w-16 border text-center sm:w-auto ${
                          isMobile ? 'p-0' : 'p-0.5'
                        }`}
                      >
                        {exists ? (
                          <div
                            data-testid="slot-cell"
                            data-key={key}
                            data-selection-key={key}
                            className={`w-full ${
                              isMobile ? 'h-8' : 'h-9'
                            } flex select-none items-center justify-center rounded-none transition-colors sm:rounded-sm ${
                              disabled
                                ? 'bg-base-300 text-base-content/40 cursor-not-allowed'
                                : active
                                  ? 'bg-success text-success-content cursor-pointer font-semibold'
                                  : 'bg-base-200/70 text-base-content/70 cursor-pointer'
                            }`}
                            {...selectionController.getCellProps(key, {
                              disabled,
                              role: 'switch',
                            })}
                            aria-label={
                              disabled ? '既存の日程のため選択不可' : active ? '選択済み' : '未選択'
                            }
                            title={disabled ? '既存の日程のため選択できません' : undefined}
                          >
                            {disabled ? '済' : active ? '○' : '×'}
                          </div>
                        ) : (
                          <div
                            className={`w-full ${
                              isMobile ? 'h-8' : 'h-9'
                            } bg-base-200/30 text-base-content/30 flex select-none items-center justify-center rounded-none sm:rounded-sm`}
                          >
                            -
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {timeKeys.length > 0 &&
                visibleDates.length > 0 &&
                (() => {
                  const lastTime = timeKeys[timeKeys.length - 1].split('-')[1];
                  const formatted = lastTime === '24:00' ? '24:00' : lastTime.replace(/^0/, '');
                  return (
                    <tr>
                      <th
                        className={`bg-base-100 sticky left-0 z-10 whitespace-nowrap pr-2 text-right ${
                          isMobile ? 'px-2 py-0 text-[10px]' : 'px-2 py-0 text-[11px]'
                        }`}
                      >
                        <span
                          className="text-base-content/80 absolute left-2 text-xs font-medium leading-none"
                          style={{ top: 0 }}
                        >
                          {formatted}
                        </span>
                      </th>
                      {visibleDates.map((date) => (
                        <td
                          key={`${date}-endtime`}
                          className="border-base-300 border p-0 text-center"
                        />
                      ))}
                    </tr>
                  );
                })()}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
