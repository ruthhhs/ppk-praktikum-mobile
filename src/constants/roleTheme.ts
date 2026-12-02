import { colors, palette } from '@/constants/theme';

export type RoleKey = 'aslab' | 'asprak' | 'praktikan';

export const ROLE_THEME: Record<
  RoleKey,
  {
    label: string;
    headerBg: string;
    headerText: string;
    chipBg: string;
    chipText: string;
  }
> = {
  aslab: {
    label: 'Asisten Laboratorium',
    headerBg: palette.teal[30],
    headerText: colors.bg,
    chipBg: palette.teal[70],
    chipText: palette.teal[30],
  },
  asprak: {
    label: 'Asisten Praktikum',
    headerBg: palette.pink[40],
    headerText: colors.bg,
    chipBg: palette.pink[80],
    chipText: palette.pink[30],
  },
  praktikan: {
    label: 'Praktikan',
    headerBg: palette.teal[80],
    headerText: palette.teal[30],
    chipBg: palette.teal[95],
    chipText: palette.teal[30],
  },
};

export function toRoleKey(role?: string): RoleKey {
  if (role === 'aslab') return 'aslab';
  if (role === 'asprak' || role === 'asisten') return 'asprak';
  return 'praktikan';
}
