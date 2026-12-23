'use client';
import { markHistoryAnswered } from '@/lib/utils';

import SelectedSlots from './common/selected-slots';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { submitAvailability, checkParticipantExists } from '@/lib/actions';
import TermsCheckbox from './terms/terms-checkbox';
import useScrollToError from '@/hooks/useScrollToError';
import WizardProgress from '@/components/common/wizard-progress';
import useSelectionDragController from '@/hooks/useSelectionDragController';
import useHapticsFeedback from '@/hooks/useHapticsFeedback';
import { addDays, format, isSameDay, startOfWeek } from 'date-fns';
import WeekNavigationBar from './week-navigation-bar';
import { useRouter } from 'next/navigation';
import ConfirmationModal from './common/confirmation-modal';
import { toAnalyticsBoolean, trackEvent } from '@/components/analytics/google-analytics';

interface AvailabilityFormProps {
  eventId: string;
  publicToken: string;
  eventDates: {
    id: string;
    start_time: string;
    end_time: string;
    label?: string;
  }[];
  // 既存の回答データがある場合はそれを受け取る
  initialParticipant?: {
    id: string;
    name: string;
    comment?: string | null;
  } | null;
  initialAvailabilities?: Record<string, boolean>;
  mode?: 'new' | 'edit';
  isAuthenticated?: boolean;
  userId?: string | null;
  hasSyncTargetEvents?: boolean;
  lockedDateIds?: string[];
  autoFillAvailabilities?: Record<string, boolean>;
  dailyAutoFillDateIds?: string[];
  overrideDateIds?: string[];
  coveredDateIds?: string[];
  uncoveredDateKeys?: string[];
  uncoveredDayCount?: number;
  requireWeeklyStep?: boolean;
  hasAccountSeedData?: boolean;
}

