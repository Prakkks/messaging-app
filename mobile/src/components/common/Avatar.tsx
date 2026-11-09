import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { getInitials, resolveAvatarUrl } from '../../utils/formatters';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface AvatarProps {
  uri?: string;
  avatarKey?: string;
  name?: string;
  initials?: string;
  size?: AvatarSize | number;
  online?: boolean;
  backgroundColor?: string;
  textColor?: string;
  accessibilityLabel?: string;
  borderRadius?: number;
}

const SIZE_PX: Record<AvatarSize, number> = { xs: 24, sm: 32, md: 44, lg: 56, xl: 80 };
const FONT_RATIO = 0.38;
const BADGE_SIZE: Record<AvatarSize, number> = { xs: 7, sm: 9, md: 11, lg: 14, xl: 18 };

export const Avatar = React.memo(function Avatar({
  uri,
  avatarKey,
  name,
  initials,
  size = 'md',
  online,
  backgroundColor,
  textColor,
  accessibilityLabel,
  borderRadius,
}: AvatarProps) {
  const { colors, radius, typography } = useTheme();
  const [imageError, setImageError] = useState(false);

  const dim = typeof size === 'number' ? size : SIZE_PX[size] ?? 44;
  const badgeDim = typeof size === 'number' ? Math.round(size * 0.25) : BADGE_SIZE[size] ?? 11;

  const rawUrl = avatarKey ?? uri;
  const resolvedUrl = resolveAvatarUrl(rawUrl);

  useEffect(() => {
    setImageError(false);
  }, [rawUrl]);

  const displayInitials = initials ?? (name ? getInitials(name) : '?');
  const showImage = Boolean(resolvedUrl && !imageError);

  const circleRadius = borderRadius !== undefined ? borderRadius : radius.full;

  return (
    <View style={{ width: dim, height: dim, position: 'relative' }}>
      <View
        style={[
          styles.circle,
          {
            width: dim,
            height: dim,
            borderRadius: circleRadius,
            backgroundColor: backgroundColor ?? colors.primary.subtle,
          },
        ]}
        accessibilityLabel={accessibilityLabel ?? name}
        accessibilityRole="image"
      >
        {showImage ? (
          <Image
            source={{ uri: resolvedUrl! }}
            style={[StyleSheet.absoluteFill, { borderRadius: circleRadius }]}
            resizeMode="cover"
            resizeMethod="resize"
            fadeDuration={0}
            onError={() => setImageError(true)}
          />
        ) : (
          <Text
            style={{
              fontSize: Math.round(dim * FONT_RATIO),
              color: textColor ?? colors.primary.default,
              fontFamily: typography.fontFamily.bold,
            }}
          >
            {displayInitials}
          </Text>
        )}
      </View>

      {online !== undefined ? (
        <View
          style={{
            position: 'absolute',
            bottom: 0,
            right: 0,
            width: badgeDim,
            height: badgeDim,
            borderRadius: radius.full,
            backgroundColor: online ? colors.status.success : colors.border.default,
            borderWidth: 2,
            borderColor: colors.background.primary,
          }}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
