import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { colors } from '@/theme/colors';

export function PlaceholderScreen() {
  return (
    <Screen>
      <View style={styles.centeredContent}>
        <Text variant="headlineSmall" style={styles.title}>Coming soon</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centeredContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: colors.text,
    fontWeight: '800',
  },
});
