import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG AA color contrast tokens', () => {
  const textPairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
    { label: 'Primary text on surface', fg: '#111A33', bg: '#FFFFFF', min: 4.5 },
    { label: 'Primary text on canvas', fg: '#111A33', bg: '#F4F6FB', min: 4.5 },
    { label: 'Muted text on surface', fg: '#54607F', bg: '#FFFFFF', min: 4.5 },
    { label: 'Muted text on canvas', fg: '#54607F', bg: '#F4F6FB', min: 4.5 },
    { label: 'White text on primary button (#2457D6)', fg: '#FFFFFF', bg: '#2457D6', min: 4.5 },
    { label: 'White text on violet gradient end (#5B3FD0)', fg: '#FFFFFF', bg: '#5B3FD0', min: 4.5 },
    { label: 'Primary link on surface', fg: '#2457D6', bg: '#FFFFFF', min: 4.5 },
    { label: 'Success text on success soft tile', fg: '#1F7A4D', bg: '#E5F5EC', min: 4.5 },
    { label: 'Warning text on warning soft tile', fg: '#8A5A00', bg: '#FFF3D6', min: 4.5 },
    { label: 'Danger text on danger soft tile', fg: '#B42318', bg: '#FDECEA', min: 4.5 },
    { label: 'Info text on info soft tile', fg: '#1D5FA8', bg: '#E7EFF9', min: 4.5 },
    { label: 'Violet text on violet soft tile', fg: '#5B3FD0', bg: '#EEE9FD', min: 4.5 },
    { label: 'Sidebar primary text on #0F1B3D', fg: '#E6EAF7', bg: '#0F1B3D', min: 4.5 },
    { label: 'Sidebar primary text on #1B2A63', fg: '#E6EAF7', bg: '#1B2A63', min: 4.5 },
    { label: 'Sidebar muted text on #0F1B3D', fg: '#A9B4D6', bg: '#0F1B3D', min: 4.5 },
    { label: 'Sidebar muted text on #1B2A63', fg: '#A9B4D6', bg: '#1B2A63', min: 4.5 },
    { label: 'Placeholder text (#54607F) on input surface', fg: '#54607F', bg: '#FFFFFF', min: 4.5 },
    { label: 'Placeholder text (#54607F) on canvas search', fg: '#54607F', bg: '#F4F6FB', min: 4.5 },
    { label: 'Primary heading on soft blue stat tile', fg: '#111A33', bg: '#F4F8FF', min: 4.5 },
    { label: 'Muted sublabel on soft blue stat tile', fg: '#54607F', bg: '#F4F8FF', min: 4.5 },
    { label: 'Primary heading on soft green stat tile', fg: '#111A33', bg: '#F2FBF6', min: 4.5 },
    { label: 'Primary heading on soft violet stat tile', fg: '#111A33', bg: '#F7F4FF', min: 4.5 },
    { label: 'Primary heading on soft amber stat tile', fg: '#111A33', bg: '#FFF9ED', min: 4.5 },
  ];

  const uiPairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
    { label: 'Input border on white surface', fg: '#75809C', bg: '#FFFFFF', min: 3.0 },
    { label: 'Input border on canvas', fg: '#75809C', bg: '#F4F6FB', min: 3.0 },
    { label: 'Focus ring (#2457D6) on white', fg: '#2457D6', bg: '#FFFFFF', min: 3.0 },
    { label: 'Focus ring (#2457D6) on canvas', fg: '#2457D6', bg: '#F4F6FB', min: 3.0 },
    { label: 'Focus ring (#FFFFFF or #E6EAF7) on dark sidebar', fg: '#E6EAF7', bg: '#1B2A63', min: 3.0 },
  ];

  const darkTextPairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
    { label: 'Dark mode primary text on surface', fg: '#EDF1FA', bg: '#131C31', min: 4.5 },
    { label: 'Dark mode primary text on canvas', fg: '#EDF1FA', bg: '#0B1120', min: 4.5 },
    { label: 'Dark mode muted text on surface', fg: '#A9B6D6', bg: '#131C31', min: 4.5 },
    { label: 'Dark mode muted text on canvas', fg: '#A9B6D6', bg: '#0B1120', min: 4.5 },
    { label: 'Dark mode link text on surface', fg: '#7CA5FF', bg: '#131C31', min: 4.5 },
    { label: 'Dark mode success badge text', fg: '#6EE7A8', bg: '#103224', min: 4.5 },
    { label: 'Dark mode warning badge text', fg: '#FCD36A', bg: '#3B2908', min: 4.5 },
    { label: 'Dark mode danger badge text', fg: '#FCA5A5', bg: '#3D1419', min: 4.5 },
    { label: 'Dark mode info badge text', fg: '#7CC2FF', bg: '#132A4A', min: 4.5 },
    { label: 'Dark mode violet badge text', fg: '#B69EFF', bg: '#261C47', min: 4.5 },
    { label: 'Dark mode danger solid button text', fg: '#FFFFFF', bg: '#B42318', min: 4.5 },
    { label: 'Dark mode blue stat tile text', fg: '#EDF1FA', bg: '#12203B', min: 4.5 },
    { label: 'Dark mode green stat tile text', fg: '#EDF1FA', bg: '#0E2920', min: 4.5 },
    { label: 'Dark mode violet stat tile text', fg: '#EDF1FA', bg: '#1D1838', min: 4.5 },
    { label: 'Dark mode amber stat tile text', fg: '#EDF1FA', bg: '#2E210A', min: 4.5 },
  ];

  const darkUiPairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
    { label: 'Dark mode input border on surface', fg: '#7889B4', bg: '#131C31', min: 3.0 },
    { label: 'Dark mode input border on canvas', fg: '#7889B4', bg: '#0B1120', min: 3.0 },
    { label: 'Dark mode focus ring on surface', fg: '#7CA5FF', bg: '#131C31', min: 3.0 },
    { label: 'Dark mode focus ring on canvas', fg: '#7CA5FF', bg: '#0B1120', min: 3.0 },
  ];

  const highContrastPairs: Array<{ label: string; fg: string; bg: string; min: number }> = [
    { label: 'HC Light primary text on surface', fg: '#0A0F1F', bg: '#FFFFFF', min: 7.0 },
    { label: 'HC Light muted text on surface', fg: '#1F2A44', bg: '#FFFFFF', min: 7.0 },
    { label: 'HC Light primary link on surface', fg: '#143AA3', bg: '#FFFFFF', min: 7.0 },
    { label: 'HC Light white on primary button', fg: '#FFFFFF', bg: '#143AA3', min: 7.0 },
    { label: 'HC Light white on violet gradient end', fg: '#FFFFFF', bg: '#3F249E', min: 7.0 },
    { label: 'HC Light success text on soft tile', fg: '#0F5332', bg: '#E5F5EC', min: 7.0 },
    { label: 'HC Light warning text on soft tile', fg: '#613D00', bg: '#FFF3D6', min: 7.0 },
    { label: 'HC Light danger text on soft tile', fg: '#8E1810', bg: '#FDECEA', min: 7.0 },
    { label: 'HC Light info text on soft tile', fg: '#11437A', bg: '#E7EFF9', min: 7.0 },
    { label: 'HC Light input border on surface', fg: '#111A33', bg: '#FFFFFF', min: 4.5 },
    { label: 'HC Light card border on surface', fg: '#2C3958', bg: '#FFFFFF', min: 4.5 },
    { label: 'HC Dark primary text on surface', fg: '#FFFFFF', bg: '#0B1120', min: 7.0 },
    { label: 'HC Dark muted text on surface', fg: '#DCE4F7', bg: '#0B1120', min: 7.0 },
    { label: 'HC Dark link text on surface', fg: '#9EC0FF', bg: '#0B1120', min: 7.0 },
    { label: 'HC Dark success badge text', fg: '#8BF5BD', bg: '#0B291D', min: 7.0 },
    { label: 'HC Dark warning badge text', fg: '#FFE082', bg: '#2E1F05', min: 7.0 },
    { label: 'HC Dark danger badge text', fg: '#FFC2C2', bg: '#330D12', min: 7.0 },
    { label: 'HC Dark info badge text', fg: '#9ED3FF', bg: '#0D223D', min: 7.0 },
    { label: 'HC Dark card border on surface', fg: '#8FA2CC', bg: '#0B1120', min: 4.5 },
    { label: 'HC Dark input border on surface', fg: '#C4D2F0', bg: '#0B1120', min: 4.5 },
    { label: 'HC Sidebar text on #0F1B3D', fg: '#FFFFFF', bg: '#0F1B3D', min: 7.0 },
    { label: 'HC Sidebar muted text on #0F1B3D', fg: '#DCE4FA', bg: '#0F1B3D', min: 7.0 },
  ];

  for (const pair of [...textPairs, ...uiPairs, ...darkTextPairs, ...darkUiPairs, ...highContrastPairs]) {
    it(`${pair.label} meets >= ${pair.min}:1`, () => {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(ratio, `${pair.label} ratio=${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(pair.min);
    });
  }
});
