import React from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileCampus } from '../../src/context/MobileCampusContext';

export default function TabsLayout() {
  const { authenticated, role, colors, unreadMessagesCount } = useMobileCampus();
  const insets = useSafeAreaInsets();

  if (!authenticated) {
    return <Redirect href="/sign-in" />;
  }

  const isStaffRollRole = role === 'admin' || role === 'faculty';
  const homeLabel =
    role === 'parent' || role === 'student'
      ? 'Portal'
      : role === 'faculty' || role === 'finance'
        ? 'Desk'
        : 'Home';
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          height: 60 + bottomInset,
          paddingTop: 8,
          paddingBottom: bottomInset,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: homeLabel,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="roll"
        options={{
          title: isStaffRollRole ? 'Roll' : 'Leave',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={
                isStaffRollRole
                  ? focused
                    ? 'checkbox'
                    : 'checkbox-outline'
                  : focused
                    ? 'document-text'
                    : 'document-text-outline'
              }
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="fees"
        options={{
          title: 'Fees',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'wallet' : 'wallet-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: 'Schedule',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarBadge: unreadMessagesCount > 0 ? Math.min(unreadMessagesCount, 9) : undefined,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'chatbubbles' : 'chatbubbles-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
