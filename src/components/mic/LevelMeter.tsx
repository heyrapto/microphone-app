import { StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

interface LevelMeterProps {
  level: number;
  peakDb: number;
  clipping: boolean;
  isLive: boolean;
}

const SEGMENTS = 24;

export function LevelMeter({ level, peakDb, clipping, isLive }: LevelMeterProps) {
  const theme = useTheme();
  const activeCount = isLive ? Math.round(Math.min(Math.max(level, 0), 1) * SEGMENTS) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <ThemedText type="smallBold" themeColor="textSecondary">
          INPUT LEVEL
        </ThemedText>
        <View style={styles.badges}>
          {isLive && clipping && (
            <View style={styles.clipBadge}>
              <Text style={styles.clipText}>LIMITER</Text>
            </View>
          )}
          <ThemedText type="code" themeColor="textSecondary">
            {isLive ? `${Math.max(-60, Math.round(peakDb))} dB` : '-- dB'}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.barRow, { backgroundColor: theme.background }]}>
        {Array.from({ length: SEGMENTS }).map((_, index) => {
          const isLit = index < activeCount;
          const ratio = (index + 1) / SEGMENTS;
          const litColor =
            ratio > 0.85 ? '#EF4444' : ratio > 0.65 ? '#F59E0B' : '#22C55E';

          return (
            <View
              key={index}
              style={[
                styles.segment,
                {
                  backgroundColor: isLit ? litColor : theme.backgroundSelected,
                },
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clipBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  clipText: {
    color: '#111827',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    padding: 6,
    borderRadius: 10,
    height: 28,
  },
  segment: {
    flex: 1,
    height: '100%',
    borderRadius: 3,
  },
});
