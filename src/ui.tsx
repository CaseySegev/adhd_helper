import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export const colors = {
  bg: '#FAFAF7',
  text: '#1F2933',
  muted: '#52606D',
  primary: '#2F6F5E',
  primaryText: '#FFFFFF',
  border: '#CBD2D9',
  card: '#FFFFFF',
  selected: '#DCEFE8',
};

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text style={[styles.buttonText, !primary && styles.buttonTextSecondary]}>{label}</Text>
    </Pressable>
  );
}

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>{title}</Text>
      {children}
    </View>
  );
}

export const textStyles = StyleSheet.create({
  body: { fontSize: 17, lineHeight: 25, color: colors.text, marginBottom: 16 },
  muted: { fontSize: 15, lineHeight: 22, color: colors.muted, marginBottom: 12 },
  warning: { fontSize: 15, lineHeight: 22, color: '#8A4B08', marginBottom: 12 },
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20, paddingTop: 64 },
  title: { fontSize: 26, fontWeight: '700', color: colors.text, marginBottom: 16 },
  button: {
    minHeight: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { fontSize: 17, fontWeight: '600', color: colors.primaryText },
  buttonTextSecondary: { color: colors.text },
});
