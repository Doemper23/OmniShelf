import { Platform } from 'react-native';

/** "Library at night": walnut shelves, cream paper, brass details. */
export const colors = {
  wall: '#1F150E',
  wallLight: '#2B1D14',
  card: '#33241A',
  cardBorder: '#4A3526',
  plankTop: '#A0693A',
  plankMid: '#7A4B26',
  plankBottom: '#4E2E16',
  plankShadow: 'rgba(0,0,0,0.45)',
  paper: '#F5EBDD',
  paperDim: '#CDBBA5',
  muted: '#8F7A66',
  brass: '#C9A227',
  brassDark: '#8C6F14',
  danger: '#D9644A',
  success: '#7FB069',
};

export const fonts = {
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, "Times New Roman", serif' }),
};

export const space = (n: number) => n * 4;
