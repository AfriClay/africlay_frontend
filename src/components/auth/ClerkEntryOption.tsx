import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { clerkEnabled } from '../../config/clerk';
import { theme } from '../../theme';
import { Button } from '../ui/Button';

type Props = {
  mode: 'signIn' | 'signUp';
  onPress: () => void;
};

export const ClerkEntryOption = ({ mode, onPress }: Props) => {
  if (!clerkEnabled) return null;
  const label = mode === 'signUp' ? 'More ways to create an account' : 'More ways to sign in';
  return <View style={styles.group}>
    <Button fullWidth variant="outline" onPress={onPress}
      accessibilityLabel={label}>
      {label}
    </Button>
    <View style={styles.divider} accessibilityLabel="Or use your AfriClay password">
      <View style={styles.line} />
      <Text style={styles.dividerText}>{mode === 'signUp' ? 'or register with email' : 'or use your AfriClay password'}</Text>
      <View style={styles.line} />
    </View>
  </View>;
};

const styles = StyleSheet.create({
  group: { width: '100%', gap: theme.spacing.md, marginBottom: theme.spacing.lg },
  divider: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  line: { height: 1, flex: 1, backgroundColor: theme.colors.border },
  dividerText: { color: theme.colors.muted, fontSize: 13, textAlign: 'center' },
});
