import React, { useState } from 'react';
import { View, Text, Switch, StyleSheet } from 'react-native';
import { useAppTheme, useThemedStyles } from '../../contexts/ThemeContext';
import type { AppPalette } from '../../theme/palettes';
import { PlanLocker } from '../PlanLocker';
import type { PlanType } from '../../config/plan-features';
import { profileApi } from '../../services/api';
import { showToast } from '../CustomToast';

export type ProfileVisibilityPrefs = {
  showViews: boolean;
  showLikes: boolean;
  showPosts: boolean;
  showFollowersFollowing: boolean;
  hideFromOthersFollowLists: boolean;
  hideIdentityInPostReactions: boolean;
  hideStoryViewersList: boolean;
};

export const DEFAULT_PROFILE_VISIBILITY_PREFS: ProfileVisibilityPrefs = {
  showViews: true,
  showLikes: true,
  showPosts: true,
  showFollowersFollowing: true,
  hideFromOthersFollowLists: false,
  hideIdentityInPostReactions: false,
  hideStoryViewersList: false,
};

type Props = {
  planType?: PlanType;
  value: ProfileVisibilityPrefs;
  disabled?: boolean;
  onChange: (next: ProfileVisibilityPrefs) => void;
};

export function ProfileVisibilityPreferencesSection({
  planType,
  value,
  disabled = false,
  onChange,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [saving, setSaving] = useState(false);

  const patch = async (
    updates: Partial<ProfileVisibilityPrefs>,
    extra?: Record<string, unknown>
  ) => {
    const prev = value;
    const next = { ...value, ...updates };
    onChange(next);
    try {
      setSaving(true);
      const res = await profileApi.updateProfile({ profile: { ...updates, ...extra } });
      if (!res.success) throw new Error('Falha ao salvar');
    } catch (error) {
      console.error('Erro ao salvar visibilidade do perfil:', error);
      onChange(prev);
      showToast.error('Erro', 'Não foi possível salvar a visibilidade do perfil');
    } finally {
      setSaving(false);
    }
  };

  const locked = disabled || saving;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>👁 Visibilidade do perfil</Text>
      <Text style={styles.sectionDescription}>
        Defina o que os visitantes veem no seu perfil público: estatísticas, posts recentes e
        listas de seguidores.
      </Text>

      <View style={styles.row}>
        <Text style={styles.label}>Mostrar Visualizações</Text>
        <Switch
          value={value.showViews}
          disabled={locked}
          onValueChange={(v) => void patch({ showViews: v })}
          trackColor={{ false: colors.border.medium, true: colors.primary.main }}
          thumbColor="#ffffff"
        />
      </View>

      <View style={styles.row}>
        <Text style={styles.label}>Mostrar Likes</Text>
        <Switch
          value={value.showLikes}
          disabled={locked}
          onValueChange={(v) => void patch({ showLikes: v })}
          trackColor={{ false: colors.border.medium, true: colors.primary.main }}
          thumbColor="#ffffff"
        />
      </View>

      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.label}>Mostrar Posts Recentes</Text>
          <Text style={styles.hint}>Mostrar seus últimos posts no perfil público</Text>
        </View>
        <Switch
          value={value.showPosts}
          disabled={locked}
          onValueChange={(v) => void patch({ showPosts: v }, { postsLimit: v ? 3 : 1 })}
          trackColor={{ false: colors.border.medium, true: colors.primary.main }}
          thumbColor="#ffffff"
        />
      </View>

      <PlanLocker requiredPlan="PRO" currentPlan={planType}>
        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.label}>Permitir que outros abram as listas no meu perfil</Text>
            <Text style={styles.hint}>
              PRO e PRO+. Se desativar, os números continuam, mas as listas não abrem para
              visitantes.
            </Text>
          </View>
          <Switch
            value={value.showFollowersFollowing}
            disabled={locked}
            onValueChange={(v) => void patch({ showFollowersFollowing: v })}
            trackColor={{ false: colors.border.medium, true: colors.primary.main }}
            thumbColor="#ffffff"
          />
        </View>

        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.label}>Ocultar-me nas listas dos perfis de outras pessoas</Text>
            <Text style={styles.hint}>
              PRO e PRO+. Você não aparece nas listas de seguidores/seguindo em perfis de terceiros.
            </Text>
          </View>
          <Switch
            value={value.hideFromOthersFollowLists}
            disabled={locked}
            onValueChange={(v) => void patch({ hideFromOthersFollowLists: v })}
            trackColor={{ false: colors.border.medium, true: colors.primary.main }}
            thumbColor="#ffffff"
          />
        </View>
      </PlanLocker>

      <PlanLocker requiredPlan="PRO_PLUS" currentPlan={planType}>
        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.label}>Ocultar meu nome nas reações em posts de outros</Text>
            <Text style={styles.hint}>
              PRO+. Outros não veem seu @ ao expandir quem reagiu.
            </Text>
          </View>
          <Switch
            value={value.hideIdentityInPostReactions}
            disabled={locked}
            onValueChange={(v) => void patch({ hideIdentityInPostReactions: v })}
            trackColor={{ false: colors.border.medium, true: colors.primary.main }}
            thumbColor="#ffffff"
          />
        </View>

        <View style={styles.row}>
          <View style={styles.info}>
            <Text style={styles.label}>Ocultar lista de quem viu meus stories</Text>
            <Text style={styles.hint}>
              PRO+. Ninguém vê a lista de visualizações dos seus stories, nem você.
            </Text>
          </View>
          <Switch
            value={value.hideStoryViewersList}
            disabled={locked}
            onValueChange={(v) => void patch({ hideStoryViewersList: v })}
            trackColor={{ false: colors.border.medium, true: colors.primary.main }}
            thumbColor="#ffffff"
          />
        </View>
      </PlanLocker>
    </View>
  );
}

const createStyles = (c: AppPalette) =>
  StyleSheet.create({
    section: {
      marginBottom: 24,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.text.primary,
      marginBottom: 8,
    },
    sectionDescription: {
      fontSize: 13,
      color: c.text.secondary,
      marginBottom: 14,
      lineHeight: 18,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 10,
      gap: 12,
    },
    info: {
      flex: 1,
    },
    label: {
      fontSize: 14,
      fontWeight: '600',
      color: c.text.primary,
    },
    hint: {
      fontSize: 12,
      color: c.text.secondary,
      marginTop: 3,
      lineHeight: 16,
    },
  });
