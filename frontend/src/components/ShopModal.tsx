import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  FEATURED_PRODUCTS,
  MORE_PRODUCTS,
  REMOVE_ADS_PRODUCT,
  type BoosterRewardKey,
  type IapProduct,
} from '../config/iapProducts';
import type { PurchaseToast } from '../hooks/usePurchase';

type ShopModalProps = {
  visible: boolean;
  onClose: () => void;
  coins: number;
  adFreeUntil: number;
  onPurchase: (productId: string) => void;
  onRestore: () => void;
  activeProductId: string | null;
  isRestoring: boolean;
  toast: PurchaseToast | null;
  clearToast: () => void;
  getPriceLabel: (productId: string) => string;
  priceLoadError: boolean;
};

const boosterNames: Record<BoosterRewardKey, string> = {
  hand: 'Hand Swap',
  bomb: 'Candy Bomb',
  hammer: 'Lollipop Hammer',
  colorBomb: 'Color Bomb',
  stripedBrush: 'Striped Brush',
};

const boosterIcons: Record<BoosterRewardKey, string> = {
  hand: '🖐️',
  bomb: '💣',
  hammer: '🔨',
  colorBomb: '🌈',
  stripedBrush: '🖌️',
};

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

type BouncyTouchableProps = React.ComponentProps<typeof TouchableOpacity>;

const BouncyTouchable = ({ onPressIn, onPressOut, style, ...props }: BouncyTouchableProps) => {
  const scale = useRef(new Animated.Value(1)).current;
  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      speed: 28,
      bounciness: 5,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AnimatedTouchableOpacity
      {...props}
      style={[style, { transform: [{ scale }] }]}
      onPressIn={(event) => {
        animateScale(0.95);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateScale(1);
        onPressOut?.(event);
      }}
    />
  );
};

