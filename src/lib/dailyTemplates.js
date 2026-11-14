import {
  Bus,
  CarTaxiFront,
  Cigarette,
  Coffee,
  Cookie,
  Fuel,
  GraduationCap,
  Moon,
  ShoppingBag,
  Sunrise,
  Tag,
  Train,
  Utensils,
} from 'lucide-react';

/**
 * Easy-to-edit quick templates for Daily Expense (/daily).
 * Add, remove, or rename entries here without touching page logic.
 * Each template defines: key (stored in expenses.category), label (fills title), icon (lucide-react).
 */
export const DAILY_TEMPLATES = [
  { key: 'tea', label: 'Tea', icon: Coffee },
  { key: 'breakfast', label: 'Breakfast', icon: Sunrise },
  { key: 'lunch', label: 'Lunch', icon: Utensils },
  { key: 'dinner', label: 'Dinner', icon: Moon },
  { key: 'snacks', label: 'Snacks', icon: Cookie },
  { key: 'cigarette', label: 'Cigarette', icon: Cigarette },
  { key: 'shopping', label: 'Shopping', icon: ShoppingBag },
  { key: 'petrol', label: 'Petrol', icon: Fuel },
  { key: 'metro', label: 'Metro', icon: Train },
  { key: 'bus', label: 'Bus', icon: Bus },
  { key: 'auto', label: 'Auto', icon: CarTaxiFront },
  { key: 'fees', label: 'Fees', icon: GraduationCap },
  { key: 'other', label: 'Other', icon: Tag },
];

export const DAILY_TEMPLATE_MAP = Object.fromEntries(
  DAILY_TEMPLATES.map((item) => [item.key, item])
);

export function getDailyTemplate(key) {
  return DAILY_TEMPLATE_MAP[String(key || '').trim().toLowerCase()] || DAILY_TEMPLATE_MAP.other;
}

