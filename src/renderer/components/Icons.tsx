/** Small stroke icons drawn for this app. All take the current text colour. */
type IconProps = { size?: number };

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

export const SearchIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
);
export const PlusIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);
export const MicIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>
);
export const ArrowUpIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)} strokeWidth={2.2}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
);
export const StopIcon = ({ size = 14 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor" /></svg>
);
export const SettingsIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><rect x="4" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" /><path d="M16.75 13.5v6.5M13.5 16.75H20" /></svg>
);
export const MinimizeIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)} strokeWidth={1.4}><path d="M5 12h14" /></svg>
);
export const MaximizeIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)} strokeWidth={1.4}><rect x="5.5" y="5.5" width="13" height="13" rx="1.5" /></svg>
);
export const CloseIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)} strokeWidth={1.4}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const FolderIcon = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /></svg>
);
export const TrashIcon = ({ size = 15 }: IconProps) => (
  <svg {...base(size)}><path d="M4.5 7h15M9.5 7V5h5v2M6.5 7l1 12h9l1-12" /></svg>
);
export const ChevronIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}><path d="m9 6 6 6-6 6" /></svg>
);

export const PinIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)} strokeWidth={1.6}><path d="M9 4h6l-1 5 3 3v1H7v-1l3-3-1-5z" /><path d="M12 13v7" /></svg>
);

export const HiveIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M8 2.5l4 2.3v4.6L8 11.7 4 9.4V4.8z" /><path d="M16 2.5l4 2.3v4.6l-4 2.3-4-2.3V4.8z" /><path d="M12 12.3l4 2.3v4.6l-4 2.3-4-2.3v-4.6z" /></svg>
);

export const CaretDownIcon = ({ size = 14 }: IconProps) => (
  <svg {...base(size)} strokeWidth={2}><path d="m6 9 6 6 6-6" /></svg>
);
export const LibraryIcon = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M4.5 4.5h3v15h-3zM10 4.5h3v15h-3zM15.5 5.2l2.9-.8 3.1 14.5-2.9.8z" /></svg>
);
export const GridIcon = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><rect x="4" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" /></svg>
);
export const ListIcon = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}><path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" /></svg>
);