type WeekDay = '月' | '火' | '水' | '木' | '金' | '土' | '日';
type WeekDaySchedule = {
  selected: boolean;
  timeSlots: Record<string, boolean>;
};
type CellStatus = 'available' | 'unavailable' | 'empty';
type WizardStep = 1 | 2 | 3 | 4;
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export default function AvailabilityForm({
  eventId,
  publicToken,
  eventDates,
  initialParticipant,
  initialAvailabilities = {},
  mode = 'new',
  isAuthenticated = false,
  userId = null,
  hasSyncTargetEvents: _hasSyncTargetEvents = false,
  lockedDateIds = [],
  autoFillAvailabilities = {},
  dailyAutoFillDateIds = [],
  overrideDateIds: initialOverrideDateIds = [],
  coveredDateIds: _coveredDateIds = [],
  uncoveredDateKeys: _uncoveredDateKeys = [],
  uncoveredDayCount: _uncoveredDayCount = 0,
  requireWeeklyStep = false,
  hasAccountSeedData: _hasAccountSeedData = false,
}: AvailabilityFormProps) {
  const router = useRouter();
  const isNewMode = mode === 'new';
  const showWeeklyStep = isNewMode && (!isAuthenticated || requireWeeklyStep);
  const weeklyStep = showWeeklyStep ? ((isNewMode ? 2 : 1) as WizardStep) : null;
  const heatmapStep: WizardStep = isNewMode
    ? ((showWeeklyStep ? 3 : 2) as WizardStep)
    : ((showWeeklyStep ? 2 : 1) as WizardStep);
  const confirmStep: WizardStep = isNewMode
    ? ((showWeeklyStep ? 4 : 3) as WizardStep)
    : ((showWeeklyStep ? 3 : 2) as WizardStep);

  const [name, setName] = useState(initialParticipant?.name || '');
  const [comment, setComment] = useState(initialParticipant?.comment || '');
  const [termsAccepted, setTermsAccepted] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<WizardStep>(1);
  const [weekdayInitialized, setWeekdayInitialized] = useState(false);
  const [showNameInputOnDuplicate, setShowNameInputOnDuplicate] = useState(false);
  const [isCheckingName, setIsCheckingName] = useState(false);
  // すべての日程に対して初期状態を設定
  const [selectedDates, setSelectedDates] = useState<Record<string, boolean>>(() => {
    const initialState: Record<string, boolean> = {};
    // 初期値がある場合はそれを使用
    if (Object.keys(initialAvailabilities).length > 0) {
      return { ...initialState, ...initialAvailabilities };
    }
    // すべての日程に対してfalse（不可）を初期値として設定
    eventDates.forEach((date) => {
      initialState[date.id] = false;
    });
    return initialState;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const [showEmptyAvailabilityGuidance, setShowEmptyAvailabilityGuidance] = useState(false);
  const [overrideConfirmDateId, setOverrideConfirmDateId] = useState<string | null>(null);
  const [overrideDateIds, setOverrideDateIds] = useState<string[]>(initialOverrideDateIds);
  const [manuallyEditedDateIds, setManuallyEditedDateIds] = useState<Record<string, true>>({});
  const hasAutoFillAppliedRef = useRef(false);
  const wizardProgressRef = useRef<HTMLDivElement | null>(null);
  const previousStepRef = useRef<WizardStep | null>(null);
  const entryAuthStateRef = useRef<'authenticated' | 'guest'>(
    isAuthenticated ? 'authenticated' : 'guest',
  );
  const answerStartedKeyRef = useRef<string | null>(null);
  const completedAnswerStepsRef = useRef(new Set<string>());
  const weeklyUsedRef = useRef(false);
  const answerSuccessTrackedRef = useRef(false);
  const draftKey = `availability-draft:${eventId}:${isAuthenticated ? `account:${userId ?? 'unknown'}` : 'guest'}:${initialParticipant?.id ?? 'new'}`;
  // 元データが変わった下書きは復元せず、最新の候補・回答・アカウント予定を優先する。
  const draftSource = JSON.stringify({
    eventDates: eventDates.map(({ id, start_time, end_time }) => ({ id, start_time, end_time })),
    initialParticipant,
    initialAvailabilities,
    autoFillAvailabilities,
    lockedDateIds,
    dailyAutoFillDateIds,
    overrideDateIds: initialOverrideDateIds,
    showWeeklyStep,
  });
  const draftLoadKey = draftKey + draftSource;
  const [loadedDraftKey, setLoadedDraftKey] = useState<string | null>(null);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!isNewMode) return;
    const funnelKey = `${eventId}:new`;
    if (answerStartedKeyRef.current === funnelKey) return;
    if (
      trackEvent('answer_started', {
        auth_state: entryAuthStateRef.current,
      })
    ) {
      answerStartedKeyRef.current = funnelKey;
    }
  }, [eventId, isNewMode]);

  const trackAnswerStepCompleted = useCallback(
    (step: 'name' | 'weekly' | 'availability', weeklyUsed?: boolean) => {
      if (!isNewMode || completedAnswerStepsRef.current.has(step)) return;
      const params: {
        step: 'name' | 'weekly' | 'availability';
        auth_state: 'authenticated' | 'guest';
        weekly_used?: 'yes' | 'no';
      } = {
        step,
        auth_state: entryAuthStateRef.current,
      };
      if (weeklyUsed !== undefined) {
        params.weekly_used = toAnalyticsBoolean(weeklyUsed);
      }
      if (trackEvent('answer_step_completed', params)) {
        completedAnswerStepsRef.current.add(step);
      }
    },
    [isNewMode],
  );

  // エラー発生時に自動スクロール
  useScrollToError(error, errorRef);
  const isWeekdayModeActive = weeklyStep !== null && currentStep === weeklyStep;
  const { notifyDragStart, notifyDragEnd, notifySelectionChange } = useHapticsFeedback();
  // 曜日ごとの選択状態と時間帯設定
  const [weekdaySelections, setWeekdaySelections] = useState<Record<WeekDay, WeekDaySchedule>>({
    月: { selected: false, timeSlots: {} },
    火: { selected: false, timeSlots: {} },
    水: { selected: false, timeSlots: {} },
    木: { selected: false, timeSlots: {} },
    金: { selected: false, timeSlots: {} },
    土: { selected: false, timeSlots: {} },
    日: { selected: false, timeSlots: {} },
  });

  // ページネーション用の状態
  const [currentPage, setCurrentPage] = useState(0);
  const lockedDateIdSet = useMemo(() => new Set(lockedDateIds), [lockedDateIds]);
  const overrideDateIdSet = useMemo(() => new Set(overrideDateIds), [overrideDateIds]);
  const dailyAutoFillDateIdSet = useMemo(
    () => new Set(dailyAutoFillDateIds),
    [dailyAutoFillDateIds],
  );

  // セルのスタイルと状態を返す関数
  const getCellStyle = useCallback(
    (dateId: string | undefined) => {
      if (!dateId) {
        return {
          className: 'bg-base-200/40 text-base-content/40',
          status: 'empty' as CellStatus,
        };
      }

      const isSelected = selectedDates[dateId];
      const isLocked = lockedDateIdSet.has(dateId) && !overrideDateIdSet.has(dateId);
      if (isSelected) {
        return {
          className: `bg-success/90 text-success-content font-semibold shadow-inner ${
            isLocked ? 'opacity-60 ring-1 ring-base-300/50' : ''
          }`,
          status: 'available' as CellStatus,
        };
      } else {
        return {
          className: `bg-base-200/70 text-base-content/70 ${
            isLocked ? 'opacity-60 ring-1 ring-base-300/50' : 'hover:bg-base-200'
          }`,
          status: 'unavailable' as CellStatus,
        };
      }
    },
    [selectedDates, lockedDateIdSet, overrideDateIdSet],
  );

  const applyDateSelection = useCallback(
    (keys: string[], value: boolean) => {
      const changedKeys = keys.filter((key) => key && selectedDates[key] !== value);
      setSelectedDates((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const key of keys) {
          if (!key) {
            continue;
          }
          if (next[key] === value) {
            continue;
          }
          next[key] = value;
          changed = true;
        }
        return changed ? next : prev;
      });
      if (changedKeys.length > 0) {
        setShowEmptyAvailabilityGuidance(false);
        notifySelectionChange();
        setManuallyEditedDateIds((prev) => {
          const next = { ...prev };
          changedKeys.forEach((key) => {
            next[key] = true;
          });
          return next;
        });
      }
    },
    [notifySelectionChange, selectedDates],
  );

  const dateSelectionController = useSelectionDragController({
    isSelected: (key) => Boolean(selectedDates[key]),
    applySelection: applyDateSelection,
    rangeResolver: ({ targetKey }) => (targetKey ? [targetKey] : []),
    shouldIgnorePointerDown: (_event, key) =>
      isWeekdayModeActive || (lockedDateIdSet.has(key) && !overrideDateIdSet.has(key)),
    shouldIgnorePointerEnter: (_event, key) =>
      isWeekdayModeActive || (lockedDateIdSet.has(key) && !overrideDateIdSet.has(key)),
    // 縦スクロールはブラウザ標準に委ね、回答ページ全体をロックしない。
    disableBodyScroll: false,
    preventDefaultEvents: false,
    onDragStart: notifyDragStart,
    onDragEnd: notifyDragEnd,
  });

  const getMatrixKey = useCallback((weekday: WeekDay, slot: string) => `${weekday}__${slot}`, []);

  const parseMatrixKey = useCallback((key: string) => {
    const [weekday, slot] = key.split('__');
    return { weekday: weekday as WeekDay, slot };
  }, []);

  const applyMatrixSelection = useCallback(
    (keys: string[], value: boolean) => {
      const changedKeys: string[] = [];
      setWeekdaySelections((prev) => {
        let changed = false;
        const next: Record<WeekDay, WeekDaySchedule> = { ...prev };
        keys.forEach((rawKey) => {
          const { weekday, slot } = parseMatrixKey(rawKey);
          if (!weekday || !slot) return;
          const schedule = next[weekday];
          if (!schedule) return;
          if ((schedule.timeSlots[slot] ?? false) === value) {
            return;
          }
          changed = true;
          changedKeys.push(rawKey);
          const nextTimeSlots = {
            ...schedule.timeSlots,
            [slot]: value,
          };
          next[weekday] = {
            // 全セルが false に戻った曜日は未選択として扱い、意図しない保存対象化を防ぐ。
            selected: Object.values(nextTimeSlots).some(Boolean),
            timeSlots: nextTimeSlots,
          };
        });
        return changed ? next : prev;
      });
      // 単発タップでもドラッグ連続入力でも、実際に状態が変わったときだけ触覚を返す。
      // クールダウンは useHapticsFeedback 側で吸収するため、ここでは変化有無のみ判定する。
      if (changedKeys.length > 0) {
        notifySelectionChange();
      }
    },
    [notifySelectionChange, parseMatrixKey],
  );

  const weekdaySelectionController = useSelectionDragController({
    isSelected: (key) => {
      const { weekday, slot } = parseMatrixKey(key);
      return Boolean(weekdaySelections[weekday]?.timeSlots[slot]);
    },
    applySelection: applyMatrixSelection,
    rangeResolver: ({ targetKey }) => [targetKey],
    shouldIgnorePointerDown: (_event, _key) => !isWeekdayModeActive,
    shouldIgnorePointerEnter: (_event, _key) => !isWeekdayModeActive,
    // 曜日表も縦スクロールを妨げない。
    disableBodyScroll: false,
    preventDefaultEvents: false,
    enableKeyboard: true,
    onDragStart: notifyDragStart,
    onDragEnd: notifyDragEnd,
  });

  const handleMouseLeave = useCallback(() => {
    dateSelectionController.cancelDrag();
  }, [dateSelectionController]);

  const handleLockedOverride = useCallback(
    (dateId: string) => {
      if (!lockedDateIdSet.has(dateId)) return;
      if (overrideDateIdSet.has(dateId)) return;
      setOverrideConfirmDateId(dateId);
    },
    [lockedDateIdSet, overrideDateIdSet],
  );

  const handleConfirmLockedOverride = useCallback(() => {
    if (!overrideConfirmDateId) return;
    const dateId = overrideConfirmDateId;
    setOverrideConfirmDateId(null);
    // 重複枠を明示的に選ぶ操作なので、この時点では必ず可として扱う。
    // 解除したい場合は override 状態になった後に通常操作で切り替える。
    setOverrideDateIds((prev) => (prev.includes(dateId) ? prev : [...prev, dateId]));
    setSelectedDates((prev) => ({
      ...prev,
      [dateId]: true,
    }));
    setManuallyEditedDateIds((prev) => ({
      ...prev,
      [dateId]: true,
    }));
  }, [overrideConfirmDateId]);

  const handleCloseLockedOverrideConfirm = useCallback(() => {
    setOverrideConfirmDateId(null);
  }, []);

  // LocalStorageから以前の名前を復元、または既存の回答データの名前を使用
  useEffect(() => {
    // 既存回答データの名前とコメントがあればそれを優先
    if (initialParticipant?.name) {
      setName(initialParticipant.name);
    } else {
      try {
        const savedName = localStorage.getItem('participantName');
        if (savedName) setName(savedName);
      } catch {
        // 保存が制限されたブラウザでも入力を続けられるようにする。
      }
    }
    if (initialParticipant?.comment) {
      setComment(initialParticipant.comment);
    }
  }, [initialParticipant]);

  useEffect(() => {
    setCurrentStep(1);
    setWeekdayInitialized(false);
    hasAutoFillAppliedRef.current = false;
  }, [mode, eventId]);

  useEffect(() => {
    if (!isNewMode) return;
    setCurrentStep(1);
  }, [isAuthenticated, isNewMode]);

  useEffect(() => {
    if (!isNewMode || !isAuthenticated) return;
    if (hasAutoFillAppliedRef.current) return;
    if (Object.keys(autoFillAvailabilities).length === 0) return;
    setSelectedDates((prev) => {
      const next = { ...prev };
      Object.entries(autoFillAvailabilities).forEach(([dateId, value]) => {
        next[dateId] = value;
      });
      return next;
    });
    hasAutoFillAppliedRef.current = true;
  }, [autoFillAvailabilities, isAuthenticated, isNewMode]);

  // 同じタブ内の移動・再読込では入力を復元し、規約への同意は保存しない。
  useEffect(() => {
    if (loadedDraftKey === draftLoadKey) return;
    submittedRef.current = false;
    if (loadedDraftKey !== null) {
      setName(initialParticipant?.name ?? '');
      setComment(initialParticipant?.comment ?? '');
      setSelectedDates({
        ...Object.fromEntries(eventDates.map(({ id }) => [id, false])),
        ...initialAvailabilities,
        ...(isNewMode && isAuthenticated ? autoFillAvailabilities : {}),
      });
      setManuallyEditedDateIds({});
      setOverrideDateIds(initialOverrideDateIds);
      setCurrentStep(1);
      setTermsAccepted(false);
      setWeekdayInitialized(false);
      setWeekdaySelections(
        (prev) =>
          Object.fromEntries(
            Object.keys(prev).map((day) => [day, { selected: false, timeSlots: {} }]),
          ) as Record<WeekDay, WeekDaySchedule>,
      );
      weeklyUsedRef.current = false;
    }
    try {
      const raw = sessionStorage.getItem(draftKey);
      const draft: unknown = raw ? JSON.parse(raw) : null;
      if (
        draft &&
        typeof draft === 'object' &&
        'savedAt' in draft &&
        typeof draft.savedAt === 'number' &&
        Number.isFinite(draft.savedAt) &&
        Date.now() >= draft.savedAt &&
        Date.now() - draft.savedAt < DRAFT_MAX_AGE_MS &&
        'source' in draft &&
        draft.source === draftSource &&
        'name' in draft &&
        typeof draft.name === 'string' &&
        'comment' in draft &&
        typeof draft.comment === 'string' &&
        'selectedDates' in draft &&
        draft.selectedDates &&
        typeof draft.selectedDates === 'object'
      ) {
        const savedSelections = draft.selectedDates;
        const restored: Record<string, boolean> = {};
        for (const date of eventDates) {
          if (date.id in savedSelections) {
            const value: unknown = Reflect.get(savedSelections, date.id);
            if (typeof value === 'boolean') restored[date.id] = value;
          }
        }
        setName(draft.name);
        setComment(draft.comment);
        if ('weeklyUsed' in draft && typeof draft.weeklyUsed === 'boolean')
          weeklyUsedRef.current = draft.weeklyUsed;
        setSelectedDates((prev) => ({ ...prev, ...restored }));
        const editedIds =
          'manuallyEditedDateIds' in draft && Array.isArray(draft.manuallyEditedDateIds)
            ? draft.manuallyEditedDateIds.filter(
                (id): id is string => typeof id === 'string' && id in restored,
              )
            : [];
        setManuallyEditedDateIds(Object.fromEntries(editedIds.map((id) => [id, true])));
        if ('overrideDateIds' in draft && Array.isArray(draft.overrideDateIds)) {
          setOverrideDateIds(
            draft.overrideDateIds.filter(
              (id): id is string =>
                typeof id === 'string' && eventDates.some((date) => date.id === id),
            ),
          );
        }
        if (
          'weekdaySelections' in draft &&
          draft.weekdaySelections &&
          typeof draft.weekdaySelections === 'object'
        ) {
          const weekly = draft.weekdaySelections;
          const restoredWeekly = {} as Record<WeekDay, WeekDaySchedule>;
          for (const day of ['月', '火', '水', '木', '金', '土', '日'] as const) {
            const value: unknown = Reflect.get(weekly, day);
            if (
              value &&
              typeof value === 'object' &&
              'selected' in value &&
              typeof value.selected === 'boolean' &&
              'timeSlots' in value &&
              value.timeSlots &&
              typeof value.timeSlots === 'object'
            ) {
              restoredWeekly[day] = {
                selected: value.selected,
                timeSlots: Object.fromEntries(
                  Object.entries(value.timeSlots).filter(
                    (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
                  ),
                ),
              };
            }
          }
          if (Object.keys(restoredWeekly).length === 7) {
            setWeekdaySelections(restoredWeekly);
            setWeekdayInitialized(true);
          }
        }
        if (
          draft.name.trim() &&
          'currentStep' in draft &&
          typeof draft.currentStep === 'number' &&
          'showWeeklyStep' in draft &&
          draft.showWeeklyStep === showWeeklyStep &&
          Number.isInteger(draft.currentStep) &&
          draft.currentStep >= 1 &&
          draft.currentStep <= confirmStep
        ) {
          setCurrentStep(
            draft.currentStep === confirmStep && !Object.values(restored).some(Boolean)
              ? heatmapStep
              : (draft.currentStep as WizardStep),
          );
        }
      } else if (raw) {
        sessionStorage.removeItem(draftKey);
      }
    } catch {
      // 破損した下書きや保存制限があっても通常の入力を妨げない。
    }
    setLoadedDraftKey(draftLoadKey);
  }, [
    loadedDraftKey,
    draftLoadKey,
    draftKey,
    draftSource,
    eventDates,
    initialParticipant,
    initialAvailabilities,
    autoFillAvailabilities,
    initialOverrideDateIds,
    isNewMode,
    isAuthenticated,
    confirmStep,
    heatmapStep,
    showWeeklyStep,
  ]);

  useEffect(() => {
    if (loadedDraftKey !== draftLoadKey || submittedRef.current) return;
    try {
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({
          savedAt: Date.now(),
          source: draftSource,
          name,
          comment,
          selectedDates,
          manuallyEditedDateIds: Object.keys(manuallyEditedDateIds),
          overrideDateIds,
          weekdaySelections,
          currentStep,
          showWeeklyStep,
          weeklyUsed: weeklyUsedRef.current,
        }),
      );
    } catch {
      // 下書き保存の失敗を回答処理へ伝播させない。
    }
  }, [
    loadedDraftKey,
    draftLoadKey,
    draftKey,
    draftSource,
    name,
    comment,
    selectedDates,
    manuallyEditedDateIds,
    overrideDateIds,
    weekdaySelections,
    currentStep,
    showWeeklyStep,
  ]);

  useEffect(() => {
    if (previousStepRef.current === null) {
      previousStepRef.current = currentStep;
      return;
    }
    if (previousStepRef.current === currentStep) return;
    previousStepRef.current = currentStep;
    const scrollTarget = wizardProgressRef.current;
    if (!scrollTarget) return;

    // ステップ遷移時は固定ヘッダーに隠れない進捗表示まで戻し、次の操作を認識しやすくする。
    const targetTop = scrollTarget.getBoundingClientRect().top + window.scrollY;
    const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const scrollOffset = Math.max(16, headerBottom + 16);
    window.scrollTo({ top: Math.max(0, targetTop - scrollOffset), behavior: 'smooth' });
  }, [currentStep]);

  const showMissingAvailabilityError = useCallback(() => {
    setError('参加可能な候補日程が選択されていません。');
    setShowEmptyAvailabilityGuidance(true);
  }, []);

  // フォーム送信前のバリデーション用
  const validateForm = () => {
    if (!name.trim()) {
      setError('お名前を入力してください');
      return false;
    }

    if (!Object.values(selectedDates).some(Boolean)) {
      showMissingAvailabilityError();
      return false;
    }

    if (!termsAccepted) {
      setError('利用規約への同意が必要です');
      return false;
    }

    return true;
  };

  // 同じ名前の参加者がいるかチェックする関数
  const checkExistingParticipant = async () => {
    // 編集モードなら既に自分の回答なので確認不要
    if (mode === 'edit' || initialParticipant?.name === name) {
      return false;
    }

    setIsCheckingName(true);

    try {
      const result = await checkParticipantExists(eventId, name);
      setIsCheckingName(false);
      return result.exists;
    } catch (error) {
      console.error('参加者チェックエラー:', error);
      setIsCheckingName(false);
      return false; // エラー時は存在しないとして扱う
    }
  };

  // この関数はServer Actionを呼び出す前の準備として使用
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentStep !== confirmStep) {
      setError('確認ステップで送信してください');
      return;
    }
    if (!validateForm()) {
      return;
    }

    // フォームデータを取得
    const form = e.target as HTMLFormElement;
    const formData = new FormData(form);

    // // デバッグ: hiddenフィールドと名前を出力
    // console.log(
    //   "[E2E DEBUG] eventId:",
    //   formData.get("eventId"),
    //   "publicToken:",
    //   formData.get("publicToken"),
    //   "participant_name:",
    //   formData.get("participant_name")
    // );

    // 名前をLocalStorageに保存
    try {
      localStorage.setItem('participantName', name);
    } catch {
      // 名前の保存ができなくても送信は継続する。
    }

    try {
      // 既存の参加者がいるか確認
      const exists = await checkExistingParticipant();

      if (exists) {
        setShowNameInputOnDuplicate(true);
        setError('同じ名前の回答が既に存在します。お名前を変更してください。');
      } else {
        // 既存の参加者がいない場合はそのまま送信
        setShowNameInputOnDuplicate(false);
        promptSyncScope(formData);
      }
    } catch (error) {
      console.error('送信エラー:', error);
      setError('送信中にエラーが発生しました');
    }
  };

  // Server Actionを使用したフォーム送信処理
  const handleFormAction = useCallback(
    async (formData: FormData): Promise<void> => {
      try {
        formData.set('override_date_ids', JSON.stringify(overrideDateIds));
        // 編集モードの場合、既存の参加者IDを追加
        if (mode === 'edit' && initialParticipant?.id) {
          formData.append('participantId', initialParticipant.id);
        }

        const response = await submitAvailability(formData);

        if (response.success) {
          if (isNewMode) markHistoryAnswered(publicToken);
          submittedRef.current = true;
          try {
            sessionStorage.removeItem(draftKey);
          } catch {
            // 保存制限があっても送信成功を優先する。
          }
          if (!answerSuccessTrackedRef.current) {
            const authState = isAuthenticated ? 'authenticated' : 'guest';
            const tracked = isNewMode
              ? trackEvent('answer_submitted', {
                  auth_state: authState,
                  weekly_used: toAnalyticsBoolean(weeklyUsedRef.current),
                })
              : trackEvent('answer_edited', {
                  auth_state: authState,
                  weekly_used: toAnalyticsBoolean(weeklyUsedRef.current),
                });
            if (tracked) {
              answerSuccessTrackedRef.current = true;
            }
          }
          const hasPartialSyncWarning = response.warningCodes?.includes(
            'POST_SYNC_PARTIAL_FAILURE',
          );
          const warningQuery = hasPartialSyncWarning ? '?sync_warning=partial' : '';
          const participantQuery = response.participantId
            ? `${warningQuery ? '&' : '?'}participant_id=${encodeURIComponent(response.participantId)}`
            : '';
          router.replace(`/event/${publicToken}/input/complete${warningQuery}${participantQuery}`);
        } else {
          setError(response.message || '送信に失敗しました');
        }

        setIsSubmitting(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : '送信に失敗しました');
        setIsSubmitting(false);
      }
    },
    [
      draftKey,
      initialParticipant?.id,
      isAuthenticated,
      isNewMode,
      mode,
      overrideDateIds,
      publicToken,
      router,
    ],
  );

  const promptSyncScope = useCallback(
    (formData: FormData) => {
      setIsSubmitting(true);
      void handleFormAction(formData);
    },
    [handleFormAction],
  );

  const handleNextStep = useCallback(() => {
    setError(null);

    if (isNewMode && currentStep === 1) {
      if (!name.trim()) {
        setError('お名前を入力してください');
        return;
      }
      trackAnswerStepCompleted('name');
      setCurrentStep(weeklyStep ?? heatmapStep);
      return;
    }

    if (weeklyStep !== null && currentStep === weeklyStep) {
      setCurrentStep(heatmapStep);
      return;
    }

    if (currentStep === heatmapStep) {
      if (!Object.values(selectedDates).some(Boolean)) {
        showMissingAvailabilityError();
        return;
      }
      trackAnswerStepCompleted('availability', weeklyUsedRef.current);
      setCurrentStep(confirmStep);
    }
  }, [
    confirmStep,
    currentStep,
    heatmapStep,
    isNewMode,
    name,
    selectedDates,
    showMissingAvailabilityError,
    trackAnswerStepCompleted,
    weeklyStep,
  ]);

  const handleMoveToAddDates = useCallback(() => {
    router.push(`/event/${publicToken}?action=add-dates`);
  }, [publicToken, router]);

  const handlePrevStep = useCallback(() => {
    setError(null);
    if (currentStep <= 1) {
      return;
    }
    if (isNewMode && currentStep === 2) {
      setCurrentStep(1);
      return;
    }
    if (currentStep === heatmapStep && weeklyStep !== null) {
      setCurrentStep(weeklyStep);
      return;
    }
    if (currentStep === confirmStep) {
      setCurrentStep(heatmapStep);
      return;
    }
    setCurrentStep((prev) => Math.max(prev - 1, 1) as WizardStep);
  }, [confirmStep, currentStep, heatmapStep, isNewMode, weeklyStep]);

  const uniqueDateKeys = useMemo(() => {
    const keys = new Set<string>();
    eventDates.forEach((date) => {
      const dateObj = new Date(date.start_time);
      const dateKey = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(
        2,
        '0',
      )}-${String(dateObj.getDate()).padStart(2, '0')}`;
      keys.add(dateKey);
    });
    return Array.from(keys).sort();
  }, [eventDates]);

  const weeklyDateBuckets = useMemo(() => {
    if (uniqueDateKeys.length === 0) {
      return [] as string[][];
    }
    const anchors = new Set(
      uniqueDateKeys.map((key) =>
        format(startOfWeek(new Date(`${key}T00:00:00`), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
      ),
    );
    return Array.from(anchors).map((anchor) =>
      Array.from({ length: 7 }, (_, index) =>
        format(addDays(new Date(`${anchor}T00:00:00`), index), 'yyyy-MM-dd'),
      ),
    );
  }, [uniqueDateKeys]);

  useEffect(() => {
    if (weeklyDateBuckets.length === 0) {
      if (currentPage !== 0) {
        setCurrentPage(0);
      }
      return;
    }
    if (currentPage >= weeklyDateBuckets.length) {
      setCurrentPage(weeklyDateBuckets.length - 1);
    }
  }, [currentPage, weeklyDateBuckets.length]);

  const currentWeekDates = useMemo(() => {
    if (weeklyDateBuckets.length === 0) {
      return [] as string[];
    }
    const clampedIndex = Math.min(Math.max(currentPage, 0), weeklyDateBuckets.length - 1);
    return weeklyDateBuckets[clampedIndex];
  }, [currentPage, weeklyDateBuckets]);

  // ヒートマップ表示用のデータ構造を生成
  const heatmapData = useMemo(() => {
    const allTimeSlots = new Set<string>();
    const dateMap: Record<string, Record<string, string>> = {};

    eventDates.forEach((date) => {
      const start = new Date(date.start_time);
      const end = new Date(date.end_time);

      const dateKey = [
        start.getFullYear(),
        String(start.getMonth() + 1).padStart(2, '0'),
        String(start.getDate()).padStart(2, '0'),
      ].join('-');

      const timeKey = `${start.getHours().toString().padStart(2, '0')}:${start
        .getMinutes()
        .toString()
        .padStart(2, '0')}-${end.getHours().toString().padStart(2, '0')}:${end
        .getMinutes()
        .toString()
        .padStart(2, '0')}`;
      allTimeSlots.add(timeKey);

      if (!dateMap[dateKey]) {
        dateMap[dateKey] = {};
      }

      dateMap[dateKey][timeKey] = date.id;
    });

    const sortedTimeSlots = Array.from(allTimeSlots).sort();
    const displayDates = (
      currentWeekDates.length > 0 ? currentWeekDates : (weeklyDateBuckets[0] ?? [])
    ) as string[];

    const dates = displayDates.map((dateStr) => {
      const date = new Date(`${dateStr}T00:00:00`);
      return {
        dateKey: dateStr,
        formattedDate: date.toLocaleDateString('ja-JP', {
          month: 'numeric',
          day: 'numeric',
          weekday: 'short',
        }),
      };
    });

    const currentDateRange = dates.length
      ? {
          startLabel: new Date(`${dates[0].dateKey}T00:00:00`).toLocaleDateString('ja-JP', {
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
          }),
          endLabel: new Date(`${dates[dates.length - 1].dateKey}T00:00:00`).toLocaleDateString(
            'ja-JP',
            {
              year: 'numeric',
              month: 'numeric',
              day: 'numeric',
            },
          ),
        }
      : null;

    return {
      timeSlots: sortedTimeSlots,
      dates,
      dateMap,
      totalPages: weeklyDateBuckets.length || (dates.length > 0 ? 1 : 0),
      allDatesCount: uniqueDateKeys.length,
      currentDateRange,
    };
  }, [eventDates, currentWeekDates, uniqueDateKeys.length, weeklyDateBuckets]);

  // start_time と end_time から時間帯のキーを生成する関数
  const getTimeKey = useCallback((startTime: string, endTime: string): string => {
    const start = new Date(startTime);
    const end = new Date(endTime);
    return `${start.getHours().toString().padStart(2, '0')}:${start
      .getMinutes()
      .toString()
      .padStart(2, '0')}-${end.getHours().toString().padStart(2, '0')}:${end
      .getMinutes()
      .toString()
      .padStart(2, '0')}`;
  }, []);

  const weekdayCandidateKeys = useMemo(() => {
    const candidateKeys = new Set<string>();
    eventDates.forEach((date) => {
      const dateObj = new Date(date.start_time);
      const weekday = ['日', '月', '火', '水', '木', '金', '土'][dateObj.getDay()] as WeekDay;
      candidateKeys.add(getMatrixKey(weekday, getTimeKey(date.start_time, date.end_time)));
    });
    return candidateKeys;
  }, [eventDates, getMatrixKey, getTimeKey]);

  const formatTimeSlotLabel = useCallback((timeSlot: string) => {
    const [startTime, endTime] = timeSlot.split('-');
    const normalizedStart = (startTime ?? '').replace(/^0/, '');
    const normalizedEnd = endTime === '00:00' ? '24:00' : (endTime ?? '').replace(/^0/, '');
    return `${normalizedStart}〜${normalizedEnd}`;
  }, []);

  // 週入力モード用の時間帯スロットを初期化する関数
  const initializeWeekdayTimeSlots = useCallback(() => {
    // 全ての時間帯を収集
    const timeSlots: Record<string, boolean> = {};

    // すべての日程から時間帯を抽出
    eventDates.forEach((date) => {
      const timeKey = getTimeKey(date.start_time, date.end_time);
      timeSlots[timeKey] = false; // デフォルト値はfalse
    });

    // 曜日別の選択状態マッピングを作成
    const weekdayData: Record<WeekDay, Record<string, boolean>> = {
      月: { ...timeSlots },
      火: { ...timeSlots },
      水: { ...timeSlots },
      木: { ...timeSlots },
      金: { ...timeSlots },
      土: { ...timeSlots },
      日: { ...timeSlots },
    };

    const buildSelections = (selectedWeekdaysByTemplate: Set<WeekDay>) => {
      const updatedSelections = {} as Record<WeekDay, WeekDaySchedule>;
      (Object.keys(weekdayData) as WeekDay[]).forEach((day) => {
        const weekday = day as WeekDay;
        // 既に選択済みの枠がある曜日を初期選択する。
        const hasSelection =
          selectedWeekdaysByTemplate.has(weekday) ||
          Object.values(weekdayData[weekday]).some((val) => val);

        updatedSelections[weekday] = {
          selected: hasSelection,
          timeSlots: weekdayData[weekday],
        };
      });
      return updatedSelections;
    };

    const baseSelectedWeekdays = new Set<WeekDay>();
    eventDates.forEach((date) => {
      const dateObj = new Date(date.start_time);
      const weekday = ['日', '月', '火', '水', '木', '金', '土'][dateObj.getDay()] as WeekDay;
      const timeKey = getTimeKey(date.start_time, date.end_time);
      if (selectedDates[date.id]) {
        weekdayData[weekday][timeKey] = true;
        baseSelectedWeekdays.add(weekday);
      }
    });

    // 取得中でも空状態を見せないよう、まずはイベント枠ベースで表示する。
    setWeekdaySelections(buildSelections(baseSelectedWeekdays));
  }, [eventDates, getTimeKey, selectedDates]);

  useEffect(() => {
    if (weeklyStep === null) return;
    if (currentStep !== weeklyStep) return;
    if (weekdayInitialized) return;
    initializeWeekdayTimeSlots();
    setWeekdayInitialized(true);
  }, [currentStep, initializeWeekdayTimeSlots, weekdayInitialized, weeklyStep]);

  // ページを変更するハンドラー
  const handlePageChange = useCallback(
    (newPage: number) => {
      if (weeklyDateBuckets.length === 0) {
        setCurrentPage(0);
        return;
      }
      const clamped = Math.min(Math.max(newPage, 0), weeklyDateBuckets.length - 1);
      setCurrentPage(clamped);
    },
    [weeklyDateBuckets],
  );

  // 曜日ごとの選択と時間帯を適用する関数
  const applyWeekdaySelections = useCallback(() => {
    // 更新する日程の選択状態を準備
    const newSelectedDates = { ...selectedDates };
    let didApply = false;

    // 選択された曜日と時間帯のデータを処理
    Object.entries(weekdaySelections).forEach(([day, daySchedule]) => {
      // 全イベント日程をループして、選択された曜日に該当する日程を更新
      eventDates.forEach((date) => {
        const dateObj = new Date(date.start_time);
        const weekday = ['日', '月', '火', '水', '木', '金', '土'][dateObj.getDay()];

        if (weekday === day) {
          // 各日予定（アカウント紐づけ）で反映済みの枠は、曜日一括入力では上書きしない。
          if (dailyAutoFillDateIdSet.has(date.id)) {
            return;
          }
          if (manuallyEditedDateIds[date.id]) {
            return;
          }
          // この日程の時間帯ID
          const timeKey = getTimeKey(date.start_time, date.end_time);

          // 時間帯ごとの設定がある場合のみ適用する
          // 週入力の選択を優先（既存の選択を上書き）
          if (daySchedule.timeSlots[timeKey] !== undefined) {
            const nextValue = daySchedule.selected ? daySchedule.timeSlots[timeKey] : false;
            if (Boolean(newSelectedDates[date.id]) !== nextValue) {
              didApply = true;
            }
            newSelectedDates[date.id] = nextValue;
          }
        }
      });
    });

    // 状態を更新
    setSelectedDates(newSelectedDates);
    if (didApply) {
      weeklyUsedRef.current = true;
    }
    return didApply;
  }, [
    weekdaySelections,
    eventDates,
    selectedDates,
    getTimeKey,
    manuallyEditedDateIds,
    dailyAutoFillDateIdSet,
  ]);

  const proceedToHeatmap = useCallback(() => {
    setCurrentStep(heatmapStep);
  }, [heatmapStep]);

  const handleProceedFromWeeklyStep = useCallback(() => {
    setError(null);
    const weeklyUsed = applyWeekdaySelections();
    trackAnswerStepCompleted('weekly', weeklyUsed);
    proceedToHeatmap();
  }, [applyWeekdaySelections, proceedToHeatmap, trackAnswerStepCompleted]);

  const availableSlots = useMemo(
    () =>
      currentStep !== confirmStep
        ? []
        : eventDates
            .filter((date) => selectedDates[date.id])
            .map((date) => {
              const start = new Date(date.start_time);
              const end = new Date(date.end_time);
              return {
                date: start,
                startTime: format(start, 'HH:mm'),
                endTime: format(end, isSameDay(start, end) ? 'HH:mm' : 'yyyy/MM/dd HH:mm'),
              };
            }),
    [currentStep, confirmStep, eventDates, selectedDates],
  );
  const insertedAccountDatesLabel = useMemo(() => {
    if (!isAuthenticated) return null;
    const insertedIds = dailyAutoFillDateIds;
    if (insertedIds.length === 0) return null;

    const insertedDates = eventDates
      .filter((date) => insertedIds.includes(date.id))
      .map((date) => new Date(date.start_time))
      .filter((date) => !Number.isNaN(date.getTime()))
      .sort((a, b) => a.getTime() - b.getTime());

    if (insertedDates.length === 0) return null;
    const formatter = new Intl.DateTimeFormat('ja-JP', {
      month: 'numeric',
      day: 'numeric',
    });
    const uniqueLabels = Array.from(new Set(insertedDates.map((date) => formatter.format(date))));
    if (uniqueLabels.length <= 3) {
      return `${uniqueLabels.join('、')}（${uniqueLabels.length}日）`;
    }
    return `${uniqueLabels[0]}、${uniqueLabels[1]}、${uniqueLabels[2]} ほか（${uniqueLabels.length}日）`;
  }, [dailyAutoFillDateIds, eventDates, isAuthenticated]);
  const heatmapLastEndLabel = useMemo(() => {
    if (heatmapData.timeSlots.length === 0) return null;
    const [, endTime] = heatmapData.timeSlots[heatmapData.timeSlots.length - 1].split('-');
    if (!endTime) return null;
    if (endTime === '00:00') return '24:00';
    return endTime.replace(/^0/, '');
  }, [heatmapData.timeSlots]);
  const stepLabels = useMemo(
    () =>
      isNewMode
        ? showWeeklyStep
          ? ['回答者情報', '曜日一括入力', '予定確認・修正', '確認・送信']
          : ['回答者情報', '予定確認・修正', '確認・送信']
        : showWeeklyStep
          ? ['曜日一括入力', '予定確認・修正', '確認・送信']
          : ['予定確認・修正', '確認・送信'],
    [isNewMode, showWeeklyStep],
  );
  const stepLabel = useMemo(() => {
    return stepLabels[currentStep - 1] ?? stepLabels[0] ?? '';
  }, [currentStep, stepLabels]);
  const weekdayTimeSlots = useMemo(() => {
    const baseSchedule = Object.values(weekdaySelections)[0];
    return baseSchedule ? Object.keys(baseSchedule.timeSlots).sort() : [];
  }, [weekdaySelections]);
  const weekdayLastEndLabel = useMemo(() => {
    if (weekdayTimeSlots.length === 0) return null;
    const [, endTime] = weekdayTimeSlots[weekdayTimeSlots.length - 1].split('-');
    if (!endTime) return null;
    return endTime === '00:00' ? '24:00' : endTime;
  }, [weekdayTimeSlots]);

  return (
    <div className="availability-form-shell mb-8 animate-fadeIn">
      <div ref={wizardProgressRef} className="mb-4" data-testid="availability-step-progress">
        <WizardProgress
          currentStep={currentStep}
          steps={stepLabels.map((label) => ({ label }))}
          headingId="availability-step-title"
          currentLabel={
            mode === 'edit'
              ? `${initialParticipant?.name ?? '回答'}の編集 · ${stepLabel}`
              : stepLabel
          }
        />
      </div>

      {error && (
        <div className="alert alert-error mb-4" role="alert" aria-live="assertive" ref={errorRef}>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6 shrink-0 stroke-current"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div className="flex-1 space-y-2">
            <p>{error}</p>
            {showEmptyAvailabilityGuidance && (
              <div className="space-y-2">
                <p className="text-sm">
                  どこも参加できない場合は、イベントページから候補日程を追加できます。
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={handleMoveToAddDates}
                >
                  候補日程を追加
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="publicToken" value={publicToken} />
        <input type="hidden" name="participant_name" value={name} />

        {Object.entries(selectedDates).map(
          ([dateId, isSelected]) =>
            isSelected && (
              <input key={dateId} type="hidden" name={`availability_${dateId}`} value="on" />
            ),
        )}

        {isNewMode && currentStep === 1 && (
          <section className="space-y-4" data-testid="availability-step-1">
            <div>
              <label htmlFor="participant_name" className="mb-1 block text-sm font-medium">
                お名前 <span className="text-error">*</span>
              </label>
              <input
                type="text"
                id="participant_name"
                className="input input-bordered h-11 min-h-11 w-full"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <button type="button" className="btn btn-primary" onClick={handleNextStep}>
                次へ
              </button>
            </div>
          </section>
        )}

        {showWeeklyStep && weeklyStep !== null && currentStep === weeklyStep && (
          <section
            className="space-y-4"
            data-testid="availability-step-weekly"
            aria-labelledby="availability-step-title"
          >
            <div className="availability-step-description bg-info/10 border-info/20 rounded-lg border p-3 text-sm">
              <p>まだ予定が入っていない日程を、曜日ごとにまとめて入力できます。</p>
              <p>次の画面で日付ごとに調整できます。</p>
            </div>

            <div className="availability-weekly-card bg-base-200 border-base-300 rounded-lg border p-1 shadow-sm sm:p-3">
              <div
                className="availability-weekly-matrix availability-table-region matrix-container mb-2 overflow-x-hidden sm:mb-3"
                data-testid="availability-weekly-scroller"
              >
                <table className="availability-selection-table table-xs border-base-300 table w-full table-fixed border-collapse border text-center">
                  <thead>
                    <tr className="bg-base-200">
                      <th
                        scope="col"
                        className="availability-time-column border-base-300 h-11 w-11 min-w-11 border px-0.5 py-2 text-center md:w-14 md:px-2 md:py-3"
                      >
                        時間
                      </th>
                      {Object.keys(weekdaySelections).map((day) => (
                        <th
                          key={day}
                          scope="col"
                          className="border-base-300 h-11 min-w-11 border px-0 py-0 text-center md:px-1 md:py-2"
                        >
                          <span className="text-xs font-semibold md:text-sm">{day}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {weekdayTimeSlots.length === 0 ? (
                      <tr>
                        <td
                          colSpan={1 + Object.keys(weekdaySelections).length}
                          className="py-4 text-center text-sm"
                        >
                          利用可能な時間帯がありません
                        </td>
                      </tr>
                    ) : (
                      <>
                        <tr>
                          <th
                            scope="row"
                            className="availability-time-column bg-base-100 border-base-300 h-1 border p-0 md:h-3"
                          ></th>
                          {Object.keys(weekdaySelections).map((day) => (
                            <td key={`${day}-spacer`} className="h-1 md:h-3" />
                          ))}
                        </tr>
                        {weekdayTimeSlots.map((timeSlot, rowIndex) => {
                          const [startTime] = timeSlot.split('-');
                          return (
                            <tr key={timeSlot}>
                              <th
                                scope="row"
                                className="availability-time-column bg-base-100 border-base-300 relative border px-1 py-0 text-right md:px-2"
                              >
                                <span
                                  className={`absolute left-2 text-xs font-medium ${
                                    rowIndex === 0 ? 'top-0' : 'top-0 -translate-y-1/2'
                                  }`}
                                >
                                  {startTime.replace(/^0/, '')}
                                </span>
                              </th>
                              {Object.entries(weekdaySelections).map(([day, daySchedule]) => {
                                const matrixKey = getMatrixKey(day as WeekDay, timeSlot);
                                const isCandidateCell = weekdayCandidateKeys.has(matrixKey);
                                const isSelected = Boolean(daySchedule.timeSlots[timeSlot]);
                                const cellLabel = `${day} ${formatTimeSlotLabel(timeSlot)} ${
                                  isCandidateCell
                                    ? isSelected
                                      ? '選択済み'
                                      : '未選択'
                                    : '候補なし'
                                }`;
                                return (
                                  <td
                                    key={`${day}-${timeSlot}`}
                                    className="availability-selection-cell border-base-300 h-11 min-w-11 border p-0 md:p-1"
                                    data-day={day}
                                    data-time-slot={timeSlot}
                                    {...weekdaySelectionController.getCellProps(matrixKey, {
                                      disabled: !isWeekdayModeActive || !isCandidateCell,
                                      focusable: isWeekdayModeActive && isCandidateCell,
                                    })}
                                    aria-label={cellLabel}
                                    title={
                                      !isCandidateCell
                                        ? 'この曜日・時間に候補はありません'
                                        : undefined
                                    }
                                  >
                                    <div
                                      className={`availability-selection-cell-content flex h-11 min-h-11 w-full items-center justify-center rounded-md text-xs font-semibold leading-none md:h-11 md:text-sm ${
                                        !isCandidateCell
                                          ? 'bg-base-200/60 text-base-content/40'
                                          : isSelected
                                            ? 'bg-success text-success-content'
                                            : 'bg-base-100 text-base-content/80'
                                      }`}
                                    >
                                      {!isCandidateCell ? '-' : isSelected ? '○' : '×'}
                                    </div>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                        {weekdayLastEndLabel && (
                          <tr className="h-0">
                            <th
                              scope="row"
                              className="availability-time-column bg-base-100 border-base-300 relative border px-1 py-0 text-right md:px-2"
                            >
                              <span className="absolute left-2 top-0 -translate-y-1/2 text-xs font-medium">
                                {weekdayLastEndLabel === '24:00'
                                  ? '24:00'
                                  : weekdayLastEndLabel.replace(/^0/, '')}
                              </span>
                            </th>
                            {Object.keys(weekdaySelections).map((day) => (
                              <td key={`${day}-end`} className="border-base-300 border p-0" />
                            ))}
                          </tr>
                        )}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="availability-operation-guide text-base-content/60 text-xs">
                セルをタップ、またはセル内を上下左右にドラッグして切り替えます。- は候補外です。
              </p>
            </div>

            <div className="availability-step-actions flex flex-wrap justify-between gap-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={handlePrevStep}
                disabled={currentStep === 1}
              >
                戻る
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleProceedFromWeeklyStep}
              >
                次へ
              </button>
            </div>
          </section>
        )}

        {currentStep === heatmapStep && (
          <section
            className="space-y-4"
            data-testid="availability-step-heatmap"
            aria-labelledby="availability-step-title"
          >
            <div className="availability-step-description bg-base-200 rounded-lg p-1 text-sm sm:p-3">
              <p>候補日程ごとの予定を確認・修正できます。</p>
              {insertedAccountDatesLabel && (
                <p className="text-base-content/60 mt-1 text-xs">
                  アカウント予定を反映済み（{insertedAccountDatesLabel}）
                </p>
              )}
            </div>
            {heatmapData.totalPages > 1 && (
              <WeekNavigationBar
                periodLabel={`${heatmapData.currentDateRange?.startLabel ?? '-'} 〜 ${
                  heatmapData.currentDateRange?.endLabel ?? '-'
                }`}
                currentPage={currentPage}
                totalPages={heatmapData.totalPages}
                onPageChange={handlePageChange}
                trailingNote="表示: 1週間"
              />
            )}

            <div
              className="availability-heatmap-scroller availability-table-region table-container-mobile select-none overflow-x-hidden sm:mx-0"
              onMouseLeave={handleMouseLeave}
              data-testid="availability-heatmap-scroller"
            >
              <table className="availability-selection-table table-xs border-base-300 table w-full min-w-0 table-fixed border-collapse border text-center">
                <thead className="sticky top-0 z-20">
                  <tr className="bg-base-200">
                    <th
                      scope="col"
                      className="availability-time-column border-base-300 bg-base-200 sticky left-0 top-0 z-30 h-11 w-11 min-w-11 border px-0.5 py-2 text-center md:w-14 md:px-2 md:py-3"
                    >
                      <span className="text-xs">時間</span>
                    </th>
                    {heatmapData.dates.map((date) => (
                      <th
                        key={date.dateKey}
                        scope="col"
                        className="border-base-300 heatmap-cell-mobile h-11 min-w-11 border px-0 py-0 text-center md:px-1 md:py-2"
                      >
                        <div className="flex flex-col items-center leading-tight">
                          <span className="text-xs font-semibold md:text-sm">
                            {date.formattedDate.split('(')[0]}
                          </span>
                          <span className="text-base-content/60 text-xs">
                            ({date.formattedDate.split('(')[1]}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th
                      scope="row"
                      className="availability-time-column bg-base-100 border-base-300 sticky left-0 z-10 h-1 border p-0 md:h-3"
                    ></th>
                    {heatmapData.dates.map((date) => (
                      <td key={`${date.dateKey}-spacer`} className="h-1 md:h-3" />
                    ))}
                  </tr>
                  {heatmapData.timeSlots.map((timeSlot, rowIndex) => {
                    const [startTime] = timeSlot.split('-');
                    const formattedStartTime = startTime.replace(/^0/, '');

                    return (
                      <tr key={timeSlot}>
                        <th
                          scope="row"
                          className="availability-time-column bg-base-100 border-base-300 sticky left-0 z-10 border px-1 py-0 text-right md:px-2"
                        >
                          <span
                            className={`absolute left-2 text-xs font-medium ${
                              rowIndex === 0 ? 'top-0' : 'top-0 -translate-y-1/2'
                            }`}
                          >
                            {formattedStartTime}
                          </span>
                        </th>
                        {heatmapData.dates.map((date) => {
                          const dateId = heatmapData.dateMap[date.dateKey]?.[timeSlot];
                          const { className, status } = getCellStyle(dateId);
                          const isConflict = dateId ? lockedDateIdSet.has(dateId) : false;
                          const isLocked =
                            Boolean(dateId) && isConflict && !overrideDateIdSet.has(dateId);

                          return (
                            <td
                              key={`${date.dateKey}-${timeSlot}`}
                              className="border-base-300 h-11 min-w-11 border p-0 md:p-1"
                              data-date-id={dateId}
                              data-time-slot={timeSlot}
                            >
                              {dateId ? (
                                <button
                                  type="button"
                                  className={`availability-selection-cell flex h-11 min-h-11 w-full items-center justify-center rounded-md text-xs font-semibold leading-none transition-colors duration-150 md:h-11 md:text-sm ${className} ${
                                    isLocked ? 'cursor-not-allowed' : 'cursor-pointer'
                                  }`}
                                  data-date-id={dateId}
                                  data-selection-key={dateId}
                                  {...dateSelectionController.getCellProps(dateId, {
                                    focusable: !isWeekdayModeActive && !isLocked,
                                    disabled: isWeekdayModeActive || isLocked,
                                  })}
                                  tabIndex={isWeekdayModeActive || isLocked ? -1 : 0}
                                  onClick={() => {
                                    if (isLocked && dateId) {
                                      handleLockedOverride(dateId);
                                    }
                                  }}
                                  title={isConflict ? '確定イベントと重複しています' : undefined}
                                  aria-label={`${date.formattedDate} ${formatTimeSlotLabel(timeSlot)} ${
                                    isLocked
                                      ? '確定予定と重複しています'
                                      : status === 'available'
                                        ? '選択済み'
                                        : '未選択'
                                  }`}
                                >
                                  {status === 'available'
                                    ? '○'
                                    : status === 'unavailable'
                                      ? '×'
                                      : '-'}
                                </button>
                              ) : (
                                <div
                                  className="bg-base-200/30 text-base-content/30 flex h-11 min-h-11 w-full items-center justify-center rounded-md text-xs font-semibold leading-none md:h-11 md:text-sm"
                                  aria-hidden="true"
                                >
                                  <span>-</span>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                  {heatmapLastEndLabel && (
                    <tr className="h-0">
                      <th
                        scope="row"
                        className="availability-time-column bg-base-100 border-base-300 sticky left-0 z-10 border px-1 py-0 text-right md:px-2"
                      >
                        <span className="absolute left-2 top-0 -translate-y-1/2 text-xs font-medium">
                          {heatmapLastEndLabel}
                        </span>
                      </th>
                      {heatmapData.dates.map((date) => (
                        <td
                          key={`${date.dateKey}-endtime`}
                          className="border-base-300 border p-0"
                        />
                      ))}
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <p className="availability-operation-guide text-base-content/60 text-xs">
              セルをタップ、またはセル内を上下左右にドラッグして予定を切り替えます。時刻列はスクロール用です。
            </p>

            <div className="availability-step-actions flex flex-wrap justify-between gap-2">
              <button type="button" className="btn btn-outline" onClick={handlePrevStep}>
                戻る
              </button>
              <button type="button" className="btn btn-primary" onClick={handleNextStep}>
                確認へ進む
              </button>
            </div>
          </section>
        )}

        {currentStep === confirmStep && (
          <section className="space-y-4" data-testid="availability-step-confirm">
            <div className="text-sm">
              <p className="wrap-anywhere mb-3 text-lg font-semibold">
                <span className="sr-only">お名前: </span>
                {name || '未入力'}
              </p>
              <p className="font-semibold">参加可能枠（○）: {availableSlots.length}件</p>
              <SelectedSlots slots={availableSlots} />
            </div>

            <div>
              {showNameInputOnDuplicate && (
                <div className="mb-4">
                  <label
                    htmlFor="participant_name_confirm"
                    className="mb-1 block text-sm font-medium"
                  >
                    お名前 <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    id="participant_name_confirm"
                    className="input input-bordered w-full"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      setError(null);
                    }}
                  />
                </div>
              )}

              <label htmlFor="comment" className="mb-1 block text-sm font-medium">
                コメント・メモ
              </label>
              <textarea
                id="comment"
                name="comment"
                className="textarea textarea-bordered w-full"
                value={comment}
                disabled={isSubmitting || isCheckingName}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
              />
            </div>

            <TermsCheckbox
              isChecked={termsAccepted}
              onChange={setTermsAccepted}
              id="availability-form-terms"
              disabled={isSubmitting || isCheckingName}
            />

            <div className="flex flex-wrap justify-between gap-2">
              <button
                type="button"
                className="btn btn-outline"
                onClick={handlePrevStep}
                disabled={isSubmitting || isCheckingName}
              >
                戻る
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isSubmitting || isCheckingName}
              >
                {isSubmitting ? (
                  <span className="inline-flex items-center" role="status" aria-live="polite">
                    <span className="loading loading-spinner loading-sm mr-2"></span>
                    回答を送信中…
                  </span>
                ) : isCheckingName ? (
                  <span className="inline-flex items-center" role="status" aria-live="polite">
                    <span className="loading loading-spinner loading-sm mr-2"></span>
                    回答を確認中…
                  </span>
                ) : mode === 'edit' ? (
                  '回答を更新する'
                ) : (
                  '回答を送信'
                )}
              </button>
            </div>
          </section>
        )}

        <ConfirmationModal
          isOpen={overrideConfirmDateId !== null}
          title="重複する予定枠を選択"
          description="この枠は別の確定イベントと重複しています。回答に含めると予定が重なったまま送信されます。問題ない場合のみ選択してください。"
          confirmLabel="この枠を選択する"
          confirmButtonClassName="btn-warning"
          onConfirm={handleConfirmLockedOverride}
          onCancel={handleCloseLockedOverrideConfirm}
        />
      </form>
    </div>
  );
}
