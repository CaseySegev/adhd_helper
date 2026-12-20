import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { estimateFromRatio, ratioFromEstimate } from './breakdown';
import { colors } from './ui';

// A simple slider for a step's time. It snaps to 5-minute intervals.
// (Built here, without a library, so it works with the app as it is.)
export default function TimeSlider({
  minutes,
  onChange,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  widthRef.current = width;

  const pan = useMemo(() => {
    const setFrom = (x: number) => {
      if (widthRef.current <= 0) return;
      onChangeRef.current(estimateFromRatio(x / widthRef.current));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false, // keep the drag, even inside a scrolling list
      onPanResponderGrant: (e) => setFrom(e.nativeEvent.locationX),
      onPanResponderMove: (e) => setFrom(e.nativeEvent.locationX),
    });
  }, []);

  const ratio = ratioFromEstimate(minutes);

  return (
    <View
      style={styles.hitArea}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="adjustable"
      accessibilityLabel="Time for this step"
      accessibilityValue={{ text: `${minutes} minutes` }}
      {...pan.panHandlers}
    >
      {/* children ignore touches, so positions are always measured on the whole bar */}
      <View style={styles.track} pointerEvents="none" />
      <View style={[styles.fill, { width: ratio * width }]} pointerEvents="none" />
      <View style={[styles.thumb, { left: ratio * width - THUMB / 2 }]} pointerEvents="none" />
    </View>
  );
}

const THUMB = 26;

const styles = StyleSheet.create({
  hitArea: { height: 44, justifyContent: 'center', marginBottom: 8 },
  track: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: colors.border },
  fill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.card,
  },
});
