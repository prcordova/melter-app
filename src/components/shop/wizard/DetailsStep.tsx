import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Switch,
  type TextInputInstance,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAppTheme, useThemedStyles } from '../../../contexts/ThemeContext';
import type { AppPalette } from '../../../theme/palettes';
import { showToast } from '../../CustomToast';
import { useAuth } from '../../../contexts/AuthContext';
import { subscriptionPlansApi } from '../../../services/api';
import { getImageUrl } from '../../../utils/image';
import { resolveProductCoverImageSource } from '../../../utils/product-cover-display';
import { getAuthToken } from '../../../lib/auth-token';
import { API_CONFIG } from '../../../config/api.config';
import axios from 'axios';
import { PRODUCT_DRAFTS_API } from '../../../config/shops/api-paths';
import { PlanLocker } from '../../PlanLocker';
import { FIXED_CATEGORIES } from '../../../constants/categories';
import { PresentationVideoSellerPanel } from '../PresentationVideoSellerPanel';
import { SelectRow } from '../../SelectRow';
import { scrollFieldIntoView } from './scroll-field-into-view';

interface DetailsStepProps {
  formData: any;
  setFormData: (data: any) => void;
  /** Edição: o backend não permite mudar pagamento único ↔ assinatura nem o plano após criação. */
  lockPaymentAndPlan?: boolean;
  /** Produto aprovado: categoria fixa (alinhado ao backend). */
  lockCategory?: boolean;
  productCoverAvatarFallbackEnabled?: boolean;
  productId?: string | null;
  /** Pacote novo: cria o rascunho antes de enviar o vídeo de apresentação. */
  onEnsureDraft?: () => Promise<string>;
  scrollRef?: { current: any };
  scrollYRef?: { current: number };
  focusField?: string | null;
  focusNonce?: number;
  issueFields?: string[];
}

