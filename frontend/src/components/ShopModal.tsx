import React, { useState } from 'react';
import {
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

type BoosterCounts = Record<BoosterRewardKey, number>;

type ShopModalProps = {
  visible: boolean;
  onClose: () => void;
  coins: number;
  boosters: BoosterCounts;
  adFreeUntil: number;
  onPurchase: (productId: string) => void;
  onBuyBooster: (booster: BoosterRewardKey, price: number) => void;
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

export function ShopModal({
  visible,
  onClose,
  coins,
  boosters,
  onPurchase,
  onBuyBooster,
  onRestore,
  activeProductId,
  isRestoring,
  toast,
  clearToast,
  getPriceLabel,
  priceLoadError,
}: ShopModalProps) {
  const [moreOffersOpen, setMoreOffersOpen] = useState(false);
  const buyButton = (product: IapProduct, compact = false) => {
    const busy = activeProductId === product.id;
    const priceLabel = getPriceLabel(product.id);
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={`Buy ${product.title} for ${priceLabel}`}
        accessibilityState={{ disabled: activeProductId !== null }}
        disabled={activeProductId !== null}
        onPress={() => onPurchase(product.id)}
        style={[styles.buyButton, compact && styles.compactBuyButton, activeProductId !== null && styles.disabled]}
      >
        <Text style={styles.buyButtonText}>{busy ? 'PLEASE WAIT…' : priceLabel}</Text>
      </TouchableOpacity>
    );
  };
  const packCard = (product: IapProduct) => (
    <View key={product.id} style={[styles.featuredCard, product.badge && styles.popularCard]}>
      {product.badge ? (
        <View style={[styles.ribbon, product.badge === 'MOST POPULAR' ? styles.ribbonPopular : null]}>
          <Text style={styles.ribbonText}>{product.badge}</Text>
        </View>
      ) : null}
      <View style={styles.featuredTray}>
        <View style={styles.featuredCoinIcon}>
          <Text style={styles.featuredCoinEmoji}>🪙</Text>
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
    </View>
  );
  const offerRow = (product: IapProduct) => (
    <View key={product.id} style={styles.offerRow}>
      {product.badge ? (
        <View style={styles.offerRibbon}><Text style={styles.offerRibbonText}>{product.badge}</Text></View>
      ) : null}
      <View style={styles.offerTray}>
        <Text style={styles.offerCoinIcon}>🪙</Text>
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close shop" onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={styles.sheet}>
          <LinearGradient colors={['#7B3FE4', '#4A36A8']} style={styles.header}>
            <View>
              <Text style={styles.title}>SWEET SHOP</Text>
              <Text style={styles.subtitle}>Choose a treat for your next level</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close shop" onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </TouchableOpacity>
          </LinearGradient>
          <View style={styles.balance}><Text style={styles.balanceText}>🪙 {coins.toLocaleString('en-IN')} coins</Text></View>
          {priceLoadError ? (
            <Text style={styles.priceFallback}>Store pricing unavailable · showing fallback prices</Text>
          ) : null}
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>STARTER FAVORITES</Text>
              <View style={styles.countdownPill}><Text style={styles.countdownText}>◷ 29:59</Text></View>
            </View>
            <View style={styles.featuredRow}>{FEATURED_PRODUCTS.map(packCard)}</View>
            <View style={styles.subscriptionCard}>
              <View style={styles.subscriptionCopy}>
                <Text style={styles.subscriptionTitle}>🚫  NO FORCED ADS</Text>
                <Text style={styles.subscriptionSubtitle}>
                  Monthly pass · Optional rewarded ads stay available
                </Text>
              </View>
              {buyButton(REMOVE_ADS_PRODUCT, true)}
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: moreOffersOpen }}
              onPress={() => {
                LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                setMoreOffersOpen((open) => !open);
              }}
              style={styles.moreToggle}
            >
              <Text style={styles.moreToggleText}>{moreOffersOpen ? 'Show Fewer −' : 'More Offers +'}</Text>
              <Text style={styles.moreToggleChevron}>{moreOffersOpen ? '⌃' : '⌄'}</Text>
            </TouchableOpacity>
            {moreOffersOpen ? (
              <View style={styles.offerList}>{MORE_PRODUCTS.map(offerRow)}</View>
            ) : null}
            <Text style={[styles.sectionTitle, styles.boosterSectionTitle]}>BOOSTERS FOR COINS</Text>
            {([
              { id: 'stripedBrush', price: 35 },
              { id: 'bomb', price: 30 },
              { id: 'hammer', price: 25 },
              { id: 'colorBomb', price: 45 },
              { id: 'hand', price: 25 },
            ] as const).map(({ id, price }) => (
              <View key={id} style={styles.boosterRow}>
                <Text style={styles.boosterName}>{boosterIcons[id]}  {boosterNames[id]}</Text>
                <Text style={styles.boosterOwned}>Owned: {boosters[id]}</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Buy one ${boosterNames[id]} for ${price} coins`}
                  onPress={() => onBuyBooster(id, price)}
                  style={styles.coinBuy}
                >
                  <Text style={styles.coinBuyText}>🪙 {price}</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity
              accessibilityRole="button"
              disabled={isRestoring}
              onPress={onRestore}
              style={styles.restoreButton}
            >
              <Text style={styles.restoreText}>{isRestoring ? 'Checking purchases…' : 'Restore Purchases'}</Text>
            </TouchableOpacity>
            <Text style={styles.legal}>
              Purchases are processed securely by Google Play. Monthly plans renew under Google Play subscription settings.
            </Text>
          </ScrollView>
          {toast ? (
            <TouchableOpacity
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
              <Text style={styles.toastText}>{toast.message}  ×</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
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
  backdrop: { flex: 1, backgroundColor: 'rgba(34, 15, 79, 0.78)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  sheet: { width: '100%', maxWidth: 500, maxHeight: '92%', overflow: 'hidden', borderRadius: 28, borderWidth: 3, borderColor: '#CDB8FF', backgroundColor: '#34216D', elevation: 18 },
  header: { minHeight: 75, paddingHorizontal: 19, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: 1.1, textShadowColor: '#A52B59', textShadowRadius: 4, textShadowOffset: { width: 0, height: 2 } },
  subtitle: { color: '#FFF9E5', fontSize: 11, fontWeight: '800', marginTop: 1 },
  closeButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E64B86', borderWidth: 3, borderColor: '#FFD8EC', borderBottomWidth: 5, borderBottomColor: '#9F2D63', alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#FFF', fontSize: 27, lineHeight: 30, fontWeight: '900' },
  balance: { alignSelf: 'center', marginTop: 8, marginBottom: 3, paddingHorizontal: 18, paddingVertical: 7, borderRadius: 999, borderWidth: 2, borderColor: '#FFE78A', borderBottomWidth: 4, borderBottomColor: '#C79528', backgroundColor: '#FFF4B3', elevation: 5 },
  balanceText: { color: '#76500A', fontSize: 14, fontWeight: '900' },
  sandbox: { color: '#A75629', textAlign: 'center', fontSize: 9, fontWeight: '900', letterSpacing: 0.5, paddingTop: 5 },
  priceFallback: { color: '#A75629', textAlign: 'center', fontSize: 8, fontWeight: '800', paddingTop: 4 },
  content: { padding: 12, paddingBottom: 22 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 },
  sectionTitle: { color: '#FFF', fontSize: 12, fontWeight: '900', letterSpacing: 1, marginLeft: 2, textShadowColor: '#21135A', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 3 },
  countdownPill: { borderRadius: 999, backgroundColor: '#28185D', borderWidth: 1.5, borderColor: '#A98FEA', paddingHorizontal: 9, paddingVertical: 4 },
  countdownText: { color: '#FFF6A8', fontSize: 9, fontWeight: '900' },
  featuredRow: { flexDirection: 'row', gap: 7 },
  featuredCard: { flex: 1, minHeight: 176, overflow: 'hidden', alignItems: 'stretch', justifyContent: 'space-between', backgroundColor: '#FFF9D8', borderWidth: 4, borderColor: '#FFD75A', borderRadius: 20, elevation: 8, shadowColor: '#140B3C', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 5 } },
  popularCard: { borderColor: '#F4A2FF', backgroundColor: '#FFF0FA' },
  ribbon: { position: 'absolute', zIndex: 3, top: 8, right: -24, width: 92, transform: [{ rotate: '35deg' }], alignItems: 'center', backgroundColor: '#F43D7C', borderWidth: 1, borderColor: '#FFF', paddingVertical: 3 },
  ribbonPopular: { backgroundColor: '#E64B86' },
  ribbonText: { color: '#FFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.3 },
  featuredTray: { height: 108, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.78)', borderBottomWidth: 2, borderBottomColor: 'rgba(255,210,83,0.7)' },
  featuredCoinIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#FFF6AE', borderWidth: 3, borderColor: '#F7C53A', elevation: 4 },
  featuredCoinEmoji: { fontSize: 34 },
  coinAmount: { color: '#70410A', fontSize: 16, fontWeight: '900', marginTop: 2 },
  featuredBoosters: { flexDirection: 'row', gap: 4, marginTop: 2 },
  featuredBoosterChip: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E7C77D', paddingHorizontal: 5, height: 22 },
  featuredBoosterEmoji: { fontSize: 13 },
  featuredBoosterCount: { color: '#70410A', fontSize: 9, fontWeight: '900' },
  featuredBottom: { height: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 7, backgroundColor: '#F3A638' },
  featuredTitle: { flex: 1, color: '#FFF', fontSize: 10, fontWeight: '900', textShadowColor: '#9A5415', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  buyButton: { minHeight: 38, minWidth: 82, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#20B85A', borderWidth: 2, borderColor: '#A9F8C4', borderBottomWidth: 5, borderBottomColor: '#08753A', borderRadius: 999, elevation: 5, shadowColor: '#075229', shadowOpacity: 0.45, shadowRadius: 3, shadowOffset: { width: 0, height: 3 } },
  compactBuyButton: { minHeight: 33, minWidth: 0, paddingHorizontal: 8, borderRadius: 999 },
  buyButtonText: { color: '#FFF', fontSize: 10, fontWeight: '900', textAlign: 'center', textShadowColor: '#075229', textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  disabled: { opacity: 0.55 },
  subscriptionCard: { minHeight: 72, marginTop: 12, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 3, borderColor: '#A7EFD3', borderRadius: 20, backgroundColor: '#3D2C8A', elevation: 6 },
  subscriptionCopy: { flex: 1, paddingRight: 6 },
  subscriptionTitle: { color: '#D4FFF0', fontSize: 13, fontWeight: '900' },
  subscriptionSubtitle: { color: '#F1EFFF', fontSize: 9, fontWeight: '700', marginTop: 3 },
  activeLabel: { color: '#238A42', fontSize: 11, fontWeight: '900' },
  moreToggle: { minHeight: 46, marginTop: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 999, borderWidth: 3, borderColor: '#FFCAE1', borderBottomWidth: 6, borderBottomColor: '#A92D6B', backgroundColor: '#F85A9B', elevation: 6 },
  moreToggleText: { color: '#FFF', fontSize: 14, fontWeight: '900', textAlign: 'center', flex: 1, textShadowColor: '#A92D6B', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  moreToggleChevron: { color: '#FFF', fontSize: 17, fontWeight: '900' },
  offerList: { gap: 8, paddingTop: 10 },
  offerRow: { minHeight: 138, overflow: 'hidden', borderRadius: 20, borderWidth: 4, borderColor: '#FFD75A', backgroundColor: '#FFF9D8', elevation: 5 },
  offerRibbon: { position: 'absolute', zIndex: 3, top: 8, right: -22, width: 92, transform: [{ rotate: '35deg' }], alignItems: 'center', backgroundColor: '#F43D7C', paddingVertical: 3 },
  offerRibbonText: { color: '#FFF', fontSize: 7, fontWeight: '900' },
  offerTray: { height: 82, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.82)', borderBottomWidth: 2, borderBottomColor: '#F1D083', gap: 7 },
  offerCoinIcon: { fontSize: 34 },
  offerCoinAmount: { color: '#70410A', fontSize: 17, fontWeight: '900' },
  offerBooster: { alignItems: 'center', justifyContent: 'center', minWidth: 36, height: 48, borderRadius: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E5C777' },
  offerBoosterIcon: { fontSize: 20 },
  offerBoosterCount: { color: '#70410A', fontSize: 8, fontWeight: '900' },
  offerBottom: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, backgroundColor: '#F3A638' },
  offerTitle: { flex: 1, color: '#FFF', fontSize: 12, fontWeight: '900', textShadowColor: '#9A5415', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  boosterSectionTitle: { marginTop: 14 },
  boosterRow: { minHeight: 41, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderBottomWidth: 1, borderColor: '#F2E0C1' },
  boosterName: { flex: 1, color: '#713D55', fontSize: 11, fontWeight: '800' },
  boosterOwned: { color: '#9B7A7A', fontSize: 9, marginRight: 8 },
  coinBuy: { minWidth: 66, paddingHorizontal: 7, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFC94C', alignItems: 'center' },
  coinBuyText: { color: '#70450B', fontSize: 10, fontWeight: '900' },
  restoreButton: { alignSelf: 'center', marginTop: 14, paddingVertical: 7, paddingHorizontal: 12 },
  restoreText: { color: '#9D5470', fontSize: 11, fontWeight: '900', textDecorationLine: 'underline' },
  legal: { color: '#9F8D8D', fontSize: 8, lineHeight: 12, textAlign: 'center', marginHorizontal: 8, marginTop: 5 },
  toast: { marginHorizontal: 12, marginBottom: 9, padding: 10, borderRadius: 13 },
  toast_success: { backgroundColor: '#25884D' },
  toast_cancelled: { backgroundColor: '#9B7332' },
  toast_error: { backgroundColor: '#B93D4B' },
  toastText: { color: '#FFF', textAlign: 'center', fontWeight: '800', fontSize: 11 },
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
