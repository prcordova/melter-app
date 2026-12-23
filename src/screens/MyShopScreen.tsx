import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Image,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute, RouteProp, CommonActions } from '@react-navigation/native';
import { getTabNavigator } from '../navigation/get-tab-navigator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { Header } from '../components/Header';
import { useAppTheme, useThemedStyles } from '../contexts/ThemeContext';
import type { AppPalette } from '../theme/palettes';
import { showToast } from '../components/CustomToast';
import Ionicons from '@expo/vector-icons/Ionicons';
import { shopApi, sellerVerificationApi, userApi, productsApi, categoriesApi } from '../services/api';
import type { ShopPlanGate } from '../services/shop/api';
import { buildPlansSubscribeNavParams } from '../config/plans/subscribe-intent';
import { SellerVerificationStatusCard } from '../components/shop/SellerVerificationStatusCard';
import { SellerShopPlanPendingAlert } from '../components/shop/SellerShopPlanPendingAlert';
import { SellerShopActivatePlanModal } from '../components/shop/SellerShopActivatePlanModal';
import { shouldShowSellerShopPlanPendingAlert } from '../components/shop/SellerShopPlanRequiredStep';
import { AppealModal } from '../components/shop/AppealModal';
import {
  SellerVerificationFormModal,
  type SellerVerificationFormData,
} from '../components/shop/SellerVerificationFormModal';
import {
  resolveFieldsToReviewForClient,
  isSellerVerificationRecord,
  pickVerificationFormSeed,
} from '../utils/seller/verification-fields';
import { CustomCheckpoints } from '../components/seller-journey/CustomCheckpoints';
import { ProductCreationWizard } from '../components/shop/ProductCreationWizard';
import { ProductDraftResumeModal } from '../components/shop/wizard/ProductDraftResumeModal';
import {
  saveProductEdit,
  useProductDraftSession,
} from '../components/shop/wizard/useProductDraftSession';
import { ProductUploadError } from '../utils/products/upload';
import { CustomModal, useCustomModal } from '../components/CustomModal';
import { ShopCard } from '../components/ShopCard';
import { ShopRelatedProductsSection } from '../components/shop/ShopRelatedProductsSection';
import { SubscriptionPlansContent } from '../components/shop/SubscriptionPlansContent';
import { ShopSettingsModal } from '../components/shop/ShopSettingsModal';
import { UsernameGradientText } from '../components/UsernameGradientText';
import type { UsernameDisplayEffectConfig } from '../types/username-display-effect';
import {
  buildShopPageVisual,
  getShopBackgroundMode,
  getShopOverlayOpacity,
  hasShopBackgroundImage,
  resolveShopBackgroundImageUrl,
  resolveShopTitleColor,
  shopHeaderContrastIconButtonStyle,
  shopHeaderContrastSettingsButtonStyle,
  shopHeaderContrastTitleStyle,
  shouldShowShopColorOverlay,
} from '../lib/shops/shop-appearance-display';
import { ShopAnalyticsContent } from '../components/shop/ShopAnalyticsContent';
import { ShopCommunityContent } from '../components/shop/ShopCommunityContent';
import { ShopSubscriptionPlansSection } from '../components/shop/ShopSubscriptionPlansSection';
import { ProductCheckoutModal, type CheckoutProduct } from '../components/shop/ProductCheckoutModal';
import { PlanLocker } from '../components/PlanLocker';
import { Button } from '../components/Button';
import {
  SHOP_WORKSPACE_TABS_DENSITY,
  resolveShopWorkspaceTabsDensity,
} from '../constants/shop-workspace-tabs-density';
import { BackArrow } from '../components/BackArrow';
import { getFeatureLimit, hasFeatureAccess } from '../config/plan-features';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_CONFIG } from '../config/api.config';
import { buildShopShareUrl } from '../utils/shop-share';
import * as Clipboard from 'expo-clipboard';
import {
  DEFAULT_SHOP_PRODUCTS_LIST_META,
  normalizeShopProductsListMeta,
  type ShopProductsListMeta,
} from '../constants/shop-products-list-meta';

type ShopVisibility = 'public' | 'preview' | 'friends' | 'followers';
type ActiveTab = 'products' | 'analytics' | 'community' | 'plans';

interface SellerVerification {
  _id?: string;
  status: 'pending' | 'approved' | 'rejected' | 'disabled' | 'needs_review' | 'appeal' | null;
  submittedAt?: string;
  cpf?: string;
  birthDate?: string;
  ageConfirmed?: boolean;
  contentOwnershipConfirmed?: boolean;
  adultContentAware?: boolean;
  contentType?: string;
  isAdultContent?: boolean;
  documentFront?: string;
  documentBack?: string;
  selfieWithDocument?: string;
  videoProof?: string;
  documentIsCopyOnly?: boolean;
  rejectionReason?: string | null;
  needsReviewReason?: string;
  needsReviewReasons?: string[];
  fieldsToReview?: string[];
  rejectionReasonCodes?: string[];
  appealReason?: string;
  appealSubmittedAt?: string;
  appealBlockedUntil?: string;
}

interface ShopSettings {
  isEnabled: boolean;
  visibility: ShopVisibility;
  saleNotifications: boolean;
  backgroundImage?: string | null;
  backgroundImageUrl?: string | null;
  backgroundMode?: 'full' | 'top';
  backgroundOverlay?: boolean;
  backgroundOverlayOpacity?: number;
  titleColor?: string | null;
  titleDisplayEffect?: UsernameDisplayEffectConfig | null;
  sellerVerification?: SellerVerification | null;
}

interface RouteParams {
  username?: string;
  preview?: string;
  tab?: string;
  openProduct?: string;
  openPlan?: string;
  openCreateProduct?: boolean;
}

