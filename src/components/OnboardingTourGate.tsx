import React, { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { userApi } from '../services/api';
import { isTermsVersionCurrent } from '../constants/terms';
import {
  CustomTooltipTutorial,
  type CustomTooltipTutorialAnchor,
  type CustomTooltipTutorialStep,
} from './CustomTooltipTutorial';

/** Passo do tutorial → nome da aba destacada (mesma ordem do web, sem "baixar app"). */
const TOUR_STEPS: Array<CustomTooltipTutorialStep & { tab: string }> = [
  {
    id: 'shop',
    tab: 'ProfileStack',
    title: 'Venda seus produtos',
    description: 'No seu Perfil fica a Minha loja: aqui você cadastra produtos para vender.',
  },
  {
    id: 'feed',
    tab: 'FeedTab',
    title: 'Feed',
    description: 'Aqui você vê o feed, posta e engaja com a comunidade.',
  },
  {
    id: 'marketplace',
    tab: 'ShopsTab',
    title: 'Lojas',
    description: 'Aqui você vê o marketplace: produtos e lojas de todos os vendedores.',
  },
  {
    id: 'explorer',
    tab: 'CommunityStack',
    title: 'Comunidade',
    description: 'Aqui você encontra pessoas, amigos e a comunidade.',
  },
  {
    id: 'messages',
    tab: 'MessagesStack',
    title: 'Mensagens',
    description: 'Aqui você conversa com vendedores, clientes e amigos.',
  },
];

const OPEN_DELAY_MS = 800;
const ANCHOR_RADIUS = 28;

interface OnboardingTourGateProps {
  /** Abas visíveis, na ordem em que aparecem na barra. */
  visibleTabs: string[];
  tabBarHeight: number;
  tabBarPaddingTop: number;
  tabBarPaddingBottom: number;
}

export function OnboardingTourGate({
  visibleTabs,
  tabBarHeight,
  tabBarPaddingTop,
  tabBarPaddingBottom,
}: OnboardingTourGateProps) {
  const { user, biometricUnlockRequired } = useAuth();
  const navigation = useNavigation();
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);

  const termsAccepted =
    Boolean(user?.termsAndPrivacy?.terms?.accepted) &&
    isTermsVersionCurrent(user?.termsAndPrivacy?.terms?.version);

  useEffect(() => {
    setPending(false);
    if (!user?.id) return;
    let cancelled = false;
    userApi
      .getCompletionStatus()
      .then((res) => {
        if (!cancelled) setPending(Boolean(res.data?.onboardingTour?.shouldShow));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  const canOpen = pending && termsAccepted && !biometricUnlockRequired;

  useEffect(() => {
    if (!canOpen) {
      setReady(false);
      return;
    }
    const timer = setTimeout(() => setReady(true), OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [canOpen]);

  const resolveAnchor = useCallback(
    (stepId: string, screen: { width: number; height: number }): CustomTooltipTutorialAnchor | null => {
      const tab = TOUR_STEPS.find((s) => s.id === stepId)?.tab;
      const tabIndex = tab ? visibleTabs.indexOf(tab) : -1;
      if (tabIndex < 0) return null;
      const tabWidth = screen.width / visibleTabs.length;
      const contentHeight = tabBarHeight - tabBarPaddingTop - tabBarPaddingBottom;
      return {
        x: tabWidth * (tabIndex + 0.5),
        y: screen.height - tabBarHeight + tabBarPaddingTop + contentHeight / 2,
        radius: ANCHOR_RADIUS,
      };
    },
    [visibleTabs, tabBarHeight, tabBarPaddingTop, tabBarPaddingBottom]
  );

  const close = (action: 'completed' | 'skipped') => {
    setPending(false);
    void userApi.trackOnboardingTour(action).catch(() => {});
    // Gate fica fora do Tab.Navigator: navega a partir da stack raiz (`Main`).
    (navigation as any).navigate('Main', {
      screen: 'ProfileStack',
      params: { screen: 'AppearanceSettings', params: { onboarding: true } },
    });
  };

  return (
    <CustomTooltipTutorial
      visible={canOpen && ready}
      steps={TOUR_STEPS}
      resolveAnchor={resolveAnchor}
      nextLabel="Avançar"
      finishLabel="Concluir"
      skipLabel="Pular tutorial"
      onSkip={() => close('skipped')}
      onFinish={() => close('completed')}
    />
  );
}
