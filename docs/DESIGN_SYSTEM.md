# Speakwell design system

The Speakwell waveform, name and Geist typography remain. The recorder now echoes the waveform on the landing page. Its idle bars are a fixed ornament around the microphone. During capture a canvas shows real sample amplitude. Audio is played with browser controls to preserve native seeking, keyboard and accessibility behavior.

## Tokens and layout

- Shared light and dark values in src/app/style.css use paper, ink, fog, muted and rule. The notebook layer in src/app/notebook.css defines the surface, accent, focus color, spacing unit, gutter, radius, shadow, type and interaction tokens. Ink and paper invert in dark mode.
- The desktop layout reserves 244 pixels for navigation and a 780 pixel reading column. The rail collapses to 76 pixels. Below 961 pixels a modal navigation drawer replaces the wide scrolling strip. It uses native focus trapping, Escape dismissal and labeled controls.
- Use Geist medium for actions, tighter heading tracking, 14 pixel controls, 17 pixel transcript text with 1.8 line height and tabular time values. Keep metadata secondary and paragraphs within 74 characters.
- Use short 125 ms interaction feedback, 170 ms disclosure motion, 210 ms page reveals and 240 ms sidebar changes. Reduced motion disables nonessential CSS transitions and animations. Live audio visualization remains data driven.
- Tasks use native checkboxes and inline editing. Destructive confirmations, select menus and tooltips retain browser behavior. Their animations are platform-dependent. The design avoids adding timing delays before navigation.

## Visual evidence

See docs/screens/before and docs/screens/after for full-page PNGs at 390 and 1440. Review also measures document overflow at all six requested widths. The sample memos are isolated browser test input. No demonstration content is shipped in the notebook.