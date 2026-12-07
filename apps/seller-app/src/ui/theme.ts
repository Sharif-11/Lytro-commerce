import { StyleSheet } from 'react-native';

/** SELLER-APP-DESIGN §2.2: "B with A's calm". */
export const color = {
  primary: '#006b63',
  onPrimary: '#ffffff',
  headerFrom: '#0a5953',
  headerMid: '#0e7d74',
  headerTo: '#17a89e',
  primaryContainer: '#a6f2e6',
  onPrimaryContainer: '#00201d',
  secondaryContainer: '#cde8e3',
  onSecondaryContainer: '#06201c',
  accent: '#f2a516',
  onAccent: '#10201f',
  surface: '#f4fbf9',
  surfaceLowest: '#ffffff',
  surfaceLow: '#eef5f3',
  surfaceContainer: '#e8efed',
  onSurface: '#161d1c',
  onSurfaceVariant: '#3a4644',
  outline: '#6a7875',
  outlineVariant: '#bcc9c5',
  error: '#ba1a1a',
  errorContainer: '#ffdad6',
  notice: '#fff8e6',
  onNotice: '#4a3200',
} as const;

export const ui = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface },
  pad: { paddingHorizontal: 20, paddingTop: 24, gap: 14 },
  title: { fontSize: 24, fontWeight: '700', color: color.onSurface },
  lead: { fontSize: 15, lineHeight: 22, color: color.onSurfaceVariant },
  label: { fontSize: 14, fontWeight: '600', color: color.onSurface },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.outline,
    backgroundColor: color.surfaceLowest,
    paddingHorizontal: 14,
    fontSize: 18,
    color: color.onSurface,
  },
  error: { fontSize: 14, color: color.error },
  link: { fontSize: 15, fontWeight: '600', color: color.primary, paddingVertical: 10 },
});