export function ShopModal({
  visible,
  onClose,
  coins,
  onPurchase,
  onRestore,
  activeProductId,
  isRestoring,
  toast,
  clearToast,
  getPriceLabel,
  priceLoadError,
}: ShopModalProps) {
  const [moreOffersOpen, setMoreOffersOpen] = useState(false);
  const shopProgress = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  const [shopInteractive, setShopInteractive] = useState(false);
  const shopInteractiveRef = useRef(false);
  useEffect(() => {
    if (!visible) {
      shopProgress.setValue(0);
      shopInteractiveRef.current = false;
      setShopInteractive(false);
      return;
    }

    closing.current = false;
    shopInteractiveRef.current = false;
    setShopInteractive(false);
    shopProgress.setValue(0);
    Animated.spring(shopProgress, {
      toValue: 1,
      speed: 16,
      bounciness: 7,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        shopInteractiveRef.current = true;
        setShopInteractive(true);
      }
    });
  }, [shopProgress, visible]);
  const closeShop = () => {
    if (!shopInteractiveRef.current || closing.current) return;
    closing.current = true;
    shopInteractiveRef.current = false;
    setShopInteractive(false);
    Animated.timing(shopProgress, {
      toValue: 0,
      duration: 170,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) onClose();
      else closing.current = false;
    });
  };
  const buyButton = (product: IapProduct, compact = false) => {
    const busy = activeProductId === product.id;
    const priceLabel = getPriceLabel(product.id);
    return (
      <BouncyTouchable
        accessibilityRole="button"
        accessibilityLabel={`Buy ${product.title} for ${priceLabel}`}
        accessibilityState={{ disabled: activeProductId !== null }}
        disabled={activeProductId !== null}
        onPress={() => onPurchase(product.id)}
        style={[styles.buyButton, compact && styles.compactBuyButton, activeProductId !== null && styles.disabled]}
      >
        <Text style={styles.buyButtonText}>{busy ? 'PLEASE WAIT…' : priceLabel}</Text>
      </BouncyTouchable>
    );
  };
  const packCard = (product: IapProduct) => (
    <View key={product.id} style={[styles.featuredCard, product.badge && styles.popularCard]}>
      {product.badge ? (
        <View style={[styles.ribbon, product.badge === 'MOST POPULAR' ? styles.ribbonPopular : null]}>
          <Text style={styles.ribbonText}>{product.badge}</Text>
        </View>
      ) : null}
      <LinearGradient
        colors={
          product.id === 'popular_pack_49'
            ? ['#FF82B1', '#E44A8B']
            : product.id === 'value_pack_29'
              ? ['#FFD44F', '#F58A32']
              : ['#FFB94A', '#F0782F']
        }
        style={styles.featuredGradient}
      >
        <View style={styles.featuredTray}>
          <View style={styles.featuredCoinIcon}>
            <Text style={styles.featuredCoinEmoji}>C</Text>
          </View>
          <Text style={styles.coinAmount}>{product.coins.toLocaleString('en-IN')}</Text>
          {Object.keys(product.boosters).length > 0 ? (
            <View style={styles.featuredBoosters}>
              {Object.entries(product.boosters).map(([type, count]) => (
                <View key={type} style={styles.featuredBoosterChip}>
                  <Text style={styles.featuredBoosterEmoji}>{boosterIcons[type as BoosterRewardKey]}</Text>
                  <Text style={styles.featuredBoosterCount}>×{count}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.featuredBoosterCount}>x1</Text>
          )}
        </View>
        <View style={styles.featuredBottom}>
          <Text numberOfLines={2} style={styles.featuredTitle}>{product.title}</Text>
          {buyButton(product, true)}
        </View>
      </LinearGradient>
    </View>
  );
  const offerRow = (product: IapProduct) => (
    <View key={product.id} style={styles.offerRow}>
      {product.badge ? (
        <View style={styles.offerRibbon}><Text style={styles.offerRibbonText}>{product.badge}</Text></View>
      ) : null}
      <View style={styles.offerTray}>
        <View style={styles.offerCoinIcon}><Text style={styles.offerCoinGlyph}>C</Text></View>
        <Text style={styles.offerCoinAmount}>{product.coins.toLocaleString('en-IN')}</Text>
        {Object.entries(product.boosters).slice(0, 3).map(([type, count]) => (
          <View key={type} style={styles.offerBooster}>
            <Text style={styles.offerBoosterIcon}>{boosterIcons[type as BoosterRewardKey]}</Text>
            <Text style={styles.offerBoosterCount}>×{count}</Text>
          </View>
        ))}
      </View>
      <View style={styles.offerBottom}>
        <Text numberOfLines={2} style={styles.offerTitle}>{product.title}</Text>
        {buyButton(product, true)}
      </View>
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={closeShop}>
      <Animated.View style={[styles.backdrop, { opacity: shopProgress }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close shop" onPress={closeShop} style={StyleSheet.absoluteFill} />
        <Animated.View
          style={[
            styles.sheetAnimation,
            {
              transform: [{
                scale: shopProgress.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }),
              }],
            },
          ]}
          pointerEvents={shopInteractive ? 'auto' : 'none'}
        >
        <View style={styles.sheet}>
          <View pointerEvents="none" style={styles.sheetInnerFrame} />
          <LinearGradient colors={['#7B3FE4', '#4A36A8']} style={styles.header}>
            <View pointerEvents="none" style={styles.headerGlint} />
            <View>
              <Text style={styles.title}>SWEET SHOP</Text>
              <Text style={styles.subtitle}>Choose a treat for your next level</Text>
            </View>
            <BouncyTouchable accessibilityRole="button" accessibilityLabel="Close shop" onPress={closeShop} style={styles.closeButton}>
              <View pointerEvents="none" style={styles.closeGlint} />
              <Text style={styles.closeText}>×</Text>
            </BouncyTouchable>
          </LinearGradient>
          <LinearGradient colors={['#FFF8BB', '#FFD84D', '#E9A91E']} style={styles.balance}>
            <View pointerEvents="none" style={styles.balanceGlint} />
            <View style={styles.balanceCoinIcon}><Text style={styles.balanceCoinGlyph}>C</Text></View>
            <Text style={styles.balanceText}>{coins.toLocaleString('en-IN')} coins</Text>
          </LinearGradient>
          {priceLoadError ? (
            <Text style={styles.priceFallback}>Store pricing unavailable · showing fallback prices</Text>
          ) : null}
          <ScrollView style={styles.shopScroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>STARTER FAVORITES</Text>
              <View style={styles.countdownPill}><Text style={styles.countdownText}>◷ 29:59</Text></View>
            </View>
            <View style={styles.featuredRow}>{FEATURED_PRODUCTS.map(packCard)}</View>
            <LinearGradient colors={['#352465', '#25194D']} style={styles.subscriptionCard}>
              <View style={styles.subscriptionCopy}>
                <Text style={styles.subscriptionTitle}>🚫  NO FORCED ADS</Text>
                <Text style={styles.subscriptionSubtitle}>
                  Monthly pass · Optional rewarded ads stay available
                </Text>
              </View>
              {buyButton(REMOVE_ADS_PRODUCT, true)}
            </LinearGradient>
            <BouncyTouchable
              accessibilityRole="button"
              accessibilityState={{ expanded: moreOffersOpen }}
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setMoreOffersOpen((open) => !open);
              }}
              style={styles.moreToggle}
            >
              <LinearGradient colors={['#FF8ABB', '#F45098', '#D72B79']} style={styles.moreToggleGradient}>
                <Text style={styles.moreToggleText}>{moreOffersOpen ? 'Show Fewer −' : 'More Offers +'}</Text>
                <Text style={styles.moreToggleChevron}>{moreOffersOpen ? '⌃' : '›'}</Text>
              </LinearGradient>
            </BouncyTouchable>
            {moreOffersOpen ? (
              <View style={styles.offerList}>{MORE_PRODUCTS.map(offerRow)}</View>
            ) : null}
            <BouncyTouchable
              accessibilityRole="button"
              disabled={isRestoring}
              onPress={onRestore}
              style={styles.restoreButton}
            >
              <Text style={styles.restoreText}>{isRestoring ? 'Checking purchases…' : 'Restore Purchases'}</Text>
            </BouncyTouchable>
            <Text style={styles.legal}>
              Purchases are processed securely by Google Play. Monthly plans renew under Google Play subscription settings.
            </Text>
          </ScrollView>
          {toast ? (
            <BouncyTouchable
              accessibilityRole="button"
              onPress={clearToast}
              style={[
                styles.toast,
                toast.kind === 'success'
                  ? styles.toast_success
                  : toast.kind === 'cancelled'
                    ? styles.toast_cancelled
                    : styles.toast_error,
              ]}
            >
              <Text style={styles.toastText}>{toast.message}</Text>
              <Text style={styles.toastCloseText}>×</Text>
            </BouncyTouchable>
          ) : null}
        </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

type BoosterPurchaseModalProps = {
  visible: boolean;
  booster: BoosterRewardKey | null;
  coins: number;
  boosterCount: number;
  rewardAdAvailable: boolean;
  onClose: () => void;
  onBuyWithCoins: (booster: BoosterRewardKey, price: number) => void;
  onWatchAd: (booster: BoosterRewardKey) => void;
  onBuyStarter: () => void;
  starterPriceLabel: string;
};

export function BoosterPurchaseModal({
  visible,
  booster,
  coins,
  boosterCount,
  rewardAdAvailable,
  onClose,
  onBuyWithCoins,
  onWatchAd,
  onBuyStarter,
  starterPriceLabel,
}: BoosterPurchaseModalProps) {
  if (!booster) return null;
  const price = booster === 'colorBomb' ? 45 : booster === 'bomb' ? 30 : booster === 'stripedBrush' ? 35 : 25;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.quickBackdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close booster offer" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.quickTopControls}>
          <View style={styles.quickCoinBalance}><Text style={styles.quickCoinBalanceText}>🪙  {coins}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close booster offer" onPress={onClose} style={styles.quickCloseButton}>
            <Text style={styles.quickCloseText}>×</Text>
          </Pressable>
        </View>
        <View style={styles.quickCard}>
          <LinearGradient colors={['#8060E8', '#5736B5']} style={styles.quickTitleBar}>
            <Text style={styles.quickTitle}>BOOSTER EMPTY</Text>
          </LinearGradient>
          <Text style={styles.quickSubtitle}>{boosterNames[booster]}</Text>
          <View style={styles.quickMainTray}>
            <Text style={styles.quickIcon}>{boosterIcons[booster]}</Text>
            <Text style={styles.quickOwned}>×{boosterCount}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={coins < price}
              onPress={() => onBuyWithCoins(booster, price)}
              style={[styles.quickAction, coins < price && styles.disabled]}
            >
              <Text style={styles.quickActionText}>BUY  ·  🪙 {price}</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.quickAdCard}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={!rewardAdAvailable}
              onPress={() => onWatchAd(booster)}
              style={[styles.quickAdAction, !rewardAdAvailable && styles.disabled]}
            >
              <Text style={styles.quickActionText}>▶  Free with ads</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={onBuyStarter} style={styles.quickStarterPill}>
            <Text style={styles.quickStarterText}>Get 150 Coins · {starterPriceLabel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(25, 12, 57, 0.82)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  sheetAnimation: { width: '100%', maxWidth: 500, height: '92%', alignItems: 'center', justifyContent: 'center' },
  sheet: { width: '100%', maxHeight: '100%', flexShrink: 1, overflow: 'hidden', borderRadius: 28, borderWidth: 3, borderTopColor: '#E8D4FF', borderBottomColor: '#28174F', borderLeftColor: '#A88AE8', borderRightColor: '#A88AE8', backgroundColor: '#30205F', elevation: 20, shadowColor: '#120A36', shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 11 } },
  sheetInnerFrame: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderRadius: 22, borderWidth: 1.5, borderColor: 'rgba(235,190,255,0.72)', shadowColor: '#F2A5FF', shadowOpacity: 0.7, shadowRadius: 5 },
  header: { minHeight: 82, paddingHorizontal: 19, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: '#9E83E7' },
  headerGlint: { position: 'absolute', top: 4, left: 20, right: 20, height: 11, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.24)' },
  title: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: 1.1, textShadowColor: '#A52B59', textShadowRadius: 4, textShadowOffset: { width: 0, height: 2 } },
  subtitle: { color: '#F8EEFF', fontSize: 11, fontWeight: '800', marginTop: 2 },
  closeButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#EC448B', borderWidth: 3, borderTopColor: '#FFF4FB', borderLeftColor: '#FFD9EB', borderRightColor: '#D93478', borderBottomWidth: 5, borderBottomColor: '#962353', alignItems: 'center', justifyContent: 'center', elevation: 8, shadowColor: '#190929', shadowOpacity: 0.5, shadowRadius: 4, shadowOffset: { width: 0, height: 4 }, overflow: 'hidden' },
  closeGlint: { position: 'absolute', top: 3, left: 7, right: 7, height: 9, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.66)' },
  closeText: { color: '#FFF', fontSize: 27, lineHeight: 30, fontWeight: '900', textShadowColor: '#8E1B4F', textShadowRadius: 2, textShadowOffset: { width: 0, height: 2 } },
  balance: { alignSelf: 'center', marginTop: 9, marginBottom: 4, minHeight: 37, paddingHorizontal: 18, paddingVertical: 6, flexDirection: 'row', gap: 6, borderRadius: 999, borderWidth: 2, borderTopColor: '#FFF5B2', borderLeftColor: '#FFF09A', borderRightColor: '#E7B528', borderBottomWidth: 4, borderBottomColor: '#A86C14', alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#8D5810', shadowOpacity: 0.45, shadowRadius: 4, shadowOffset: { width: 0, height: 3 }, overflow: 'hidden' },
  balanceGlint: { position: 'absolute', top: 2, left: 16, right: 16, height: 8, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.54)' },
  balanceCoinIcon: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#A96B12', backgroundColor: '#FFE377', alignItems: 'center', justifyContent: 'center' },
  balanceCoinGlyph: { color: '#A96B12', fontSize: 13, fontWeight: '900', lineHeight: 16 },
  balanceText: { color: '#76500A', fontSize: 14, fontWeight: '900' },
  sandbox: { color: '#A75629', textAlign: 'center', fontSize: 9, fontWeight: '900', letterSpacing: 0.5, paddingTop: 5 },
  priceFallback: { color: '#E9D9FF', textAlign: 'center', fontSize: 8, fontWeight: '800', paddingTop: 4 },
  content: { padding: 12, paddingBottom: 22 },
  shopScroll: { flexShrink: 1, minHeight: 0 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  sectionTitle: { color: '#FFF', fontSize: 12, fontWeight: '900', letterSpacing: 1, marginLeft: 2, textShadowColor: '#21135A', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 },
  countdownPill: { borderRadius: 999, backgroundColor: '#28185D', borderWidth: 1.5, borderColor: '#A98FEA', paddingHorizontal: 9, paddingVertical: 4 },
  countdownText: { color: '#FFF6A8', fontSize: 9, fontWeight: '900' },
  featuredRow: { flexDirection: 'row', gap: 7 },
  featuredCard: { flex: 1, minHeight: 150, overflow: 'hidden', borderWidth: 3, borderTopColor: '#FFF0B1', borderLeftColor: '#FFE173', borderRightColor: '#DB7E3D', borderBottomWidth: 5, borderBottomColor: '#A83E43', borderRadius: 20, elevation: 9, shadowColor: '#150B39', shadowOpacity: 0.48, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } },
  popularCard: { borderTopColor: '#FFE2F5', borderLeftColor: '#FFC2EA', borderRightColor: '#E879B8', borderBottomColor: '#A92971', shadowColor: '#F67BC5', shadowOpacity: 0.7 },
  featuredGradient: { flex: 1, minHeight: 142, justifyContent: 'space-between' },
  ribbon: { position: 'absolute', zIndex: 3, top: 8, right: -24, width: 92, transform: [{ rotate: '35deg' }], alignItems: 'center', backgroundColor: '#F43D7C', borderWidth: 1, borderColor: '#FFF', paddingVertical: 3 },
  ribbonPopular: { backgroundColor: '#E64B86' },
  ribbonText: { color: '#FFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.3 },
  featuredTray: { height: 91, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.13)', borderBottomWidth: 2, borderBottomColor: 'rgba(255,255,255,0.34)' },
  featuredCoinIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: '#FFF6AE', borderWidth: 3, borderTopColor: '#FFFCE0', borderLeftColor: '#FFE978', borderRightColor: '#D89B20', borderBottomColor: '#B67515', elevation: 5 },
  featuredCoinEmoji: { color: '#B87917', fontSize: 29, fontWeight: '900', textShadowColor: '#FFF8C0', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  coinAmount: { color: '#FFF', fontSize: 16, fontWeight: '900', marginTop: 2, textShadowColor: 'rgba(93,39,20,0.72)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 },
  featuredBoosters: { flexDirection: 'row', gap: 4, marginTop: 2 },
  featuredBoosterChip: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E7C77D', paddingHorizontal: 5, height: 22 },
  featuredBoosterEmoji: { fontSize: 13 },
  featuredBoosterCount: { color: '#70410A', fontSize: 9, fontWeight: '900' },
  featuredBottom: { minHeight: 51, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, paddingVertical: 4, gap: 2, backgroundColor: 'rgba(77,20,58,0.14)' },
  featuredTitle: { color: '#FFF', fontSize: 10, fontWeight: '900', textAlign: 'center', textShadowColor: '#743015', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  buyButton: { minHeight: 38, minWidth: 82, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#20B85A', borderWidth: 2, borderTopColor: '#D4FFE1', borderLeftColor: '#A9F8C4', borderRightColor: '#16A14A', borderBottomWidth: 5, borderBottomColor: '#08753A', borderRadius: 999, elevation: 6, shadowColor: '#075229', shadowOpacity: 0.5, shadowRadius: 4, shadowOffset: { width: 0, height: 3 }, overflow: 'hidden' },
  compactBuyButton: { minHeight: 32, minWidth: 0, paddingHorizontal: 9, borderBottomWidth: 4, borderRadius: 999 },
  buyButtonText: { color: '#FFF', fontSize: 10, fontWeight: '900', textAlign: 'center', textShadowColor: '#075229', textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  disabled: { opacity: 0.55 },
  subscriptionCard: { minHeight: 76, marginTop: 12, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 3, borderTopColor: '#B9FFF2', borderLeftColor: '#64E9E0', borderRightColor: '#339DAF', borderBottomColor: '#1C5E83', borderRadius: 20, elevation: 8, shadowColor: '#31E6E0', shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 4 } },
  subscriptionCopy: { flex: 1, paddingRight: 6 },
  subscriptionTitle: { color: '#D4FFF0', fontSize: 13, fontWeight: '900' },
  subscriptionSubtitle: { color: '#F1EFFF', fontSize: 10, fontWeight: '700', marginTop: 3 },
  activeLabel: { color: '#238A42', fontSize: 11, fontWeight: '900' },
  moreToggle: { minHeight: 46, marginTop: 12, borderRadius: 999, borderWidth: 3, borderTopColor: '#FFE0EF', borderLeftColor: '#FFCAE1', borderRightColor: '#E4448B', borderBottomWidth: 6, borderBottomColor: '#A92D6B', backgroundColor: '#F85A9B', elevation: 7, overflow: 'hidden' },
  moreToggleGradient: { minHeight: 43, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreToggleText: { color: '#FFF', fontSize: 14, fontWeight: '900', textAlign: 'center', flex: 1, textShadowColor: '#A92D6B', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  moreToggleChevron: { color: '#FFF', fontSize: 27, lineHeight: 29, fontWeight: '900', textShadowColor: '#9D245A', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 2 },
  offerList: { gap: 8, paddingTop: 10 },
  offerRow: { minHeight: 138, overflow: 'hidden', borderRadius: 20, borderWidth: 4, borderColor: '#FFD75A', backgroundColor: '#FFF9D8', elevation: 5 },
  offerRibbon: { position: 'absolute', zIndex: 3, top: 8, right: -22, width: 92, transform: [{ rotate: '35deg' }], alignItems: 'center', backgroundColor: '#F43D7C', paddingVertical: 3 },
  offerRibbonText: { color: '#FFF', fontSize: 7, fontWeight: '900' },
  offerTray: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.82)', borderBottomWidth: 2, borderBottomColor: '#F1D083', gap: 7 },
  offerCoinIcon: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: '#F0BA38', backgroundColor: '#FFE578', alignItems: 'center', justifyContent: 'center' },
  offerCoinGlyph: { color: '#98610C', fontSize: 18, fontWeight: '900' },
  offerCoinAmount: { color: '#70410A', fontSize: 17, fontWeight: '900' },
  offerBooster: { alignItems: 'center', justifyContent: 'center', minWidth: 36, height: 48, borderRadius: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E5C777' },
  offerBoosterIcon: { fontSize: 20 },
  offerBoosterCount: { color: '#70410A', fontSize: 8, fontWeight: '900' },
  offerBottom: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, backgroundColor: '#F3A638' },
  offerTitle: { flex: 1, color: '#FFF', fontSize: 12, fontWeight: '900', textShadowColor: '#9A5415', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  restoreButton: { alignSelf: 'center', marginTop: 14, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999 },
  restoreText: { color: '#D7CBFF', fontSize: 11, fontWeight: '900', textDecorationLine: 'underline' },
  legal: { color: '#B5A9D2', fontSize: 8, lineHeight: 12, textAlign: 'center', marginHorizontal: 8, marginTop: 5 },
  toast: { marginHorizontal: 12, marginBottom: 9, minHeight: 40, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFB7C0', elevation: 5, shadowColor: '#180A30', shadowOpacity: 0.38, shadowRadius: 4, shadowOffset: { width: 0, height: 3 } },
  toast_success: { backgroundColor: '#25884D' },
  toast_cancelled: { backgroundColor: '#9B7332' },
  toast_error: { backgroundColor: '#B93D4B' },
  toastText: { flex: 1, color: '#FFF', textAlign: 'center', fontWeight: '800', fontSize: 11 },
  toastCloseText: { width: 22, color: '#FFF', fontSize: 20, textAlign: 'right', fontWeight: '900' },
  quickBackdrop: { flex: 1, backgroundColor: 'rgba(34, 15, 79, 0.78)', alignItems: 'center', justifyContent: 'center', padding: 22 },
  quickTopControls: { position: 'absolute', top: 18, left: 18, right: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quickCoinBalance: { minHeight: 40, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF4B3', borderWidth: 2, borderColor: '#FFE78A', borderBottomWidth: 4, borderBottomColor: '#C79528', elevation: 6 },
  quickCoinBalanceText: { color: '#76500A', fontSize: 14, fontWeight: '900' },
  quickCloseButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E64B86', borderWidth: 3, borderColor: '#FFD8EC', borderBottomWidth: 5, borderBottomColor: '#9F2D63', elevation: 7 },
  quickCloseText: { color: '#FFF', fontSize: 28, lineHeight: 30, fontWeight: '900' },
  quickCard: { width: '100%', maxWidth: 350, padding: 10, alignItems: 'center', borderRadius: 24, borderWidth: 4, borderColor: '#58D7DE', backgroundColor: '#FFF9F3', elevation: 16 },
  quickTitleBar: { width: '100%', height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 50 },
  quickTitle: { color: '#FFF', fontSize: 16, fontWeight: '900' },
  quickSubtitle: { color: '#65797A', fontSize: 11, fontWeight: '900', textAlign: 'center', marginTop: 7, marginBottom: 4 },
  quickMainTray: { width: '100%', height: 108, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: '#EFFFFC', borderWidth: 2, borderColor: '#BCEFEB', marginBottom: 25 },
  quickOwned: { position: 'absolute', right: 14, top: 12, color: '#5A7375', fontSize: 10, fontWeight: '900' },
  quickAction: { position: 'absolute', bottom: -24, width: '82%', height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: '#A9F8C4', borderBottomWidth: 5, borderBottomColor: '#08753A', backgroundColor: '#18AF57', elevation: 5 },
  quickAdCard: { width: '100%', height: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 12, borderRadius: 18, borderWidth: 3, borderColor: '#BFA0EC', backgroundColor: '#F7F1FF' },
  quickAdAction: { width: '78%', height: 44, marginBottom: -30, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: '#D9C4FF', borderBottomWidth: 5, borderBottomColor: '#4E2BA2', backgroundColor: '#7B42D9', elevation: 5 },
  quickStarterPill: { minHeight: 38, marginTop: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 999, borderWidth: 2, borderColor: '#FFCAE1', borderBottomWidth: 4, borderBottomColor: '#A92D6B', backgroundColor: '#F85A9B' },
  quickStarterText: { color: '#FFF', fontSize: 11, fontWeight: '900' },
  adAction: { backgroundColor: '#22AE58' },
  starterAction: { backgroundColor: '#E85C83' },
  quickActionText: { color: '#FFF', fontSize: 13, fontWeight: '900', textAlign: 'center' },
  dismissButton: { marginTop: 11, padding: 5 },
  dismissText: { color: '#99627A', fontSize: 11, fontWeight: '800', textDecorationLine: 'underline' },
});
