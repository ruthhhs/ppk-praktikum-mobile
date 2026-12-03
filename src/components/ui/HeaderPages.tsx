import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/constants/theme';

type HeaderPagesProps = {
  title: string;
  onBackPress?: () => void;
};

export default function HeaderPages({
  title,
  onBackPress,
}: HeaderPagesProps) {
  return (
    <View style={styles.container}>
      {onBackPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Kembali dari ${title}`}
          hitSlop={8}
          onPress={onBackPress}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={23} color={colors.primary} />
        </Pressable>
      ) : null}
      <Text pointerEvents="none" style={styles.title} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    left: 0,
    zIndex: 1,
    width: 44,
    height: 44,
    borderRadius: 0,
    backgroundColor: 'transparent',
    elevation: 0,
    shadowColor: 'transparent',
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.65,
  },
  title: {
    width: '100%',
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
    paddingHorizontal: 52,
  },
});
