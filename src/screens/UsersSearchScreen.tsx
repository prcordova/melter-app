import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Alert,
  DeviceEventEmitter,
  Platform,
} from 'react-native';
import { Header } from '../components/Header';
import { UserCard } from '../components/UserCard';
import { SelectRow } from '../components/SelectRow';
import { userApi } from '../services/api';
import { useAppTheme, useThemedStyles } from '../contexts/ThemeContext';
import type { AppPalette } from '../theme/palettes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { readScreenCache, writeScreenCache } from '../lib/screen-cache';
import { useNavigation, useFocusEffect, useScrollToTop } from '@react-navigation/native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SOCIAL_GRAPH_CHANGED, type SocialGraphPayload } from '../lib/social-events';

interface User {
  _id: string;
  username: string;
  avatar?: string;
  bio?: string;
  plan?: {
    type: 'FREE' | 'STARTER' | 'PRO' | 'PRO_PLUS';
  };
  verifiedBadge?: {
    isVerified: boolean;
  };
  friendshipStatus?: 'NONE' | 'PENDING_SENT' | 'PENDING_RECEIVED' | 'FRIENDS';
  friendshipId?: string;
  friendRequestId?: string;
  followersCount?: number;
  followingCount?: number;
  friendsCount?: number;
  viewsCount?: number;
  lastLoginAt?: string | Date | null;
  isFollowing?: boolean;
}

type FilterType = 'popular' | 'recent' | 'most-viewed' | 'most-liked';

const EXPLORER_FILTER_OPTIONS: { label: string; value: FilterType }[] = [
  { label: 'Populares', value: 'popular' },
  { label: 'Recentes', value: 'recent' },
  { label: 'Mais vistos', value: 'most-viewed' },
  { label: 'Mais curtidos', value: 'most-liked' },
];

interface UsersSearchScreenProps {
  hideHeader?: boolean;
  hideTitle?: boolean;
  compactFilters?: boolean;
}

const usersCache = new Map<string, User[]>();
const normalizeUsername = (value?: string) =>
  (value || '')
    .trim()
    .split(' ')
    .filter(Boolean)
    .join('');

/** API web usa NONE/PENDING/FRIENDLY; o app usa NONE/PENDING_SENT/PENDING_RECEIVED/FRIENDS */
function mapUserFromApi(u: any): User | null {
  if (!u || !u._id) return null
  const fs = u.friendshipStatus as string | undefined
  const isReq = Boolean(u.isRequester)
  const isRec = Boolean(u.isRecipient)
  let friendshipStatus: User['friendshipStatus'] = 'NONE'
  if (fs === 'FRIENDLY') friendshipStatus = 'FRIENDS'
  else if (fs === 'PENDING') {
    if (isRec) friendshipStatus = 'PENDING_RECEIVED'
    else if (isReq) friendshipStatus = 'PENDING_SENT'
  }
  const fid = u.friendshipId ? String(u.friendshipId) : undefined
  return {
    ...u,
    friendshipStatus,
    friendshipId: fid,
    friendRequestId: fs === 'PENDING' && fid ? fid : u.friendRequestId,
    isFollowing: Boolean(u.isFollowing),
  }
}

