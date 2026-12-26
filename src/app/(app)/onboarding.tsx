/**
 * First-time profile setup wizard for newly verified accounts.
 *
 * Steps:
 *   1. Display name (required, prefilled from sign-up or social provider metadata)
 *   2. Theme preference (skippable; updates live via app-settings-store)
 *   3. Create or join a first group (skippable; prefills pending invite link if any)
 *
 * Completion is recorded in `user_metadata.onboarding_completed_at` (no migration,
 * no device-only flag). Decoupled from login/register so future Apple/Google
 * first-time sign-ins enter the exact same screen through `(app)/_layout.tsx`.
 */

import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme as useNativeColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { ArrowLeft, Check, Monitor, Moon, Plus, Sun, UserPlus } from '@/lib/icons';
import { completeOnboarding, updateDisplayName } from '@/services/auth';
import { createGroupRemote, joinGroupByInviteCodeRemote } from '@/services/groups-supabase';
import { reloadGroupsAndExpenses } from '@/services/groups-sync';
import { type AppThemeMode, useAppSettingsStore } from '@/stores/app-settings-store';
import { pendingInviteStore } from '@/stores/pending-invite-store';
import { apiErrorMessage } from '@/utils/api-errors';
import { looksLikeInviteBlob, parseInviteCode } from '@/utils/invite';
import { notify } from '@/utils/notify';
import { buildOnboardingInitialName } from '@/utils/social-auth';
import {
  MAX_GROUP_DESCRIPTION_LENGTH,
  validateDisplayName,
  validateGroupName,
} from '@/utils/validation';

type Step = 1 | 2 | 3;
type GroupMode = 'create' | 'join';

function getInitials(rawName: string): string {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return parts[0]?.[0]?.toUpperCase() ?? '?';
}

