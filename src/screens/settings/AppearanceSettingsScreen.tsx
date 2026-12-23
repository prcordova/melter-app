import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Switch,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Picker } from '@react-native-picker/picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { BackButton } from '../../components/BackButton';
import { ColorPickerField } from '../../components/ColorPickerField';
import { PlanLocker } from '../../components/PlanLocker';
import { EditableAvatar } from '../../components/EditableAvatar';
import { profileApi, userApi } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useAppTheme, useThemedStyles } from '../../contexts/ThemeContext';
import type { AppPalette } from '../../theme/palettes';
import { ThemedStatusBar } from '../../components/ThemedStatusBar';
import { showToast } from '../../components/CustomToast';
import { getImageUrl } from '../../utils/image';
import { PLAN_LIMITS, type PlanType } from '../../config/plan-features';
import type { UsernameDisplayEffectConfig } from '../../types/username-display-effect';
import {
  DEFAULT_USERNAME_DISPLAY_EFFECT,
  normalizeUsernameDisplayEffect,
} from '../../types/username-display-effect';
import { ProfileGradientEffectSection } from './ProfileGradientEffectSection';
import { ProfileAiModerationModal } from '../../components/profile/ProfileAiModerationModal';
import { ProfileContentSafetyHint } from '../../components/profile/ProfileContentSafetyHint';
import type { ProfileContentSafetyPublic } from '../../types/profile-content-safety';
import { useNavigation, useRoute } from '@react-navigation/native';
import { CustomModal } from '../../components/CustomModal';
import { CustomSelect } from '../../components/CustomSelect';
import {
  PROFILE_THEME_COLOR_KEYS,
  PROFILE_THEME_PRESETS,
  type ProfileThemePresetId,
} from '../../config/users/profile-appearance-themes';

type AppearanceEditMode = 'simple' | 'advanced';

interface ProfileSettings {
  backgroundColor: string;
  cardColor: string;
  textColor: string;
  cardTextColor: string;
  displayMode: 'list' | 'grid';
  gridAlignment: 'flex-start' | 'center' | 'flex-end';
  cardStyle: 'rounded' | 'square' | 'pill';
  animation: 'none' | 'fade' | 'slide' | 'bounce';
  font: 'default' | 'serif' | 'mono';
  spacing: number;
  sortMode: 'custom' | 'date' | 'name' | 'likes';
  likesColor: string;
  backgroundImage: string | null;
  backgroundMode: 'full' | 'top';
  backgroundOverlay: boolean;
  backgroundOverlayOpacity: number;
  showLikes: boolean;
  showViews: boolean;
  showPosts: boolean;
  /** false = outros não abrem listas de seguidores/seguindo */
  showFollowersFollowing: boolean;
  /** true = não apareço nas listas de seguidores/seguindo em perfis de terceiros (dono do perfil e admins veem) */
  hideFromOthersFollowLists: boolean;
  /** PRO+ — ocultar @ na lista expandida de reações em posts de terceiros */
  hideIdentityInPostReactions: boolean;
  /** PRO+ — ninguém vê quem visualizou o story */
  hideStoryViewersList: boolean;
  postsLimit: number;
  buttonBackgroundColor: string | null;
  buttonTextColor: string | null;
  statusMessageTextColor: string | null;
  statusMessageContainerBg: string | null;
  statusMessageBubbleBg: string | null;
  /** Tema pronto (modo Simples, todos os planos); null = cores livres. */
  themePresetId: ProfileThemePresetId | null;
}

interface UserStatus {
  visibility: 'online' | 'busy' | 'offline';
  customMessage: string;
}

function mergeUsernameDisplayEffect(raw: unknown): UsernameDisplayEffectConfig {
  const n = normalizeUsernameDisplayEffect(raw);
  if (!n) return { ...DEFAULT_USERNAME_DISPLAY_EFFECT };
  return { ...DEFAULT_USERNAME_DISPLAY_EFFECT, ...n };
}

