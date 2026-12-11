import {
  TabList,
  TabListProps,
  Tabs,
  TabSlot,
  TabTrigger,
  TabTriggerSlotProps,
} from 'expo-router/ui';
import React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  MaxContentWidth,
  Spacing,
} from '@/constants/theme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />

      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/(tabs)" asChild>
            <TabButton>ホーム</TabButton>
          </TabTrigger>

          <TabTrigger name="search" href="/(tabs)/search" asChild>
            <TabButton>探す</TabButton>
          </TabTrigger>

          <TabTrigger name="game" href="/(tabs)/game" asChild>
            <TabButton>ゲーム</TabButton>
          </TabTrigger>

          <TabTrigger name="mypage" href="/(tabs)/mypage" asChild>
            <TabButton>マイページ</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export const TabButton = React.forwardRef<
  React.ComponentRef<typeof Pressable>,
  TabTriggerSlotProps
>(function TabButton({ children, isFocused, ...props }, ref) {
  return (
    <Pressable
      ref={ref}
      {...props}
      style={({ pressed }) => [styles.tabButton, pressed && styles.pressed]}
    >
      <ThemedView
        type={isFocused ? 'backgroundSelected' : 'backgroundElement'}
        style={styles.tabButtonView}
      >
        <ThemedText
          type="small"
          themeColor={isFocused ? 'text' : 'textSecondary'}
        >
          {children}
        </ThemedText>
      </ThemedView>
    </Pressable>
  );
});

export const CustomTabList = React.forwardRef<
  React.ComponentRef<typeof View>,
  TabListProps
>(function CustomTabList(props, ref) {
  const insets = useSafeAreaInsets();
  const bottomOffset = 15 + (Platform.OS === 'web' ? 0 : insets.bottom);

  return (
    <View
      {...props}
      style={[styles.tabListContainer, { bottom: bottomOffset }]}
    >
      <ThemedView
        type="backgroundElement"
        style={styles.innerContainer}
      >
        {props.children}
      </ThemedView>
    </View>
  );
});

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    width: '100%',
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerContainer: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderRadius: Spacing.five,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: 4,
  },
  tabButton: {
    flex: 1,
  },
  tabButtonView: {
    paddingVertical: Spacing.two,
    paddingHorizontal: 2,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});