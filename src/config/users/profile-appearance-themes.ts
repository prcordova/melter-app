/**
 * Temas prontos do perfil (Aparência → modo Simples).
 *
 * Espelho de `melter/src/config/users/profile-appearance-themes.ts` — manter ids, nomes e cores iguais.
 * O servidor grava as cores do catálogo a partir de `profile.themePresetId` (liberado em todos os planos).
 */

export type ProfileThemeColors = {
  backgroundColor: string;
  cardColor: string;
  textColor: string;
  cardTextColor: string;
  likesColor: string;
  buttonBackgroundColor: string;
  buttonTextColor: string;
  statusMessageTextColor: string;
  statusMessageContainerBg: string;
  statusMessageBubbleBg: string;
};

export type ProfileThemePreset = {
  id: string;
  name: string;
  colors: ProfileThemeColors;
};

export const PROFILE_THEME_PRESETS = [
  {
    id: 'rosa-melter',
    name: 'Rosa Melter',
    colors: {
      backgroundColor: '#F0E7F5',
      cardColor: '#FFFFFF',
      textColor: '#230435',
      cardTextColor: '#230435',
      likesColor: '#E0245E',
      buttonBackgroundColor: '#B63385',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#230435',
      statusMessageContainerBg: '#FFFFFF',
      statusMessageBubbleBg: '#F7EEF9',
    },
  },
  {
    id: 'roxo-noturno',
    name: 'Roxo Noturno',
    colors: {
      backgroundColor: '#1A0B2E',
      cardColor: '#2D1650',
      textColor: '#F3E8FF',
      cardTextColor: '#F3E8FF',
      likesColor: '#F472B6',
      buttonBackgroundColor: '#A855F7',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#F3E8FF',
      statusMessageContainerBg: '#2D1650',
      statusMessageBubbleBg: '#3B1D66',
    },
  },
  {
    id: 'preto-dourado',
    name: 'Preto & Dourado',
    colors: {
      backgroundColor: '#0D0D0D',
      cardColor: '#1C1C1C',
      textColor: '#F5E6B8',
      cardTextColor: '#F5E6B8',
      likesColor: '#D4AF37',
      buttonBackgroundColor: '#D4AF37',
      buttonTextColor: '#0D0D0D',
      statusMessageTextColor: '#F5E6B8',
      statusMessageContainerBg: '#1C1C1C',
      statusMessageBubbleBg: '#262626',
    },
  },
  {
    id: 'branco-minimal',
    name: 'Branco Minimal',
    colors: {
      backgroundColor: '#FFFFFF',
      cardColor: '#F4F4F5',
      textColor: '#18181B',
      cardTextColor: '#18181B',
      likesColor: '#EF4444',
      buttonBackgroundColor: '#18181B',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#18181B',
      statusMessageContainerBg: '#F4F4F5',
      statusMessageBubbleBg: '#FFFFFF',
    },
  },
  {
    id: 'azul-oceano',
    name: 'Azul Oceano',
    colors: {
      backgroundColor: '#E6F4FB',
      cardColor: '#FFFFFF',
      textColor: '#0B3954',
      cardTextColor: '#0B3954',
      likesColor: '#F43F5E',
      buttonBackgroundColor: '#0E7490',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#0B3954',
      statusMessageContainerBg: '#FFFFFF',
      statusMessageBubbleBg: '#D6EEF8',
    },
  },
  {
    id: 'vermelho-rubi',
    name: 'Vermelho Rubi',
    colors: {
      backgroundColor: '#2A0A10',
      cardColor: '#4A121D',
      textColor: '#FFE4E8',
      cardTextColor: '#FFE4E8',
      likesColor: '#FB7185',
      buttonBackgroundColor: '#E11D48',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#FFE4E8',
      statusMessageContainerBg: '#4A121D',
      statusMessageBubbleBg: '#5C1825',
    },
  },
  {
    id: 'verde-esmeralda',
    name: 'Verde Esmeralda',
    colors: {
      backgroundColor: '#ECFDF5',
      cardColor: '#FFFFFF',
      textColor: '#064E3B',
      cardTextColor: '#064E3B',
      likesColor: '#E11D48',
      buttonBackgroundColor: '#059669',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#064E3B',
      statusMessageContainerBg: '#FFFFFF',
      statusMessageBubbleBg: '#D1FAE5',
    },
  },
  {
    id: 'lilas-pastel',
    name: 'Lilás Pastel',
    colors: {
      backgroundColor: '#F5F0FF',
      cardColor: '#FFFFFF',
      textColor: '#3B2A63',
      cardTextColor: '#3B2A63',
      likesColor: '#EC4899',
      buttonBackgroundColor: '#8B5CF6',
      buttonTextColor: '#FFFFFF',
      statusMessageTextColor: '#3B2A63',
      statusMessageContainerBg: '#FFFFFF',
      statusMessageBubbleBg: '#EDE4FF',
    },
  },
] as const satisfies readonly ProfileThemePreset[];

export type ProfileThemePresetId = (typeof PROFILE_THEME_PRESETS)[number]['id'];

export const PROFILE_THEME_COLOR_KEYS = Object.keys(
  PROFILE_THEME_PRESETS[0].colors
) as Array<keyof ProfileThemeColors>;