export function MyShopScreen() {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const navigation = useNavigation<any>();
  const route = useRoute<RouteProp<{ params: RouteParams }, 'params'>>();
  const { user, loading: authLoading, refreshUser } = useAuth();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const shopTabsDensity = resolveShopWorkspaceTabsDensity(windowWidth);
  const shopTabsTokens = SHOP_WORKSPACE_TABS_DENSITY[shopTabsDensity];

  // Estados principais
  const [loading, setLoading] = useState(true);
  /** Dono: settings/onboarding ainda não chegaram — não tratar como “sem loja”. */
  const [ownerShopContextLoading, setOwnerShopContextLoading] = useState(true);
  const [shopOwner, setShopOwner] = useState<any>(null);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('products');
  const [isPreview, setIsPreview] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [checkoutProduct, setCheckoutProduct] = useState<CheckoutProduct | null>(null);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [planAutoOpenConsumed, setPlanAutoOpenConsumed] = useState(false);
  const [pendingOpenPlanId, setPendingOpenPlanId] = useState<string | null>(null);
  const [showVerificationForm, setShowVerificationForm] = useState(false);
  const [verificationFormData, setVerificationFormData] = useState<
    SellerVerificationFormData | undefined
  >(undefined);
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [showCreateProductModal, setShowCreateProductModal] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [wizardSaving, setWizardSaving] = useState(false);
  const [wizardProgress, setWizardProgress] = useState(0);
  const { showConfirm, modalProps, hideModal } = useCustomModal();
  const closeProductWizard = useCallback(() => {
    setShowCreateProductModal(false);
    setEditingProduct(null);
  }, []);
  const draftSession = useProductDraftSession({
    active: showCreateProductModal && !editingProduct,
    onAbort: closeProductWizard,
  });
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [pendingProductsCount, setPendingProductsCount] = useState(0);
  /** REJECTED / REQUIRES_CHANGES — ação do vendedor (acima de divulgação). */
  const [actionRequiredProductsCount, setActionRequiredProductsCount] = useState(0);
  const [shopListMeta, setShopListMeta] = useState<ShopProductsListMeta>(
    DEFAULT_SHOP_PRODUCTS_LIST_META
  );
  const [shopPlanGate, setShopPlanGate] = useState<ShopPlanGate | null>(null);
  const [activatePlanOpen, setActivatePlanOpen] = useState(false);
  const productStorageOptions = useMemo(
    () =>
      shopPlanGate
        ? {
            minPlanToCreateShop: shopPlanGate.minPlanToCreateShop,
            resolvedMb: shopPlanGate.productCreationLimits ?? shopPlanGate.productStorageLimits,
          }
        : undefined,
    [shopPlanGate]
  );

  // Extrair parâmetros da rota
  const username = route.params?.username || user?.username || '';
  const isOwner = user?.username === username;
  const isAdmin = user?.accountType === 'admin';

  // Verificar se é preview
  useEffect(() => {
    const previewParam = route.params?.preview;
    setIsPreview(previewParam === 'true');
  }, [route.params?.preview]);

  // Verificar tab inicial
  useEffect(() => {
    const tabParam = route.params?.tab;
    if (tabParam === 'analytics' || tabParam === 'plans' || tabParam === 'community') {
      setActiveTab(tabParam as ActiveTab);
    }
  }, [route.params?.tab]);

  /** Dono com cadastro da loja em análise: só aba Produtos (sem Analytics/Comunidade). */
  useEffect(() => {
    const st = shopSettings?.sellerVerification?.status;
    if (!isOwner) return;
    if ((st === 'pending' || st === 'needs_review') && activeTab !== 'products') {
      setActiveTab('products');
    }
  }, [shopSettings?.sellerVerification?.status, isOwner, activeTab]);

  // Carregar dados da loja (recarrega ao mudar username / dono)
  useEffect(() => {
    if (authLoading || !username) return;

    setShopOwner(null);
    if (!isOwner) {
      setShopSettings(null);
      setOwnerShopContextLoading(false);
    } else {
      setOwnerShopContextLoading(true);
    }

    let cancelled = false;

    (async () => {
      // Perfil + settings em paralelo no dono: evita flash de “Criar Loja” com loja já ativa.
      if (isOwner) {
        await Promise.all([fetchShopData(), fetchShopSettings()]);
      } else {
        await fetchShopData();
        if (!cancelled) setShopSettings(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authLoading, username, isOwner]);

  // Deep link: abrir checkout do produto quando a lista já carregou
  useEffect(() => {
    if (loading || loadingProducts || !products.length) return;
    const openProductId = route.params?.openProduct;
    if (!openProductId || isOwner) return;
    const product = products.find((p: any) => p._id === openProductId);
    if (!product) return;
    navigation.setParams({ openProduct: undefined });
    const status = product.purchaseStatus;
    if (status?.hasPurchased || status?.accessVia === 'SUBSCRIPTION_PLAN') {
      if (product.type === 'DIGITAL_PACK' && status?.isActive !== false) {
        navigation.navigate('Product', { productId: product._id });
      } else {
        navigation.navigate('Purchases');
      }
      return;
    }
    const subId = product.subscriptionPlanId || product.subscriptionPlan?._id;
    if (product.paymentMode === 'ASSINATURA' && subId) {
      setPlanAutoOpenConsumed(false);
      setPendingOpenPlanId(String(subId));
      return;
    }
    setCheckoutProduct(product as CheckoutProduct);
    setShowCheckoutModal(true);
  }, [loading, loadingProducts, products, route.params?.openProduct, isOwner, navigation]);

  useEffect(() => {
    setPlanAutoOpenConsumed(false);
  }, [route.params?.openPlan, username]);

  // Buscar configurações da loja (apenas para dono)
  const fetchShopSettings = async (): Promise<any[]> => {
    try {
      setOwnerShopContextLoading(true);
      const [response, onboardingRes] = await Promise.all([
        shopApi.getSettings(),
        shopApi.getOnboardingContext().catch(() => null),
      ]);

      if (onboardingRes?.success && onboardingRes.data?.shopPlanGate) {
        setShopPlanGate(onboardingRes.data.shopPlanGate);
      }

      if (response.success && response.data) {
        setShopSettings(response.data as ShopSettings);
        return await fetchProducts();
      } else {
        setShopSettings(null);
        return [];
      }
    } catch (error) {
      console.error('[MyShopScreen] Erro ao carregar configurações:', error);
      setShopSettings(null);
      return [];
    } finally {
      setOwnerShopContextLoading(false);
    }
  };

  // Buscar produtos da loja
  const fetchProducts = async (): Promise<any[]> => {
    try {
      setLoadingProducts(true);
      
      // Se for dono, não passar username para buscar produtos próprios (incluindo pendentes)
      // Se não for dono, passar username para buscar produtos públicos (apenas aprovados)
      const response = await productsApi.getProducts(
        isOwner 
          ? { isActive: undefined } // Busca própria: retorna todos os status (PENDING, APPROVED, etc)
          : { username: username, isActive: true } // Busca pública: apenas produtos aprovados e ativos
      );

      if (response.success) {
        if (response.meta) {
          setShopListMeta(normalizeShopProductsListMeta(response.meta));
        }

        let productsData = Array.isArray(response.data) ? response.data : [];
        
        // Para visitantes, garantir que apenas produtos aprovados sejam mostrados
        if (!isOwner) {
          productsData = productsData.filter((p: any) => p.status === 'APPROVED');
        }
        // Para dono, incluir produtos aprovados, pendentes e que requerem mudanças
        else {
          productsData = productsData.filter(
            (p: any) =>
              p.status === 'APPROVED' ||
              p.status === 'PENDING' ||
              p.status === 'REQUIRES_CHANGES' ||
              p.status === 'REJECTED'
          );
        }
        
        if (user) {
          productsData = await Promise.all(
            productsData.map(async (p: any) => {
              try {
                const st = await productsApi.getPurchaseStatus(p._id, { forShop: true });
                if (st.success && st.data) {
                  return { ...p, purchaseStatus: st.data };
                }
              } catch {
                /* ignore */
              }
              return p;
            })
          );
        }

        setProducts(productsData);

        // Contar produtos pendentes / que pedem ajuste (apenas para dono)
        if (isOwner) {
          const pendingCount = productsData.filter((p: any) => p.status === 'PENDING').length;
          const actionRequiredCount = productsData.filter(
            (p: any) => p.status === 'REQUIRES_CHANGES' || p.status === 'REJECTED'
          ).length;
          setPendingProductsCount(pendingCount);
          setActionRequiredProductsCount(actionRequiredCount);
        } else {
          setPendingProductsCount(0);
          setActionRequiredProductsCount(0);
        }
        return productsData;
      } else {
        setProducts([]);
        setPendingProductsCount(0);
        setActionRequiredProductsCount(0);
        return [];
      }
    } catch (error) {
      console.error('[MyShopScreen] Erro ao buscar produtos:', error);
      setProducts([]);
      setPendingProductsCount(0);
      setActionRequiredProductsCount(0);
      return [];
    } finally {
      setLoadingProducts(false);
    }
  };

  // Buscar dados da loja
  const fetchShopData = async () => {
    try {
      setLoading(true);

      // Buscar dados do dono da loja
      const userResponse = await userApi.getUserProfile(username, { context: 'shop' });

      if (!userResponse.success) {
        showToast.error('Erro', 'Usuário não encontrado');
        navigation.goBack();
        return;
      }

      const owner = userResponse.data;
      setShopOwner(owner);

      try {
        const catRes = await categoriesApi.getCategories(username);
        if (catRes.success && Array.isArray(catRes.data)) {
          setCategories(catRes.data.filter((c: any) => (c.productsCount ?? 0) > 0));
        } else {
          setCategories([]);
        }
      } catch {
        setCategories([]);
      }

      // Verificações de acesso (apenas para visitantes)
      if (!isOwner && !isAdmin) {
        // 1. Verificar se loja está habilitada
        if (!owner.shop?.isEnabled) {
          showToast.error('Erro', 'Esta loja não está disponível no momento');
          navigation.goBack();
          return;
        }

        // 2. Verificar visibilidade
        const shopVisibility = owner.shop?.visibility || 'preview';

        if (shopVisibility === 'preview') {
          showToast.error('Erro', 'Esta loja está em modo preview');
          navigation.goBack();
          return;
        }

        if (shopVisibility === 'followers') {
          try {
            const statusResponse = await userApi.getFollowStatus(username);
            if (statusResponse.success && !statusResponse.data?.isFollowing) {
              showToast.error('Erro', 'Esta loja é restrita apenas para seguidores');
              navigation.goBack();
              return;
            }
          } catch (error) {
            console.error('[MyShopScreen] Erro ao verificar seguidores:', error);
            showToast.error('Erro', 'Erro ao verificar permissões de acesso');
            navigation.goBack();
            return;
          }
        }

        if (shopVisibility === 'friends') {
          // Mesmo critério do web: status de amizade no GET /api/users/:username
          const fs = owner.friendshipStatus as string | undefined;
          const isFriend = fs === 'FRIENDS' || fs === 'FRIENDLY';
          if (!isFriend) {
            showToast.error('Erro', 'Esta loja é restrita apenas para amigos');
            navigation.goBack();
            return;
          }
        }
      }

      // Se não é dono e passou nas verificações, buscar produtos da loja
      if (!isOwner) {
        fetchProducts();
      }
    } catch (error) {
      console.error('[MyShopScreen] Erro ao carregar loja:', error);
      showToast.error('Erro', 'Erro ao carregar dados da loja');
    } finally {
      setLoading(false);
    }
  };

  // Buscar dados completos de verificação
  const fetchVerificationForForm = async () => {
    try {
      const response = await sellerVerificationApi.getVerification();
      if (response.success && response.data) {
        return response.data;
      }
    } catch (error) {
      console.error('[MyShopScreen] Erro ao buscar dados de verificação:', error);
    }
    return null;
  };

  // Handler para abrir configurações
  const handleSettingsPress = () => {
    setShowSettingsModal(true);
  };

  const handlePromoteProductPress = (productId: string) => {
    navigation.navigate('ProfileStack', {
      screen: 'PromotionsSettings',
      params: { hubSection: 'shop', openCreate: true, productId },
    });
  };

  // Handler para quando as configurações forem atualizadas
  const handleSettingsUpdated = async () => {
    await fetchShopSettings();
    // Se a loja foi desativada ou excluída, recarregar dados
    await fetchShopData();
  };

  // Handler para mudar tab
  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
  };

  const sellerVerification = shopSettings?.sellerVerification;

  // Verificar se pode criar mais produtos (limites de criação = cota do min plan se ainda sem plano)
  const getProductLimits = () => {
    const planType = (user?.plan?.type || 'FREE') as
      | 'FREE'
      | 'LITE'
      | 'STARTER'
      | 'PRO'
      | 'PRO_PLUS';
    const maxProducts =
      shopPlanGate?.productCreationLimits?.maxProducts ??
      shopPlanGate?.productStorageLimits?.maxProducts ??
      getFeatureLimit(planType, 'maxProducts');
    // Incluir produtos pendentes no limite (eles já "gastam" o recurso)
    const currentProducts = products.filter(
      (p: any) =>
        p.status !== 'INACTIVE' &&
        p.status !== 'REMOVED_BY_SELLER' &&
        p.status !== 'DRAFT'
    ).length;
    return { max: maxProducts, current: currentProducts };
  };

  const canCreateProduct = () => {
    const limits = getProductLimits();
    // Não pode criar se já atingiu o limite (incluindo produtos pendentes)
    return limits.current < limits.max;
  };

  // Upgrade sugerido ao atingir cota de criação (paywall pós-pacote é outro fluxo)
  const getRequiredPlan = (): 'STARTER' | 'PRO' | 'PRO_PLUS' => {
    const planType = (user?.plan?.type || 'FREE') as
      | 'FREE'
      | 'LITE'
      | 'STARTER'
      | 'PRO'
      | 'PRO_PLUS';
    if (shopPlanGate && !shopPlanGate.canCreateShop) {
      const min = shopPlanGate.minPlanToCreateShop || 'STARTER';
      if (min === 'STARTER' || min === 'LITE' || min === 'FREE') return 'PRO';
      if (min === 'PRO') return 'PRO_PLUS';
      return 'PRO_PLUS';
    }
    if (planType === 'FREE' || planType === 'LITE') return 'STARTER';
    if (planType === 'STARTER') return 'PRO';
    if (planType === 'PRO') return 'PRO_PLUS';
    return 'PRO_PLUS';
  };

  const ownerApproved = sellerVerification?.status === 'approved';
  const ownerShopContextReady = !isOwner || !ownerShopContextLoading;
  const canPrepareShopCatalogWhilePending =
    isOwner &&
    ownerShopContextReady &&
    (sellerVerification?.status === 'pending' || sellerVerification?.status === 'needs_review');
  const canPrepareCatalogWithoutActiveShop =
    isOwner &&
    ownerShopContextReady &&
    (shopPlanGate == null || shopPlanGate.allowProductCreateWithoutActiveShop !== false);
  const showSecondaryShopTabs = isAdmin || ownerApproved;
  const showTabs =
    isAdmin ||
    (isOwner &&
      ownerShopContextReady &&
      (ownerApproved || canPrepareShopCatalogWhilePending || canPrepareCatalogWithoutActiveShop));
  const shopIsPublicAndActive =
    Boolean(shopSettings?.isEnabled) && shopSettings?.visibility === 'public';
  const canOpenCreateProductWizard =
    isOwner &&
    ownerShopContextReady &&
    (ownerApproved || canPrepareShopCatalogWhilePending || canPrepareCatalogWithoutActiveShop);

  // Deep link / Promoções: abrir wizard de pacote só depois de saber se a loja já existe.
  useEffect(() => {
    if (!route.params?.openCreateProduct || !isOwner) return;
    if (!ownerShopContextReady) return;
    navigation.setParams({ openCreateProduct: undefined });
    if (!canOpenCreateProductWizard) return;
    // Já tem cadastro/loja: nunca forçar fluxo “Criar Loja”; só o wizard de produto.
    setEditingProduct(null);
    setShowCreateProductModal(true);
  }, [
    route.params?.openCreateProduct,
    isOwner,
    ownerShopContextReady,
    canOpenCreateProductWizard,
    navigation,
  ]);

  const mapVerificationToFormData = (
    data: SellerVerification | null | undefined
  ): SellerVerificationFormData | undefined => {
    if (!data) return undefined;
    const fieldsToReview = resolveFieldsToReviewForClient({
      status: data.status ?? null,
      fieldsToReview: data.fieldsToReview,
      rejectionReason: data.rejectionReason,
    });
    return {
      cpf: data.cpf,
      birthDate: data.birthDate,
      ageConfirmed: data.ageConfirmed,
      contentOwnershipConfirmed: data.contentOwnershipConfirmed,
      adultContentAware: data.adultContentAware,
      contentType: data.contentType,
      isAdultContent: data.isAdultContent,
      documentFront: data.documentFront,
      documentBack: data.documentBack,
      selfieWithDocument: data.selfieWithDocument,
      videoProof: data.videoProof,
      documentIsCopyOnly: data.documentIsCopyOnly,
      status: data.status ?? undefined,
      needsReviewReasons: data.needsReviewReasons,
      needsReviewReason: data.needsReviewReason,
      rejectionReason: data.rejectionReason,
      rejectionReasonCodes: data.rejectionReasonCodes,
      fieldsToReview,
    };
  };

  const openVerificationForm = async () => {
    const base = mapVerificationToFormData(sellerVerification);
    setVerificationFormData(base);
    setShowVerificationForm(true);

    const fresh = await fetchVerificationForForm();
    if (!fresh) return;

    const isCorrectionSeed =
      sellerVerification?.status === 'rejected' ||
      sellerVerification?.status === 'needs_review';

    if (!isSellerVerificationRecord(fresh as Record<string, unknown>)) {
      if (isCorrectionSeed) return;
      setVerificationFormData(mapVerificationToFormData(fresh));
      return;
    }

    const mapped = mapVerificationToFormData(fresh);
    setVerificationFormData((prev) => pickVerificationFormSeed(prev ?? base, mapped));
  };

  const handleCopyShopShareLink = async () => {
    if (!username) return;
    try {
      const url = buildShopShareUrl(username);
      await Clipboard.setStringAsync(url);
      showToast.success('Link copiado', 'Cole na bio ou nas suas redes.');
    } catch {
      showToast.error('Erro', 'Não foi possível copiar o link.');
    }
  };

  const handleGoToPlansFromShop = () => {
    const params = buildPlansSubscribeNavParams({
      planType: shopPlanGate?.minPlanToCreateShop || 'STARTER',
      withTrial: true,
    });
    navigation.navigate('ProfileStack' as never, { screen: 'Plans', params } as never);
  };

  const handleDeleteProduct = (product: any) => {
    showConfirm(
      'Remover pacote da loja?',
      `"${product.title || 'Pacote'}" sai da vitrine e deixa de estar disponível para compra. Para desfazer, fale com o suporte.`,
      async () => {
        const res = await productsApi.deleteProduct(String(product._id));
        if (res.success) {
          showToast.success('Pacote removido da loja');
        } else {
          showToast.error('Erro', res.message || 'Não foi possível remover o pacote');
        }
        setProducts((prev) => (res.success ? prev.filter((p) => p._id !== product._id) : prev));
        void fetchProducts();
      },
      { confirmText: 'Remover', destructive: true }
    );
  };

  const handleWizardSave = async (wizardData: any) => {
    setWizardSaving(true);
    setWizardProgress(5);
    try {
      if (editingProduct?._id) {
        const { sentToReview } = await saveProductEdit(editingProduct, wizardData, setWizardProgress);
        showToast.success(
          'Sucesso',
          sentToReview
            ? 'Produto enviado para análise. Ele volta à loja após aprovação.'
            : 'Produto atualizado com sucesso!'
        );
        void fetchProducts();
        closeProductWizard();
        return;
      }

      const result = await draftSession.publish(wizardData, setWizardProgress);
      void fetchProducts();
      closeProductWizard();
      const message = result.message || 'Pacote enviado para análise!';
      // iOS não apresenta um Modal enquanto o do wizard ainda está animando o fechamento
      const afterWizardDismiss = (open: () => void) =>
        setTimeout(open, Platform.OS === 'ios' ? 450 : 0);
      if (result.pendingPlanActivation && shopPlanGate) {
        afterWizardDismiss(() => setActivatePlanOpen(true));
      } else if (result.pendingPlanActivation) {
        afterWizardDismiss(() =>
          showConfirm('Pacote enviado para análise', message, handleGoToPlansFromShop, {
            confirmText: 'Ver planos',
            cancelText: 'Depois',
          })
        );
      } else {
        showToast.success('Sucesso', message);
      }
    } catch (error: any) {
      console.error('[MyShopScreen] Erro ao salvar produto:', error);
      const message = error?.message || 'Erro ao salvar produto';
      if (error instanceof ProductUploadError && error.upgradeRequired) {
        showConfirm('Limite do plano', message, handleGoToPlansFromShop, {
          confirmText: 'Ver planos',
        });
      } else {
        showToast.error('Erro', message);
      }
    } finally {
      setWizardSaving(false);
      setWizardProgress(0);
    }
  };

  const handleVerificationSuccess = async (updated: SellerVerificationFormData) => {
    setShopSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        sellerVerification: {
          ...(prev.sellerVerification || { status: null }),
          ...updated,
          status: (updated.status as SellerVerification['status']) ?? 'pending',
        },
      };
    });
    setShowVerificationForm(false);
    const list = await fetchShopSettings();
    // Após envio do cadastro da loja: abrir wizard do primeiro pacote se ainda não existir nenhum.
    if (!isOwner) return;
    const planType = (user?.plan?.type || 'FREE') as
      | 'FREE'
      | 'LITE'
      | 'STARTER'
      | 'PRO'
      | 'PRO_PLUS';
    const maxProducts =
      shopPlanGate?.productCreationLimits?.maxProducts ??
      shopPlanGate?.productStorageLimits?.maxProducts ??
      getFeatureLimit(planType, 'maxProducts');
    if (list.length >= maxProducts) return;
    if (list.length > 0) return;
    setActiveTab('products');
    setEditingProduct(null);
    setShowCreateProductModal(true);
    showToast.success('Loja enviada!', 'Enquanto analisamos, monte seu 1º pacote agora.');
  };

  const filteredProducts = useMemo(() => {
    let list =
      selectedCategory === 'all'
        ? products.filter((p: any) => {
            if (!isOwner) return p.status === 'APPROVED';
            return (
              p.status === 'APPROVED' ||
              p.status === 'PENDING' ||
              p.status === 'REQUIRES_CHANGES' ||
              p.status === 'REJECTED'
            );
          })
        : products.filter((p: any) => {
            const catId =
              typeof p.categoryId === 'object' && p.categoryId ? p.categoryId._id : p.categoryId;
            const match = catId === selectedCategory;
            if (!isOwner) return match && p.status === 'APPROVED';
            return (
              match &&
              (p.status === 'APPROVED' ||
                p.status === 'PENDING' ||
                p.status === 'REQUIRES_CHANGES' ||
                p.status === 'REJECTED')
            );
          });
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((p: any) => (p.title || '').toLowerCase().includes(q));
    }
    return [...list].sort((a: any, b: any) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
  }, [products, selectedCategory, searchQuery, sortOrder, isOwner]);

  const openPlanIdParam =
    (route.params?.openPlan && !planAutoOpenConsumed ? route.params.openPlan : null) ||
    pendingOpenPlanId;

  const handleProductPrimaryAction = async (product: any, mode: 'visitor' | 'owner') => {
    const isVisitorMode = mode === 'visitor';
    const hasPurchased = product.purchaseStatus?.hasPurchased === true;
    const hasAccessViaPlan = product.purchaseStatus?.accessVia === 'SUBSCRIPTION_PLAN';

    if (!isVisitorMode && isOwner) {
      try {
        const res = await productsApi.getProduct(product._id);
        if (res.success && res.data) {
          setEditingProduct(res.data);
          setShowCreateProductModal(true);
        } else {
          showToast.error('Produto', res.message || 'Não foi possível abrir para edição');
        }
      } catch (e: any) {
        showToast.error(
          'Produto',
          e?.response?.data?.message || e?.message || 'Erro ao carregar o produto'
        );
      }
      return;
    }

    if (hasPurchased) {
      if (product.type === 'DIGITAL_PACK' && product.purchaseStatus?.isActive) {
        navigation.navigate('Product', { productId: product._id });
      } else {
        navigation.navigate('Purchases');
      }
      return;
    }
    if (hasAccessViaPlan) {
      navigation.navigate('Product', { productId: product._id });
      return;
    }
    if (!user) {
      showToast.info('Login', 'Entre na sua conta para comprar ou assinar.');
      return;
    }
    const subscriptionPlanId = product.subscriptionPlanId || product.subscriptionPlan?._id;
    if (product.paymentMode === 'ASSINATURA' && subscriptionPlanId) {
      setPlanAutoOpenConsumed(false);
      setPendingOpenPlanId(subscriptionPlanId);
      return;
    }
    setCheckoutProduct(product as CheckoutProduct);
    setShowCheckoutModal(true);
  };

  const handleProductCardPress = (product: any, mode: 'visitor' | 'owner') => {
    const hasPurchased = product.purchaseStatus?.hasPurchased === true;
    const hasAccessViaPlan = product.purchaseStatus?.accessVia === 'SUBSCRIPTION_PLAN';
    const canAccess =
      (mode === 'owner' && isOwner) || isAdmin || hasPurchased || hasAccessViaPlan;
    if (canAccess) {
      navigation.navigate('Product', { productId: product._id });
    }
  };

  const primaryLabel = (product: any, mode: 'visitor' | 'owner') => {
    if (mode === 'owner' && isOwner) return 'Editar';
    const hasPurchased = product.purchaseStatus?.hasPurchased === true;
    const hasAccessViaPlan = product.purchaseStatus?.accessVia === 'SUBSCRIPTION_PLAN';
    if (hasPurchased || hasAccessViaPlan) return 'Entrar';
    if (product.paymentMode === 'ASSINATURA') return 'Assinar';
    return 'Comprar';
  };

  const purchaseStatusChip = (product: any) => {
    if (!product.purchaseStatus?.hasPurchased) return undefined;
    const label = product.purchaseStatus?.isActive ? 'Ativo' : 'Comprado';
    return { label };
  };

  const shopVisual = useMemo(
    () =>
      buildShopPageVisual(
        shopOwner?.shop as Record<string, unknown> | undefined,
        shopSettings,
        isOwner
      ),
    [shopOwner?.shop, shopSettings, isOwner]
  );

  const shopBackgroundUrl = resolveShopBackgroundImageUrl(shopVisual);
  const shopBackgroundMode = getShopBackgroundMode(shopVisual);
  const shopHasBackground = hasShopBackgroundImage(shopVisual);
  const shopBgSource = shopBackgroundUrl ? { uri: shopBackgroundUrl } : null;
  const isFullPageBackground = shopBackgroundMode === 'full' && !!shopBgSource;
  const isTopSectionBackground = shopBackgroundMode === 'top' && !!shopBgSource;
  const shopOverlayOpacity = getShopOverlayOpacity(shopVisual);
  const showShopColorOverlay = shouldShowShopColorOverlay(shopVisual);
  const shopTitleColor = resolveShopTitleColor(shopVisual, colors.icon.active);

  if (loading || authLoading || (isOwner && ownerShopContextLoading)) {
    return (
      <View style={styles.container}>
        <Header />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.secondary.main} />
          <Text style={styles.loadingText}>Carregando loja...</Text>
        </View>
      </View>
    );
  }

  const handleBackToProfile = () => {
    if (!username) {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('ProfileMain');
      }
      return;
    }

    if (isOwner) {
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.navigate('ProfileMain');
      }
      return;
    }

    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'ProfileMain' }],
      })
    );

    const tabNav = getTabNavigator(navigation);
    if (tabNav) {
      tabNav.navigate('UserProfile', { username });
      return;
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.container}>
      {isFullPageBackground && shopBgSource ? (
        <Image
          source={shopBgSource}
          style={styles.fullPageBgImage}
          resizeMode="cover"
        />
      ) : null}
      {isFullPageBackground && shopBgSource && showShopColorOverlay ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.fullPageBgOverlay,
            {
              backgroundColor: colors.background.default,
              opacity: shopOverlayOpacity / 100,
            },
          ]}
        />
      ) : null}

      <View style={styles.foreground}>
      <Header
        onLogoPress={() => {
          const parent = navigation.getParent();
          if (parent) {
            parent.navigate('FeedTab');
          } else {
            navigation.navigate('FeedTab');
          }
        }}
      />

      <ScrollView
        style={[styles.content, isFullPageBackground ? styles.scrollTransparent : null]}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner de Preview (apenas para dono em modo preview) */}
        {isPreview && isOwner && (
          <View style={styles.previewBanner}>
            <View style={styles.previewBannerContent}>
              <Text style={styles.previewBannerTitle}>👁️ Modo Preview</Text>
              <Text style={styles.previewBannerText}>
                Esta é uma prévia da sua loja.
                {!shopOwner?.shop?.isEnabled && ' Sua loja está DESATIVADA - apenas você pode ver.'}
              </Text>
              <View style={styles.previewBannerInfo}>
                <Ionicons name="information-circle" size={16} color="#ffffff" />
                <Text style={styles.previewBannerInfoText}>
                  Ao editar produtos ou configurações, atualize esta página para ver as mudanças.
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.previewBannerButton}
              onPress={() => {
                fetchShopData();
                if (isOwner) {
                  fetchShopSettings();
                }
              }}
            >
              <Ionicons name="refresh" size={16} color="#ffffff" />
              <Text style={styles.previewBannerButtonText}>Atualizar</Text>
            </TouchableOpacity>
          </View>
        )}

        {isOwner ? (
          <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
            <CustomCheckpoints variant="minimized" />
          </View>
        ) : null}

        {/* Header + banner topo (modo top = fundo nesta faixa) */}
        <View
          style={[
            styles.header,
            isTopSectionBackground ? styles.headerWithTopBackground : null,
          ]}
        >
          {isTopSectionBackground && shopBgSource ? (
            <>
              <Image source={shopBgSource} style={styles.topSectionBgImage} resizeMode="cover" />
              {showShopColorOverlay ? (
                <View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundColor: colors.background.default,
                      opacity: shopOverlayOpacity / 100,
                    },
                  ]}
                />
              ) : null}
            </>
          ) : null}

          <View style={[styles.headerTop, isTopSectionBackground && styles.headerTopLayered]}>
            <BackArrow onPress={handleBackToProfile} />
            <TouchableOpacity
              style={[styles.titleContainer, shopHeaderContrastTitleStyle]}
              onPress={handleBackToProfile}
              activeOpacity={0.7}
            >
              <UsernameGradientText
                username={username}
                prefix="Loja de "
                effect={shopVisual.titleDisplayEffect}
                fontSize={24}
                fontWeight="bold"
                numberOfLines={1}
                style={{ color: shopTitleColor, flexShrink: 1 }}
              />
            </TouchableOpacity>
            <View style={styles.headerActions}>
              {isOwner && ownerApproved && shopIsPublicAndActive && (
                <TouchableOpacity
                  style={[styles.shareShopButton, shopHeaderContrastIconButtonStyle]}
                  onPress={() => void handleCopyShopShareLink()}
                  activeOpacity={0.7}
                >
                  <Ionicons name="share-outline" size={22} color={colors.secondary.main} />
                </TouchableOpacity>
              )}
              {isOwner && (
                <TouchableOpacity
                  style={[styles.settingsButton, shopHeaderContrastSettingsButtonStyle]}
                  onPress={handleSettingsPress}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="settings-outline"
                    size={22}
                    color={colors.secondary.main}
                  />
                </TouchableOpacity>
              )}
            </View>
          </View>

        {isOwner && ownerApproved && shopIsPublicAndActive && (
          <View style={styles.shareShopBanner}>
            <Ionicons name="megaphone-outline" size={20} color={colors.secondary.main} />
            <View style={styles.shareShopBannerText}>
              <Text style={styles.shareShopBannerTitle}>Divulgue sua vitrine</Text>
              <Text style={styles.shareShopBannerDescription}>
                Compartilhe o link nas redes. Quem se cadastrar por ele conta como sua indicação.
              </Text>
            </View>
            <TouchableOpacity
              style={styles.shareShopBannerCta}
              onPress={() => void handleCopyShopShareLink()}
              activeOpacity={0.8}
            >
              <Text style={styles.shareShopBannerCtaText}>Copiar link</Text>
            </TouchableOpacity>
          </View>
        )}
        </View>

        {/* Abas no topo — mesmo fundo do card de cadastro (web grey.50) */}
        {showTabs && (
          <View style={styles.tabsShell}>
          <View
            style={[
              styles.tabsContainer,
              {
                paddingHorizontal: shopTabsTokens.shellPaddingH,
                paddingTop: shopTabsTokens.shellPaddingV,
                paddingBottom: shopTabsTokens.shellPaddingV,
              },
            ]}
          >
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.tabsScroll}
              contentContainerStyle={styles.tabsScrollContent}
            >
              <TouchableOpacity
                style={[
                  styles.tab,
                  {
                    paddingVertical: shopTabsTokens.tabPaddingV,
                    paddingHorizontal: shopTabsTokens.tabPaddingH,
                  },
                  activeTab === 'products' && styles.tabActive,
                ]}
                onPress={() => handleTabChange('products')}
              >
                <Text
                  style={[
                    styles.tabText,
                    { fontSize: shopTabsTokens.tabFontSize },
                    activeTab === 'products' && styles.tabTextActive,
                  ]}
                >
                  Produtos
                </Text>
              </TouchableOpacity>

              {isOwner && sellerVerification?.status === 'approved' && (
                <TouchableOpacity
                  style={[
                    styles.tab,
                    {
                      paddingVertical: shopTabsTokens.tabPaddingV,
                      paddingHorizontal: shopTabsTokens.tabPaddingH,
                    },
                    activeTab === 'plans' && styles.tabActive,
                  ]}
                  onPress={() => handleTabChange('plans')}
                >
                  <Text
                    style={[
                      styles.tabText,
                      { fontSize: shopTabsTokens.tabFontSize },
                      activeTab === 'plans' && styles.tabTextActive,
                    ]}
                  >
                    Assinaturas
                  </Text>
                </TouchableOpacity>
              )}

              {showSecondaryShopTabs ? (
                <>
                  <TouchableOpacity
                    style={[
                      styles.tab,
                      {
                        paddingVertical: shopTabsTokens.tabPaddingV,
                        paddingHorizontal: shopTabsTokens.tabPaddingH,
                      },
                      activeTab === 'analytics' && styles.tabActive,
                    ]}
                    onPress={() => handleTabChange('analytics')}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { fontSize: shopTabsTokens.tabFontSize },
                        activeTab === 'analytics' && styles.tabTextActive,
                      ]}
                    >
                      Analytics
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.tab,
                      {
                        paddingVertical: shopTabsTokens.tabPaddingV,
                        paddingHorizontal: shopTabsTokens.tabPaddingH,
                      },
                      activeTab === 'community' && styles.tabActive,
                    ]}
                    onPress={() => handleTabChange('community')}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { fontSize: shopTabsTokens.tabFontSize },
                        activeTab === 'community' && styles.tabTextActive,
                      ]}
                    >
                      Comunidade
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}
            </ScrollView>
          </View>
          </View>
        )}

        {/* Conteúdo: com abas (dono aprovado ou admin) ou loja pública / dono em análise */}
        {showTabs ? (
          <View style={styles.tabContent}>
            {activeTab === 'products' && (
              <View style={styles.productsContent}>
                {isOwner && shopPlanGate && shouldShowSellerShopPlanPendingAlert(shopPlanGate) && (
                  <SellerShopPlanPendingAlert
                    gate={shopPlanGate}
                    onGoToPlans={handleGoToPlansFromShop}
                  />
                )}
                {isOwner && !ownerApproved && (
                  <>
                    <SellerVerificationStatusCard
                      sellerVerification={sellerVerification || null}
                      onOpenForm={() => {
                        void openVerificationForm();
                      }}
                      onOpenAppeal={() => setShowAppealModal(true)}
                      onRefresh={fetchShopSettings}
                      onOpenSupport={() => {
                        navigation.navigate('ProfileStack' as never, { screen: 'SupportTickets' } as never);
                      }}
                      shopPlanGate={shopPlanGate}
                      compact
                    />
                  </>
                )}

                {/* Pendências de produto primeiro — acima de qualquer divulgação */}
                {isOwner && actionRequiredProductsCount > 0 && (
                  <View style={styles.actionRequiredAlert}>
                    <View style={styles.pendingAlertContent}>
                      <Ionicons name="construct-outline" size={20} color={colors.states.warning} />
                      <View style={styles.pendingAlertText}>
                        <Text style={styles.actionRequiredTitle}>
                          {actionRequiredProductsCount === 1
                            ? '1 produto precisa de ajustes'
                            : `${actionRequiredProductsCount} produtos precisam de ajustes`}
                        </Text>
                        <Text style={styles.pendingAlertDescription}>
                          Há pacote recusado ou com alterações pedidas pela moderação. Edite o produto
                          e reenvie para análise.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {isOwner &&
                  (canPrepareShopCatalogWhilePending || canPrepareCatalogWithoutActiveShop) &&
                  !ownerApproved &&
                  products.length === 0 && (
                  <View style={styles.pendingAlert}>
                    <View style={styles.pendingAlertContent}>
                      <Ionicons name="information-circle" size={20} color={colors.primary.main} />
                      <View style={styles.pendingAlertText}>
                        <Text style={styles.pendingAlertTitle}>
                          {canPrepareShopCatalogWhilePending
                            ? 'Cadastre produtos enquanto sua loja é analisada'
                            : 'Você já pode cadastrar produtos'}
                        </Text>
                        <Text style={styles.pendingAlertDescription}>
                          Eles vão para moderação como de sempre. Na vitrine pública só aparecem depois
                          que o cadastro da loja for aprovado e a loja estiver ativa.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {isOwner && ownerApproved && shopSettings && !shopSettings.isEnabled && (
                  <View style={styles.shopDisabledBanner}>
                    <Ionicons name="storefront-outline" size={22} color={colors.states.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.shopDisabledTitle}>Loja desativada</Text>
                      <Text style={styles.shopDisabledText}>
                        Visitantes não veem sua vitrine. Ative nas configurações para vender.
                      </Text>
                    </View>
                    <TouchableOpacity onPress={handleSettingsPress} style={styles.shopDisabledBtn}>
                      <Text style={styles.shopDisabledBtnText}>Configurar</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {isOwner && ownerApproved && pendingProductsCount > 0 && (
                  <View style={styles.pendingAlert}>
                    <View style={styles.pendingAlertContent}>
                      <Ionicons name="information-circle" size={20} color={colors.primary.main} />
                      <View style={styles.pendingAlertText}>
                        <Text style={styles.pendingAlertTitle}>
                          Você tem {pendingProductsCount} produto
                          {pendingProductsCount > 1 ? 's' : ''} pendente
                          {pendingProductsCount > 1 ? 's' : ''}
                        </Text>
                        <Text style={styles.pendingAlertDescription}>
                          Em análise. Você ainda pode criar mais até o limite do plano.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {loadingProducts ? (
                  <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={colors.secondary.main} />
                    <Text style={styles.loadingText}>Carregando produtos...</Text>
                  </View>
                ) : products.length === 0 ? (
                  <View style={styles.emptyProductsContainer}>
                    <View style={styles.emptyProductsIcon}>
                      <Text style={styles.emptyProductsEmoji}>📦</Text>
                    </View>
                    <Text style={styles.emptyProductsTitle}>Esta loja ainda não tem produtos</Text>
                    <Text style={styles.emptyProductsText}>
                      {isOwner
                        ? canPrepareShopCatalogWhilePending || canPrepareCatalogWithoutActiveShop
                          ? 'Você já pode criar seu primeiro produto. Ele vai para moderação; na vitrine pública só depois da aprovação da loja.'
                          : 'Comece criando seu primeiro produto!'
                        : 'O dono desta loja ainda não adicionou itens.'}
                    </Text>
                    {isOwner && (
                      !canCreateProduct() ? (
                        <PlanLocker
                          requiredPlan={getRequiredPlan()}
                          currentPlan={(user?.plan?.type || 'FREE') as 'FREE' | 'STARTER' | 'PRO' | 'PRO_PLUS'}
                        >
                          <TouchableOpacity
                            style={[styles.createProductButton, styles.createProductButtonDisabled]}
                            disabled
                            activeOpacity={0.7}
                          >
                            <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
                            <Text style={styles.createProductButtonText}>Criar Primeiro Produto</Text>
                          </TouchableOpacity>
                        </PlanLocker>
                      ) : (
                        <TouchableOpacity
                          style={styles.createProductButton}
                          onPress={() => {
                            setEditingProduct(null);
                            setShowCreateProductModal(true);
                          }}
                          activeOpacity={0.7}
                        >
                          <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
                          <Text style={styles.createProductButtonText}>Criar Primeiro Produto</Text>
                        </TouchableOpacity>
                      )
                    )}
                  </View>
                ) : (
                  <>
                    {isOwner && products.length > 0 && (
                      <View style={styles.productsHeader}>
                        <Text style={styles.productsCount}>
                          {products.length} {products.length === 1 ? 'produto' : 'produtos'}
                          {pendingProductsCount > 0 &&
                            ` (${pendingProductsCount} pendente${pendingProductsCount > 1 ? 's' : ''})`}
                          {actionRequiredProductsCount > 0 &&
                            ` (${actionRequiredProductsCount} com ajuste${actionRequiredProductsCount > 1 ? 's' : ''})`}
                        </Text>
                        {!canCreateProduct() ? (
                          <PlanLocker
                            requiredPlan={getRequiredPlan()}
                            currentPlan={(user?.plan?.type || 'FREE') as 'FREE' | 'STARTER' | 'PRO' | 'PRO_PLUS'}
                          >
                            <TouchableOpacity
                              style={[styles.newProductButton, styles.newProductButtonDisabled]}
                              disabled
                              activeOpacity={0.7}
                            >
                              <Ionicons name="add-circle-outline" size={18} color="#ffffff" />
                              <Text style={styles.newProductButtonText}>
                                Novo ({getProductLimits().current}/{getProductLimits().max})
                              </Text>
                            </TouchableOpacity>
                          </PlanLocker>
                        ) : (
                          <TouchableOpacity
                            style={styles.newProductButton}
                            onPress={() => {
                              setEditingProduct(null);
                              setShowCreateProductModal(true);
                            }}
                            activeOpacity={0.7}
                          >
                            <Ionicons name="add-circle-outline" size={18} color="#ffffff" />
                            <Text style={styles.newProductButtonText}>
                              Novo ({getProductLimits().current}/{getProductLimits().max})
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {!isOwner && (
                      <ShopSubscriptionPlansSection
                        username={username}
                        planIdToOpen={openPlanIdParam}
                        onPlanOpened={() => {
                          setPlanAutoOpenConsumed(true);
                          setPendingOpenPlanId(null);
                        }}
                      />
                    )}

                    {products.length > 0 && (
                      <View style={styles.filtersRow}>
                        <TextInput
                          style={styles.searchInput}
                          placeholder="Pesquisar..."
                          placeholderTextColor={colors.text.tertiary}
                          value={searchQuery}
                          onChangeText={setSearchQuery}
                        />
                        <TouchableOpacity
                          style={styles.sortChip}
                          onPress={() =>
                            setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))
                          }
                        >
                          <Ionicons name="swap-vertical" size={16} color={colors.secondary.main} />
                          <Text style={styles.sortChipText}>
                            {sortOrder === 'newest' ? 'Recentes' : 'Antigos'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {categories.length > 0 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={styles.categoriesScroll}
                        contentContainerStyle={styles.categoriesContent}
                      >
                        <TouchableOpacity
                          style={[
                            styles.catChip,
                            selectedCategory === 'all' && styles.catChipActive,
                          ]}
                          onPress={() => setSelectedCategory('all')}
                        >
                          <Text
                            style={[
                              styles.catChipText,
                              selectedCategory === 'all' && styles.catChipTextActive,
                            ]}
                          >
                            Todos
                          </Text>
                        </TouchableOpacity>
                        {categories.map((cat: any) => (
                          <TouchableOpacity
                            key={cat._id}
                            style={[
                              styles.catChip,
                              selectedCategory === cat._id && styles.catChipActive,
                            ]}
                            onPress={() => setSelectedCategory(cat._id)}
                          >
                            <Text
                              style={[
                                styles.catChipText,
                                selectedCategory === cat._id && styles.catChipTextActive,
                              ]}
                            >
                              {cat.name} ({cat.productsCount ?? 0})
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    )}

                    {filteredProducts.length === 0 ? (
                      <View style={styles.emptyProductsContainer}>
                        <Text style={styles.emptyProductsTitle}>
                          Nenhum produto nesta categoria ou busca
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.productsList}>
                        {filteredProducts.map((product: any) => {
                          const mode = isOwner ? 'owner' : 'visitor';
                          const hasPurchased = product.purchaseStatus?.hasPurchased === true;
                          const hasAccessViaPlan =
                            product.purchaseStatus?.accessVia === 'SUBSCRIPTION_PLAN';
                          const canAccess =
                            (mode === 'owner' && isOwner) ||
                            isAdmin ||
                            hasPurchased ||
                            hasAccessViaPlan;
                          return (
                            <ShopCard
                              key={product._id}
                              product={product}
                              avatarFallbackEnabled={
                                shopListMeta.productCoverAvatarFallbackEnabled
                              }
                              showPendingBadge={isOwner}
                              showRequiresChangesBadge={isOwner}
                              statusChip={
                                mode === 'visitor' ? purchaseStatusChip(product) : undefined
                              }
                              onPress={
                                canAccess ? () => handleProductCardPress(product, mode) : undefined
                              }
                              footerAction={{
                                label: primaryLabel(product, mode),
                                onPress: () => handleProductPrimaryAction(product, mode),
                              }}
                              secondaryFooterAction={
                                isOwner && product.status === 'APPROVED'
                                  ? {
                                      label: 'Promover',
                                      onPress: () => handlePromoteProductPress(product._id),
                                    }
                                  : undefined
                              }
                              onEdit={
                                isOwner
                                  ? () => handleProductPrimaryAction(product, 'owner')
                                  : undefined
                              }
                              onDelete={isOwner ? () => handleDeleteProduct(product) : undefined}
                            />
                          );
                        })}
                      </View>
                    )}
                    <ShopRelatedProductsSection username={username} showAdultContent />
                  </>
                )}
              </View>
            )}

            {activeTab === 'analytics' && showSecondaryShopTabs && <ShopAnalyticsContent />}

            {activeTab === 'community' && showSecondaryShopTabs && <ShopCommunityContent />}

            {activeTab === 'plans' && isOwner && ownerApproved && (
              <SubscriptionPlansContent userPlan={user?.plan?.type as any} />
            )}
          </View>
        ) : (
          <View style={styles.tabContent}>
            {isOwner ? (
              <SellerVerificationStatusCard
                sellerVerification={sellerVerification || null}
                onOpenForm={() => {
                  void openVerificationForm();
                }}
                onOpenAppeal={() => setShowAppealModal(true)}
                onRefresh={fetchShopSettings}
                onOpenSupport={() => {
                  navigation.navigate('ProfileStack' as never, { screen: 'SupportTickets' } as never);
                }}
                shopPlanGate={shopPlanGate}
                compact
              />
            ) : null}

            <ShopSubscriptionPlansSection
              username={username}
              planIdToOpen={openPlanIdParam}
              onPlanOpened={() => {
                setPlanAutoOpenConsumed(true);
                setPendingOpenPlanId(null);
              }}
            />

            {loadingProducts ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.secondary.main} />
                <Text style={styles.loadingText}>Carregando produtos...</Text>
              </View>
            ) : products.length === 0 ? (
              <View style={styles.emptyProductsContainer}>
                <Text style={styles.emptyProductsTitle}>Esta loja ainda não tem produtos</Text>
                <Text style={styles.emptyProductsText}>
                  {isOwner
                    ? canPrepareCatalogWithoutActiveShop
                      ? 'Você já pode criar seu primeiro produto. Ele vai para moderação; na vitrine pública só depois da aprovação da loja.'
                      : 'Crie seu primeiro produto após a aprovação do cadastro de vendedor.'
                    : 'O dono desta loja ainda não adicionou itens.'}
                </Text>
                {isOwner && canPrepareCatalogWithoutActiveShop ? (
                  !canCreateProduct() ? (
                    <PlanLocker
                      requiredPlan={getRequiredPlan()}
                      currentPlan={(user?.plan?.type || 'FREE') as 'FREE' | 'STARTER' | 'PRO' | 'PRO_PLUS'}
                    >
                      <TouchableOpacity
                        style={[styles.createProductButton, styles.createProductButtonDisabled]}
                        disabled
                        activeOpacity={0.7}
                      >
                        <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
                        <Text style={styles.createProductButtonText}>Criar Primeiro Produto</Text>
                      </TouchableOpacity>
                    </PlanLocker>
                  ) : (
                    <TouchableOpacity
                      style={styles.createProductButton}
                      onPress={() => {
                        setEditingProduct(null);
                        setShowCreateProductModal(true);
                      }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="add-circle-outline" size={20} color="#ffffff" />
                      <Text style={styles.createProductButtonText}>Criar Primeiro Produto</Text>
                    </TouchableOpacity>
                  )
                ) : null}
              </View>
            ) : (
              <>
                {products.length > 0 && (
                  <View style={styles.filtersRow}>
                    <TextInput
                      style={styles.searchInput}
                      placeholder="Pesquisar..."
                      placeholderTextColor={colors.text.tertiary}
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                    />
                    <TouchableOpacity
                      style={styles.sortChip}
                      onPress={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
                    >
                      <Ionicons name="swap-vertical" size={16} color={colors.secondary.main} />
                      <Text style={styles.sortChipText}>
                        {sortOrder === 'newest' ? 'Recentes' : 'Antigos'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
                {categories.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.categoriesScroll}
                    contentContainerStyle={styles.categoriesContent}
                  >
                    <TouchableOpacity
                      style={[styles.catChip, selectedCategory === 'all' && styles.catChipActive]}
                      onPress={() => setSelectedCategory('all')}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          selectedCategory === 'all' && styles.catChipTextActive,
                        ]}
                      >
                        Todos
                      </Text>
                    </TouchableOpacity>
                    {categories.map((cat: any) => (
                      <TouchableOpacity
                        key={cat._id}
                        style={[
                          styles.catChip,
                          selectedCategory === cat._id && styles.catChipActive,
                        ]}
                        onPress={() => setSelectedCategory(cat._id)}
                      >
                        <Text
                          style={[
                            styles.catChipText,
                            selectedCategory === cat._id && styles.catChipTextActive,
                          ]}
                        >
                          {cat.name} ({cat.productsCount ?? 0})
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
                {filteredProducts.length === 0 ? (
                  <View style={styles.emptyProductsContainer}>
                    <Text style={styles.emptyProductsTitle}>
                      Nenhum produto nesta categoria ou busca
                    </Text>
                  </View>
                ) : (
                  <View style={styles.productsList}>
                    {filteredProducts.map((product: any) => {
                      const mode = isOwner ? 'owner' : 'visitor';
                      const hasPurchased = product.purchaseStatus?.hasPurchased === true;
                      const hasAccessViaPlan =
                        product.purchaseStatus?.accessVia === 'SUBSCRIPTION_PLAN';
                      const canAccess =
                        (mode === 'owner' && isOwner) ||
                        isAdmin ||
                        hasPurchased ||
                        hasAccessViaPlan;
                      return (
                        <ShopCard
                          key={product._id}
                          product={product}
                          avatarFallbackEnabled={
                            shopListMeta.productCoverAvatarFallbackEnabled
                          }
                          showPendingBadge={isOwner}
                          showRequiresChangesBadge={isOwner}
                          statusChip={!isOwner ? purchaseStatusChip(product) : undefined}
                          onPress={
                            canAccess ? () => handleProductCardPress(product, mode) : undefined
                          }
                          footerAction={{
                            label: primaryLabel(product, mode),
                            onPress: () => handleProductPrimaryAction(product, mode),
                          }}
                          secondaryFooterAction={
                            isOwner && product.status === 'APPROVED'
                              ? {
                                  label: 'Promover',
                                  onPress: () => handlePromoteProductPress(product._id),
                                }
                              : undefined
                          }
                          onEdit={
                            isOwner
                              ? () => handleProductPrimaryAction(product, 'owner')
                              : undefined
                          }
                          onDelete={isOwner ? () => handleDeleteProduct(product) : undefined}
                        />
                      );
                    })}
                  </View>
                )}
                <ShopRelatedProductsSection username={username} showAdultContent />
              </>
            )}
          </View>
        )}
      </ScrollView>
      </View>

      {/* Modal de Appeal */}
      <AppealModal
        visible={showAppealModal}
        onClose={() => setShowAppealModal(false)}
        disabledReason={sellerVerification?.rejectionReason}
        onSuccess={() => {
          fetchShopSettings();
        }}
      />

      <SellerVerificationFormModal
        key={
          verificationFormData
            ? `${verificationFormData.status}-${(verificationFormData.fieldsToReview ?? []).join(',')}`
            : 'new'
        }
        visible={showVerificationForm}
        onClose={() => setShowVerificationForm(false)}
        onSuccess={handleVerificationSuccess}
        existingData={verificationFormData}
        viewerUsername={username}
      />

      {/* Modal de Configurações da Loja */}
      <ShopSettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        onSettingsUpdated={handleSettingsUpdated}
        initialSettings={shopSettings}
        currentPlan={user?.plan?.type}
        username={username}
        isAdultShop={Boolean(sellerVerification?.isAdultContent)}
        sellerVerificationStatus={sellerVerification?.status ?? null}
        shopPlanGate={shopPlanGate}
        onNavigateToPlans={() => {
          setShowSettingsModal(false);
          handleGoToPlansFromShop();
        }}
        onOpenVerification={
          ['pending', 'appeal'].includes(sellerVerification?.status ?? '')
            ? undefined
            : () => {
                setShowSettingsModal(false);
                void openVerificationForm();
              }
        }
      />

      <ProductCheckoutModal
        visible={showCheckoutModal}
        product={checkoutProduct}
        avatarFallbackEnabled={shopListMeta.productCoverAvatarFallbackEnabled}
        walletBalance={user?.wallet?.balance ?? 0}
        onAddBalance={() => {
          setShowCheckoutModal(false);
          setCheckoutProduct(null);
          navigation.navigate('WalletSettings', { openAddBalance: true });
        }}
        onClose={() => {
          setShowCheckoutModal(false);
          setCheckoutProduct(null);
        }}
        onSuccess={async () => {
          await refreshUser();
          fetchProducts();
        }}
      />

      {/* Wizard de Criação de Produto */}
      <ProductDraftResumeModal
        visible={showCreateProductModal && !editingProduct && draftSession.resumeVisible}
        drafts={draftSession.drafts}
        busy={draftSession.busy}
        onClose={draftSession.closeResume}
        onContinue={(draftId) => {
          draftSession.continueDraft(draftId).catch((error: Error) => {
            showToast.error('Erro', error.message || 'Não foi possível carregar o rascunho');
          });
        }}
        onDiscard={(draftId) => {
          draftSession
            .discardDraft(draftId)
            .then(() => showToast.success('Rascunho descartado'))
            .catch((error: Error) => {
              showToast.error('Erro', error.message || 'Não foi possível descartar o rascunho');
            });
        }}
        onCreateNew={draftSession.createNew}
      />

      <ProductCreationWizard
        key={editingProduct?._id || draftSession.resumedDraft?._id || 'new-product'}
        visible={
          showCreateProductModal &&
          (Boolean(editingProduct) || (draftSession.resolved && !draftSession.resumeVisible))
        }
        productCoverAvatarFallbackEnabled={
          shopListMeta.productCoverAvatarFallbackEnabled
        }
        storageOptions={productStorageOptions}
        onClose={closeProductWizard}
        onSave={(wizardData) => void handleWizardSave(wizardData)}
        saving={wizardSaving}
        overallProgress={wizardProgress}
        product={editingProduct ?? draftSession.resumedDraft}
        draftProductId={editingProduct ? null : draftSession.sessionDraftId}
        onEnsureDraft={editingProduct ? undefined : draftSession.ensureDraft}
        onSaveDraft={editingProduct ? undefined : draftSession.saveDraft}
      />

      <CustomModal {...modalProps} onClose={hideModal} />
      <SellerShopActivatePlanModal
        visible={activatePlanOpen}
        gate={shopPlanGate}
        onGoToPlans={handleGoToPlansFromShop}
        onClose={() => setActivatePlanOpen(false)}
      />
    </View>
  );
}

const createStyles = (c: AppPalette) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.background.default,
  },
  foreground: {
    flex: 1,
    zIndex: 2,
  },
  content: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    color: c.text.secondary,
  },
  previewBanner: {
    backgroundColor: c.states.info,
    margin: 16,
    marginBottom: 0,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  previewBannerContent: {
    gap: 8,
  },
  previewBannerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
  },
  previewBannerText: {
    fontSize: 14,
    color: '#ffffff',
    opacity: 0.9,
  },
  previewBannerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  previewBannerInfoText: {
    fontSize: 12,
    color: '#ffffff',
    flex: 1,
  },
  previewBannerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#ffffff',
  },
  previewBannerButtonText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '600',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 12,
  },
  headerWithTopBackground: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 12,
    marginHorizontal: 8,
    marginTop: 4,
  },
  topSectionBgImage: {
    ...StyleSheet.absoluteFill,
  },
  fullPageBgImage: {
    ...StyleSheet.absoluteFill,
    zIndex: 0,
  },
  fullPageBgOverlay: {
    zIndex: 1,
  },
  scrollTransparent: {
    backgroundColor: 'transparent',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTopLayered: {
    position: 'relative',
    zIndex: 1,
  },
  titleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    minWidth: 0,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: c.text.primary,
    lineHeight: 32,
  },
  titleUsername: {
    fontSize: 24,
    fontWeight: 'bold',
    color: c.secondary.main,
    lineHeight: 32,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  shareShopButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareShopBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.secondary.main + '44',
    backgroundColor: c.secondary.main + '12',
  },
  shareShopBannerText: {
    flex: 1,
    gap: 2,
  },
  shareShopBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: c.text.primary,
  },
  shareShopBannerDescription: {
    fontSize: 12,
    color: c.text.secondary,
    lineHeight: 16,
  },
  shareShopBannerCta: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: c.secondary.main,
  },
  shareShopBannerCtaText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff',
  },
  tabsShell: {
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.border.light,
    backgroundColor: c.secondary.main + '14',
    overflow: 'hidden',
  },
  tabsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsScroll: {
    width: '100%',
  },
  tabsScrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tab: {
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: c.secondary.main,
  },
  tabText: {
    fontWeight: '600',
    color: c.text.secondary,
  },
  tabTextActive: {
    color: c.secondary.main,
  },
  tabContent: {
    padding: 16,
  },
  productsContent: {
    gap: 16,
  },
  emptyProductsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyProductsIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: c.background.tertiary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  emptyProductsEmoji: {
    fontSize: 40,
  },
  emptyProductsTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyProductsText: {
    fontSize: 14,
    color: c.text.secondary,
    marginBottom: 24,
    textAlign: 'center',
  },
  createProductButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.secondary.main,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  createProductButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  productsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  productsCount: {
    fontSize: 16,
    fontWeight: '600',
    color: c.text.primary,
  },
  newProductButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.secondary.main,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  newProductButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  newProductButtonDisabled: {
    opacity: 0.5,
  },
  createProductButtonDisabled: {
    opacity: 0.5,
  },
  productsList: {
    paddingBottom: 24,
  },
  shopDisabledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.states.warning + '18',
    borderWidth: 1,
    borderColor: c.states.warning + '55',
    borderRadius: 12,
    padding: 14,
    marginBottom: 4,
  },
  shopDisabledTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: c.text.primary,
  },
  shopDisabledText: {
    fontSize: 13,
    color: c.text.secondary,
    marginTop: 2,
  },
  shopDisabledBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: c.background.paper,
    borderWidth: 1,
    borderColor: c.border.light,
  },
  shopDisabledBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.secondary.main,
  },
  filtersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.border.light,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: c.text.primary,
    backgroundColor: c.background.paper,
  },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.border.light,
    backgroundColor: c.background.paper,
  },
  sortChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.text.primary,
  },
  categoriesScroll: {
    marginBottom: 12,
  },
  categoriesContent: {
    gap: 8,
    paddingRight: 8,
  },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: c.background.tertiary,
    marginRight: 8,
  },
  catChipActive: {
    backgroundColor: c.secondary.main,
  },
  catChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.text.secondary,
  },
  catChipTextActive: {
    color: '#ffffff',
  },
  placeholderContent: {
    paddingVertical: 60,
    alignItems: 'center',
    gap: 8,
  },
  placeholderText: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text.primary,
  },
  placeholderSubtext: {
    fontSize: 14,
    color: c.text.secondary,
  },
  pendingAlert: {
    backgroundColor: c.primary.main + '15',
    borderWidth: 1,
    borderColor: c.primary.main + '40',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
  },
  actionRequiredAlert: {
    backgroundColor: c.states.warning + '18',
    borderWidth: 1,
    borderColor: c.states.warning + '55',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
  },
  pendingAlertContent: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  pendingAlertText: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  pendingAlertTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: c.primary.main,
  },
  actionRequiredTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: c.states.warning,
  },
  pendingAlertDescription: {
    fontSize: 12,
    color: c.text.secondary,
    lineHeight: 16,
  },
});

