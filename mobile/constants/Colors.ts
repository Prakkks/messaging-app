/**
 * Scaffold compatibility shim.
 * The old Expo template scaffold imports from here.
 * We re-export our theme values so scaffold files don't break
 * without needing to refactor every scaffold screen immediately.
 *
 * ⚠️  Do not add new consumers of this file.
 *     Use useTheme() from src/theme instead.
 */
import { colors } from '../src/theme/tokens/colors';

const Colors = {
  light: {
    text:             colors.slate[900],
    background:       colors.white,
    tint:             colors.blue[600],
    tabIconDefault:   colors.slate[400],
    tabIconSelected:  colors.blue[600],
  },
  dark: {
    text:             colors.white,
    background:       colors.slate[950],
    tint:             colors.blue[500],
    tabIconDefault:   colors.slate[500],
    tabIconSelected:  colors.blue[500],
  },
} as const;

export default Colors;
