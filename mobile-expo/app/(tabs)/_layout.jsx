import React from 'react';
import { View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import OfflineSyncBanner from '../../src/components/OfflineSyncBanner';

export default function TabsLayout() {
  const {
    authenticated,
    role,
    colors,
    unreadMessagesCount,
    transportEnabled,
    isOnline,
    isSyncing,
    syncPausedReason,
    pendingCount,
    failedMutations,
  } = useMobileCampus();
  const insets = useSafeAreaInsets();

  if (!authenticated) {
    return <Redirect href="/sign-in" />;
  }

  const bannerVisible =
    !isOnline ||
    isSyncing ||
    Boolean(syncPausedReason) ||
    pendingCount > 0 ||
    failedMutations.length > 0;

  const isStaffRollRole = role === 'admin' || role === 'faculty';
  const showSetupTab = role === 'school_admin';
  const showRollTab = isStaffRollRole;
  const showFeesTab =
    role === 'admin' || role === 'finance' || role === 'parent' || role === 'student';
  const showGradesTab = role === 'faculty' || role === 'parent' || role === 'student';
  const showStudentsTab =
    role === 'admin' || role === 'school_admin' || role === 'finance';
  const showScheduleTab =
    role === 'faculty' || role === 'parent' || role === 'student';
  const showTransportTab =
    transportEnabled &&
    (role === 'school_admin' ||
      role === 'admin' ||
      role === 'faculty' ||
      role === 'finance' ||
      role === 'parent');

  const homeLabel =
    role === 'parent' || role === 'student'
      ? 'Portal'
      : role === 'school_admin'
        ? 'Admin'
        : role === 'faculty' || role === 'finance'
          ? 'Desk'
          : 'Home';

  const bottomInset = Math.max(insets.bottom, 10);
  const childInsets = bannerVisible ? { ...insets, top: 0 } : insets;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <OfflineSyncBanner topInset={insets.top} />
      <SafeAreaInsetsContext.Provider value={childInsets}>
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
              fontSize: 10.5,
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
          href: showRollTab ? undefined : null,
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
        name="grades"
        options={{
          href: showGradesTab ? undefined : null,
          title: role === 'faculty' ? 'Grades' : 'Reports',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'school' : 'school-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="fees"
        options={{
          href: showFeesTab ? undefined : null,
          title: 'Fees',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'wallet' : 'wallet-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="setup"
        options={{
          href: showSetupTab ? undefined : null,
          title: 'Setup',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'settings' : 'settings-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="students"
        options={{
          href: showStudentsTab ? undefined : null,
          title: role === 'school_admin' ? 'Directory' : 'Students',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'people' : 'people-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          href: showScheduleTab ? undefined : null,
          title: 'Schedule',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="transport"
        options={{
          href: showTransportTab ? undefined : null,
          title: 'Fleet',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'bus' : 'bus-outline'} size={size} color={color} />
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
              name={focused ? 'grid' : 'grid-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
        </Tabs>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
