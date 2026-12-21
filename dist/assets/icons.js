// hand-drawn icon set: 24x24, currentColor, 1.6 round stroke (2 for emphasis). no icon library.
const svg = (d, w = 1.6) => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icons = {
  back: svg('<path d="M14.5 5.5 8 12l6.5 6.5"/>'),
  close: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 2),
  mic: svg('<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>'),
  stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z"/>'),
  tag: svg('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z"/><circle cx="8" cy="8" r="1.4"/>'),
  search: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>'),
  trash: svg('<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13h9l1-13"/>'),
  comment: svg('<path d="M4.5 5.5h15v10h-8l-4.5 3.5v-3.5h-2.5z"/>'),
  upload: svg('<path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M5 15.5v4h14v-4"/>'),
  grip: svg('<circle cx="9" cy="7" r=".6"/><circle cx="15" cy="7" r=".6"/><circle cx="9" cy="12" r=".6"/><circle cx="15" cy="12" r=".6"/><circle cx="9" cy="17" r=".6"/><circle cx="15" cy="17" r=".6"/>', 2),
  arrow: svg('<path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/>'),
  doc: svg('<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M9 12.5h6M9 16h6"/>'),
  folder: svg('<path d="M3.5 6.5a1 1 0 0 1 1-1h4.5l2 2h8.5a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 2),
  menu: svg('<path d="M4.5 7h15M4.5 12h15M4.5 17h15"/>'),
  download: svg('<path d="M12 4.5V15M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'),
};
