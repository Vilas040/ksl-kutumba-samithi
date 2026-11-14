import { formatPaise } from './money';
import { getDailyTemplate } from './dailyTemplates';

/**
 * Returns Monday (00:00:00 IST) and Sunday (23:59:59 IST) date strings (YYYY-MM-DD)
 * for the week containing referenceDate (or today).
 */
export function getWeekBoundaries(referenceDate = null) {
  const d = referenceDate ? new Date(referenceDate) : new Date();
  // Get day of week: 0 is Sun, 1 is Mon, ..., 6 is Sat
  const day = d.getDay();
  // In ISO weeks, Monday is day 1, Sunday is day 7
  const diffToMon = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + diffToMon);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const prevMonday = new Date(monday);
  prevMonday.setDate(monday.getDate() - 7);

  const prevSunday = new Date(prevMonday);
  prevSunday.setDate(prevMonday.getDate() + 6);

  const toIso = (date) => date.toISOString().slice(0, 10);

  return {
    currMon: toIso(monday),
    currSun: toIso(sunday),
    prevMon: toIso(prevMonday),
    prevSun: toIso(prevSunday),
  };
}

export function generateCreativeInsight(categoryShares, totalSpentPaise) {
  if (!categoryShares || categoryShares.length === 0 || totalSpentPaise === 0n) {
    return {
      title: 'Fresh Start',
      icon: '🌱',
      quote: 'A clean slate for this week! Your first everyday spend will appear here.',
    };
  }

  const shareMap = Object.fromEntries(
    categoryShares.map((c) => [c.category, BigInt(c.totalPaise || 0)])
  );

  const commuteTotal =
    (shareMap.metro || 0n) + (shareMap.bus || 0n) + (shareMap.auto || 0n);
  const foodTotal =
    (shareMap.breakfast || 0n) + (shareMap.lunch || 0n) + (shareMap.dinner || 0n);
  const chaiTotal =
    (shareMap.tea || 0n) + (shareMap.snacks || 0n) + (shareMap.cigarette || 0n);
  const petrolTotal = shareMap.petrol || 0n;
  const shoppingTotal = shareMap.shopping || 0n;
  const feesTotal = shareMap.fees || 0n;

  if (commuteTotal > 0n && commuteTotal * 100n / totalSpentPaise >= 28n) {
    return {
      title: 'Urban Commuter',
      icon: '🚇',
      quote: 'You love to commute across the city! Always on the move and beating the Bangalore traffic.',
    };
  }

  if (petrolTotal > 0n && petrolTotal * 100n / totalSpentPaise >= 25n) {
    return {
      title: 'Road Cruiser',
      icon: '⛽',
      quote: 'Cruising the streets! You keep the tank full and the engine running strong.',
    };
  }

  if (chaiTotal > 0n && chaiTotal * 100n / totalSpentPaise >= 20n) {
    return {
      title: 'Chai & Snacks Regular',
      icon: '☕',
      quote: 'Fueled by hot chai and crunchy bites! The cornerstone of great conversations.',
    };
  }

  if (foodTotal > 0n && foodTotal * 100n / totalSpentPaise >= 35n) {
    return {
      title: 'Hearty Foodie',
      icon: '🍽️',
      quote: 'Good food, good mood! You believe everyday happiness starts with a wholesome meal.',
    };
  }

  if (shoppingTotal > 0n && shoppingTotal * 100n / totalSpentPaise >= 25n) {
    return {
      title: 'Curated Shopper',
      icon: '🛍️',
      quote: 'Treating yourself and the crew! A little shopping brings fresh energy.',
    };
  }

  if (feesTotal > 0n && feesTotal * 100n / totalSpentPaise >= 25n) {
    return {
      title: 'Growth Investor',
      icon: '🎓',
      quote: 'Investing in education and knowledge. Leveling up skills every single week.',
    };
  }

  return {
    title: 'Mindful Spender',
    icon: '⚖️',
    quote: 'Balanced and composed! You spread your everyday expenses across life in harmony.',
  };
}

export function computeWeeklyAnalysis({ rawEntries = [], callerId = null }) {
  const boundaries = getWeekBoundaries();
  const { currMon, currSun, prevMon, prevSun } = boundaries;

  let currentWeekTotalPaise = 0n;
  let prevWeekTotalPaise = 0n;

  // 7 days initialized for current week: Monday to Sunday
  const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const dayMap = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(currMon + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + i);
    const iso = d.toISOString().slice(0, 10);
    dayMap[iso] = {
      date: iso,
      dayShort: dayNames[i],
      totalPaise: 0n,
    };
  }

  const categoryMap = {};

  for (const entry of rawEntries) {
    if (!entry || !entry.spent_at) continue;
    const spentDate = String(entry.spent_at).slice(0, 10);
    // User's personal share in this daily entry
    let myShare = 0n;
    if (Array.isArray(entry.splits)) {
      const mySplit = entry.splits.find((s) => s.user_id === callerId);
      if (mySplit) myShare = BigInt(mySplit.share_paise || 0);
    } else if (entry.my_share_paise !== undefined) {
      myShare = BigInt(entry.my_share_paise || 0);
    } else if (entry.amount_paise) {
      myShare = BigInt(entry.amount_paise || 0);
    }

    if (myShare <= 0n) continue;

    // Is it in the current week (Monday to Sunday)?
    if (spentDate >= currMon && spentDate <= currSun) {
      currentWeekTotalPaise += myShare;
      if (dayMap[spentDate]) {
        dayMap[spentDate].totalPaise += myShare;
      }
      const cat = String(entry.category || 'other').toLowerCase();
      categoryMap[cat] = (categoryMap[cat] || 0n) + myShare;
    } else if (spentDate >= prevMon && spentDate <= prevSun) {
      prevWeekTotalPaise += myShare;
    }
  }

  // Calculate day bars with percentage of max
  const dayList = Object.values(dayMap);
  let maxDayPaise = 0n;
  for (const day of dayList) {
    if (day.totalPaise > maxDayPaise) maxDayPaise = day.totalPaise;
  }

  const dailyBars = dayList.map((d) => ({
    ...d,
    percentage:
      maxDayPaise > 0n ? Math.max(8, Number((d.totalPaise * 100n) / maxDayPaise)) : 0,
  }));

  // Category shares
  const categoryShares = Object.entries(categoryMap)
    .map(([cat, amount]) => {
      const tpl = getDailyTemplate(cat);
      return {
        category: cat,
        label: tpl.label,
        icon: tpl.icon,
        totalPaise: amount,
        percentage:
          currentWeekTotalPaise > 0n
            ? Number((amount * 100n) / currentWeekTotalPaise)
            : 0,
      };
    })
    .sort((a, b) => (b.totalPaise > a.totalPaise ? 1 : -1));

  const creativeInsight = generateCreativeInsight(categoryShares, currentWeekTotalPaise);

  return {
    boundaries,
    currentWeekTotalPaise,
    prevWeekTotalPaise,
    dailyBars,
    categoryShares,
    creativeInsight,
  };
}

