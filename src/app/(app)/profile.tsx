import { language, strings } from '@/i18n';
import { LANGUAGES } from '@/i18n/language';
import { Check, ChevronRight, Key, Languages, LogOut, Monitor, Moon, Sun, User as UserIcon } from '@/lib/icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useColorScheme as useNativeColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBottomBar } from '@/components/app-bottom-bar';
import { AppVersionLabel } from '@/components/app-version-label';
import { LanguageSheet } from '@/components/profile/language-sheet';
import { Card } from '@/components/ui/card';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { APP_TAB_BAR_CONTENT_INSET } from '@/constants/layout';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { useAppSettingsStore } from '@/stores/app-settings-store';
import { hasPasswordProvider } from '@/utils/social-auth';

const languageName = LANGUAGES.find(({ code }) => code === language)?.name;

export default function ProfileScreen() {
  const t = useTheme();
  const { user, signOutApp } = useAuth();
  const canChangePassword = hasPasswordProvider(user?.providers ?? []);
  const { themeMode, setThemeMode } = useAppSettingsStore();
  const [themeSheetVisible, setThemeSheetVisible] = useState(false);
  const [languageSheetVisible, setLanguageSheetVisible] = useState(false);

  const handleThemePress = () => {
    setThemeSheetVisible(true);
  };

  const systemScheme = useNativeColorScheme();
  const themeLabel =
    themeMode === 'light'
      ? strings.profile.themeLight
      : themeMode === 'dark'
      ? strings.profile.themeDark
      : strings.profile.themeSystem(systemScheme === 'dark');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
          {strings.tabs.profile}
        </Text>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: APP_TAB_BAR_CONTENT_INSET + Spacing.five }]}>
        {/* AVATAR & INFO HEADER */}
        <View style={styles.avatarSection}>
          <View style={[styles.avatarCircle, { backgroundColor: t.secondary, borderColor: t.border }]}>
            <Text style={{ fontSize: 28, fontWeight: '700', color: t.secondaryForeground, letterSpacing: 1 }}>
              {(() => {
                const parts = (user?.name ?? '').trim().split(/\s+/).filter(Boolean);
                if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
                return parts[0]?.[0]?.toUpperCase() ?? '?';
              })()}
            </Text>
          </View>
          <Text style={[styles.userName, { color: t.foreground }]}>{user?.name ?? strings.common.user}</Text>
          <Text style={[styles.userEmail, { color: t.mutedForeground }]}>{user?.email ?? strings.profile.noEmail}</Text>
        </View>

        {/* HESAP (ACCOUNT) */}
        <Text style={[styles.sectionTitle, { color: t.mutedForeground }]}>{strings.profile.account}</Text>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <Pressable
            style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: t.accent }]}
            onPress={() => router.push('/edit-profile' as never)}
          >
            <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
              <UserIcon size={16} color={t.primaryForeground} />
            </View>
            <Text style={[styles.listLabel, { color: t.foreground }]}>{strings.profile.personalInfo}</Text>
            <ChevronRight size={18} color={t.mutedForeground} style={styles.chevron} />
          </Pressable>
          {canChangePassword ? (
            <>
              <View style={[styles.divider, { backgroundColor: t.border }]} />
              <Pressable
                style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: t.accent }]}
                onPress={() => router.push('/change-password' as never)}
              >
                <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
                  <Key size={16} color={t.primaryForeground} />
                </View>
                <Text style={[styles.listLabel, { color: t.foreground }]}>{strings.password.changeTitle}</Text>
                <ChevronRight size={18} color={t.mutedForeground} style={styles.chevron} />
              </Pressable>
            </>
          ) : null}
        </Card>

        {/* UYGULAMA (APP SETTINGS) */}
        <Text style={[styles.sectionTitle, { color: t.mutedForeground, marginTop: Spacing.four }]}>{strings.profile.app}</Text>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <Pressable
            style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: t.accent }]}
            onPress={handleThemePress}
          >
            <View style={[styles.iconBox, { backgroundColor: t.foreground }]}>
              {themeMode === 'light' ? (
                <Sun size={16} color={t.background} />
              ) : themeMode === 'dark' ? (
                <Moon size={16} color={t.background} />
              ) : (
                <Monitor size={16} color={t.background} />
              )}
            </View>
            <Text style={[styles.listLabel, { color: t.foreground }]}>{strings.profile.theme}</Text>
            <Text style={[styles.listValue, { color: t.mutedForeground }]}>{themeLabel}</Text>
            <ChevronRight size={18} color={t.mutedForeground} style={styles.chevron} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: t.border }]} />
          <Pressable
            style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: t.accent }]}
            onPress={() => setLanguageSheetVisible(true)}
          >
            <View style={[styles.iconBox, { backgroundColor: t.foreground }]}>
              <Languages size={16} color={t.background} />
            </View>
            <Text style={[styles.listLabel, { color: t.foreground }]}>{strings.profile.language}</Text>
            <Text style={[styles.listValue, { color: t.mutedForeground }]}>{languageName}</Text>
            <ChevronRight size={18} color={t.mutedForeground} style={styles.chevron} />
          </Pressable>
        </Card>

        {/* GÜVENLİK */}
        <Text style={[styles.sectionTitle, { color: t.mutedForeground, marginTop: Spacing.four }]}>{strings.profile.security}</Text>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <Pressable
            style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: `${t.destructive}1A` }]}
            onPress={() => {
              Alert.alert(strings.profile.signOut, strings.profile.signOutConfirm, [
                { text: strings.common.cancel, style: 'cancel' },
                { text: strings.profile.signOut, style: 'destructive', onPress: () => void signOutApp() },
              ]);
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: t.destructive }]}>
              <LogOut size={16} color={t.destructiveForeground} />
            </View>
            <Text style={[styles.listLabel, { color: t.destructive, fontWeight: '600' }]}>{strings.profile.signOut}</Text>
          </Pressable>
        </Card>

        <View style={styles.versionFooter}>
          <AppVersionLabel />
        </View>
      </ScrollView>

      <BottomSheet
        visible={themeSheetVisible}
        onClose={() => setThemeSheetVisible(false)}
        title={strings.profile.themeTitle}
      >
        <View style={{ gap: Spacing.one }}>
          <Pressable
            style={({ pressed }) => [
              styles.themeOption,
              themeMode === 'system' && { backgroundColor: t.accent },
              pressed && { backgroundColor: t.accent },
            ]}
            onPress={() => {
              setThemeMode('system');
              setThemeSheetVisible(false);
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
              <Monitor size={16} color={t.primaryForeground} />
            </View>
            <Text style={[styles.themeOptionText, { color: t.foreground }]}>
              {strings.profile.themeSystem(systemScheme === 'dark')}
            </Text>
            {themeMode === 'system' && <Check size={18} color={t.primary} />}
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.themeOption,
              themeMode === 'light' && { backgroundColor: t.accent },
              pressed && { backgroundColor: t.accent },
            ]}
            onPress={() => {
              setThemeMode('light');
              setThemeSheetVisible(false);
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
              <Sun size={16} color={t.primaryForeground} />
            </View>
            <Text style={[styles.themeOptionText, { color: t.foreground }]}>{strings.profile.themeLight}</Text>
            {themeMode === 'light' && <Check size={18} color={t.primary} />}
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.themeOption,
              themeMode === 'dark' && { backgroundColor: t.accent },
              pressed && { backgroundColor: t.accent },
            ]}
            onPress={() => {
              setThemeMode('dark');
              setThemeSheetVisible(false);
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: t.primary }]}>
              <Moon size={16} color={t.primaryForeground} />
            </View>
            <Text style={[styles.themeOptionText, { color: t.foreground }]}>{strings.profile.themeDark}</Text>
            {themeMode === 'dark' && <Check size={18} color={t.primary} />}
          </Pressable>

          <View style={[styles.sheetDivider, { backgroundColor: t.border }]} />

          <Pressable
            style={({ pressed }) => [
              styles.sheetCancel,
              pressed && { backgroundColor: t.accent },
            ]}
            onPress={() => setThemeSheetVisible(false)}
          >
            <Text style={[styles.sheetCancelText, { color: t.destructive }]}>{strings.common.dismiss}</Text>
          </Pressable>
        </View>
      </BottomSheet>
      <LanguageSheet visible={languageSheetVisible} onClose={() => setLanguageSheetVisible(false)} />
      <AppBottomBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.four,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 24, fontWeight: '800' },
  body: { padding: Spacing.five, paddingBottom: Spacing.seven },
  
  avatarSection: {
    alignItems: 'center',
    marginBottom: Spacing.six,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.three,
  },
  userName: {
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 15,
  },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: Spacing.two,
    marginLeft: Spacing.one,
    letterSpacing: 0.5,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.four,
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.three,
  },
  listLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
  },
  listValue: {
    fontSize: 16,
    marginRight: Spacing.one,
  },
  chevron: {
    opacity: 0.5,
  },
  themeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.three,
    borderRadius: 12,
  },
  themeOptionText: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: Spacing.one,
  },
  sheetCancel: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.four,
    borderRadius: 12,
    marginTop: Spacing.two,
  },
  sheetCancelText: {
    fontSize: 16,
    fontWeight: '700',
  },
  sheetDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.two,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 52, // icon width + margin
  },
  versionFooter: {
    marginTop: Spacing.six,
    alignItems: 'center',
  },
});
