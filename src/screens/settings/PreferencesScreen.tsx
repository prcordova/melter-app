import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Switch,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '../../components/BackButton';
import { useAppTheme, useThemedStyles } from '../../contexts/ThemeContext';
import { SURFACE_RADIUS, type AppPalette, type AppThemeMode } from '../../theme/palettes';
import { ThemedStatusBar } from '../../components/ThemedStatusBar';
import { userApi } from '../../services/api';
import { showToast } from '../../components/CustomToast';
import { FIXED_CATEGORIES } from '../../constants/categories';
import { Button } from '../../components/Button';
import { useCustomModal } from '../../components/CustomModal';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Select } from '../../components/ui/Select';
import {
  USER_GENDER_IDENTITY_VALUES,
  USER_GENDER_LABELS,
  USER_INTERESTED_IN_VALUES,
  USER_INTERESTED_IN_LABELS,
  USER_SEXUAL_ORIENTATION_VALUES,
  USER_SEXUAL_ORIENTATION_LABELS,
  type UserGenderIdentity,
  type UserInterestedIn,
  type UserSexualOrientation,
} from '../../constants/user-demographics';
import { LocationPreferencesSection } from '../../components/settings/LocationPreferencesSection';
import { NotificationSoundsPreferencesSection } from '../../components/settings/NotificationSoundsPreferencesSection';
import { BiometricLockPreferencesSection } from '../../components/settings/BiometricLockPreferencesSection';
import {
  DEFAULT_PROFILE_VISIBILITY_PREFS,
  ProfileVisibilityPreferencesSection,
  type ProfileVisibilityPrefs,
} from '../../components/settings/ProfileVisibilityPreferencesSection';
import { ChangeUsernameModal } from '../../components/settings/ChangeUsernameModal';
import { useAuth } from '../../contexts/AuthContext';
import {
  USER_PLATFORM_PURPOSE_VALUES,
  USER_PLATFORM_PURPOSE_LABELS,
  parsePlatformPurposesInput,
  type UserPlatformPurpose,
} from '../../constants/user-platform-purposes';
import { useDiscoveryPreference } from '../../contexts/DiscoveryPreferenceContext';

const THEME_MODE_OPTIONS: { value: AppThemeMode; label: string; description: string }[] = [
  { value: 'light', label: 'Claro', description: 'Rosa claro, identidade original do Melter' },
  { value: 'dark', label: 'Escuro', description: 'Roxo escuro' },
  { value: 'black', label: 'Preto', description: 'Preto total, ideal para telas OLED' },
];

interface CategoryPreferences {
  categoryInteractions: { [key: string]: number };
  blockedCategories: string[];
  categoryRanking: Array<{ category: string; count: number }>;
}

