import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import { colors } from '@/theme';

/** The wooden board items stand on. */
export function Plank() {
  return (
    <View>
      <LinearGradient
        colors={[colors.plankTop, colors.plankMid, colors.plankBottom]}
        locations={[0, 0.35, 1]}
        style={styles.plank}
      >
        <View style={styles.grain} />
        <View style={[styles.grain, { top: 9, opacity: 0.12, left: '30%' }]} />
      </LinearGradient>
      <LinearGradient colors={[colors.plankShadow, 'transparent']} style={styles.shadow} />
    </View>
  );
}

const styles = StyleSheet.create({
  plank: {
    height: 16,
    borderRadius: 2,
    borderTopWidth: 1,
    borderTopColor: '#B98250',
    overflow: 'hidden',
  },
  grain: {
    position: 'absolute',
    top: 5,
    left: '8%',
    right: '12%',
    height: 1,
    backgroundColor: '#000',
    opacity: 0.15,
  },
  shadow: { height: 10 },
});
