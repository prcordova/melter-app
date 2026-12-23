import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  RefreshControl,
} from 'react-native';
import { Header } from '../components/Header';
import { UserCard } from '../components/UserCard';
import { userApi } from '../services/api';
import { useAppTheme, useThemedStyles } from '../contexts/ThemeContext';
import type { AppPalette } from '../theme/palettes';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../contexts/AuthContext';
import { readScreenCache, writeScreenCache } from '../lib/screen-cache';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import { UsersSearchScreen } from './UsersSearchScreen';

type TabType = 'explore' | 'friends' | 'received' | 'sent';
const normalizeUsername = (value?: string) =>
  (value || '')
    .trim()
    .split(' ')
    .filter(Boolean)
    .join('');

export function CommunityScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { user: currentUser } = useAuth();
  const navigation = useNavigation<any>();
  const listRef = useRef<FlatList>(null);
  useScrollToTop(listRef);
  const [activeTab, setActiveTab] = useState<TabType>('explore');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [friends, setFriends] = useState<any[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<any[]>([]);
  const [sentRequests, setSentRequests] = useState<any[]>([]);

  const loadData = async (showLoading = true) => {
    const cacheKey =
      currentUser?.id && !searchQuery.trim() ? `community:${currentUser.id}` : null;
    try {
      let hasCached = false;
      if (cacheKey) {
        const cached = await readScreenCache<{ friends: any[]; received: any[]; sent: any[] }>(
          cacheKey
        );
        if (cached) {
          setFriends(cached.friends);
          setReceivedRequests(cached.received);
          setSentRequests(cached.sent);
          setLoading(false);
          hasCached = true;
        }
      }
      if (showLoading && !hasCached) setLoading(true);

      const [friendsRes, receivedRes, sentRes] = await Promise.all([
        userApi.getMyFriends({ search: searchQuery }),
        userApi.getFriendRequestsReceived(),
        userApi.getFriendRequestsSent(),
      ]);

      if (friendsRes.success) setFriends(friendsRes.data);
      if (receivedRes.success) setReceivedRequests(receivedRes.data);
      if (sentRes.success) setSentRequests(sentRes.data);
      if (cacheKey && friendsRes.success && receivedRes.success && sentRes.success) {
        writeScreenCache(cacheKey, {
          friends: friendsRes.data,
          received: receivedRes.data,
          sent: sentRes.data,
        });
      }
    } catch (error) {
      console.error('[CommunityScreen] Erro ao carregar dados:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (activeTab !== 'explore') {
      loadData();
    }
  }, [activeTab]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (activeTab === 'friends') {
        loadData(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData(false);
  }, [activeTab, searchQuery]);

  const getListData = () => {
    switch (activeTab) {
      case 'friends': return friends;
      case 'received': return receivedRequests;
      case 'sent': return sentRequests;
      default: return [];
    }
  };

  const renderItem = ({ item }: { item: any }) => {
    // Ajustar o objeto para o UserCard
    // O backend retorna formatos diferentes dependendo da rota:
    // Aba Amigos: { _id, username, ..., friendshipId, isFollowing }
    // Abas Pedidos: { id: requestId, user: { _id, username, ... }, createdAt }
    
    const isFriendsTab = activeTab === 'friends';
    const baseUser = isFriendsTab ? item : item.user;
    
    const userData = {
      ...baseUser,
      friendshipStatus: isFriendsTab ? 'FRIENDS' : (activeTab === 'received' ? 'PENDING_RECEIVED' : 'PENDING_SENT'),
      friendshipId: isFriendsTab ? item.friendshipId : item.id,
      friendRequestId: isFriendsTab ? null : item.id,
      friendsSince: item.friendsSince || item.createdAt || item.updatedAt,
      // Preservar isFollowing se vier da API (aba amigos)
      isFollowing: isFriendsTab ? (item.isFollowing ?? false) : (baseUser?.isFollowing ?? false),
    };

    return (
      <UserCard 
        user={userData} 
        showFriendsSince={isFriendsTab}
        onPress={() => {
          const normalizedUsername = normalizeUsername(userData.username);
          if (!normalizedUsername) return;
          navigation.push('CommunityUserProfile', { username: normalizedUsername });
        }}
      />
    );
  };

  const renderEmpty = () => {
    if (loading) return null;
    let message = 'Nenhum amigo encontrado';
    let icon = 'people-outline';

    if (activeTab === 'received') {
      message = 'Nenhuma solicitação recebida';
      icon = 'download-outline';
    } else if (activeTab === 'sent') {
      message = 'Nenhuma solicitação enviada';
      icon = 'send-outline';
    }

    return (
      <View style={styles.emptyContainer}>
        <Ionicons name={icon as any} size={64} color={colors.text.tertiary} />
        <Text style={styles.emptyText}>{message}</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Header 
        onLogoPress={() => {
          navigation.navigate('FeedTab');
        }}
      />
      
      <View style={styles.content}>
        <Text style={styles.title}>Comunidade</Text>

        {/* Tabs de Navegação */}
        <View style={styles.tabBar}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'explore' && styles.activeTab]}
            onPress={() => setActiveTab('explore')}
          >
            <Text style={[styles.tabText, activeTab === 'explore' && styles.activeTabText]}>
              Explorar
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'friends' && styles.activeTab]}
            onPress={() => setActiveTab('friends')}
          >
            <Text style={[styles.tabText, activeTab === 'friends' && styles.activeTabText]}>
              Amigos ({friends.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'received' && styles.activeTab]}
            onPress={() => setActiveTab('received')}
          >
            <Text style={[styles.tabText, activeTab === 'received' && styles.activeTabText]}>
              Pedidos ({receivedRequests.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'sent' && styles.activeTab]}
            onPress={() => setActiveTab('sent')}
          >
            <Text style={[styles.tabText, activeTab === 'sent' && styles.activeTabText]}>
              Enviados ({sentRequests.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Conteúdo da aba Explorar */}
        {activeTab === 'explore' && (
          <View style={styles.exploreContainer}>
            <UsersSearchScreen hideHeader hideTitle compactFilters />
          </View>
        )}

        {/* Conteúdo das outras abas */}
        {activeTab !== 'explore' && (
          <>
            {/* Barra de Busca (apenas na aba amigos) */}
            {activeTab === 'friends' && (
              <View style={styles.searchContainer}>
                <Ionicons name="search" size={18} color={colors.text.tertiary} style={styles.searchIcon} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Buscar por nome..."
                  placeholderTextColor={colors.text.tertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}

            {loading && !refreshing ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.secondary.main} />
              </View>
            ) : (
              <FlatList
                ref={listRef}
                data={getListData()}
                renderItem={renderItem}
                keyExtractor={(item) => item.id || item._id}
                refreshControl={
                  <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.secondary.main} />
                }
                ListEmptyComponent={renderEmpty}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
              />
            )}
          </>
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
    marginBottom: 8,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: c.background.paper,
    borderRadius: 10,
    padding: 3,
    marginBottom: 8,
  },
  tab: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    borderRadius: 7,
  },
  activeTab: {
    backgroundColor: c.secondary.main,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.text.secondary,
  },
  activeTabText: {
    color: '#ffffff',
  },
  exploreContainer: {
    flex: 1,
    marginHorizontal: -16, // Compensar o padding do content
    minHeight: 0, // Importante para ScrollView funcionar corretamente
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.background.paper,
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: c.border.light,
    minHeight: 36,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    fontSize: 14,
    color: c.text.primary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
    color: c.text.tertiary,
    fontWeight: '500',
  },
});