export function AppearanceSettingsScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const renderAppearanceSkeleton = () => (
    <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
      {Array.from({ length: 4 }).map((_, index) => (
        <View key={`appearance-skeleton-${index}`} style={styles.skeletonSection}>
          <View style={styles.skeletonTitle} />
          <View style={styles.skeletonField} />
          <View style={styles.skeletonField} />
        </View>
      ))}
    </ScrollView>
  );

  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  
  const [settings, setSettings] = useState<ProfileSettings>({
    backgroundColor: '#ffffff',
    cardColor: '#f5f5f5',
    textColor: '#000000',
    cardTextColor: '#000000',
    displayMode: 'list',
    gridAlignment: 'center',
    cardStyle: 'rounded',
    animation: 'none',
    font: 'default',
    spacing: 16,
    sortMode: 'custom',
    likesColor: '#ff0000',
    backgroundImage: null,
    backgroundMode: 'full',
    backgroundOverlay: false,
    backgroundOverlayOpacity: 0,
    showLikes: true,
    showViews: true,
    showPosts: true,
    showFollowersFollowing: true,
    hideFromOthersFollowLists: false,
    hideIdentityInPostReactions: false,
    hideStoryViewersList: false,
    postsLimit: 3,
    buttonBackgroundColor: null,
    buttonTextColor: null,
    statusMessageTextColor: null,
    statusMessageContainerBg: null,
    statusMessageBubbleBg: null,
    themePresetId: null,
  });
  const navigation = useNavigation();
  const route = useRoute();
  const isOnboarding = (route.params as { onboarding?: boolean } | undefined)?.onboarding === true;
  const [editMode, setEditMode] = useState<AppearanceEditMode>('simple');
  const [onboardingSavedOpen, setOnboardingSavedOpen] = useState(false);
  const isAdvanced = editMode === 'advanced' && !isOnboarding;

  const [userStatus, setUserStatus] = useState<UserStatus>({
    visibility: 'online',
    customMessage: '',
  });

  const [bio, setBio] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [backgroundPreview, setBackgroundPreview] = useState<string | null>(null);
  const [pendingAvatar, setPendingAvatar] = useState<string | null>(null);
  const [pendingBackground, setPendingBackground] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<any>(null);
  const [usernameEffect, setUsernameEffect] = useState<UsernameDisplayEffectConfig>(() => ({
    ...DEFAULT_USERNAME_DISPLAY_EFFECT,
  }));

  const [statusMessageEffect, setStatusMessageEffect] = useState<UsernameDisplayEffectConfig>(() => ({
    ...DEFAULT_USERNAME_DISPLAY_EFFECT,
  }));
  const [contentSafety, setContentSafety] = useState<ProfileContentSafetyPublic | null>(null);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);
      const response = await userApi.getMyProfile({ scope: 'full' });

      if (response.success) {
        const data = response.data;
        setProfileData(data);

        const planType = (data.plan?.type || 'FREE') as PlanType;
        const followListPrivacyAllowed = PLAN_LIMITS[planType].canControlFollowListsPrivacy;
        const proPlusReactionPrivacy = PLAN_LIMITS[planType].canHideIdentityInPostReactions;
        const proPlusStoryViewsPrivacy = PLAN_LIMITS[planType].canHideStoryViewersList;
        
        // Carregar bio
        setBio(data.bio || '');

        // Carregar settings do perfil
        const profile = data.profile || {};
        const hasHideFromOthersKey = Object.prototype.hasOwnProperty.call(profile as object, 'hideFromOthersFollowLists');
        const hasHideReactionKey = Object.prototype.hasOwnProperty.call(profile as object, 'hideIdentityInPostReactions');
        const hasHideStoryViewsKey = Object.prototype.hasOwnProperty.call(profile as object, 'hideStoryViewersList');
        setSettings((prev) => ({
          ...prev,
          backgroundColor: profile.backgroundColor || prev.backgroundColor,
          cardColor: profile.cardColor || prev.cardColor,
          textColor: profile.textColor || prev.textColor,
          cardTextColor: profile.cardTextColor || prev.cardTextColor,
          displayMode: profile.displayMode || prev.displayMode,
          gridAlignment: profile.gridAlignment || prev.gridAlignment,
          cardStyle: profile.cardStyle || prev.cardStyle,
          animation: profile.animation || prev.animation,
          font: profile.font || prev.font,
          spacing: profile.spacing !== undefined ? profile.spacing : prev.spacing,
          sortMode: profile.sortMode || prev.sortMode,
          likesColor: profile.likesColor || prev.likesColor,
          backgroundImage: profile.backgroundImage || null,
          backgroundMode: profile.backgroundMode || prev.backgroundMode,
          backgroundOverlay: profile.backgroundOverlay !== undefined ? profile.backgroundOverlay : prev.backgroundOverlay,
          backgroundOverlayOpacity: profile.backgroundOverlayOpacity !== undefined 
            ? Math.max(0, Math.min(100, Number(profile.backgroundOverlayOpacity) || 0))
            : prev.backgroundOverlayOpacity,
          showLikes: profile.showLikes !== undefined ? profile.showLikes : prev.showLikes,
          showViews: profile.showViews !== undefined ? profile.showViews : prev.showViews,
          showPosts: profile.showPosts !== undefined ? profile.showPosts : (prev.showPosts ?? true),
          showFollowersFollowing: followListPrivacyAllowed
            ? (profile.showFollowersFollowing !== undefined
                ? profile.showFollowersFollowing
                : (prev.showFollowersFollowing ?? true))
            : true,
          hideFromOthersFollowLists: followListPrivacyAllowed
            ? hasHideFromOthersKey
              ? profile.hideFromOthersFollowLists === true
              : (prev.hideFromOthersFollowLists ?? false)
            : false,
          hideIdentityInPostReactions: proPlusReactionPrivacy
            ? hasHideReactionKey
              ? profile.hideIdentityInPostReactions === true
              : (prev.hideIdentityInPostReactions ?? false)
            : false,
          hideStoryViewersList: proPlusStoryViewsPrivacy
            ? hasHideStoryViewsKey
              ? profile.hideStoryViewersList === true
              : (prev.hideStoryViewersList ?? false)
            : false,
          postsLimit:
            profile.postsLimit !== undefined && profile.postsLimit !== null
              ? Math.min(3, Math.max(1, Math.round(Number(profile.postsLimit)) || 3))
              : Math.min(3, Math.max(1, prev.postsLimit ?? 3)),
          buttonBackgroundColor: profile.buttonBackgroundColor || null,
          buttonTextColor: profile.buttonTextColor || null,
          statusMessageTextColor:
            profile.statusMessageTextColor !== undefined && profile.statusMessageTextColor !== null
              ? profile.statusMessageTextColor
              : null,
          statusMessageContainerBg:
            profile.statusMessageContainerBg !== undefined && profile.statusMessageContainerBg !== null
              ? profile.statusMessageContainerBg
              : null,
          statusMessageBubbleBg:
            profile.statusMessageBubbleBg !== undefined && profile.statusMessageBubbleBg !== null
              ? profile.statusMessageBubbleBg
              : null,
          themePresetId: profile.themePresetId ?? null,
        }));

        setUsernameEffect(mergeUsernameDisplayEffect(profile.usernameDisplayEffect));
        setStatusMessageEffect(mergeUsernameDisplayEffect(profile.statusMessageDisplayEffect));

        // Carregar status
        const status = data.status || {};
        setUserStatus({
          visibility: status.visibility || 'online',
          customMessage: status.customMessage || '',
        });

        const safety = (data as { contentSafety?: ProfileContentSafetyPublic }).contentSafety;
        if (safety) {
          setContentSafety(safety);
        }
      }
    } catch (error) {
      console.error('Erro ao carregar perfil:', error);
      showToast.error('Erro', 'Não foi possível carregar o perfil');
    } finally {
      setLoading(false);
    }
  };

  const handleSettingsChange = (updates: Partial<ProfileSettings>) => {
    setSettings((prev) => {
      const newSettings = { ...prev, ...updates };
      // Cor editada à mão (modo Avançado) sai do tema pronto.
      const touchesThemeColor = PROFILE_THEME_COLOR_KEYS.some((key) => key in updates);
      if (touchesThemeColor && !('themePresetId' in updates)) {
        newSettings.themePresetId = null;
      }
      // Garantir que backgroundOverlayOpacity sempre seja um número válido entre 0 e 100
      if (newSettings.backgroundOverlayOpacity !== undefined) {
        newSettings.backgroundOverlayOpacity = Math.max(0, Math.min(100, Number(newSettings.backgroundOverlayOpacity) || 0));
      }
      return newSettings;
    });
    setHasChanges(true);
  };

  const handleStatusChange = (updates: Partial<UserStatus>) => {
    setUserStatus((prev) => ({ ...prev, ...updates }));
    setHasChanges(true);
  };

  const handleBioChange = (text: string) => {
    setBio(text);
    setHasChanges(true);
  };

  const handleAvatarChange = async (imageUri: string) => {
    try {
      setPendingAvatar(imageUri);
      setAvatarPreview(imageUri);
      setHasChanges(true);
    } catch (error) {
      console.error('Erro ao processar avatar:', error);
    }
  };

  const handleBackgroundPicker = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        showToast.error('Permissão negada', 'É necessário permitir acesso à galeria');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0 && result.assets[0]) {
        const imageUri = result.assets[0].uri;
        if (imageUri) {
          setPendingBackground(imageUri);
          setBackgroundPreview(imageUri);
          handleSettingsChange({ backgroundImage: imageUri });
        } else {
          showToast.error('Erro', 'Não foi possível obter a URI da imagem');
        }
      }
    } catch (error) {
      console.error('Erro ao selecionar background:', error);
      showToast.error('Erro', 'Não foi possível selecionar a imagem');
    }
  };

  const handleRemoveBackground = () => {
    setPendingBackground(null);
    setBackgroundPreview(null);
    handleSettingsChange({ backgroundImage: null });
  };

  const handleSaveChanges = async () => {
    try {
      setSaving(true);

      // 1. Upload avatar se houver
      let uploadedAvatarUrl: string | null = null;
      if (pendingAvatar) {
        try {
          setAiAnalyzing(true);
          const avatarResponse = await profileApi.uploadAvatar(pendingAvatar);
          if (avatarResponse.success) {
            uploadedAvatarUrl = avatarResponse.avatarUrl ?? null;
            if (avatarResponse.contentSafety) {
              setContentSafety(avatarResponse.contentSafety);
            }
            setPendingAvatar(null);
            setAvatarPreview(null);
            showToast.success('Sucesso', 'Avatar atualizado');
          }
        } catch (error) {
          console.error('Erro ao fazer upload do avatar:', error);
          showToast.error('Erro', 'Não foi possível atualizar o avatar');
        } finally {
          setAiAnalyzing(false);
        }
      }

      // 2. Upload background se houver
      let uploadedBackgroundUrl: string | null = null;
      if (pendingBackground) {
        try {
          setAiAnalyzing(true);
          const backgroundResponse = await profileApi.uploadBackground(pendingBackground);
          if (backgroundResponse.success) {
            uploadedBackgroundUrl = backgroundResponse.backgroundUrl ?? null;
            if (backgroundResponse.contentSafety) {
              setContentSafety(backgroundResponse.contentSafety);
            }
            setPendingBackground(null);
            setBackgroundPreview(null);
            showToast.success('Sucesso', 'Background atualizado');
          }
        } catch (error) {
          console.error('Erro ao fazer upload do background:', error);
          showToast.error('Erro', 'Não foi possível atualizar o background');
        } finally {
          setAiAnalyzing(false);
        }
      }

      // 3. Remover background se necessário
      if (!pendingBackground && !backgroundPreview && settings.backgroundImage === null && profileData?.profile?.backgroundImage) {
        try {
          await profileApi.deleteBackground();
        } catch (error) {
          console.error('Erro ao remover background:', error);
        }
      }

      const planType = (user?.plan?.type || 'FREE') as PlanType;
      const followPrivacyAllowed = PLAN_LIMITS[planType].canControlFollowListsPrivacy;
      const snapshotHideFromOthers =
        followPrivacyAllowed && settings.hideFromOthersFollowLists === true;
      const snapshotHideIdentityInPostReactions =
        PLAN_LIMITS[planType].canHideIdentityInPostReactions &&
        settings.hideIdentityInPostReactions === true;
      const snapshotHideStoryViewersList =
        PLAN_LIMITS[planType].canHideStoryViewersList && settings.hideStoryViewersList === true;

      // 4. Preparar payload do perfil
      const planLimits = PLAN_LIMITS[planType];
      const profilePayload: any = {
        ...(planLimits.canCustomizeColors
          ? {
              backgroundColor: settings.backgroundColor || '#ffffff',
              cardColor: settings.cardColor || '#f5f5f5',
              cardTextColor: settings.cardTextColor || '#000000',
            }
          : {}),
        ...(planLimits.canCustomizeTextColor || planLimits.canCustomizeColors
          ? { textColor: settings.textColor || '#000000' }
          : {}),
        displayMode: settings.displayMode,
        gridAlignment: settings.gridAlignment,
        cardStyle: settings.cardStyle,
        animation: settings.animation,
        font: settings.font,
        spacing: settings.spacing,
        sortMode: settings.sortMode,
        ...(planLimits.canCustomizeLikesColor ? { likesColor: settings.likesColor || '#ff0000' } : {}),
        showLikes: settings.showLikes,
        showViews: settings.showViews,
        showPosts: settings.showPosts,
        showFollowersFollowing: settings.showFollowersFollowing,
        hideFromOthersFollowLists: snapshotHideFromOthers,
        hideIdentityInPostReactions: snapshotHideIdentityInPostReactions,
        hideStoryViewersList: snapshotHideStoryViewersList,
        postsLimit: Math.min(3, Math.max(1, Math.round(Number(settings.postsLimit)) || 3)),
        themePresetId: settings.themePresetId ?? null,
      };

      // Background image (todos os planos)
      if (PLAN_LIMITS[planType].canUploadBackgroundImage) {
        if (uploadedBackgroundUrl) {
          profilePayload.backgroundImage = uploadedBackgroundUrl;
        } else if (settings.backgroundImage && typeof settings.backgroundImage === 'string') {
          profilePayload.backgroundImage = settings.backgroundImage;
        } else if (settings.backgroundImage === null) {
          profilePayload.backgroundImage = null;
        }
      }

      // Background mode e overlay (baseado no plano)
      if (user?.plan?.type === 'PRO' || user?.plan?.type === 'PRO_PLUS') {
        profilePayload.backgroundMode = settings.backgroundMode || 'full';
        profilePayload.backgroundOverlay = settings.backgroundOverlay !== undefined ? settings.backgroundOverlay : false;
        profilePayload.backgroundOverlayOpacity = settings.backgroundOverlayOpacity ?? 0;
      } else if (user?.plan?.type === 'STARTER') {
        profilePayload.backgroundMode = 'full';
        profilePayload.backgroundOverlay = false;
        profilePayload.backgroundOverlayOpacity = 0;
      } else {
        profilePayload.backgroundMode = 'full';
        profilePayload.backgroundOverlay = false;
        profilePayload.backgroundOverlayOpacity = 0;
      }

      // Cores dos botões (apenas para STARTER, PRO, PRO_PLUS)
      if (user?.plan?.type === 'STARTER' || user?.plan?.type === 'PRO' || user?.plan?.type === 'PRO_PLUS') {
        profilePayload.buttonBackgroundColor = settings.buttonBackgroundColor || null;
        profilePayload.buttonTextColor = settings.buttonTextColor || null;
      }

      if (user?.plan?.type === 'PRO' || user?.plan?.type === 'PRO_PLUS') {
        profilePayload.usernameDisplayEffect = usernameEffect;
        profilePayload.statusMessageDisplayEffect = statusMessageEffect;
      }

      if (
        user?.plan?.type === 'STARTER' ||
        user?.plan?.type === 'PRO' ||
        user?.plan?.type === 'PRO_PLUS'
      ) {
        profilePayload.statusMessageTextColor = settings.statusMessageTextColor;
        profilePayload.statusMessageContainerBg = settings.statusMessageContainerBg;
        profilePayload.statusMessageBubbleBg = settings.statusMessageBubbleBg;
      }

      try {
        const statusResponse = await userApi.updateStatus({
          visibility: userStatus.visibility,
          customMessage: userStatus.customMessage,
        });
        if (statusResponse.contentSafety) {
          setContentSafety(statusResponse.contentSafety);
        }
      } catch (statusError) {
        console.error('Erro ao salvar status:', statusError);
      }

      const updateResponse = await profileApi.updateProfile({
        bio,
        profile: profilePayload,
      });

      if (!updateResponse.success) {
        throw new Error('Erro ao salvar alterações');
      }

      if (updateResponse.data?.contentSafety) {
        setContentSafety(updateResponse.data.contentSafety);
      }

      // 6. Recarregar dados do usuário
      await refreshUser();
      await loadProfile();

      setHasChanges(false);
      showToast.success('Sucesso', 'Alterações salvas com sucesso');
      if (isOnboarding) setOnboardingSavedOpen(true);
    } catch (error) {
      console.error('Erro ao salvar alterações:', error);
      showToast.error('Erro', 'Não foi possível salvar as alterações');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <ThemedStatusBar />
        <View style={styles.header}>
          <BackButton title="Configurações" />
          <Text style={styles.headerTitle}>Aparência</Text>
        </View>
        {renderAppearanceSkeleton()}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ThemedStatusBar />
      <View style={styles.header}>
        <BackButton title="Configurações" />
        <Text style={styles.headerTitle}>Aparência</Text>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {!isOnboarding ? (
          <View style={styles.modeRow} accessibilityRole="radiogroup">
            {(
              [
                { value: 'simple', label: 'Simples', hint: 'Temas prontos, foto e fundo' },
                { value: 'advanced', label: 'Avançado', hint: 'Todas as cores e ajustes' },
              ] as const
            ).map((option) => {
              const selected = editMode === option.value;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.modeOption, selected && styles.modeOptionActive]}
                  onPress={() => setEditMode(option.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text style={[styles.modeOptionTitle, selected && styles.modeOptionTitleActive]}>
                    {option.label}
                  </Text>
                  <Text style={styles.modeOptionHint}>{option.hint}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        {!isAdvanced ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🎨 Temas</Text>
            <Text style={styles.helperCaption}>
              Um toque aplica fundo, cards, textos e botões. Disponível em todos os planos.
            </Text>
            <CustomSelect
              variant="filledColor"
              placeholder="Escolher tema"
              value={settings.themePresetId ?? ''}
              options={PROFILE_THEME_PRESETS.map((preset) => ({
                value: preset.id,
                label: preset.name,
                fillColor: preset.colors.backgroundColor,
                textColor: preset.colors.textColor,
                accentColor: preset.colors.buttonBackgroundColor,
              }))}
              onChange={(presetId) => {
                const preset = PROFILE_THEME_PRESETS.find((p) => p.id === presetId);
                if (!preset) return;
                handleSettingsChange({ ...preset.colors, themePresetId: preset.id });
              }}
            />
          </View>
        ) : null}

        {/* Seção: Avatar e Bio */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👤 Avatar e Bio</Text>
          
          <View style={styles.avatarContainer}>
            <EditableAvatar
              src={avatarPreview || user?.avatar || null}
              username={user?.username}
              planType={user?.plan?.type}
              editable
              onAvatarChange={handleAvatarChange}
              size={96}
            />
          </View>

          <View style={styles.fieldContainer}>
            <Text style={styles.fieldLabel}>Biografia</Text>
            <TextInput
              style={styles.bioInput}
              value={bio}
              onChangeText={handleBioChange}
              placeholder="Escreva uma biografia..."
              placeholderTextColor={colors.text.tertiary}
              multiline
              numberOfLines={3}
              maxLength={500}
            />
            <Text style={styles.charCount}>{bio.length}/500</Text>
            <ProfileContentSafetyHint
              restrictedForGuests={Boolean(contentSafety?.restrictedForGuests)}
              reasons={contentSafety?.reasons}
            />
          </View>

          {isAdvanced ? (
          <View style={styles.fieldContainer}>
            <Text style={styles.fieldLabel}>Status de Visibilidade</Text>
            <View style={styles.statusContainer}>
              <TouchableOpacity
                style={[
                  styles.statusOption,
                  userStatus.visibility === 'online' && styles.statusOptionActive,
                ]}
                onPress={() => handleStatusChange({ visibility: 'online' })}
              >
                <View style={[styles.statusDot, { backgroundColor: '#4caf50' }]} />
                <Text style={styles.statusText}>Online</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusOption,
                  userStatus.visibility === 'busy' && styles.statusOptionActive,
                ]}
                onPress={() => handleStatusChange({ visibility: 'busy' })}
              >
                <View style={[styles.statusDot, { backgroundColor: '#f44336' }]} />
                <Text style={styles.statusText}>Ausente</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.statusOption,
                  userStatus.visibility === 'offline' && styles.statusOptionActive,
                ]}
                onPress={() => handleStatusChange({ visibility: 'offline' })}
              >
                <View style={[styles.statusDot, { backgroundColor: '#9e9e9e' }]} />
                <Text style={styles.statusText}>Offline</Text>
              </TouchableOpacity>
            </View>
          </View>
          ) : null}

          <View style={styles.fieldContainer}>
            <Text style={styles.fieldLabel}>Mensagem Personalizada</Text>
            <TextInput
              style={styles.bioInput}
              value={userStatus.customMessage}
              onChangeText={(text) => handleStatusChange({ customMessage: text.slice(0, 100) })}
              placeholder="Ex: Trabalhando..."
              placeholderTextColor={colors.text.tertiary}
              maxLength={100}
            />
            <Text style={styles.charCount}>{userStatus.customMessage.length}/100</Text>
          </View>

          {isAdvanced ? (
          <>
          <Text style={[styles.fieldLabel, { marginTop: 8 }]}>Aparência do balão de status</Text>
          <Text style={{ fontSize: 12, color: colors.text.secondary, marginBottom: 12 }}>
            Cores do balão no perfil público (STARTER ou superior).
          </Text>
          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor do texto da mensagem"
              value={settings.statusMessageTextColor || settings.textColor}
              onChange={(color) => handleSettingsChange({ statusMessageTextColor: color })}
            />
            <ColorPickerField
              label="Fundo do balão (externo)"
              value={settings.statusMessageContainerBg || settings.cardColor}
              onChange={(color) => handleSettingsChange({ statusMessageContainerBg: color })}
            />
            <ColorPickerField
              label="Fundo interno (área do texto)"
              value={settings.statusMessageBubbleBg || settings.cardColor}
              onChange={(color) => handleSettingsChange({ statusMessageBubbleBg: color })}
            />
            <TouchableOpacity
              onPress={() =>
                handleSettingsChange({
                  statusMessageTextColor: null,
                  statusMessageContainerBg: null,
                  statusMessageBubbleBg: null,
                })
              }
            >
              <Text style={{ fontSize: 14, color: colors.primary.main, marginTop: 8 }}>
                Restaurar cores padrão
              </Text>
            </TouchableOpacity>
          </PlanLocker>
          </>
          ) : null}
        </View>

        {isAdvanced ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👁 Visibilidade do perfil</Text>
          <Text style={styles.helperCaption}>
            Defina o que os visitantes veem no seu perfil público: estatísticas dos links, posts recentes e listas de
            seguidores.
          </Text>
          <View style={styles.fieldContainer}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Mostrar Visualizações</Text>
              <Switch
                value={settings.showViews}
                onValueChange={(value) => handleSettingsChange({ showViews: value })}
                trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                thumbColor="#ffffff"
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Mostrar Likes</Text>
              <Switch
                value={settings.showLikes}
                onValueChange={(value) => handleSettingsChange({ showLikes: value })}
                trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                thumbColor="#ffffff"
              />
            </View>
            <View style={[styles.switchRow, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.switchLabel}>Mostrar Posts Recentes</Text>
                <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 4, lineHeight: 16 }}>
                  Mostrar seus últimos posts no perfil público
                </Text>
              </View>
              <Switch
                value={settings.showPosts}
                onValueChange={(value) =>
                  handleSettingsChange({ showPosts: value, postsLimit: value ? 3 : 1 })
                }
                trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                thumbColor="#ffffff"
              />
            </View>
          </View>
          <PlanLocker requiredPlan="PRO" currentPlan={user?.plan?.type}>
            <View style={[styles.fieldContainer, { marginBottom: 0 }]}>
              <View style={[styles.switchRow, { alignItems: 'flex-start' }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.switchLabel}>Permitir que outros abram as listas no meu perfil</Text>
                  <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 4, lineHeight: 16 }}>
                    PRO e PRO+. Se desativar, os números continuam, mas as listas de seguidores/seguindo não abrem para
                    visitantes (só você e admins).
                  </Text>
                </View>
                <Switch
                  value={settings.showFollowersFollowing}
                  onValueChange={(value) => handleSettingsChange({ showFollowersFollowing: value })}
                  trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                  thumbColor="#ffffff"
                />
              </View>
              <View style={[styles.switchRow, { alignItems: 'flex-start', marginTop: 16 }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.switchLabel}>Ocultar-me nas listas dos perfis de outras pessoas</Text>
                  <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 4, lineHeight: 16 }}>
                    PRO e PRO+. Quando ativo, você não aparece nas listas quando alguém visita o perfil de outra conta.
                    O dono desse perfil continua a ver você na lista dele.
                  </Text>
                </View>
                <Switch
                  value={settings.hideFromOthersFollowLists}
                  onValueChange={(value) => handleSettingsChange({ hideFromOthersFollowLists: value })}
                  trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                  thumbColor="#ffffff"
                />
              </View>
            </View>
          </PlanLocker>
          <PlanLocker requiredPlan="PRO_PLUS" currentPlan={user?.plan?.type}>
            <View style={[styles.fieldContainer, { marginBottom: 0 }]}>
              <View style={[styles.switchRow, { alignItems: 'flex-start' }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.switchLabel}>Ocultar meu nome nas reações em posts de outros</Text>
                  <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 4, lineHeight: 16 }}>
                    PRO+. Ao expandir quem reagiu, outros não veem seu @ (o dono do post e você continuam vendo).
                  </Text>
                </View>
                <Switch
                  value={settings.hideIdentityInPostReactions}
                  onValueChange={(value) => handleSettingsChange({ hideIdentityInPostReactions: value })}
                  trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                  thumbColor="#ffffff"
                />
              </View>
              <View style={[styles.switchRow, { alignItems: 'flex-start', marginTop: 16 }]}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.switchLabel}>Ocultar lista de quem viu meus stories</Text>
                  <Text style={{ fontSize: 12, color: colors.text.secondary, marginTop: 4, lineHeight: 16 }}>
                    PRO+. Ninguém vê a lista de visualizações dos seus stories, nem você. Ao ver stories de outras
                    pessoas, sua visualização não aparece na lista deles.
                  </Text>
                </View>
                <Switch
                  value={settings.hideStoryViewersList}
                  onValueChange={(value) => handleSettingsChange({ hideStoryViewersList: value })}
                  trackColor={{ false: colors.border.medium, true: colors.primary.main }}
                  thumbColor="#ffffff"
                />
              </View>
            </View>
          </PlanLocker>
        </View>
        ) : null}

        {/* Seção: Background */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎨 Background</Text>
          
          {isAdvanced ? (
          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor de Fundo"
              value={settings.backgroundColor}
              onChange={(color) => handleSettingsChange({ backgroundColor: color })}
            />
          </PlanLocker>
          ) : null}

          <View>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>Imagem de Fundo</Text>
              {(backgroundPreview || settings.backgroundImage) ? (
                <View style={styles.imagePreviewContainer}>
                  <Image
                    source={{ 
                      uri: backgroundPreview || (settings.backgroundImage ? getImageUrl(settings.backgroundImage) || '' : '')
                    }}
                    style={styles.backgroundPreview}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    style={styles.removeButton}
                    onPress={handleRemoveBackground}
                  >
                    <Ionicons name="close-circle" size={24} color={colors.states.error} />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.uploadButton}
                  onPress={handleBackgroundPicker}
                >
                  <Ionicons name="image-outline" size={20} color={colors.primary.main} />
                  <Text style={styles.uploadButtonText}>Adicionar Imagem</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {isAdvanced ? (
          <>
          <PlanLocker requiredPlan="PRO" currentPlan={user?.plan?.type}>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>
                Opacidade do Overlay: {Math.round(settings.backgroundOverlayOpacity ?? 0)}%
              </Text>
              <View style={styles.sliderContainer}>
                <TouchableOpacity
                  style={styles.sliderButton}
                  onPress={() => {
                    const currentValue = settings.backgroundOverlayOpacity ?? 0;
                    const newValue = Math.max(0, currentValue - 5);
                    handleSettingsChange({
                      backgroundOverlayOpacity: newValue,
                      ...(newValue > 0 ? { backgroundOverlay: true } : { backgroundOverlay: false }),
                    });
                  }}
                >
                  <Ionicons name="remove" size={20} color={colors.text.primary} />
                </TouchableOpacity>
                <View style={styles.sliderTrack}>
                  <View style={styles.sliderTrackBackground} />
                  <View
                    style={[
                      styles.sliderTrackFill,
                      {
                        width: `${Math.max(0, Math.min(100, settings.backgroundOverlayOpacity ?? 0))}%`,
                        backgroundColor: colors.primary.main,
                      },
                    ]}
                  />
                </View>
                <TouchableOpacity
                  style={styles.sliderButton}
                  onPress={() => {
                    const currentValue = settings.backgroundOverlayOpacity ?? 0;
                    const newValue = Math.min(100, currentValue + 5);
                    handleSettingsChange({
                      backgroundOverlayOpacity: newValue,
                      ...(newValue > 0 ? { backgroundOverlay: true } : { backgroundOverlay: false }),
                    });
                  }}
                >
                  <Ionicons name="add" size={20} color={colors.text.primary} />
                </TouchableOpacity>
              </View>
              <View style={styles.sliderLabels}>
                <Text style={styles.sliderLabel}>0%</Text>
                <Text style={styles.sliderLabel}>100%</Text>
              </View>
            </View>
          </PlanLocker>

          {(backgroundPreview || settings.backgroundImage) && (
            <PlanLocker requiredPlan="PRO" currentPlan={user?.plan?.type}>
              <View style={styles.fieldContainer}>
                <Text style={styles.fieldLabel}>Modo de Exibição</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={settings.backgroundMode}
                    onValueChange={(value) => handleSettingsChange({ backgroundMode: value })}
                    style={styles.picker}
                    dropdownIconColor={colors.text.secondary}
                  >
                    <Picker.Item label="Tela Inteira" value="full" />
                    <Picker.Item label="Apenas Topo" value="top" />
                  </Picker>
                </View>
              </View>
            </PlanLocker>
          )}
          </>
          ) : null}
        </View>

        {isAdvanced ? (
        <>
        {/* Seção: Cores dos Textos */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎨 Cores dos Textos</Text>
          
          <PlanLocker requiredPlan="LITE" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor do Texto"
              value={settings.textColor}
              onChange={(color) => handleSettingsChange({ textColor: color })}
            />
          </PlanLocker>
        </View>

        {/* Seção: Cores dos Botões */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎨 Cores dos Botões</Text>
          
          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor de Fundo do Botão"
              value={settings.buttonBackgroundColor || '#667eea'}
              onChange={(color) => handleSettingsChange({ buttonBackgroundColor: color })}
            />
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor do Texto do Botão"
              value={settings.buttonTextColor || '#ffffff'}
              onChange={(color) => handleSettingsChange({ buttonTextColor: color })}
            />
          </PlanLocker>
        </View>

        {/* Seção: Efeito visual no @ (PRO) */}
        <View style={styles.section}>
          <ProfileGradientEffectSection
            title="✨ Nome no feed e perfil"
            caption="Gradiente e brilho no seu @ onde os posts e o perfil mostram o nome (planos PRO e PRO+)."
            planType={user?.plan?.type}
            effect={usernameEffect}
            setEffect={setUsernameEffect}
            setHasChanges={setHasChanges}
            previewUsername={user?.username || 'usuario'}
            previewPrefix="@"
          />
        </View>

        <View style={styles.section}>
          <ProfileGradientEffectSection
            title="✨ Mensagem de status (PRO)"
            caption="Gradiente e brilho no texto da mensagem ao lado do avatar, com as mesmas opções do @."
            planType={user?.plan?.type}
            effect={statusMessageEffect}
            setEffect={setStatusMessageEffect}
            setHasChanges={setHasChanges}
            previewUsername={userStatus.customMessage?.trim() || 'Olá!'}
            previewPrefix=""
          />
        </View>

        {/* Seção: Cards */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🎴 Cards</Text>
          
          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor de Fundo do Card"
              value={settings.cardColor}
              onChange={(color) => handleSettingsChange({ cardColor: color })}
            />
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor do Texto do Card"
              value={settings.cardTextColor}
              onChange={(color) => handleSettingsChange({ cardTextColor: color })}
            />
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <ColorPickerField
              label="Cor dos Likes"
              value={settings.likesColor}
              onChange={(color) => handleSettingsChange({ likesColor: color })}
            />
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>Modo de Exibição</Text>
              <View style={styles.pickerWrapper}>
                <Picker
                  selectedValue={settings.displayMode}
                  onValueChange={(value) => handleSettingsChange({ displayMode: value })}
                  style={styles.picker}
                  dropdownIconColor={colors.text.secondary}
                >
                  <Picker.Item label="Lista" value="list" />
                  <Picker.Item label="Grade" value="grid" />
                </Picker>
              </View>
            </View>
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>Estilo do Card</Text>
              <View style={styles.pickerWrapper}>
                <Picker
                  selectedValue={settings.cardStyle}
                  onValueChange={(value) => handleSettingsChange({ cardStyle: value })}
                  style={styles.picker}
                  dropdownIconColor={colors.text.secondary}
                >
                  <Picker.Item label="Arredondado" value="rounded" />
                  <Picker.Item label="Quadrado" value="square" />
                  <Picker.Item label="Pílula" value="pill" />
                </Picker>
              </View>
            </View>
          </PlanLocker>

          <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
            <View style={styles.fieldContainer}>
              <Text style={styles.fieldLabel}>Espaçamento</Text>
              <View style={styles.pickerWrapper}>
                <Picker
                  selectedValue={settings.spacing}
                  onValueChange={(value) => handleSettingsChange({ spacing: value })}
                  style={styles.picker}
                  dropdownIconColor={colors.text.secondary}
                >
                  <Picker.Item label="Pequeno (8px)" value={8} />
                  <Picker.Item label="Médio (16px)" value={16} />
                  <Picker.Item label="Grande (24px)" value={24} />
                </Picker>
              </View>
            </View>
          </PlanLocker>

          {settings.displayMode === 'grid' && (
            <PlanLocker requiredPlan="STARTER" currentPlan={user?.plan?.type}>
              <View style={styles.fieldContainer}>
                <Text style={styles.fieldLabel}>Alinhamento da Grade</Text>
                <View style={styles.pickerWrapper}>
                  <Picker
                    selectedValue={settings.gridAlignment}
                    onValueChange={(value) => handleSettingsChange({ gridAlignment: value })}
                    style={styles.picker}
                    dropdownIconColor={colors.text.secondary}
                  >
                    <Picker.Item label="Esquerda" value="flex-start" />
                    <Picker.Item label="Centro" value="center" />
                    <Picker.Item label="Direita" value="flex-end" />
                  </Picker>
                </View>
              </View>
            </PlanLocker>
          )}
        </View>
        </>
        ) : null}

      </ScrollView>

      {/* Botão Salvar */}
      {hasChanges && (
        <View style={styles.saveButtonContainer}>
          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={handleSaveChanges}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Ionicons name="save-outline" size={20} color="#ffffff" />
                <Text style={styles.saveButtonText}>Salvar Alterações</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}

      <ProfileAiModerationModal visible={aiAnalyzing} />
      <CustomModal
        visible={onboardingSavedOpen}
        title="Perfil salvo!"
        message="Você pode voltar depois em Aparência → Avançado para ajustar cada cor. Agora monte sua loja."
        icon="checkmark-circle"
        onClose={() => setOnboardingSavedOpen(false)}
        buttons={[
          { text: 'Continuar editando', style: 'cancel', onPress: () => setOnboardingSavedOpen(false) },
          {
            text: 'Avançar para minha loja',
            onPress: () => {
              setOnboardingSavedOpen(false);
              if (user?.username) {
                (navigation as any).navigate('MyShop', { username: user.username });
              }
            },
          },
        ]}
      />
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
    borderBottomColor: c.border.light,
    paddingBottom: 12,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: c.text.primary,
    textAlign: 'center',
    marginTop: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: c.text.secondary,
  },
  skeletonSection: {
    backgroundColor: c.background.paper,
    marginTop: 16,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border.light,
    gap: 10,
  },
  skeletonTitle: {
    width: '45%',
    height: 12,
    borderRadius: 6,
    backgroundColor: c.background.tertiary,
    marginBottom: 4,
  },
  skeletonField: {
    width: '100%',
    height: 42,
    borderRadius: 8,
    backgroundColor: c.background.tertiary,
  },
  scrollView: {
    flex: 1,
  },
  section: {
    backgroundColor: c.background.paper,
    marginTop: 16,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border.light,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: c.text.primary,
    marginBottom: 16,
  },
  helperCaption: {
    fontSize: 13,
    color: c.text.secondary,
    marginBottom: 16,
    lineHeight: 18,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  modeOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.border.medium,
    borderRadius: 12,
    padding: 12,
    backgroundColor: c.background.paper,
  },
  modeOptionActive: {
    borderColor: c.primary.main,
    borderWidth: 2,
  },
  modeOptionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: c.text.primary,
  },
  modeOptionTitleActive: {
    color: c.primary.main,
  },
  modeOptionHint: {
    fontSize: 12,
    color: c.text.secondary,
    marginTop: 2,
  },
  fieldContainer: {
    marginBottom: 16,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 8,
  },
  pickerWrapper: {
    backgroundColor: c.background.default,
    borderWidth: 1,
    borderColor: c.border.medium,
    borderRadius: 8,
    overflow: 'hidden',
  },
  picker: {
    color: c.text.primary,
  },
  avatarContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  bioInput: {
    backgroundColor: c.background.default,
    borderWidth: 1,
    borderColor: c.border.medium,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: c.text.primary,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 12,
    color: c.text.tertiary,
    textAlign: 'right',
    marginTop: 4,
  },
  statusContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  statusOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: c.background.default,
    borderWidth: 1,
    borderColor: c.border.medium,
    borderRadius: 8,
  },
  statusOptionActive: {
    borderColor: c.primary.main,
    backgroundColor: c.action.selected,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 14,
    color: c.text.primary,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  switchLabel: {
    fontSize: 14,
    color: c.text.primary,
  },
  imagePreviewContainer: {
    position: 'relative',
    marginTop: 8,
  },
  backgroundPreview: {
    width: '100%',
    height: 120,
    borderRadius: 8,
  },
  removeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 12,
    padding: 4,
  },
  uploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: c.background.default,
    borderWidth: 1,
    borderColor: c.border.medium,
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  uploadButtonText: {
    fontSize: 14,
    color: c.primary.main,
    fontWeight: '500',
  },
  saveButtonContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    backgroundColor: c.background.paper,
    borderTopWidth: 1,
    borderTopColor: c.border.light,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: c.primary.main,
    paddingVertical: 14,
    borderRadius: 8,
  },
  saveButtonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  sliderContainer: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sliderButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.background.default,
    borderWidth: 1,
    borderColor: c.border.medium,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sliderTrack: {
    flex: 1,
    height: 40,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrackBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: c.border.medium,
    borderRadius: 2,
    top: '50%',
    marginTop: -2,
  },
  sliderTrackFill: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 2,
    top: '50%',
    marginTop: -2,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sliderLabel: {
    fontSize: 12,
    color: c.text.tertiary,
  },
});

