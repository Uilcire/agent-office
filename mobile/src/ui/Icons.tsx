// Ported from the web app's src/components/Icons.tsx (same drawings, react-native-svg).
import type { ReactNode } from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "../ui/theme";

function Icon({ children, size = 22, color = colors.ink }: { children: ReactNode; size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

type Props = { size?: number; color?: string };

export const OfficeIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M3 21h18" />
    <Path d="M5 21V8l7-4 7 4v13" />
    <Path d="M9 21v-5h6v5" />
    <Path d="M9 10h.01M15 10h.01M9 13.5h.01M15 13.5h.01" />
  </Icon>
);

export const ChatIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z" />
    <Path d="M8.5 12h.01M12 12h.01M15.5 12h.01" />
  </Icon>
);

export const GearIcon = (p: Props) => (
  <Icon {...p}>
    <Circle cx="12" cy="12" r="3" />
    <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Icon>
);

export const PlusIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M12 5v14M5 12h14" />
  </Icon>
);

export const SendIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M12 19V5" />
    <Path d="M5.5 11.5 12 5l6.5 6.5" />
  </Icon>
);

export const MicIcon = (p: Props) => (
  <Icon {...p}>
    <Rect x="9" y="3" width="6" height="11" rx="3" />
    <Path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
    <Path d="M12 17.5V21" />
  </Icon>
);

export const KeyboardIcon = (p: Props) => (
  <Icon {...p}>
    <Rect x="2.5" y="6" width="19" height="12" rx="2" />
    <Path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8 14h8" />
  </Icon>
);

export const StopIcon = (p: Props) => (
  <Icon {...p}>
    <Rect x="7" y="7" width="10" height="10" rx="2" fill={p.color ?? colors.ink} />
  </Icon>
);

export const BackIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M15 5l-7 7 7 7" />
  </Icon>
);

export const CloseIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M6 6l12 12M18 6 6 18" />
  </Icon>
);

export const PencilIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 3L8 18.5 4 20Z" />
    <Path d="M14.5 6l3 3" />
  </Icon>
);

export const BroomIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M19.5 3.5 13 10" />
    <Path d="M10.5 8.5l5 5-2 2c-2.5 2.5-6 4-9.5 4.5 1-2 1.5-3.500 1.500-5.500 0-2 2-3 5-6Z" />
    <Path d="M8 16.500l1.500 1.500" />
  </Icon>
);

export const DiceIcon = (p: Props) => (
  <Icon {...p}>
    <Rect x="4" y="4" width="16" height="16" rx="4" />
    <Path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01" />
  </Icon>
);

export const ChevronLeft = (p: Props) => (
  <Icon {...p}>
    <Path d="M14 6l-6 6 6 6" />
  </Icon>
);

export const ChevronRight = (p: Props) => (
  <Icon {...p}>
    <Path d="M10 6l6 6-6 6" />
  </Icon>
);

export const PlayIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M8 5.5v13l10-6.500z" fill={p.color ?? colors.ink} />
  </Icon>
);

export const PauseIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill={p.color ?? colors.ink} stroke="none" />
  </Icon>
);

export const TeamIcon = (p: Props) => (
  <Icon {...p}>
    <Circle cx="9" cy="9" r="3.200" />
    <Path d="M3 19c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500" />
    <Path d="M15.500 6.200a3 3 0 0 1 0 5.600M17.500 14c2.100.700 3.500 2.500 3.500 5" />
  </Icon>
);

export const TrashIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.800 12.500h9.400L17.500 7" />
  </Icon>
);

export const FileIcon = (p: Props) => (
  <Icon {...p}>
    <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <Path d="M14 3v5h5" />
    <Path d="M9 13h6M9 17h4" />
  </Icon>
);
