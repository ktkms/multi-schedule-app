type ParsedClockTime = {
  hours: number;
  minutes: number;
  seconds: number;
  is24HourEnd: boolean;
};


export const toLocalDateTimeString = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(
    date.getMinutes(),
  ).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;

export const parseDateTimeParts = (value: string): { datePart: string; timePart: string } | null => {
  const matched = value
    .trim()
    .match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/);
  if (!matched) return null;
  return {
    datePart: matched[1],
    timePart: matched[2],
  };
};

export const parseClockTime = (value: string, allow24HourEnd: boolean): ParsedClockTime | null => {
  const matched = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!matched) return null;

  const hours = Number(matched[1]);
  const minutes = Number(matched[2]);
  const seconds = Number(matched[3] ?? '0');
  if (
    Number.isNaN(hours) ||
    Number.isNaN(minutes) ||
    Number.isNaN(seconds) ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  if (hours === 24 && minutes === 0 && seconds === 0 && allow24HourEnd) {
    return {
      hours: 0,
      minutes: 0,
      seconds: 0,
      is24HourEnd: true,
    };
  }

  if (hours < 0 || hours > 23) return null;
  return {
    hours,
    minutes,
    seconds,
    is24HourEnd: false,
  };
};

export const createLocalDate = (datePart: string, clock: ParsedClockTime): Date | null => {
  const matched = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!matched) return null;

  const year = Number(matched[1]);
  const month = Number(matched[2]);
  const day = Number(matched[3]);
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) return null;

  const date = new Date(year, month - 1, day, clock.hours, clock.minutes, clock.seconds, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day ||
    date.getHours() !== clock.hours ||
    date.getMinutes() !== clock.minutes ||
    date.getSeconds() !== clock.seconds
  ) {
    return null;
  }

  return date;
};

export const normalizeWallClockDateTimeRange = ({
  startDatePart,
  startTimePart,
  endDatePart,
  endTimePart,
}: {
  startDatePart: string;
  startTimePart: string;
  endDatePart: string;
  endTimePart: string;
}): { startTime: string; endTime: string } | null => {
  const startClock = parseClockTime(startTimePart, false);
  const endClock = parseClockTime(endTimePart, true);
  if (!startClock || !endClock) return null;

  const startDate = createLocalDate(startDatePart, startClock);
  const endDate = createLocalDate(endDatePart, endClock);
  if (!startDate || !endDate) return null;

  if (endClock.is24HourEnd) {
    endDate.setDate(endDate.getDate() + 1);
  }
  if (endDate <= startDate) {
    endDate.setDate(endDate.getDate() + 1);
  }

  return {
    startTime: toLocalDateTimeString(startDate),
    endTime: toLocalDateTimeString(endDate),
  };
};

