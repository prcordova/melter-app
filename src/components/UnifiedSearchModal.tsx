import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme, useThemedStyles } from '../contexts/ThemeContext';
import type { AppPalette } from '../theme/palettes';
import { getAvatarUrl, getImageUrl, getUserInitials } from '../utils/image';
import { getTabNavigator } from '../navigation/get-tab-navigator';
import {
  searchApi,
  type UnifiedSearchPost,
  type UnifiedSearchProduct,
  type UnifiedSearchUser,
} from '../services/search/api';

type SearchTab = 'users' | 'posts' | 'products';

interface UnifiedSearchModalProps {
  visible: boolean;
  onClose: () => void;
}

export function UnifiedSearchModal({ visible, onClose }: UnifiedSearchModalProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<SearchTab>('users');
  const [users, setUsers] = useState<UnifiedSearchUser[]>([]);
  const [posts, setPosts] = useState<UnifiedSearchPost[]>([]);
  const [products, setProducts] = useState<UnifiedSearchProduct[]>([]);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setUsers([]);
      setPosts([]);
      setProducts([]);
      setLoading(false);
      return;
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!visible || trimmed.length < 2) {
      setUsers([]);
      setPosts([]);
      setProducts([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await searchApi.unified(trimmed, 10);
        if (cancelled) return;
        const nextUsers = res.success && res.data?.users ? res.data.users : [];
        const nextPosts = res.success && res.data?.posts ? res.data.posts : [];
        const nextProducts = res.success && res.data?.products ? res.data.products : [];

        setUsers(nextUsers);
        setPosts(nextPosts);
        setProducts(nextProducts);

        setActiveTab((prev) => {
          const counts: Record<SearchTab, number> = {
            users: nextUsers.length,
            posts: nextPosts.length,
            products: nextProducts.length,
          };
          if (counts[prev] > 0) return prev;
          if (nextUsers.length > 0) return 'users';
          if (nextPosts.length > 0) return 'posts';
          if (nextProducts.length > 0) return 'products';
          return prev;
        });
      } catch {
        if (!cancelled) {
          setUsers([]);
          setPosts([]);
          setProducts([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, visible]);

  const handleSelectUser = (item: UnifiedSearchUser) => {
    onClose();
    const tabNav = getTabNavigator(navigation) ?? navigation;
    tabNav.navigate('UserProfile', { username: item.username });
  };

  const handleSelectPost = (item: UnifiedSearchPost) => {
    onClose();
    const tabNav = getTabNavigator(navigation) ?? navigation;
    tabNav.navigate('FeedTab', { postId: item._id });
  };

  const handleSelectProduct = (item: UnifiedSearchProduct) => {
    onClose();
    const tabNav = getTabNavigator(navigation) ?? navigation;
    if (item.userId?.username) {
      tabNav.navigate('ProfileStack', {
        screen: 'MyShop',
        params: { username: item.userId.username, openProduct: item._id },
      });
    }
  };

  const hasQuery = query.trim().length >= 2;
  const hasAnyResults = users.length > 0 || posts.length > 0 || products.length > 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
        <View style={styles.headerRow}>
          <View style={styles.inputWrap}>
            <Ionicons name="search" size={18} color={colors.text.tertiary} />
            <TextInput
              style={styles.input}
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar pessoas, #tags ou produtos..."
              placeholderTextColor={colors.text.tertiary}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.text.tertiary} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Text style={styles.closeText}>Fechar</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tabsRow}>
          {(
            [
              { key: 'users' as const, label: `Pessoas (${users.length})` },
              { key: 'posts' as const, label: `Posts (${posts.length})` },
              { key: 'products' as const, label: `Produtos (${products.length})` },
            ]
          ).map((tab) => {
            const selected = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabBtn, selected && styles.tabBtnActive]}
                onPress={() => setActiveTab(tab.key)}
                activeOpacity={0.75}
              >
                <Text style={[styles.tabText, selected && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={colors.primary.main} />
          </View>
        ) : !hasQuery ? (
          <View style={styles.centerBox}>
            <Ionicons name="search-outline" size={32} color={colors.text.tertiary} />
            <Text style={styles.emptyText}>Digite pelo menos 2 caracteres para buscar</Text>
          </View>
        ) : !hasAnyResults ? (
          <View style={styles.centerBox}>
            <Text style={styles.emptyText}>Nenhum resultado encontrado</Text>
          </View>
        ) : activeTab === 'users' ? (
          <FlatList
            data={users}
            keyExtractor={(item) => item._id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Text style={styles.emptyText}>Nenhuma pessoa encontrada</Text>
              </View>
            }
            renderItem={({ item }) => {
              const uri = getAvatarUrl(item.avatar);
              return (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handleSelectUser(item)}
                  activeOpacity={0.7}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Text style={styles.avatarInitials}>{getUserInitials(item.username)}</Text>
                    </View>
                  )}
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      @{item.username}
                    </Text>
                    {item.name ? (
                      <Text style={styles.rowSub} numberOfLines={1}>
                        {item.name}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        ) : activeTab === 'posts' ? (
          <FlatList
            data={posts}
            keyExtractor={(item) => item._id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Text style={styles.emptyText}>Nenhum post encontrado</Text>
              </View>
            }
            renderItem={({ item }) => {
              const uri = getAvatarUrl(item.userId?.avatar);
              return (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handleSelectPost(item)}
                  activeOpacity={0.7}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Text style={styles.avatarInitials}>
                        {getUserInitials(item.userId?.username)}
                      </Text>
                    </View>
                  )}
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      @{item.userId?.username}
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={2}>
                      {item.content}
                    </Text>
                    {item.tags && item.tags.length > 0 ? (
                      <View style={styles.tagsRow}>
                        {item.tags.slice(0, 3).map((tag) => (
                          <View key={tag} style={styles.tagChip}>
                            <Text style={styles.tagText}>#{tag}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        ) : (
          <FlatList
            data={products}
            keyExtractor={(item) => item._id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Text style={styles.emptyText}>Nenhum produto encontrado</Text>
              </View>
            }
            renderItem={({ item }) => {
              const coverUri = item.coverImage ? getImageUrl(item.coverImage) : null;
              const priceLabel =
                item.paymentMode === 'ASSINATURA'
                  ? 'Assinatura'
                  : typeof item.price === 'number'
                    ? `R$ ${item.price.toFixed(2).replace('.', ',')}`
                    : '';
              return (
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => handleSelectProduct(item)}
                  activeOpacity={0.7}
                >
                  {coverUri ? (
                    <Image source={{ uri: coverUri }} style={styles.cover} />
                  ) : (
                    <View style={[styles.cover, styles.avatarFallback]}>
                      <Ionicons name="bag-outline" size={20} color={colors.text.tertiary} />
                    </View>
                  )}
                  <View style={styles.rowBody}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      @{item.userId?.username}
                      {priceLabel ? ` · ${priceLabel}` : ''}
                    </Text>
                    {item.tags && item.tags.length > 0 ? (
                      <View style={styles.tagsRow}>
                        {item.tags.slice(0, 3).map((tag) => (
                          <View key={tag} style={styles.tagChip}>
                            <Text style={styles.tagText}>#{tag}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>
    </Modal>
  );
}

const createStyles = (colors: AppPalette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background.default,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingBottom: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.light,
    },
    inputWrap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.background.paper,
      borderWidth: 1,
      borderColor: colors.border.light,
      borderRadius: 20,
      paddingHorizontal: 12,
      height: 40,
    },
    input: {
      flex: 1,
      color: colors.text.primary,
      fontSize: 14,
      paddingVertical: 0,
    },
    closeBtn: {
      paddingVertical: 6,
      paddingHorizontal: 4,
    },
    closeText: {
      color: colors.primary.main,
      fontWeight: '600',
      fontSize: 14,
    },
    tabsRow: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: colors.border.light,
      paddingHorizontal: 8,
    },
    tabBtn: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: 2,
      borderBottomColor: 'transparent',
    },
    tabBtnActive: {
      borderBottomColor: colors.primary.main,
    },
    tabText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text.secondary,
    },
    tabTextActive: {
      color: colors.primary.main,
    },
    centerBox: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32,
      gap: 10,
    },
    emptyText: {
      color: colors.text.secondary,
      fontSize: 14,
      textAlign: 'center',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.light,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
    },
    cover: {
      width: 46,
      height: 46,
      borderRadius: 10,
    },
    avatarFallback: {
      backgroundColor: colors.background.paper,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border.light,
    },
    avatarInitials: {
      color: colors.text.primary,
      fontWeight: '700',
      fontSize: 14,
    },
    rowBody: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    rowTitle: {
      color: colors.text.primary,
      fontWeight: '700',
      fontSize: 14,
    },
    rowSub: {
      color: colors.text.secondary,
      fontSize: 13,
    },
    tagsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 4,
    },
    tagChip: {
      backgroundColor: colors.background.paper,
      borderWidth: 1,
      borderColor: colors.border.light,
      borderRadius: 10,
      paddingHorizontal: 7,
      paddingVertical: 2,
    },
    tagText: {
      color: colors.text.secondary,
      fontSize: 11,
      fontWeight: '600',
    },
  });
