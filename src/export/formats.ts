export type Format = '9:16' | '4:5' | '1:1' | '16:9';

export const FORMATS: Record<Format, { width: number; height: number; hint: string }> = {
  '9:16': { width: 1080, height: 1920, hint: 'Reels, Stories' },
  '4:5': { width: 1080, height: 1350, hint: 'Insta feed' },
  '1:1': { width: 1080, height: 1080, hint: 'Square post' },
  '16:9': { width: 1920, height: 1080, hint: 'Landscape' },
};
