import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMobileCampus } from '../src/context/MobileCampusContext';
import { Card, EmptyState } from '../src/components/UI';

const VIEW_TO_ROUTE = {
  overview: '/(tabs)',
  'attendance-roll': '/(tabs)/roll',
  fees: '/(tabs)/fees',
  timetable: '/(tabs)/schedule',
  gradebook: '/(tabs)/grades',
  students: '/(tabs)/students',
  transport: '/(tabs)/transport',
  settings: '/(tabs)',
  messages: '/(tabs)/more?tab=messages',
  care: '/(tabs)/more?tab=care',
  leave: '/(tabs)/more?tab=leave',
};

export default function NotificationsScreen() {
  const { notifications, unreadMessagesCount, role, colors } = useMobileCampus();

  const mergedNotifications = [
    ...(unreadMessagesCount > 0
      ? [
          {
            id: 'notif-unread-messages',
            category: 'Messages',
            title: `${unreadMessagesCount} unread message${unreadMessagesCount === 1 ? '' : 's'}`,
            detail: 'Open Messages to reply',
            tone: 'info',
            targetView: 'messages',
          },
        ]
      : []),
    ...(Array.isArray(notifications) ? notifications : []),
  ];

  const resolveRoute = (targetView) => {
    if (targetView === 'fees' && (role === 'faculty' || role === 'school_admin')) {
      return '/(tabs)';
    }
    if (targetView === 'attendance-roll' && (role === 'parent' || role === 'student')) {
      return '/(tabs)/more?tab=leave';
    }
    return VIEW_TO_ROUTE[targetView] || '/(tabs)';
  };

  const dotColor = (tone) => {
    if (tone === 'error') return colors.error;
    if (tone === 'warning') return colors.secondary;
    return colors.primary;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>Alerts &amp; activity</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.closeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          accessibilityLabel="Close alerts"
        >
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
        {mergedNotifications.length === 0 ? (
          <Card colors={colors}>
            <EmptyState
              icon="checkmark-done-circle-outline"
              title="All caught up"
              subtitle="No pending alerts for your account right now."
              colors={colors}
            />
          </Card>
        ) : (
          mergedNotifications.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => {
                router.back();
                router.push(resolveRoute(item.targetView));
              }}
              style={[
                styles.row,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: dotColor(item.tone) }]} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.cat, { color: colors.textMuted }]}>
                  {String(item.category || 'ALERT').toUpperCase()}
                </Text>
                <Text style={[styles.itemTitle, { color: colors.text }]}>{item.title}</Text>
                {item.detail ? (
                  <Text style={[styles.detail, { color: colors.textMuted }]}>{item.detail}</Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderRadius: 16,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  cat: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  detail: {
    fontSize: 12.5,
    lineHeight: 18,
  },
});