export function PreferencesScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors, mode, setMode } = useAppTheme();

  const renderPreferencesSkeleton = () => (
    <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
      <View style={styles.prefSkeletonDescription} />
      <View style={styles.prefSkeletonSection}>
        <View style={styles.prefSkeletonTitle} />
        {Array.from({ length: 4 }).map((_, index) => (
          <View key={`pref-skeleton-${index}`} style={styles.prefSkeletonItem} />
        ))}
      </View>
    </ScrollView>
  );

  const insets = useSafeAreaInsets();
  const { showConfirm } = useCustomModal();
  const { refreshDiscoveryPreference } = useDiscoveryPreference();
  const { user } = useAuth();
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [usernameModalOpen, setUsernameModalOpen] = useState(false);

  const [preferences, setPreferences] = useState<CategoryPreferences | null>(null);
  const [localBlockedCategories, setLocalBlockedCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [emailMarketingEnabled, setEmailMarketingEnabled] = useState<boolean | null>(null);
  const [savingEmailPref, setSavingEmailPref] = useState(false);
  const [emailNotifyFollowers, setEmailNotifyFollowers] = useState(true);
  const [emailNotifyFriendRequests, setEmailNotifyFriendRequests] = useState(true);
  const [emailNotifyOfflineMessages, setEmailNotifyOfflineMessages] = useState(true);
  const [emailNotifyNewPosts, setEmailNotifyNewPosts] = useState(true);
  const [emailNotifyPostReactions, setEmailNotifyPostReactions] = useState(true);
  const [savingTransactional, setSavingTransactional] = useState(false);
  const hasUnsavedChanges = useRef(false);
  const [gender, setGender] = useState<UserGenderIdentity | ''>('');
  const [sexualOrientation, setSexualOrientation] = useState<UserSexualOrientation | '' | 'NONE'>('');
  const [interestedIn, setInterestedIn] = useState<UserInterestedIn[]>([]);
  const [platformPurposes, setPlatformPurposes] = useState<UserPlatformPurpose[]>([]);
  const [savingDemographics, setSavingDemographics] = useState(false);
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibilityPrefs>(
    DEFAULT_PROFILE_VISIBILITY_PREFS
  );

  useEffect(() => {
    fetchPreferences();
    fetchFullProfileEmailPrefs();
  }, []);

  const fetchPreferences = async () => {
    try {
      setLoading(true);
      const response = await userApi.getCategoryPreferences();

      if (response.success && response.data) {
        setPreferences(response.data);
        setLocalBlockedCategories(response.data.blockedCategories || []);
        hasUnsavedChanges.current = false;
      }
    } catch (error: any) {
      console.error('Erro ao buscar preferências:', error);
      showToast.error('Erro', 'Erro ao carregar preferências');
    } finally {
      setLoading(false);
    }
  };

  const fetchFullProfileEmailPrefs = async () => {
    try {
      const [profileRes, demographicsRes] = await Promise.all([
        userApi.getMyProfile({ scope: 'full' }),
        userApi.getUserDemographics(),
      ]);
      setPrefsLoaded(true);

      if (profileRes.success && profileRes.data) {
        const d = profileRes.data as {
          preferences?: {
            emailNotifyNewFollowers?: boolean;
            emailNotifyFriendRequests?: boolean;
            emailNotifyMessagesWhenOffline?: boolean;
            emailNotifyNewPostsFromFollowing?: boolean;
            emailNotifyPostReactions?: boolean;
          };
          termsAndPrivacy?: { emailMarketingConsent?: boolean };
          profile?: {
            showViews?: boolean;
            showLikes?: boolean;
            showPosts?: boolean;
            showFollowersFollowing?: boolean;
            hideFromOthersFollowLists?: boolean;
            hideIdentityInPostReactions?: boolean;
            hideStoryViewersList?: boolean;
          };
        };
        if (d.preferences) {
          setEmailNotifyFollowers(d.preferences.emailNotifyNewFollowers !== false);
          setEmailNotifyFriendRequests(d.preferences.emailNotifyFriendRequests !== false);
          setEmailNotifyOfflineMessages(d.preferences.emailNotifyMessagesWhenOffline !== false);
          setEmailNotifyNewPosts(d.preferences.emailNotifyNewPostsFromFollowing !== false);
          setEmailNotifyPostReactions(d.preferences.emailNotifyPostReactions !== false);
        }
        setEmailMarketingEnabled(d.termsAndPrivacy?.emailMarketingConsent !== false);
        if (d.profile) {
          setProfileVisibility({
            showViews: d.profile.showViews !== false,
            showLikes: d.profile.showLikes !== false,
            showPosts: d.profile.showPosts !== false,
            showFollowersFollowing: d.profile.showFollowersFollowing !== false,
            hideFromOthersFollowLists: d.profile.hideFromOthersFollowLists === true,
            hideIdentityInPostReactions: d.profile.hideIdentityInPostReactions === true,
            hideStoryViewersList: d.profile.hideStoryViewersList === true,
          });
        }
      }

      if (demographicsRes.success && demographicsRes.data) {
        const d = demographicsRes.data;
        if (d.gender && USER_GENDER_IDENTITY_VALUES.includes(d.gender as UserGenderIdentity)) {
          setGender(d.gender as UserGenderIdentity);
        }
        const raw = Array.isArray(d.interestedIn) ? d.interestedIn : [];
        const normalized: UserInterestedIn[] = [];
        for (const v of raw) {
          if (USER_INTERESTED_IN_VALUES.includes(v as UserInterestedIn)) {
            normalized.push(v as UserInterestedIn);
          } else if ((v as string) === 'TRANS') {
            if (!normalized.includes('TRANS_MEN')) normalized.push('TRANS_MEN');
            if (!normalized.includes('TRANS_WOMEN')) normalized.push('TRANS_WOMEN');
          }
        }
        setInterestedIn(normalized);
        setPlatformPurposes(parsePlatformPurposesInput(d.platformPurposes));
        if (
          d.sexualOrientation &&
          USER_SEXUAL_ORIENTATION_VALUES.includes(d.sexualOrientation as UserSexualOrientation)
        ) {
          setSexualOrientation(d.sexualOrientation as UserSexualOrientation);
        } else if (d.sexualOrientation === null) {
          setSexualOrientation('NONE');
        }
      }
    } catch (error) {
      console.error('Erro ao buscar preferências de e-mail do perfil:', error);
      setPrefsLoaded(true);
    }
  };

  const patchTransactionalEmails = async (partial: {
    emailNotifyNewFollowers?: boolean;
    emailNotifyFriendRequests?: boolean;
    emailNotifyMessagesWhenOffline?: boolean;
    emailNotifyNewPostsFromFollowing?: boolean;
    emailNotifyPostReactions?: boolean;
  }): Promise<boolean> => {
    try {
      setSavingTransactional(true);
      const res = await userApi.updateTransactionalEmailPreferences(partial);
      if (res.success && res.data) {
        setEmailNotifyFollowers(res.data.emailNotifyNewFollowers !== false);
        setEmailNotifyFriendRequests(res.data.emailNotifyFriendRequests !== false);
        setEmailNotifyOfflineMessages(res.data.emailNotifyMessagesWhenOffline !== false);
        setEmailNotifyNewPosts(res.data.emailNotifyNewPostsFromFollowing !== false);
        setEmailNotifyPostReactions(res.data.emailNotifyPostReactions !== false);
        showToast.success('Sucesso', 'Preferências de e-mail atualizadas.');
        return true;
      }
      return false;
    } catch (e) {
      console.error('Erro ao salvar e-mails transacionais:', e);
      showToast.error('Erro', 'Não foi possível salvar as preferências de e-mail.');
      return false;
    } finally {
      setSavingTransactional(false);
    }
  };

  const handleToggleCategory = (categoryId: string, enabled: boolean) => {
    const newBlockedCategories = enabled
      ? localBlockedCategories.filter(id => id !== categoryId)
      : [...localBlockedCategories, categoryId];
    
    setLocalBlockedCategories(newBlockedCategories);
    hasUnsavedChanges.current = true;
  };

  const handleSavePreferences = async () => {
    try {
      setSaving(true);
      const response = await userApi.updateCategoryPreferences(localBlockedCategories);

      if (response.success) {
        await fetchPreferences();
        showToast.success('Sucesso', 'Preferências salvas com sucesso');
        hasUnsavedChanges.current = false;
      } else {
        showToast.error('Erro', response.message || 'Erro ao salvar preferências');
      }
    } catch (error: any) {
      console.error('Erro ao salvar preferências:', error);
      showToast.error('Erro', 'Erro ao salvar preferências');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setSaving(true);
      const response = await userApi.resetCategoryPreferences();

      if (response.success) {
        await fetchPreferences();
        showToast.success('Sucesso', 'Preferências resetadas com sucesso');
      } else {
        showToast.error('Erro', response.message || 'Erro ao resetar preferências');
      }
    } catch (error: any) {
      console.error('Erro ao resetar preferências:', error);
      showToast.error('Erro', 'Erro ao resetar preferências');
    } finally {
      setSaving(false);
    }
  };

  const openResetDialog = () => {
    showConfirm(
      'Resetar Preferências',
      'Tem certeza que deseja resetar todas as suas preferências de categorias? Isso irá desbloquear todas as categorias e limpar seu histórico de interações.',
      handleReset,
      {
        confirmText: 'Resetar',
        cancelText: 'Cancelar',
      }
    );
  };

  const handleToggleEmailMarketing = async (enabled: boolean) => {
    try {
      setSavingEmailPref(true);
      setEmailMarketingEnabled(enabled);

      const response = await userApi.updateEmailMarketing(enabled);

      if (response.success) {
        showToast.success('Sucesso', response.message || (enabled ? 'Você voltará a receber emails de marketing.' : 'Você não receberá mais emails de marketing.'));
      } else {
        setEmailMarketingEnabled(!enabled);
        showToast.error('Erro', response.message || 'Erro ao atualizar preferência');
      }
    } catch (error: any) {
      console.error('Erro ao atualizar preferência de email marketing:', error);
      setEmailMarketingEnabled(!enabled);
      showToast.error('Erro', 'Erro ao atualizar preferência de email');
    } finally {
      setSavingEmailPref(false);
    }
  };

  const getCategoryName = (categoryId: string) => {
    return FIXED_CATEGORIES.find(c => c._id === categoryId)?.name || categoryId;
  };

  const hasChanges = JSON.stringify(localBlockedCategories.sort()) !== JSON.stringify((preferences?.blockedCategories || []).sort());

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ThemedStatusBar />
        <View style={styles.header}>
          <BackButton title="Configurações" />
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>⚙️ Preferências</Text>
          </View>
        </View>
        {renderPreferencesSkeleton()}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ThemedStatusBar />
      <View style={styles.header}>
        <BackButton title="Configurações" />
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>⚙️ Preferências</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.description}>
          Personalize suas preferências de conteúdo e notificações.
        </Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎨 Aparência</Text>

          {THEME_MODE_OPTIONS.map((option) => {
            const selected = mode === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.emailItem, selected && styles.themeOptionSelected]}
                onPress={() => setMode(option.value)}
                activeOpacity={0.7}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <View style={styles.emailInfo}>
                  <Text style={styles.emailTitle}>{option.label}</Text>
                  <Text style={styles.emailDescription}>{option.description}</Text>
                </View>
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={selected ? colors.secondary.main : colors.text.tertiary}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        <ProfileVisibilityPreferencesSection
          planType={user?.plan?.type}
          value={profileVisibility}
          disabled={!prefsLoaded}
          onChange={setProfileVisibility}
        />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👤 Conta</Text>
          <Text style={styles.sectionDescription}>
            Gênero, interesses e orientação sexual ajudam na descoberta. Objetivos na plataforma são
            obrigatórios.
          </Text>

          <Text style={styles.fieldLabel}>@ atual</Text>
          <Text style={styles.currentUsername}>@{user?.username || '—'}</Text>
          <Button
            variant="outline"
            onPress={() => setUsernameModalOpen(true)}
            disabled={!prefsLoaded}
            style={{ marginBottom: 16 }}
          >
            Alterar @
          </Button>

          <Text style={styles.fieldLabel}>Sexo</Text>
          <Select
            selectedValue={gender}
            onValueChange={(v) => setGender(v as UserGenderIdentity)}
            placeholder="Selecione"
            disabled={savingDemographics}
            items={USER_GENDER_IDENTITY_VALUES.map((value) => ({
              value,
              label: USER_GENDER_LABELS[value],
            }))}
          />
          {!gender ? (
            <Text style={styles.helperMuted}>Não informado</Text>
          ) : null}

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>Orientação sexual</Text>
          <Select
            selectedValue={sexualOrientation}
            onValueChange={(v) =>
              setSexualOrientation(v as UserSexualOrientation | '' | 'NONE')
            }
            placeholder="Selecione (opcional)"
            disabled={savingDemographics}
            items={[
              { value: '', label: 'Não informado' },
              { value: 'NONE', label: 'Prefiro não dizer' },
              ...USER_SEXUAL_ORIENTATION_VALUES.map((value) => ({
                value,
                label: USER_SEXUAL_ORIENTATION_LABELS[value],
              })),
            ]}
          />

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>Tenho interesse em conhecer</Text>
          <View style={styles.chipsContainer}>
            {USER_INTERESTED_IN_VALUES.map((value) => {
              const active = interestedIn.includes(value);
              return (
                <TouchableOpacity
                  key={value}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() =>
                    setInterestedIn((prev) =>
                      active ? prev.filter((v) => v !== value) : [...prev, value]
                    )
                  }
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {USER_INTERESTED_IN_LABELS[value]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>O que você busca na Melter?</Text>
          <Text style={styles.helperMuted}>Marque tudo que se aplica.</Text>
          <View style={styles.chipsContainer}>
            {USER_PLATFORM_PURPOSE_VALUES.map((value) => {
              const active = platformPurposes.includes(value);
              return (
                <TouchableOpacity
                  key={value}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() =>
                    setPlatformPurposes((prev) =>
                      active ? prev.filter((v) => v !== value) : [...prev, value]
                    )
                  }
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {USER_PLATFORM_PURPOSE_LABELS[value]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Button
            onPress={async () => {
              if (!gender) {
                showToast.error('Erro', 'Selecione como você se identifica');
                return;
              }
              if (platformPurposes.length < 1) {
                showToast.error('Erro', 'Selecione pelo menos um objetivo na plataforma');
                return;
              }
              try {
                setSavingDemographics(true);
                const res = await userApi.updateUserDemographics({
                  gender,
                  interestedIn,
                  platformPurposes,
                  sexualOrientation:
                    sexualOrientation === '' || sexualOrientation === 'NONE'
                      ? null
                      : sexualOrientation,
                });
                if (res.success) {
                  showToast.success('Sucesso', 'Perfil atualizado.');
                  await refreshDiscoveryPreference();
                }
              } catch {
                showToast.error('Erro', 'Não foi possível salvar.');
              } finally {
                setSavingDemographics(false);
              }
            }}
            disabled={savingDemographics}
            loading={savingDemographics}
            style={{ marginTop: 12 }}
          >
            Salvar perfil
          </Button>
        </View>

        <LocationPreferencesSection prefsLoaded={prefsLoaded} />

        <NotificationSoundsPreferencesSection />

        <BiometricLockPreferencesSection />

        {/* Ranking de Categorias */}
        {preferences && preferences.categoryRanking.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>📊 Categorias Favoritas</Text>
            <Text style={styles.sectionDescription}>
              Categorias com mais interações baseadas no seu histórico
            </Text>
            <View style={styles.chipsContainer}>
              {preferences.categoryRanking.map((item) => (
                <View key={item.category} style={styles.chip}>
                  <Text style={styles.chipText}>
                    {getCategoryName(item.category)} ({item.count})
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Bloquear / Permitir Categorias */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎯 Categorias para Ver</Text>
          <Text style={styles.sectionDescription}>
            Desative categorias que você não deseja ver no feed. Categorias desativadas não aparecerão mais no seu feed.
          </Text>

          <View style={styles.categoriesList}>
            {FIXED_CATEGORIES.map((category) => {
              const isBlocked = localBlockedCategories.includes(category._id);
              const isEnabled = !isBlocked;
              return (
                <View key={category._id} style={styles.categoryItem}>
                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryName}>{category.name}</Text>
                  </View>
                  <Switch
                    value={isEnabled}
                    onValueChange={(checked) => handleToggleCategory(category._id, checked)}
                    disabled={saving}
                    trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
                    thumbColor="#ffffff"
                  />
                </View>
              );
            })}
          </View>

          {hasChanges && (
            <View style={styles.warningContainer}>
              <Ionicons name="warning-outline" size={20} color={colors.states.warning} />
              <Text style={styles.warningText}>
                Você tem alterações não salvas
              </Text>
            </View>
          )}

          <Button
            onPress={handleSavePreferences}
            disabled={saving || !hasChanges}
            loading={saving}
            style={styles.saveButton}
          >
            Salvar Preferências
          </Button>

          <View style={styles.infoContainer}>
            <Ionicons name="information-circle-outline" size={20} color={colors.primary.main} />
            <Text style={styles.infoText}>
              <Text style={styles.infoBold}>Como funciona:</Text> Categorias desativadas não aparecerão no seu feed. Você pode reativá-las a qualquer momento.
            </Text>
          </View>

          <Button
            variant="outline"
            onPress={openResetDialog}
            disabled={saving}
            style={styles.resetButton}
          >
            Resetar Preferências
          </Button>
        </View>

        {/* E-mails de atividade (API Melter) */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📧 Avisos por e-mail</Text>
          <Text style={styles.sectionDescription}>
            Novos seguidores: e-mail mesmo com o app aberto. Mensagens: só quando você não estiver com o chat ativo no Melter.
          </Text>

          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Novos seguidores</Text>
              <Text style={styles.emailDescription}>
                Aviso quando alguém começar a te seguir.
              </Text>
            </View>
            <Switch
              value={emailNotifyFollowers}
              onValueChange={async (checked) => {
                const prev = emailNotifyFollowers;
                setEmailNotifyFollowers(checked);
                const ok = await patchTransactionalEmails({ emailNotifyNewFollowers: checked });
                if (!ok) setEmailNotifyFollowers(prev);
              }}
              disabled={savingTransactional}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Pedidos de amizade</Text>
              <Text style={styles.emailDescription}>
                Aviso quando alguém enviar um pedido de amizade.
              </Text>
            </View>
            <Switch
              value={emailNotifyFriendRequests}
              onValueChange={async (checked) => {
                const prev = emailNotifyFriendRequests;
                setEmailNotifyFriendRequests(checked);
                const ok = await patchTransactionalEmails({ emailNotifyFriendRequests: checked });
                if (!ok) setEmailNotifyFriendRequests(prev);
              }}
              disabled={savingTransactional}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Mensagens quando ausente</Text>
              <Text style={styles.emailDescription}>
                E-mail se um amigo enviar mensagem e você não estiver com o chat ativo.
              </Text>
            </View>
            <Switch
              value={emailNotifyOfflineMessages}
              onValueChange={async (checked) => {
                const prev = emailNotifyOfflineMessages;
                setEmailNotifyOfflineMessages(checked);
                const ok = await patchTransactionalEmails({ emailNotifyMessagesWhenOffline: checked });
                if (!ok) setEmailNotifyOfflineMessages(prev);
              }}
              disabled={savingTransactional}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Novos posts de quem você segue</Text>
              <Text style={styles.emailDescription}>
                E-mail quando alguém que você segue publicar um post.
              </Text>
            </View>
            <Switch
              value={emailNotifyNewPosts}
              onValueChange={async (checked) => {
                const prev = emailNotifyNewPosts;
                setEmailNotifyNewPosts(checked);
                const ok = await patchTransactionalEmails({ emailNotifyNewPostsFromFollowing: checked });
                if (!ok) setEmailNotifyNewPosts(prev);
              }}
              disabled={savingTransactional}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Curtidas nos seus posts</Text>
              <Text style={styles.emailDescription}>
                E-mail quando alguém curtir ou reagir a um post seu.
              </Text>
            </View>
            <Switch
              value={emailNotifyPostReactions}
              onValueChange={async (checked) => {
                const prev = emailNotifyPostReactions;
                setEmailNotifyPostReactions(checked);
                const ok = await patchTransactionalEmails({ emailNotifyPostReactions: checked });
                if (!ok) setEmailNotifyPostReactions(prev);
              }}
              disabled={savingTransactional}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>
        </View>

        {/* Preferências de Email Marketing */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📣 Email marketing</Text>
          
          <View style={styles.emailItem}>
            <View style={styles.emailInfo}>
              <Text style={styles.emailTitle}>Email Marketing</Text>
              <Text style={styles.emailDescription}>
                Receber emails promocionais e novidades sobre o Melter
              </Text>
            </View>
            <Switch
              value={emailMarketingEnabled ?? true}
              onValueChange={handleToggleEmailMarketing}
              disabled={savingEmailPref}
              trackColor={{ false: colors.border.medium, true: colors.secondary.main }}
              thumbColor="#ffffff"
            />
          </View>

          <View style={styles.emailNote}>
            <Ionicons name="mail-outline" size={16} color={colors.text.secondary} />
            <Text style={styles.emailNoteText}>
              Você continuará recebendo emails essenciais mesmo com esta opção desativada.
            </Text>
          </View>
        </View>
      </ScrollView>

      <ChangeUsernameModal visible={usernameModalOpen} onClose={() => setUsernameModalOpen(false)} />
    </View>
  );
}

const createStyles = (c: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background.default,
  },
  header: {
    backgroundColor: c.background.paper,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
    paddingBottom: 12,
  },
  headerContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: c.text.primary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    color: c.text.secondary,
  },
  prefSkeletonDescription: {
    width: '100%',
    height: 42,
    borderRadius: 8,
    backgroundColor: c.background.tertiary,
    marginBottom: 20,
  },
  prefSkeletonSection: {
    gap: 10,
  },
  prefSkeletonTitle: {
    width: '50%',
    height: 12,
    borderRadius: 6,
    backgroundColor: c.background.tertiary,
    marginBottom: 4,
  },
  prefSkeletonItem: {
    width: '100%',
    height: 52,
    borderRadius: 10,
    backgroundColor: c.background.tertiary,
  },
  scrollContent: {
    padding: 16,
  },
  description: {
    fontSize: 14,
    color: c.text.secondary,
    marginBottom: 24,
    lineHeight: 20,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: 14,
    color: c.text.secondary,
    marginBottom: 16,
    lineHeight: 20,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 8,
  },
  currentUsername: {
    fontSize: 16,
    fontWeight: '600',
    color: c.primary.main,
    marginBottom: 12,
  },
  helperMuted: {
    fontSize: 12,
    color: c.text.secondary,
    marginTop: 8,
    marginBottom: 4,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.border.medium,
    backgroundColor: c.background.default,
  },
  chipActive: {
    borderColor: c.secondary.main,
    backgroundColor: c.secondary.main,
  },
  chipText: {
    fontSize: 13,
    color: c.text.primary,
  },
  chipTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  categoriesList: {
    gap: 12,
    marginBottom: 16,
  },
  categoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.background.paper,
    borderRadius: SURFACE_RADIUS,
    padding: 16,
    borderWidth: 1,
    borderColor: c.divider,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '500',
    color: c.text.primary,
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.states.warning + '20',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  warningText: {
    fontSize: 14,
    color: c.states.warning,
    flex: 1,
  },
  saveButton: {
    marginBottom: 16,
  },
  infoContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: c.primary.light + '20',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  infoText: {
    fontSize: 14,
    color: c.text.secondary,
    flex: 1,
    lineHeight: 20,
  },
  infoBold: {
    fontWeight: '600',
    color: c.text.primary,
  },
  resetButton: {
    marginBottom: 0,
  },
  emailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.background.paper,
    borderRadius: SURFACE_RADIUS,
    padding: 16,
    borderWidth: 1,
    borderColor: c.divider,
    marginBottom: 12,
  },
  themeOptionSelected: {
    borderColor: c.secondary.main,
    backgroundColor: c.action.selected,
  },
  emailInfo: {
    flex: 1,
    marginRight: 16,
  },
  emailTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 4,
  },
  emailDescription: {
    fontSize: 14,
    color: c.text.secondary,
    lineHeight: 20,
  },
  emailNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  emailNoteText: {
    fontSize: 12,
    color: c.text.secondary,
    flex: 1,
    lineHeight: 18,
  },
});

