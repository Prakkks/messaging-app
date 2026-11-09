/**
 * logout.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized double-confirmation logout guard.
 * Prevents accidental logouts by requiring the user to confirm twice before
 * terminating the session.
 */

import { Alert } from 'react-native';

export function confirmTwoStepLogout(onConfirmLogout: () => Promise<void> | void): void {
  // Step 1: Initial logout prompt
  Alert.alert(
    'Log Out',
    'Are you sure you want to log out of your account?',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          // Step 2: Second confirmation prompt (strict 2-step verification)
          Alert.alert(
            'Confirm Log Out',
            'You will need to sign in with your credentials again to access your account. Do you wish to proceed?',
            [
              { text: 'Go Back', style: 'cancel' },
              {
                text: 'Yes, Log Out',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await onConfirmLogout();
                  } catch (err) {
                    console.warn('[Logout] Error during sign-out:', err);
                  }
                },
              },
            ],
          );
        },
      },
    ],
  );
}

