import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect } from 'expo-router';
import { useMobileCampus } from '../../src/context/MobileCampusContext';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  HeroCard,
} from '../../src/components/UI';
import { getInitials, studentSectionOf } from '../../src/lib/format';

export default function GradesScreen() {
  const {
    role,
    currentUser,
    colors,
    refreshing,
    busy,
    showToast,
    refreshWorkspace,
    students,
    gradebook,
    publishedSections,
    assignments,
    updateGradebookField,
    publishGradebookSection,
    submitAssignment,
  } = useMobileCampus();

  const canView = role === 'admin' || role === 'faculty' || role === 'parent' || role === 'student';
  const canEdit = role === 'admin' || role === 'faculty';
  const isParentOrStudent = role === 'parent' || role === 'student';

  const allowedSections = useMemo(() => {
    if (role === 'faculty') {
      return Array.isArray(currentUser?.assignedSections)
        ? currentUser.assignedSections.filter((sec) => sec === '10b' || sec === '11a')
        : [];
    }
    return ['10b', '11a'];
  }, [currentUser?.assignedSections, role]);

  const [selectedSection, setSelectedSection] = useState(allowedSections[0] || '10b');
  const [selectedChildId, setSelectedChildId] = useState('');
  const [editingKey, setEditingKey] = useState('');
  const [editScore, setEditScore] = useState('');
  const [editRemark, setEditRemark] = useState('');
  const [assignmentDrafts, setAssignmentDrafts] = useState({});

  const activeSection = allowedSections.includes(selectedSection)
    ? selectedSection
    : allowedSections[0] || '';

  const activeChild = useMemo(() => {
    if (!students.length) return null;
    return students.find((s) => s.id === selectedChildId) || students[0];
  }, [selectedChildId, students]);

  const sectionEntries = activeSection && Array.isArray(gradebook?.[activeSection])
    ? gradebook[activeSection]
    : [];

  const childGrades = useMemo(() => {
    if (!activeChild) return [];
    const sec = studentSectionOf(activeChild.grade);
    const list = Array.isArray(gradebook?.[sec]) ? gradebook[sec] : [];
    const match = list.filter((g) => g.studentId === activeChild.id);
    if (match.length > 0) return match;
    return [
      ...(Array.isArray(gradebook?.['10b']) ? gradebook['10b'] : []),
      ...(Array.isArray(gradebook?.['11a']) ? gradebook['11a'] : []),
    ].filter((g) => g.studentId === activeChild.id);
  }, [activeChild, gradebook]);

  const isSectionPublished = activeSection ? Boolean(publishedSections?.[activeSection]) : false;

  const handleSaveScore = async (entry, field) => {
    const num = Number(editScore);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      showToast('Enter a valid score between 0 and 100.');
      return;
    }
    try {
      await updateGradebookField(activeSection, entry.studentId, field, num);
      setEditingKey('');
      setEditScore('');
    } catch {
      // handled in context
    }
  };

  const handleSaveRemark = async (entry) => {
    const text = editRemark.trim();
    if (!text) {
      showToast('Report remark cannot be empty.');
      return;
    }
    try {
      await updateGradebookField(activeSection, entry.studentId, 'remark', text);
      setEditingKey('');
      setEditRemark('');
    } catch {
      // handled in context
    }
  };

  const handleSubmitHomework = async (assignmentId) => {
    const text = String(assignmentDrafts[assignmentId] || '').trim();
    if (text.length < 4) {
      showToast('Write your answer or paste a submission link (4+ characters).');
      return;
    }
    try {
      await submitAssignment(assignmentId, text);
      setAssignmentDrafts((prev) => ({ ...prev, [assignmentId]: '' }));
    } catch {
      // handled in context
    }
  };

  if (!canView) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>
          {canEdit ? 'Gradebook' : 'Report Card'}
        </Text>
        <Text style={[styles.headerSub, { color: colors.textMuted }]}>
          {canEdit
            ? 'Term II scores, remarks & report publishing'
            : 'Academic marks, advisor remarks & assignments'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refreshWorkspace}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          {/* Faculty / Principal Gradebook Mode */}
          {canEdit ? (
            allowedSections.length === 0 ? (
              <Card colors={colors}>
                <EmptyState
                  icon="school-outline"
                  title="No class sections assigned"
                  subtitle="Contact School Admin to assign your teaching sections."
                  colors={colors}
                />
              </Card>
            ) : (
              <>
                {allowedSections.length > 1 ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {allowedSections.map((sec) => {
                      const active = sec === activeSection;
                      return (
                        <Pressable
                          key={sec}
                          onPress={() => {
                            setSelectedSection(sec);
                            setEditingKey('');
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.primary : colors.card,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                            Section {sec.toUpperCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                <HeroCard colors={colors}>
                  <View style={styles.between}>
                    <View>
                      <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                        GRADEBOOK · SEC {activeSection.toUpperCase()}
                      </Text>
                      <Text style={styles.heroTitle}>{sectionEntries.length} Scholars</Text>
                    </View>
                    <Badge
                      label={isSectionPublished ? 'Published' : 'Draft'}
                      tone={isSectionPublished ? 'success' : 'warning'}
                      colors={colors}
                    />
                  </View>
                  <ActionButton
                    label={
                      isSectionPublished
                        ? 'Re-publish report cards'
                        : `Publish Sec ${activeSection.toUpperCase()} reports`
                    }
                    icon="checkmark-done-outline"
                    variant="light"
                    disabled={busy || sectionEntries.length === 0}
                    colors={colors}
                    onPress={() => publishGradebookSection(activeSection)}
                  />
                </HeroCard>

                {sectionEntries.length === 0 ? (
                  <Card colors={colors}>
                    <EmptyState
                      icon="document-text-outline"
                      title="No gradebook entries yet"
                      subtitle="Pull down to refresh."
                      colors={colors}
                    />
                  </Card>
                ) : (
                  sectionEntries.map((entry) => {
                    const labKey = `${entry.studentId}:unit4Lab`;
                    const midKey = `${entry.studentId}:midterm`;
                    const remKey = `${entry.studentId}:remark`;
                    return (
                      <Card key={`${activeSection}-${entry.studentId}`} colors={colors}>
                        <View style={styles.between}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                            <View style={[styles.avatar, { backgroundColor: colors.cardLow }]}>
                              <Text style={[styles.avatarText, { color: colors.primary }]}>
                                {getInitials(entry.name)}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.itemTitle, { color: colors.text }]}>{entry.name}</Text>
                              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                                {entry.code || entry.studentId}
                              </Text>
                            </View>
                          </View>
                          <Badge label={`${entry.termAvg}% · ${entry.letter}`} tone="success" colors={colors} />
                        </View>

                        <View style={styles.scoreRow}>
                          <Pressable
                            onPress={() => {
                              setEditingKey(labKey);
                              setEditScore(String(entry.unit4Lab ?? ''));
                            }}
                            style={[styles.scoreBox, { backgroundColor: colors.cardLow, borderColor: colors.border }]}
                          >
                            <Text style={[styles.scoreVal, { color: colors.text }]}>{entry.unit4Lab}</Text>
                            <Text style={[styles.scoreLbl, { color: colors.textMuted }]}>Unit 4 Lab ✎</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setEditingKey(midKey);
                              setEditScore(String(entry.midterm ?? ''));
                            }}
                            style={[styles.scoreBox, { backgroundColor: colors.cardLow, borderColor: colors.border }]}
                          >
                            <Text style={[styles.scoreVal, { color: colors.text }]}>{entry.midterm}</Text>
                            <Text style={[styles.scoreLbl, { color: colors.textMuted }]}>Midterm ✎</Text>
                          </Pressable>
                        </View>

                        {(editingKey === labKey || editingKey === midKey) ? (
                          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                            <TextInput
                              value={editScore}
                              onChangeText={setEditScore}
                              keyboardType="numeric"
                              placeholder="0–100"
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.input,
                                { flex: 1, backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                              ]}
                            />
                            <ActionButton
                              label="Save"
                              disabled={busy}
                              colors={colors}
                              style={{ minHeight: 44, paddingHorizontal: 16 }}
                              onPress={() =>
                                handleSaveScore(entry, editingKey === labKey ? 'unit4Lab' : 'midterm')
                              }
                            />
                          </View>
                        ) : null}

                        <Pressable
                          onPress={() => {
                            setEditingKey(remKey);
                            setEditRemark(entry.remark || '');
                          }}
                        >
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>
                            Remark: <Text style={{ color: colors.text }}>{entry.remark || 'Add remark'}</Text> ✎
                          </Text>
                        </Pressable>

                        {editingKey === remKey ? (
                          <View style={{ gap: 8 }}>
                            <TextInput
                              value={editRemark}
                              onChangeText={setEditRemark}
                              placeholder="Write concise Term II remark…"
                              placeholderTextColor={colors.textMuted}
                              style={[
                                styles.input,
                                { backgroundColor: colors.cardLow, borderColor: colors.border, color: colors.text },
                              ]}
                            />
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <ActionButton
                                label="Cancel"
                                variant="outline"
                                colors={colors}
                                style={{ flex: 1, minHeight: 40 }}
                                onPress={() => setEditingKey('')}
                              />
                              <ActionButton
                                label="Save remark"
                                disabled={busy}
                                colors={colors}
                                style={{ flex: 1, minHeight: 40 }}
                                onPress={() => handleSaveRemark(entry)}
                              />
                            </View>
                          </View>
                        ) : null}
                      </Card>
                    );
                  })
                )}
              </>
            )
          ) : null}

          {/* Parent / Student Report Card & Assignments */}
          {isParentOrStudent ? (
            <>
              {students.length > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {students.map((child) => {
                    const active = child.id === activeChild?.id;
                    return (
                      <Pressable
                        key={child.id}
                        onPress={() => setSelectedChildId(child.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.primary : colors.card,
                            borderColor: active ? colors.primary : colors.border,
                          },
                        ]}
                      >
                        <Text style={[styles.chipText, { color: active ? '#FFFFFF' : colors.text }]}>
                          {child.name} ({child.grade})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {activeChild ? (
                <HeroCard colors={colors}>
                  <View style={styles.between}>
                    <View>
                      <Text style={[styles.heroEyebrow, { color: colors.onPrimaryContainer }]}>
                        TERM II REPORT · CLASS {activeChild.grade}
                      </Text>
                      <Text style={styles.heroTitle}>{activeChild.name}</Text>
                    </View>
                    <Badge label={activeChild.gpa || '—'} tone="success" colors={colors} />
                  </View>
                  <Text style={[styles.metaText, { color: colors.onPrimaryContainer }]}>
                    Advisor: {activeChild.advisor || 'Assigned faculty'} · Attendance {activeChild.termAttendance || '—'}
                  </Text>
                </HeroCard>
              ) : null}

              {childGrades.length > 0 ? (
                childGrades.map((g) => (
                  <Card key={`${g.studentId}-${g.code}`} colors={colors}>
                    <View style={styles.between}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>Term II Summary</Text>
                      <Badge label={`${g.termAvg}% · ${g.letter}`} tone="success" colors={colors} />
                    </View>
                    <View style={styles.scoreRow}>
                      <View style={[styles.scoreBox, { backgroundColor: colors.cardLow, borderColor: colors.border }]}>
                        <Text style={[styles.scoreVal, { color: colors.text }]}>{g.unit4Lab}</Text>
                        <Text style={[styles.scoreLbl, { color: colors.textMuted }]}>Unit 4 Lab</Text>
                      </View>
                      <View style={[styles.scoreBox, { backgroundColor: colors.cardLow, borderColor: colors.border }]}>
                        <Text style={[styles.scoreVal, { color: colors.text }]}>{g.midterm}</Text>
                        <Text style={[styles.scoreLbl, { color: colors.textMuted }]}>Midterm</Text>
                      </View>
                    </View>
                    {g.remark ? (
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        Advisor remark: {g.remark}
                      </Text>
                    ) : null}
                  </Card>
                ))
              ) : null}

              {Array.isArray(activeChild?.courses) && activeChild.courses.length > 0 ? (
                <Card colors={colors}>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>Subject scores</Text>
                  {activeChild.courses.map((course, idx) => (
                    <View
                      key={`${course.code || course.course}-${idx}`}
                      style={[
                        styles.courseRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.itemTitle, { color: colors.text }]}>{course.course}</Text>
                        <Text style={[styles.metaText, { color: colors.textMuted }]}>
                          {course.teacher} · {course.room}
                        </Text>
                        {course.remark ? (
                          <Text style={[styles.metaText, { color: colors.textMuted, fontSize: 11.5 }]}>
                            {course.remark}
                          </Text>
                        ) : null}
                      </View>
                      <Badge label={`${course.score}% · ${course.letter}`} tone="success" colors={colors} />
                    </View>
                  ))}
                </Card>
              ) : null}

              {/* Assignments */}
              <Card colors={colors}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Assignments ({assignments.length})
                </Text>
                {assignments.length === 0 ? (
                  <EmptyState
                    icon="book-outline"
                    title="No assignments posted"
                    subtitle="New class assignments appear here automatically."
                    colors={colors}
                  />
                ) : (
                  assignments.map((a, idx) => {
                    const mySub = Array.isArray(a.submissions)
                      ? a.submissions.find((s) => !activeChild || s.studentId === activeChild.id)
                      : null;
                    return (
                      <View
                        key={a.id || idx}
                        style={[
                          { gap: 8 },
                          idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
                        ]}
                      >
                        <View style={styles.between}>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.itemTitle, { color: colors.text }]}>{a.title}</Text>
                            <Text style={[styles.metaText, { color: colors.textMuted }]}>
                              {a.subject || `Sec ${String(a.section || '').toUpperCase()}`} · Due {a.dueDate || '—'}
                            </Text>
                          </View>
                          <Badge
                            label={mySub ? (mySub.score != null ? `Graded ${mySub.score}` : 'Submitted') : 'Open'}
                            tone={mySub ? 'success' : 'warning'}
                            colors={colors}
                          />
                        </View>
                        {a.description ? (
                          <Text style={[styles.metaText, { color: colors.textMuted }]}>
                            {a.description}
                          </Text>
                        ) : null}
                        {mySub ? (
                          <Text style={[styles.metaText, { color: colors.primary, fontWeight: '600' }]}>
                            Submitted: {mySub.text}
                          </Text>
                        ) : role === 'student' ? (
                          <View style={{ gap: 8 }}>
                            <TextInput
                              value={assignmentDrafts[a.id] || ''}
                              onChangeText={(txt) =>
                                setAssignmentDrafts((prev) => ({ ...prev, [a.id]: txt }))
                              }
                              placeholder="Write summary or paste Drive link…"
                              placeholderTextColor={colors.textMuted}
                              multiline
                              style={[
                                styles.input,
                                {
                                  minHeight: 68,
                                  textAlignVertical: 'top',
                                  backgroundColor: colors.cardLow,
                                  borderColor: colors.border,
                                  color: colors.text,
                                },
                              ]}
                            />
                            <ActionButton
                              label="Submit assignment"
                              icon="paper-plane-outline"
                              disabled={busy}
                              colors={colors}
                              style={{ minHeight: 42 }}
                              onPress={() => handleSubmitHomework(a.id)}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </Card>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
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
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '700',
  },
  itemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 13,
    fontWeight: '700',
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 10,
  },
  scoreBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  scoreVal: {
    fontSize: 20,
    fontWeight: '700',
  },
  scoreLbl: {
    fontSize: 11,
    fontWeight: '600',
  },
  courseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
});
