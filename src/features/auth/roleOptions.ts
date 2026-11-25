import type { AppRole } from './authService';

export type RoleOption = {
  role: AppRole;
  label: string;
  icon: string;
  cta: string;
  summary: string;
  heading: string;
  perks: string[];
};

export const ROLE_OPTIONS: RoleOption[] = [
  {
    role: 'buyer',
    label: 'Buyer',
    icon: '🔍',
    cta: 'Buy land',
    summary: 'Browse verified listings, chat and call owners in-app.',
    heading: 'Create your buyer account',
    perks: ['Browse land listings near you', 'Message and call sellers without sharing your number'],
  },
  {
    role: 'seller',
    label: 'Seller',
    icon: '🏷️',
    cta: 'Sell your land',
    summary: 'List your property with photos, price and location.',
    heading: 'Start selling on LandConnect',
    perks: ['Create and manage property listings', 'Talk to interested buyers privately in-app'],
  },
  {
    role: 'broker',
    label: 'Broker',
    icon: '🤝',
    cta: 'Join as a broker',
    summary: 'Manage listings for clients and connect with buyers.',
    heading: 'Register as a broker',
    perks: ['List and manage properties for your clients', 'Coordinate buyers and sellers through chat and calls'],
  },
];

export function parseRole(value: unknown): AppRole {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw === 'seller' || raw === 'broker' ? raw : 'buyer';
}

export function getRoleOption(role: AppRole): RoleOption {
  return ROLE_OPTIONS.find((option) => option.role === role) ?? ROLE_OPTIONS[0];
}
