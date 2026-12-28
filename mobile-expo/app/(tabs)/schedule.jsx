import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import { Badge, Card, EmptyState, HeroCard } from '../../src/components/UI';
import { getCurrentTimetableDay, TIMETABLE_DAYS } from '../../src/lib/format';

function badgeTone(badge) {
  const b = String(badge || '').toLowerCase();
  if (b === 'cancelled') return 'error';
  if (b === 'sub' || b === 'cover') return 'warning';
  return 'neutral';
}

export default function ScheduleScreen() {
  const { role, colors, refreshing, refreshWorkspace, timetable } = useMobileCampus();
  const canView = role === 'admin' || role === 'faculty' || role === 'parent' || role === 'student';
  const todayDay = getCurrentTimetableDay();
  const [selectedDay, setSelectedDay] = useState(todayDay);

  if (!canView) {
    return <Redirect href="/(tabs)" />;
  }

  const daySlots = Array.isArray(timetable?.[selectedDay]) ? timetable[selectedDay] : [];
  const isToday = selectedDay === todayDay;
  const featuredSlot = isToday && daySlots.length > 0 ? daySlots[0] : null;
  const featuredClass =
    featuredSlot && Array.isArray(featuredSlot.classes) ? featuredSlot.classes[0] : null;
  const remainingSlots = featuredSlot ? daySlots.slice(1) : daySlots;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Weekly Schedule</Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          Live classes, substitutions &amp; room changes
        </Text>
      </View>

      <View style={[styles.dayBar, { borderBottomColor: colors.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {TIMETABLE_DAYS.map((day) => {
            const active = day === selectedDay;
            return (
              <Pressable
                key={day}
                onPress={() => setSelectedDay(day)}
                style={[
                  styles.dayChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayChipText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {day}
                  {day === todayDay ? ' · Today' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshWorkspace}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {featuredSlot && featuredClass ? (
          <HeroCard colors={colors}>
            <View style={styles.between}>
              <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                NOW · {featuredSlot.period.toUpperCase()} ({featuredSlot.time})
              </Text>
              <Badge
                label={featuredClass.badge || 'Live'}
                tone={featuredClass.badge ? badgeTone(featuredClass.badge) : 'success'}
                colors={colors}
              />
            </View>
            <Text
              style={[
                styles.heroTitle,
                featuredClass.badge === 'Cancelled' && {
                  textDecorationLine: 'line-through',
                  opacity: 0.75,
                },
              ]}
            >
              {featuredClass.title}
            </Text>
            <Text style={[styles.heroDetail, { color: colors.onPrimaryContainer }]}>
              {featuredClass.detail}
            </Text>
            {featuredSlot.classes.length > 1 ? (
              <View style={[styles.altBox, { backgroundColor: colors.primaryContainer }]}>
                <Text style={[styles.altTitle, { color: '#FFFFFF' }]}>
                  Also this period: {featuredSlot.classes[1].title}
                </Text>
                <Text style={[styles.altDetail, { color: colors.onPrimaryContainer }]}>
                  {featuredSlot.classes[1].detail}
                </Text>
              </View>
            ) : null}
          </HeroCard>
        ) : null}

        {daySlots.length === 0 ? (
          <Card colors={colors}>
            <EmptyState
              icon="calendar-outline"
              title={`No classes scheduled for ${selectedDay}`}
              subtitle="Pull down to refresh the latest timetable."
              colors={colors}
            />
          </Card>
        ) : (
          remainingSlots.map((slot, idx) => (
            <Card key={`${selectedDay}-${slot.period}-${idx}`} colors={colors}>
              <View style={styles.between}>
                <Text style={[styles.periodLabel, { color: colors.primary }]}>
                  {slot.period}
                </Text>
                <Text style={[styles.timeLabel, { color: colors.textMuted }]}>{slot.time}</Text>
              </View>
              {(slot.classes || []).map((cls, cIdx) => {
                const cancelled = cls.badge === 'Cancelled';
                return (
                  <View
                    key={`${slot.period}-${cIdx}`}
                    style={[
                      styles.classRow,
                      cIdx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        paddingTop: 10,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[
                          styles.classTitle,
                          { color: colors.text },
                          cancelled && { textDecorationLine: 'line-through', opacity: 0.6 },
                        ]}
                      >
                        {cls.title}
                      </Text>
                      <Text style={[styles.classDetail, { color: colors.textMuted }]}>
                        {cls.detail}
                      </Text>
                    </View>
                    {cls.badge ? (
                      <Badge
                        label={cls.badge}
                        tone={badgeTone(cls.badge)}
                        colors={colors}
                      />
                    ) : null}
                  </View>
                );
              })}
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 2,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 12.5,
  },
  dayBar: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  dayChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  dayChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
  },
  heroDetail: {
    fontSize: 13,
  },
  altBox: {
    borderRadius: 12,
    padding: 10,
    gap: 2,
  },
  altTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  altDetail: {
    fontSize: 11.5,
  },
  periodLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  timeLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  classTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  classDetail: {
    fontSize: 12.5,
  },
});
