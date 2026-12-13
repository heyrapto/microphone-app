import { StyleSheet, Text, View } from 'react-native';

interface LevelMeterProps {
  level: number;
  peakDb: number;
  clipping: boolean;
  isLive: boolean;
}

const SEGMENTS = 24;

export function LevelMeter({ level, peakDb, clipping, isLive }: LevelMeterProps) {
  const activeCount = isLive ? Math.round(Math.min(Math.max(level, 0), 1) * SEGMENTS) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>INPUT LEVEL</Text>
        <View style={styles.badges}>
          {isLive && clipping && (
            <View style={styles.clipBadge}>
              <Text style={styles.clipText}>LIMITER</Text>
            </View>
          )}
          <Text style={styles.dbText}>
            {isLive ? `${Math.max(-60, Math.round(peakDb))} dB` : '-- dB'}
          </Text>
        </View>
      </View>

      <View style={styles.barRow}>
        {Array.from({ length: SEGMENTS }).map((_, index) => {
          const isLit = index < activeCount;
          const ratio = (index + 1) / SEGMENTS;
          const litColor =
            ratio > 0.85 ? '#F43F5E' : ratio > 0.65 ? '#F59E0B' : '#A855F7';

          return (
            <View
              key={index}
              style={[
                styles.segment,
                {
                  backgroundColor: isLit ? litColor : 'rgba(255, 255, 255, 0.1)',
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
  label: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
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
  dbText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 12,
    fontWeight: '600',
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    padding: 6,
    borderRadius: 10,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  segment: {
    flex: 1,
    height: '100%',
    borderRadius: 3,
  },
});
