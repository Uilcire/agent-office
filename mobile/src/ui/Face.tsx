// A teammate's face: a smooth vector head on a tint of their signature color.
// Same drawings as the web app (shared/faces.ts).

import Svg, { Path } from 'react-native-svg';
import { View } from 'react-native';

import type { AvatarConfig } from '../../../shared/types';
import { normalizeAvatar } from '../../../shared/avatar';
import { characterLabel, faceShapes, faceTint, isCharacter } from '../../../shared/faces';

/** A look that may have been stored before teammates became characters. */
function safe(config: AvatarConfig): AvatarConfig {
  return config && isCharacter(config.character) ? config : normalizeAvatar(config, '');
}

export function characterName(config: AvatarConfig): string {
  return characterLabel(safe(config).character);
}

export function Avatar({ config, size = 40, ring }: { config: AvatarConfig; size?: number; ring?: string }) {
  const look = safe(config);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: faceTint(look.color),
        ...(ring ? { borderWidth: 2, borderColor: ring } : null),
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 64 64">
        {faceShapes(look.character, look.color).map((s, i) => (
          <Path
            key={i}
            d={s.d}
            fill={s.fill ?? 'none'}
            stroke={s.stroke ?? 'none'}
            strokeWidth={s.sw ?? 0}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}