export function DetailsStep({
  formData,
  setFormData,
  lockPaymentAndPlan = false,
  lockCategory = false,
  productCoverAvatarFallbackEnabled = true,
  productId = null,
  onEnsureDraft,
  scrollRef,
  scrollYRef,
  focusField = null,
  focusNonce = 0,
  issueFields = [],
}: DetailsStepProps) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const { user } = useAuth();
  const [categories, setCategories] = useState<Array<{ _id: string; name: string }>>([]);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [subscriptionPlans, setSubscriptionPlans] = useState<
    Array<{ _id: string; name: string; price: number; isActive: boolean }>
  >([]);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [priceText, setPriceText] = useState(() =>
    typeof formData?.price === 'number' && formData.price >= 10 ? String(formData.price) : ''
  );
  const titleRef = useRef<any>(null);
  const categoryRef = useRef<any>(null);
  const descriptionRef = useRef<any>(null);
  const priceRef = useRef<any>(null);
  const planRef = useRef<any>(null);
  const titleInputRef = useRef<TextInputInstance>(null);
  const descriptionInputRef = useRef<TextInputInstance>(null);
  const priceInputRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (!focusNonce || !focusField) return;
    const target = {
      title: titleRef,
      category: categoryRef,
      description: descriptionRef,
      price: priceRef,
      plan: planRef,
    }[focusField];
    if (!target) return;
    // 1) rola com teclado fechado 2) foca depois — senão a descrição no meio some sob o teclado
    const scrollY = () => scrollYRef?.current ?? 0;
    const scrollTimer = setTimeout(() => {
      scrollFieldIntoView(scrollRef, target, scrollY());
    }, 280);
    const focusTimer = setTimeout(() => {
      scrollFieldIntoView(scrollRef, target, scrollY());
      if (focusField === 'title') titleInputRef.current?.focus();
      if (focusField === 'description') descriptionInputRef.current?.focus();
      if (focusField === 'price') priceInputRef.current?.focus();
    }, 520);
    return () => {
      clearTimeout(scrollTimer);
      clearTimeout(focusTimer);
    };
  }, [focusNonce, focusField, scrollRef, scrollYRef]);

  // Garantir que formData existe
  const safeFormData = formData || {
    title: '',
    description: '',
    tags: '',
    price: null,
    categoryId: '',
    coverImage: null,
    paymentMode: 'UNICO' as const,
    subscriptionPlanId: undefined,
    allowDownload: false,
    allowCertificate: false,
    allowComments: 'ALL' as const,
    showViews: true,
    showLikes: true,
    layout: 'GRID' as const,
  };

  useEffect(() => {
    try {
      // Categorias fixas - não busca da API
      setCategories(FIXED_CATEGORIES);
      setLoadingCategories(false);
    } catch (error) {
      console.error('[DetailsStep] Erro ao inicializar categorias:', error);
    }
  }, []);

  useEffect(() => {
    try {
      if (safeFormData?.paymentMode === 'ASSINATURA') {
        fetchSubscriptionPlans();
      }
    } catch (error) {
      console.error('[DetailsStep] Erro no useEffect paymentMode:', error);
    }
  }, [safeFormData?.paymentMode]);

  // Auto-selecionar primeiro plano quando planos forem carregados
  useEffect(() => {
    try {
      if (
        safeFormData?.paymentMode === 'ASSINATURA' &&
        subscriptionPlans.length > 0 &&
        !safeFormData?.subscriptionPlanId
      ) {
        const firstActivePlan = subscriptionPlans.find((p) => p.isActive);
        if (firstActivePlan) {
          setFormData((prev: any) => ({
            ...prev,
            subscriptionPlanId: firstActivePlan._id,
          }));
        }
      }
    } catch (error) {
      console.error('[DetailsStep] Erro no useEffect subscriptionPlanId:', error);
    }
  }, [safeFormData?.paymentMode, subscriptionPlans]);

  const fetchSubscriptionPlans = async () => {
    if (!user) return;
    try {
      setLoadingPlans(true);
      const response = await subscriptionPlansApi.getPlans();
      if (response.success) {
        setSubscriptionPlans(response.data || []);
      }
    } catch (error) {
      console.error('[DetailsStep] Erro ao carregar planos:', error);
      setSubscriptionPlans([]);
    } finally {
      setLoadingPlans(false);
    }
  };

  const handleImageUpload = async () => {
    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        showToast.error('Permissão negada', 'Precisamos de acesso à galeria');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0 && result.assets[0]) {
        const asset = result.assets[0];

        if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
          showToast.error('Erro', 'Imagem muito grande. Máximo 5MB.');
          return;
        }

        setUploadingImage(true);

        try {
          const formDataUpload = new FormData();
          formDataUpload.append('file', {
            uri: asset.uri,
            type: 'image/jpeg',
            name: 'cover.jpg',
          } as any);

          const token = await getAuthToken();
          const response = await axios.post(`${API_CONFIG.BASE_URL}${PRODUCT_DRAFTS_API.uploadCover}`, formDataUpload, {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'multipart/form-data',
            },
            timeout: 30000,
          });

          if (response.data.success) {
            const imageUrl = response.data.data?.url || response.data.url;
            setFormData((prev: any) => ({
              ...prev,
              coverImage: imageUrl,
            }));
            showToast.success('Sucesso', 'Imagem enviada com sucesso!');
          } else {
            if (response.data.upgradeRequired) {
              showToast.error(
                'Upgrade Necessário',
                `${response.data.message}\n\nFaça upgrade para ${response.data.nextPlan} e tenha acesso a mais recursos!`
              );
            } else {
              showToast.error('Erro', response.data.message || 'Erro ao enviar imagem');
            }
          }
        } catch (error: any) {
          console.error('[DetailsStep] Erro no upload:', error);
          showToast.error('Erro', error.response?.data?.message || 'Erro ao enviar imagem');
        } finally {
          setUploadingImage(false);
        }
      }
    } catch (error) {
      console.error('[DetailsStep] Erro ao selecionar imagem:', error);
      showToast.error('Erro', 'Não foi possível selecionar a imagem');
    }
  };

  if (!formData) {
    console.error('[DetailsStep] formData é undefined/null');
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Erro ao carregar formulário</Text>
      </View>
    );
  }

  const coverPreviewSource = safeFormData.coverImage
    ? { uri: getImageUrl(safeFormData.coverImage) }
    : resolveProductCoverImageSource({
        coverImage: null,
        sellerAvatar: user?.avatar,
        avatarFallbackEnabled: productCoverAvatarFallbackEnabled,
      });

  return (
    <View style={styles.container}>
      <Text style={styles.pageTitle}>Detalhes</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Informações</Text>

        <View ref={titleRef} style={styles.inputGroup}>
          <Text style={styles.label}>
            Título <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            ref={titleInputRef}
            style={[styles.input, issueFields.includes('title') && styles.inputError]}
            value={safeFormData.title || ''}
            onChangeText={(text) => {
              try {
                const limitedText = text.slice(0, 100);
                setFormData((prev: any) => ({ ...prev, title: limitedText }));
              } catch (error) {
                console.error('[DetailsStep] Erro ao atualizar título:', error);
              }
            }}
            placeholder="Nome do pacote"
            placeholderTextColor={colors.text.tertiary}
            maxLength={100}
          />
          <Text style={styles.helperText}>Mínimo de 2 caracteres</Text>
        </View>

        <View
          ref={categoryRef}
          style={styles.inputGroup}
          pointerEvents={lockCategory ? 'none' : 'auto'}
        >
          <Text style={styles.label}>
            Categoria <Text style={styles.required}>*</Text>
          </Text>
          {lockCategory ? (
            <Text style={styles.lockedHint}>Categoria fixa após aprovação.</Text>
          ) : null}
          {loadingCategories ? (
            <ActivityIndicator size="small" color={colors.secondary.main} />
          ) : (
            <SelectRow
              label="Selecione uma categoria"
              value={safeFormData.categoryId || ''}
              options={categories.map((category) => ({
                value: String(category._id || ''),
                label: category.name,
              }))}
              onChange={(value) =>
                setFormData((prev: any) => ({ ...prev, categoryId: String(value) }))
              }
              size="full"
            />
          )}
          {issueFields.includes('category') ? (
            <Text style={styles.errorHelperText}>Selecione uma categoria</Text>
          ) : null}
        </View>

        <View ref={descriptionRef} style={styles.inputGroup}>
          <Text style={styles.label}>
            Descrição <Text style={styles.required}>*</Text>
          </Text>
          <TextInput
            ref={descriptionInputRef}
            style={[
              styles.input,
              styles.textArea,
              issueFields.includes('description') && styles.inputError,
            ]}
            value={safeFormData.description || ''}
            onChangeText={(text) => {
              try {
                const limitedText = text.slice(0, 1000);
                setFormData((prev: any) => ({ ...prev, description: limitedText }));
              } catch (error) {
                console.error('[DetailsStep] Erro ao atualizar descrição:', error);
              }
            }}
            placeholder="O que o comprador recebe (mín. 10 caracteres)"
            placeholderTextColor={colors.text.tertiary}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            maxLength={1000}
          />
          <Text style={styles.helperText}>
            {(safeFormData.description || '').trim().length}/10 · mínimo de 10 caracteres
          </Text>
        </View>

        <View style={styles.coverBlock}>
          <Text style={styles.label}>Capa (opcional)</Text>
          <Text style={styles.coverHint}>Visível na vitrine. O conteúdo do pacote é privado.</Text>
          <PresentationVideoSellerPanel
            besideCover
            productId={productId}
            onEnsureProductId={onEnsureDraft}
            value={safeFormData.presentationVideo}
            onChange={(next) =>
              setFormData((prev: any) => ({ ...prev, presentationVideo: next }))
            }
          >
            {({ actions: videoActions, meta: videoMeta }) => (
              <>
                <View style={styles.coverRow}>
                  <Image source={coverPreviewSource} style={styles.coverThumb} resizeMode="cover" />
                  <View style={styles.coverActions}>
                    <View style={styles.coverButtonsRow}>
                      <TouchableOpacity
                        style={styles.imageUploadButton}
                        onPress={handleImageUpload}
                        disabled={uploadingImage}
                        activeOpacity={0.7}
                      >
                        {uploadingImage ? (
                          <ActivityIndicator size="small" color={colors.secondary.main} />
                        ) : (
                          <>
                            <Ionicons
                              name="cloud-upload-outline"
                              size={16}
                              color={colors.text.secondary}
                            />
                            <Text style={styles.imageUploadText}>
                              {safeFormData.coverImage ? 'Trocar capa' : 'Enviar capa'}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                      {safeFormData.coverImage ? (
                        <TouchableOpacity
                          onPress={() => {
                            try {
                              setFormData((prev: any) => ({ ...prev, coverImage: null }));
                            } catch (error) {
                              console.error('[DetailsStep] Erro ao remover imagem:', error);
                            }
                          }}
                        >
                          <Text style={styles.coverRemoveText}>Remover</Text>
                        </TouchableOpacity>
                      ) : null}
                      {videoActions}
                    </View>
                    <Text style={styles.helperText}>
                      Capa: JPG, PNG ou GIF · máx. 5 MB · Vídeo: STARTER+ · 5 min / 100 MB
                    </Text>
                  </View>
                </View>
                {videoMeta}
              </>
            )}
          </PresentationVideoSellerPanel>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Como vender</Text>
        {lockPaymentAndPlan ? (
          <Text style={styles.lockedHint}>Pagamento e plano não podem ser alterados após a criação.</Text>
        ) : null}

        <View style={[styles.radioGroup, lockPaymentAndPlan && styles.sectionDimmed]}>
          <TouchableOpacity
            style={[
              styles.radioOption,
              safeFormData.paymentMode === 'UNICO' && styles.radioOptionSelected,
            ]}
            disabled={lockPaymentAndPlan}
            onPress={() => {
              try {
                setFormData((prev: any) => ({
                  ...prev,
                  paymentMode: 'UNICO',
                  subscriptionScope: undefined,
                }));
              } catch (error) {
                console.error('[DetailsStep] Erro ao atualizar paymentMode:', error);
              }
            }}
            activeOpacity={0.7}
          >
            <View style={styles.radioContent}>
              <View style={styles.radioCircle}>
                {safeFormData.paymentMode === 'UNICO' && <View style={styles.radioCircleInner} />}
              </View>
              <View style={styles.radioTextContainer}>
                <Text style={styles.radioTitle}>Venda única</Text>
              </View>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.radioOption,
              safeFormData.paymentMode === 'ASSINATURA' && styles.radioOptionSelected,
            ]}
            disabled={lockPaymentAndPlan}
            onPress={() => {
              try {
                setFormData((prev: any) => ({
                  ...prev,
                  paymentMode: 'ASSINATURA',
                  subscriptionScope: 'LOJA',
                }));
              } catch (error) {
                console.error('[DetailsStep] Erro ao atualizar paymentMode:', error);
              }
            }}
            activeOpacity={0.7}
          >
            <View style={styles.radioContent}>
              <View style={styles.radioCircle}>
                {safeFormData.paymentMode === 'ASSINATURA' && <View style={styles.radioCircleInner} />}
              </View>
              <View style={styles.radioTextContainer}>
                <Text style={styles.radioTitle}>Assinatura</Text>
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {/* Preço (se UNICO) */}
        {safeFormData.paymentMode === 'UNICO' && (
          <View ref={priceRef} style={styles.inputGroup}>
            <Text style={styles.label}>
              Preço (R$) <Text style={styles.required}>*</Text>
            </Text>
            <TextInput
              ref={priceInputRef}
              style={[styles.input, issueFields.includes('price') && styles.inputError]}
              value={priceText}
              onChangeText={(text) => {
                const sanitized = text.replace(/[^0-9.,]/g, '');
                setPriceText(sanitized);
                if (!sanitized || sanitized === '.' || sanitized === ',') {
                  setFormData((prev: any) => ({ ...prev, price: null }));
                  return;
                }
                const numValue = Number(sanitized.replace(',', '.'));
                setFormData((prev: any) => ({
                  ...prev,
                  price: Number.isFinite(numValue) ? numValue : null,
                }));
              }}
              placeholder="0,00"
              placeholderTextColor={colors.text.tertiary}
              keyboardType="decimal-pad"
            />
            <Text style={styles.helperText}>
              Escolha o valor. Mínimo R$ 10. Na média (R$ 20 a R$ 150) a campanha tende a converter
              melhor.
            </Text>
          </View>
        )}

        {/* Plano de Assinatura (se ASSINATURA) */}
        {safeFormData.paymentMode === 'ASSINATURA' && (
          <View
            ref={planRef}
            style={styles.inputGroup}
            pointerEvents={lockPaymentAndPlan ? 'none' : 'auto'}
          >
            <Text style={styles.label}>
              Plano de Assinatura <Text style={styles.required}>*</Text>
            </Text>
            {loadingPlans ? (
              <ActivityIndicator size="small" color={colors.secondary.main} />
            ) : (
              <SelectRow
                label="Selecione um plano"
                value={safeFormData.subscriptionPlanId || ''}
                options={subscriptionPlans
                  .filter((plan) => plan.isActive)
                  .map((plan) => ({
                    value: plan._id,
                    label: `${plan.name} - R$ ${plan.price.toFixed(2)}`,
                  }))}
                onChange={(value) =>
                  setFormData((prev: any) => ({ ...prev, subscriptionPlanId: value || undefined }))
                }
                size="full"
              />
            )}
            {issueFields.includes('plan') ? (
              <Text style={styles.errorHelperText}>Selecione um plano de assinatura</Text>
            ) : null}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <TouchableOpacity
          style={styles.advancedToggle}
          onPress={() => setAdvancedOpen((prev) => !prev)}
          activeOpacity={0.7}
        >
          <View style={styles.advancedToggleText}>
            <Text style={styles.sectionTitle}>Opções avançadas</Text>
            <Text style={styles.helperText}>
              Tags, exibição, download, comentários e selo de IA (opcional)
            </Text>
          </View>
          <Ionicons
            name={advancedOpen ? 'chevron-up' : 'chevron-down'}
            size={20}
            color={colors.text.secondary}
          />
        </TouchableOpacity>

        {advancedOpen ? (
          <View style={styles.advancedBody}>
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Tags</Text>
              <TextInput
                style={styles.input}
                value={safeFormData.tags || ''}
                onChangeText={(text) => {
                  try {
                    setFormData((prev: any) => ({ ...prev, tags: text }));
                  } catch (error) {
                    console.error('[DetailsStep] Erro ao atualizar tags:', error);
                  }
                }}
                placeholder="Separadas por vírgula"
                placeholderTextColor={colors.text.tertiary}
              />
              <Text style={styles.helperText}>
                Não obrigatórias. Ajudam o desempenho da campanha.
              </Text>
            </View>

            <View style={styles.switchGroup}>
              <Text style={styles.switchLabel}>Permitir download dos arquivos</Text>
              <Switch
                value={safeFormData.allowDownload || false}
                onValueChange={(value) => {
                  try {
                    setFormData((prev: any) => ({ ...prev, allowDownload: value }));
                  } catch (error) {
                    console.error('[DetailsStep] Erro ao atualizar allowDownload:', error);
                  }
                }}
                trackColor={{
                  false: colors.border.medium,
                  true: colors.secondary.main,
                }}
                thumbColor={safeFormData.allowDownload ? '#ffffff' : colors.text.tertiary}
              />
            </View>

            <View style={styles.switchGroup}>
              <Text style={styles.switchLabel}>Mostrar visualizações</Text>
              <Switch
                value={safeFormData.showViews !== false}
                onValueChange={(value) => {
                  try {
                    setFormData((prev: any) => ({ ...prev, showViews: value }));
                  } catch (error) {
                    console.error('[DetailsStep] Erro ao atualizar showViews:', error);
                  }
                }}
                trackColor={{
                  false: colors.border.medium,
                  true: colors.secondary.main,
                }}
                thumbColor={safeFormData.showViews !== false ? '#ffffff' : colors.text.tertiary}
              />
            </View>

            <View style={styles.switchGroup}>
              <Text style={styles.switchLabel}>Mostrar curtidas</Text>
              <Switch
                value={safeFormData.showLikes !== false}
                onValueChange={(value) => {
                  try {
                    setFormData((prev: any) => ({ ...prev, showLikes: value }));
                  } catch (error) {
                    console.error('[DetailsStep] Erro ao atualizar showLikes:', error);
                  }
                }}
                trackColor={{
                  false: colors.border.medium,
                  true: colors.secondary.main,
                }}
                thumbColor={safeFormData.showLikes !== false ? '#ffffff' : colors.text.tertiary}
              />
            </View>

            <View style={styles.switchGroup}>
              <Text style={styles.switchLabel}>Conteúdo gerado por IA</Text>
              <Switch
                value={Boolean(safeFormData.isAiContent)}
                onValueChange={(value) => {
                  try {
                    setFormData((prev: any) => ({ ...prev, isAiContent: value }));
                  } catch (error) {
                    console.error('[DetailsStep] Erro ao atualizar isAiContent:', error);
                  }
                }}
                trackColor={{
                  false: colors.border.medium,
                  true: colors.secondary.main,
                }}
                thumbColor={safeFormData.isAiContent ? '#ffffff' : colors.text.tertiary}
              />
            </View>
            <Text style={styles.helperText}>
              Marque se o pacote utiliza mídia gerada por IA. A equipe pode validar e aplicar o selo na aprovação.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Comentários</Text>
              <SelectRow
                label="Comentários"
                value={safeFormData.allowComments || 'ALL'}
                options={[
                  { value: 'ALL', label: 'Todos' },
                  { value: 'MODERATED', label: 'Sob análise' },
                  { value: 'NONE', label: 'Nenhum' },
                ]}
                onChange={(value) => setFormData((prev: any) => ({ ...prev, allowComments: value }))}
                size="full"
              />
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (c: AppPalette) => StyleSheet.create({
  container: {
    gap: 24,
  },
  pageTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 4,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 12,
  },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: c.border.light,
    backgroundColor: c.background.paper,
  },
  advancedToggleText: {
    flex: 1,
  },
  advancedBody: {
    marginTop: 14,
  },
  coverBlock: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: c.border.light,
  },
  coverHint: {
    fontSize: 12,
    color: c.text.secondary,
    marginBottom: 10,
    lineHeight: 16,
  },
  coverRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  coverThumb: {
    width: 96,
    height: 54,
    borderRadius: 6,
    backgroundColor: c.background.tertiary,
  },
  coverActions: {
    flex: 1,
    gap: 6,
  },
  coverButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  coverRemoveText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.states.error,
  },
  imageUploadButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: c.background.tertiary,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.border.light,
  },
  imageUploadText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.text.primary,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: c.text.primary,
    marginBottom: 8,
  },
  required: {
    color: c.states.error,
  },
  input: {
    backgroundColor: c.background.tertiary,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: c.text.primary,
    borderWidth: 1,
    borderColor: c.border.light,
  },
  textArea: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 12,
    color: c.text.secondary,
    marginTop: 4,
  },
  inputError: {
    borderColor: c.states.error,
  },
  errorHelperText: {
    color: c.states.error,
  },
  errorText: {
    fontSize: 16,
    color: c.states.error,
    textAlign: 'center',
    padding: 20,
  },
  pickerContainer: {
    backgroundColor: c.background.tertiary,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.border.light,
    overflow: 'hidden',
  },
  picker: {
    color: c.text.primary,
  },
  radioGroup: {
    gap: 12,
  },
  radioOption: {
    backgroundColor: c.background.tertiary,
    borderRadius: 8,
    padding: 16,
    borderWidth: 2,
    borderColor: c.border.light,
  },
  radioOptionSelected: {
    borderColor: c.secondary.main,
    backgroundColor: c.secondary.main + '10',
  },
  radioContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: c.border.medium,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 2,
  },
  radioCircleInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: c.secondary.main,
  },
  radioTextContainer: {
    flex: 1,
  },
  radioHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  radioTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: c.text.primary,
  },
  radioDescription: {
    fontSize: 12,
    color: c.text.secondary,
    marginLeft: 26,
  },
  switchGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: c.border.light,
  },
  switchLabel: {
    fontSize: 14,
    color: c.text.primary,
    flex: 1,
    marginRight: 12,
  },
  lockedHint: {
    fontSize: 12,
    color: c.text.secondary,
    marginBottom: 8,
    lineHeight: 18,
  },
  pickerLocked: {
    opacity: 0.55,
  },
  sectionDimmed: {
    opacity: 0.65,
  },
});