export function UsersSearchScreen({
  hideHeader = false,
  hideTitle = false,
  compactFilters = false,
}: UsersSearchScreenProps = {}) {
  const { user: currentUser } = useAuth();
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const navigation = useNavigation<any>();
  const listRef = useRef<FlatList<User>>(null);
  useScrollToTop(listRef);
  const insets = useSafeAreaInsets();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterType>('popular');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isMounted, setIsMounted] = useState(true);

  const getCacheKey = (filter: FilterType, search: string, pageNum: number) =>
    `${filter}::${search.trim().toLowerCase()}::${pageNum}`;

  // Verificar se o componente está montado
  useEffect(() => {
    setIsMounted(true);
    return () => {
      setIsMounted(false);
    };
  }, []);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      SOCIAL_GRAPH_CHANGED,
      (payload: SocialGraphPayload) => {
        setUsers((prev) =>
          prev.map((u) => {
            const byId = payload.targetUserId && String(u._id) === String(payload.targetUserId)
            const byName =
              payload.username &&
              normalizeUsername(u.username) === normalizeUsername(payload.username)
            if (!byId && !byName) return u
            return {
              ...u,
              ...(payload.isFollowing !== undefined ? { isFollowing: payload.isFollowing } : {}),
              ...(payload.friendshipStatus !== undefined
                ? { friendshipStatus: payload.friendshipStatus as User['friendshipStatus'] }
                : {}),
            }
          })
        )
        usersCache.clear()
      }
    )
    return () => sub.remove()
  }, [])

  useEffect(() => {
    if (!isMounted) return;
    const timer = setTimeout(() => {
      if (isMounted) {
        setPage(1);
        setHasMore(true);
        fetchUsers(1);
      }
    }, searchQuery ? 500 : 0);

    return () => clearTimeout(timer);
  }, [selectedFilter, searchQuery, isMounted]);

  const focusedOnceRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnceRef.current) {
        focusedOnceRef.current = true;
        return;
      }
      setPage(1);
      setHasMore(true);
      fetchUsers(1);
    }, [selectedFilter, searchQuery, isMounted])
  );

  const fetchUsers = async (pageNum = 1) => {
    // Verificar se o componente ainda está montado antes de fazer a requisição
    if (!isMounted) return;

    try {
      const cacheKey = getCacheKey(selectedFilter, searchQuery, pageNum);
      const diskKey =
        pageNum === 1 && !searchQuery.trim() && currentUser?.id
          ? `users:${currentUser.id}:${selectedFilter}`
          : null;
      let cachedUsers = usersCache.get(cacheKey);
      if (!cachedUsers && diskKey) {
        cachedUsers = (await readScreenCache<User[]>(diskKey)) ?? undefined;
      }

      if (cachedUsers && pageNum === 1) {
        setUsers(cachedUsers);
        setLoading(false);
      }

      if (pageNum === 1) {
        // Evita spinner pesado quando já temos dados na tela.
        if (!cachedUsers && users.length === 0) {
          setLoading(true);
        }
      } else {
        setLoadingMore(true);
      }

      const response = await userApi.listUsers({
        page: pageNum,
        limit: 20,
        filter: selectedFilter,
        search: searchQuery.trim(),
        excludeFriends: true,
      });

      // Verificar novamente se está montado antes de atualizar estado
      if (!isMounted) return;

      if (response && response.success) {
        let rawUsers = searchQuery
          ? (response.data?.searchResults || [])
          : (response.data?.featuredUsers || []);

        // Enriquecer dados com isFollowing
        const processedUsers = (rawUsers || []).map((u: any) => mapUserFromApi(u)).filter(Boolean) as User[];

        if (pageNum === 1) {
          setUsers(processedUsers);
          usersCache.set(cacheKey, processedUsers);
          if (diskKey) writeScreenCache(diskKey, processedUsers);
        } else {
          // Evitar duplicatas
          setUsers((prev) => {
            if (!prev || prev.length === 0) return processedUsers;
            const existingIds = new Set(prev.map((u) => u._id));
            const uniqueNewUsers = processedUsers.filter(
              (u: User) => u && u._id && !existingIds.has(u._id)
            );
            return [...prev, ...uniqueNewUsers];
          });
        }

        setHasMore(processedUsers.length >= 20);
        setPage(pageNum);
      } else {
        // Se não houver resposta válida, definir lista vazia
        if (pageNum === 1 && isMounted) {
          setUsers([]);
        }
      }
    } catch (error) {
      console.error('[UsersSearchScreen] Erro ao buscar usuários:', error);
      // Não mostrar alert se o componente foi desmontado
      if (isMounted && pageNum === 1) {
        setUsers([]);
      }
    } finally {
      if (isMounted) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  };

  const loadMore = () => {
    if (!loadingMore && hasMore) {
      fetchUsers(page + 1);
    }
  };

  const handleUserPress = (user: User) => {
    const normalizedUsername = normalizeUsername(user.username);
    if (!normalizedUsername) {
      Alert.alert('Erro', 'Username inválido para navegação');
      return;
    }
    if (typeof navigation.push === 'function') {
      navigation.push('CommunityUserProfile', { username: normalizedUsername });
      return;
    }
    navigation.navigate({
      name: 'UserProfile',
      params: { username: normalizedUsername },
      merge: false,
    } as never);
  };

  const renderItem = ({ item }: { item: User }) => (
    <UserCard user={item} onPress={() => handleUserPress(item)} />
  );

  const renderFooter = () => {
    if (!loadingMore) return null;
    return (
      <View style={styles.footer}>
        <ActivityIndicator
          size="small"
          color={colors.secondary.main}
          animating={true}
        />
      </View>
    );
  };

  const renderEmpty = () => {
    if (loading) return null;
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyIcon}>🔍</Text>
        <Text style={styles.emptyText}>
          {searchQuery ? 'Nenhum usuário encontrado' : 'Nenhum usuário disponível'}
        </Text>
        <Text style={styles.emptySubtext}>
          {searchQuery
            ? 'Tente buscar por outro nome'
            : 'Comece a buscar por usuários'}
        </Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {!hideHeader && (
        <Header 
          onLogoPress={() => {
            const parent = navigation.getParent();
            if (parent) {
              parent.navigate('FeedTab' as never);
            } else {
              navigation.navigate('FeedTab' as never);
            }
          }}
        />
      )}

      <View style={styles.content}>
        {/* Título */}
        {!hideTitle && <Text style={styles.title}>Buscar Pessoas</Text>}

        {/* Barra de Busca e Filtro na mesma linha */}
        <View
          style={[
            styles.searchAndFilterRow,
            hideTitle && styles.searchAndFilterRowEmbedded,
            compactFilters && styles.searchAndFilterRowCompact,
          ]}
        >
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={18} color={colors.text.tertiary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, compactFilters && styles.searchInputCompact]}
              placeholder="Buscar por nome..."
              placeholderTextColor={colors.text.tertiary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.filterSelectWrap}>
            <SelectRow
              label="Filtro"
              value={selectedFilter}
              options={EXPLORER_FILTER_OPTIONS}
              onChange={(value) => setSelectedFilter(value as FilterType)}
              size={compactFilters ? 'compact' : 'small'}
            />
          </View>
        </View>

        {/* Lista de Usuários */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator
              size="large"
              color={colors.secondary.main}
              animating={true}
            />
            <Text style={styles.loadingText}>Carregando usuários...</Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={users}
            renderItem={renderItem}
            keyExtractor={(item) => item._id}
            onEndReached={loadMore}
            onEndReachedThreshold={0.5}
            ListFooterComponent={renderFooter}
            ListEmptyComponent={renderEmpty}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            removeClippedSubviews
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={7}
          />
        )}
      </View>
    </View>
  );
}

const createStyles = (c: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background.default,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: c.text.primary,
    marginTop: 8,
    marginBottom: 6,
  },
  searchAndFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  searchAndFilterRowEmbedded: {
    marginTop: 0,
  },
  searchAndFilterRowCompact: {
    marginBottom: 6,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.background.paper,
    borderRadius: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: c.border.light,
    minHeight: 36,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    paddingVertical: Platform.OS === 'ios' ? 8 : 6,
    fontSize: 14,
    color: c.text.primary,
  },
  searchInputCompact: {
    paddingVertical: Platform.OS === 'ios' ? 7 : 5,
    fontSize: 13,
  },
  filterSelectWrap: {
    width: 132,
    flexShrink: 0,
  },
  listContent: {
    paddingBottom: 16,
  },
  footer: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  empty: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '600',
    color: c.text.secondary,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: c.text.tertiary,
    textAlign: 'center',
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
});

