const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_SHORT_NAMES = [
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

export { MONTH_NAMES, MONTH_SHORT_NAMES };

export function isLeapYear(year) {
  if (!year || !Number.isInteger(year)) return false;
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function validateBirthdayDate(day, month, year = null) {
  const d = Number(day);
  const m = Number(month);
  const y = year !== null && year !== undefined && year !== '' ? Number(year) : null;

  if (!d || !m || !Number.isInteger(d) || !Number.isInteger(m)) {
    return { valid: false, error: 'Day and month are required.' };
  }

  if (m < 1 || m > 12) {
    return { valid: false, error: 'Please choose a valid month.' };
  }

  if (d < 1 || d > 31) {
    return { valid: false, error: 'Please choose a valid day.' };
  }

  const currYear = new Date().getFullYear();

  if (y !== null) {
    if (!Number.isInteger(y) || y < 1940 || y > currYear - 5) {
      return {
        valid: false,
        error: `Year must be between 1940 and ${currYear - 5}.`,
      };
    }

    // Check days in month for the specified year
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (d > daysInMonth) {
      if (m === 2 && d === 29) {
        return { valid: false, error: `${y} was not a leap year.` };
      }
      return { valid: false, error: `Invalid date: ${MONTH_NAMES[m - 1]} only has ${daysInMonth} days.` };
    }
  } else {
    // Year omitted: allow 29 Feb (leap day is valid in leap years)
    const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    if (d > maxDays) {
      return { valid: false, error: `Invalid date: ${MONTH_NAMES[m - 1]} only has ${maxDays} days.` };
    }
  }

  return { valid: true };
}

export function formatBirthdayDisplay(day, month, year = null) {
  const d = Number(day);
  const m = Number(month);
  if (!d || !m || m < 1 || m > 12) return '';

  const monthShort = MONTH_SHORT_NAMES[m - 1];
  if (year) {
    return `${d} ${monthShort} ${year}`;
  }
  return `${d} ${monthShort}`;
}

export function formatBirthdayCountdown(daysLeft) {
  const days = Number(daysLeft);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `in ${days} days`;
}

export function formatBirthdayNames(people) {
  if (!Array.isArray(people) || people.length === 0) return '';
  const names = people
    .map((p) => (typeof p === 'string' ? p : p.display_name || 'KSL Friend').trim())
    .filter(Boolean);

  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export function groupBirthdaysByDate(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { firstGroup: [], secondGroup: [] };
  }

  const firstDate = rows[0].next_date || `${rows[0].month}-${rows[0].day}`;
  const firstGroup = rows.filter(
    (r) => (r.next_date || `${r.month}-${r.day}`) === firstDate
  );

  const remaining = rows.filter(
    (r) => (r.next_date || `${r.month}-${r.day}`) !== firstDate
  );

  let secondGroup = [];
  if (remaining.length > 0) {
    const secondDate = remaining[0].next_date || `${remaining[0].month}-${remaining[0].day}`;
    secondGroup = remaining.filter(
      (r) => (r.next_date || `${r.month}-${r.day}`) === secondDate
    );
  }

  return { firstGroup, secondGroup };
}

export function computeHomeBalance({ dailyNetting, occasionEvents }) {
  let totalOwePaise = 0n;
  let totalReceivePaise = 0n;

  if (dailyNetting) {
    try {
      totalOwePaise += BigInt(dailyNetting.totalOwedPaise || 0);
      totalReceivePaise += BigInt(dailyNetting.totalReceivePaise || 0);
    } catch {
      totalOwePaise += BigInt(Math.round(Number(dailyNetting.totalOwedPaise || 0)));
      totalReceivePaise += BigInt(Math.round(Number(dailyNetting.totalReceivePaise || 0)));
    }
  }

  if (Array.isArray(occasionEvents)) {
    for (const ev of occasionEvents) {
      if (!ev || (ev.kind && ev.kind !== 'occasion') || ev.status === 'closed') continue;
      let netPaise = 0n;
      try {
        netPaise = BigInt(ev.my_net_paise ?? 0);
      } catch {
        netPaise = BigInt(Math.round(Number(ev.my_net_paise || 0)));
      }

      if (netPaise > 0n) {
        totalReceivePaise += netPaise;
      } else if (netPaise < 0n) {
        totalOwePaise += -netPaise;
      }
    }
  }

  const netPaise = totalReceivePaise - totalOwePaise;

  let status = 'settled';
  if (netPaise > 0n) {
    status = 'receive';
  } else if (netPaise < 0n) {
    status = 'owe';
  } else if (totalOwePaise > 0n && totalReceivePaise > 0n) {
    status = 'balanced';
  }

  return {
    netPaise,
    totalOwePaise,
    totalReceivePaise,
    status,
  };
}

