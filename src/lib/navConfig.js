import {
  CalendarPlus,
  HandCoins,
  IndianRupee,
  Receipt,
  ShieldCheck,
  User,
  Users,
  Wallet,
} from 'lucide-react';

/**
 * Single source of truth for navigation destinations used across
 * AppShell (drawer/sidebar) and home page ShortcutTiles.
 */
export const MENU_DESTINATIONS = [
  {
    to: '/organise',
    label: 'Organise an event',
    shortLabel: 'Organise',
    subtitle: 'Plan upcoming group outings & events',
    icon: CalendarPlus,
    memberOnly: true,
  },
  {
    to: '/daily',
    label: 'Daily expense',
    shortLabel: 'Daily',
    subtitle: 'Quick everyday tea, meals & bills',
    icon: Receipt,
    memberOnly: true,
  },
  {
    to: '/settle',
    label: 'Settle up',
    shortLabel: 'Settle up',
    subtitle: 'Confirm receipts, daily totals & history',
    icon: Wallet,
    memberOnly: true,
    badgeKey: 'settle',
  },
  {
    to: '/saala',
    label: 'Saala',
    shortLabel: 'Saala',
    subtitle: 'Friendly peer loans & repayments',
    icon: HandCoins,
    memberOnly: true,
    badgeKey: 'saala',
  },
  {
    to: '/expenses',
    label: 'Expenses',
    shortLabel: 'Expenses',
    subtitle: 'Split hangout bills, balances & receipts',
    icon: IndianRupee,
    memberOnly: true,
  },
  {
    to: '/members',
    label: 'Members',
    shortLabel: 'Members',
    subtitle: 'Profiles, WhatsApp & UPI details',
    icon: Users,
    memberOnly: true,
  },
  {
    to: '/profile',
    label: 'Profile',
    shortLabel: 'Profile',
    subtitle: 'Name, bio, photo & account settings',
    icon: User,
    memberOnly: false,
  },
  {
    to: '/admin',
    label: 'Admin',
    shortLabel: 'Admin',
    subtitle: 'Approve members & view visitor log',
    icon: ShieldCheck,
    adminOnly: true,
  },
];

/**
 * Returns shortcut tiles for the logged-in home page.
 * Excludes Home, Posts, Chat, and Profile (which are in the bottom bar).
 * Visitors only see what they can already reach (non-member-only destinations).
 */
export function getHomeShortcutTiles({ role, badges = {} }) {
  const isMemberOrAdmin = role === 'member' || role === 'admin';
  const isAdmin = role === 'admin';

  return MENU_DESTINATIONS.filter((item) => {
    // Exclude destinations that live in the phone bottom bar
    if (['/', '/posts', '/chat', '/profile'].includes(item.to)) {
      return false;
    }

    // Role filtering: visitors see only what they can already reach
    if (item.adminOnly) return isAdmin;
    if (item.memberOnly) return isMemberOrAdmin;
    return true;
  }).map((item) => ({
    ...item,
    badgeCount: item.badgeKey ? badges[item.badgeKey] || 0 : 0,
  }));
}