export default function OnboardingScreen() {
  const t = useTheme();
  const { user, refreshSession } = useAuth();
  const { themeMode, setThemeMode } = useAppSettingsStore();
  const systemScheme = useNativeColorScheme();

  const initialPendingInvite = pendingInviteStore.get() ?? '';

  const [step, setStep] = useState<Step>(1);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingName, setSavingName] = useState(false);

  // Derived initial value: if Apple's first-time full_name update finishes
  // just after onboarding mounts, the input picks it up automatically until
  // the user edits the field manually.
  const name = nameDraft ?? buildOnboardingInitialName(user);

  const [groupMode, setGroupMode] = useState<GroupMode>(initialPendingInvite ? 'join' : 'create');
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [inviteCode, setInviteCode] = useState(initialPendingInvite);
  const [groupError, setGroupError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  async function onContinueFromName() {
    setNameError(null);
    const err = validateDisplayName(name);
    if (err) {
      setNameError(err);
      return;
    }

    const trimmed = name.trim();
    if (trimmed !== (user?.name ?? '').trim()) {
      setSavingName(true);
      try {
        const { error: updateErr } = await updateDisplayName(trimmed);
        if (updateErr) {
          setNameError(apiErrorMessage(updateErr, strings.profile.nameNotSaved));
          return;
        }
        await refreshSession();
      } finally {
        setSavingName(false);
      }
    }
    setStep(2);
  }

  async function finishWizard(groupId?: string) {
    const trimmed = name.trim();
    const { error: completeErr } = await completeOnboarding(trimmed);
    if (completeErr) {
      setGroupError(apiErrorMessage(completeErr, strings.onboarding.notCompleted));
      return false;
    }
    await refreshSession();
    // The list goes under the group, so the group's back button has somewhere to go.
    router.replace(href('/groups'));
    if (groupId) router.push(href(`/groups/${groupId}`));
    return true;
  }

  async function onSkipGroup() {
    if (finishing) return;
    setGroupError(null);
    setFinishing(true);
    try {
      await finishWizard();
    } finally {
      setFinishing(false);
    }
  }

  async function onCreateGroup() {
    if (!user || finishing) return;
    setGroupError(null);
    const nameErr = validateGroupName(groupName);
    if (nameErr) {
      setGroupError(nameErr);
      return;
    }

    setFinishing(true);
    try {
      const created = await createGroupRemote({
        name: groupName.trim(),
        description: groupDescription.trim() || undefined,
        ownerId: user.id,
      });
      await reloadGroupsAndExpenses().catch(() => {});
      const ok = await finishWizard(created.id);
      if (ok) {
        notify.success(strings.groups.created);
      }
    } catch (e) {
      setGroupError(apiErrorMessage(e, strings.groups.createFailed));
    } finally {
      setFinishing(false);
    }
  }

  async function onJoinGroup() {
    if (finishing) return;
    setGroupError(null);
    const parsed = parseInviteCode(inviteCode);
    if (!parsed) {
      setGroupError(strings.onboarding.codeOrLinkRequired);
      return;
    }

    setFinishing(true);
    try {
      const joinedGroupId = await joinGroupByInviteCodeRemote(parsed);
      if (pendingInviteStore.get() === parsed) {
        pendingInviteStore.clear();
      }
      await reloadGroupsAndExpenses().catch(() => {});
      const ok = await finishWizard(joinedGroupId);
      if (ok) {
        notify.success(strings.groups.joined);
      }
    } catch (e) {
      setGroupError(apiErrorMessage(e, strings.groups.joinFailedTryAgain));
    } finally {
      setFinishing(false);
    }
  }

  function onInviteTextChange(raw: string) {
    setGroupError(null);
    if (looksLikeInviteBlob(raw)) {
      setInviteCode(parseInviteCode(raw));
    } else {
      setInviteCode(raw.toUpperCase());
    }
  }

  const themeOptions: { mode: AppThemeMode; label: string; description: string }[] = [
    {
      mode: 'system',
      label: strings.profile.themeSystem(systemScheme === 'dark'),
      description: strings.onboarding.themeSystemText,
    },
    {
      mode: 'light',
      label: strings.profile.themeLight,
      description: strings.onboarding.themeLightText,
    },
    {
      mode: 'dark',
      label: strings.profile.themeDark,
      description: strings.onboarding.themeDarkText,
    },
  ];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        {step > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.common.back}
            onPress={() => {
              setGroupError(null);
              setStep((s) => (s === 3 ? 2 : 1));
            }}
            style={styles.iconBtn}
          >
            <ArrowLeft size={22} color={t.foreground} />
          </Pressable>
        ) : (
          <View style={styles.iconPlaceholder} />
        )}
        <View style={styles.progressWrap}>
          <Text style={[styles.stepCaption, { color: t.mutedForeground }]}>{strings.onboarding.step(step, 3)}</Text>
          <View style={styles.progressTrack}>
            {([1, 2, 3] as const).map((idx) => (
              <View
                key={idx}
                style={[
                  styles.progressSegment,
                  { backgroundColor: idx <= step ? t.primary : t.border },
                ]}
              />
            ))}
          </View>
        </View>
        <View style={styles.iconPlaceholder} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 1 ? (
            <>
              <View style={styles.headerBlock}>
                <View style={[styles.avatarCircle, { backgroundColor: t.secondary, borderColor: t.border }]}>
                  <Text style={{ fontSize: 30, fontWeight: '700', color: t.secondaryForeground, letterSpacing: 1 }}>
                    {getInitials(name)}
                  </Text>
                </View>
                <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
                  {strings.onboarding.nameTitle}
                </Text>
                <Text style={[styles.subtitle, { color: t.mutedForeground }]}>
                  {strings.onboarding.nameText}
                </Text>
              </View>

              <Input
                label={strings.onboarding.displayName}
                testID="onboarding-name"
                value={name}
                onChangeText={(v) => {
                  setNameDraft(v);
                  if (nameError) setNameError(null);
                }}
                placeholder={strings.fields.fullNamePlaceholder}
                autoCapitalize="words"
                autoCorrect={false}
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                onSubmitEditing={onContinueFromName}
                error={nameError ?? undefined}
              />

              <Button
                size="lg"
                loading={savingName}
                onPress={onContinueFromName}
                accessibilityLabel={strings.common.continue}
                style={{ marginTop: Spacing.two }}
              >
                {strings.common.continue}
              </Button>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View style={styles.headerBlock}>
                <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
                  {strings.onboarding.themeTitle}
                </Text>
                <Text style={[styles.subtitle, { color: t.mutedForeground }]}>
                  {strings.onboarding.themeText}
                </Text>
              </View>

              <Card style={{ padding: 0, overflow: 'hidden' }}>
                {themeOptions.map((opt, index) => {
                  const selected = themeMode === opt.mode;
                  return (
                    <View key={opt.mode}>
                      {index > 0 ? <View style={[styles.divider, { backgroundColor: t.border }]} /> : null}
                      <Pressable
                        testID={`onboarding-theme-${opt.mode}`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        style={({ pressed }) => [
                          styles.themeOption,
                          selected && { backgroundColor: t.accent },
                          pressed && { backgroundColor: t.accent },
                        ]}
                        onPress={() => setThemeMode(opt.mode)}
                      >
                        <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
                          {opt.mode === 'light' ? (
                            <Sun size={16} color={t.primaryForeground} />
                          ) : opt.mode === 'dark' ? (
                            <Moon size={16} color={t.primaryForeground} />
                          ) : (
                            <Monitor size={16} color={t.primaryForeground} />
                          )}
                        </View>
                        <View style={styles.themeCopy}>
                          <Text style={[styles.themeTitle, { color: t.foreground }]}>{opt.label}</Text>
                          <Text style={[styles.themeDesc, { color: t.mutedForeground }]}>{opt.description}</Text>
                        </View>
                        {selected ? <Check size={18} color={t.primary} /> : null}
                      </Pressable>
                    </View>
                  );
                })}
              </Card>

              <Button
                size="lg"
                onPress={() => setStep(3)}
                accessibilityLabel={strings.common.continue}
                style={{ marginTop: Spacing.two }}
              >
                {strings.common.continue}
              </Button>
              <Button
                variant="ghost"
                onPress={() => setStep(3)}
                accessibilityLabel={strings.onboarding.skipTheme}
              >
                {strings.onboarding.skip}
              </Button>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={styles.headerBlock}>
                <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
                  {strings.onboarding.groupTitle}
                </Text>
                <Text style={[styles.subtitle, { color: t.mutedForeground }]}>
                  {strings.onboarding.groupText}
                </Text>
              </View>

              <View style={[styles.segmentBar, { backgroundColor: t.secondary, borderColor: t.border }]}>
                <Pressable
                  testID="onboarding-mode-create"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: groupMode === 'create' }}
                  onPress={() => {
                    setGroupMode('create');
                    setGroupError(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    groupMode === 'create' && { backgroundColor: t.background },
                  ]}
                >
                  <Plus size={16} color={groupMode === 'create' ? t.foreground : t.mutedForeground} />
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: groupMode === 'create' ? t.foreground : t.mutedForeground },
                    ]}
                  >
                    {strings.groups.createGroup}
                  </Text>
                </Pressable>
                <Pressable
                  testID="onboarding-mode-join"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: groupMode === 'join' }}
                  onPress={() => {
                    setGroupMode('join');
                    setGroupError(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    groupMode === 'join' && { backgroundColor: t.background },
                  ]}
                >
                  <UserPlus size={16} color={groupMode === 'join' ? t.foreground : t.mutedForeground} />
                  <Text
                    style={[
                      styles.segmentLabel,
                      { color: groupMode === 'join' ? t.foreground : t.mutedForeground },
                    ]}
                  >
                    {strings.groups.joinGroup}
                  </Text>
                </Pressable>
              </View>

              {groupMode === 'create' ? (
                <>
                  <Input
                    label={strings.groups.name}
                    testID="onboarding-group-name"
                    value={groupName}
                    onChangeText={(v) => {
                      setGroupName(v);
                      if (groupError) setGroupError(null);
                    }}
                    placeholder={strings.onboarding.groupNamePlaceholder}
                    autoCapitalize="sentences"
                    returnKeyType="next"
                  />
                  <Input
                    label={strings.groups.description}
                    testID="onboarding-group-description"
                    value={groupDescription}
                    onChangeText={(v) => setGroupDescription(v.slice(0, MAX_GROUP_DESCRIPTION_LENGTH))}
                    placeholder={strings.onboarding.descriptionPlaceholder}
                    autoCapitalize="sentences"
                    returnKeyType="done"
                    onSubmitEditing={onCreateGroup}
                  />
                  {groupError ? (
                    <Text style={{ color: t.destructive }} accessibilityRole="alert">
                      {groupError}
                    </Text>
                  ) : null}
                  <Button
                    size="lg"
                    loading={finishing}
                    onPress={onCreateGroup}
                    accessibilityLabel={strings.onboarding.createAndStart}
                    style={{ marginTop: Spacing.two }}
                  >
                    {strings.onboarding.createAndStart}
                  </Button>
                </>
              ) : (
                <>
                  <Input
                    label={strings.onboarding.codeOrLink}
                    testID="onboarding-invite-code"
                    value={inviteCode}
                    onChangeText={onInviteTextChange}
                    placeholder={strings.onboarding.codeOrLinkPlaceholder}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={onJoinGroup}
                  />
                  {groupError ? (
                    <Text style={{ color: t.destructive }} accessibilityRole="alert">
                      {groupError}
                    </Text>
                  ) : null}
                  <Button
                    size="lg"
                    loading={finishing}
                    onPress={onJoinGroup}
                    accessibilityLabel={strings.onboarding.joinAndStart}
                    style={{ marginTop: Spacing.two }}
                  >
                    {strings.onboarding.joinAndStart}
                  </Button>
                </>
              )}

              <Button
                variant="ghost"
                disabled={finishing}
                onPress={onSkipGroup}
                accessibilityLabel={strings.onboarding.skipGroupLabel}
              >
                {strings.onboarding.skipGroup}
              </Button>
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: Spacing.two, width: 38, alignItems: 'center' },
  iconPlaceholder: { width: 38 },
  progressWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  stepCaption: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    flexDirection: 'row',
    gap: 6,
    width: 120,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  body: {
    padding: Spacing.five,
    gap: Spacing.four,
  },
  headerBlock: {
    alignItems: 'center',
    gap: Spacing.two,
    marginBottom: Spacing.two,
  },
  avatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeCopy: {
    flex: 1,
    gap: 2,
  },
  themeTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  themeDesc: {
    fontSize: 13,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 60,
  },
  segmentBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
