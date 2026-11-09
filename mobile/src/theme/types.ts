import { type Spacing } from './tokens/spacing';
import { type Typography } from './tokens/typography';
import { type Radius } from './tokens/radius';
import { type Shadows } from './tokens/shadows';
import { type Animation } from './tokens/animation';
import { type ColorPalette } from './tokens/colors';

/**
 * Semantic color structure.
 * These are the names components use — never raw palette values.
 */
export interface SemanticColors {
  background: {
    primary:   string;
    secondary: string;
    card:      string;
    overlay:   string;
    muted:     string;
  };
  glass: {
    background: string;
    border:     string;
    highlight:  string;
    activeTab:  string;
  };
  text: {
    primary:   string;
    secondary: string;
    muted:     string;
    inverse:   string;
    link:      string;
  };
  border: {
    default:  string;
    strong:   string;
    focus:    string;
  };
  primary: {
    default:  string;
    hover:    string;
    pressed:  string;
    subtle:   string;
    contrast: string;  // text on primary bg
  };
  status: {
    success:        string;
    successSubtle:  string;
    error:          string;
    errorSubtle:    string;
    warning:        string;
    warningSubtle:  string;
    info:           string;
    infoSubtle:     string;
    unread:         string;
    unreadSubtle:   string;
    online:         string;
    offline:        string;
  };
  role: {
    superAdmin:       string;
    superAdminSubtle: string;
    admin:            string;
    adminSubtle:      string;
    customer:         string;
    customerSubtle:   string;
  };
  badge: {
    purple:       string;
    purpleSubtle: string;
    amber:        string;
    amberSubtle:  string;
    blue:         string;
    blueSubtle:   string;
    green:        string;
    greenSubtle:  string;
    pink:         string;
    pinkSubtle:   string;
    teal:         string;
    tealSubtle:   string;
  };
  input: {
    background:  string;
    border:      string;
    placeholder: string;
  };
  palette: ColorPalette;
}

/**
 * Full theme shape — what useTheme() returns.
 */
export interface Theme {
  mode:        'light' | 'dark';
  colors:      SemanticColors;
  palette:     ColorPalette;
  spacing:     Spacing;
  typography:  Typography;
  radius:      Radius;
  shadows:     Shadows;
  animation:   Animation;
}
