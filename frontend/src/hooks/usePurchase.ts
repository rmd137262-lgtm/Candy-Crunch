import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import {
  endConnection,
  fetchProducts,
  finishTransaction,
  getAvailablePurchases,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
  type SubscriptionOffer,
} from 'react-native-iap';
import { IAP_PRODUCTS, type IapProduct } from '../config/iapProducts';
import { readGameStorage, reportGameError, writeGameStorage } from '../utils/gameHealthMonitor';

export type PurchaseToast = {
  kind: 'success' | 'cancelled' | 'error';
  message: string;
};

const PAYMENT_UNAVAILABLE =
  'Real payments are only available on the official Android Google Play release.';
const PROCESSED_PURCHASES_KEY = 'shop.processedGooglePlayPurchases.v1';
const isPlayPurchaseAcknowledged = (purchase: Purchase) =>
  'isAcknowledgedAndroid' in purchase && purchase.isAcknowledgedAndroid === true;

export function usePurchase(
  onGrant: (product: IapProduct, purchaseToken: string) => Promise<void>,
) {
  const [activeProductId, setActiveProductId] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [toast, setToast] = useState<PurchaseToast | null>(null);
  const [localizedPrices, setLocalizedPrices] = useState<Record<string, string>>({});
  const [priceLoadError, setPriceLoadError] = useState(false);
  const onGrantRef = useRef(onGrant);
  const subscriptionOffersRef = useRef<Record<string, SubscriptionOffer[]>>({});
  const processingPurchaseTokensRef = useRef(new Set<string>());
  onGrantRef.current = onGrant;

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    let connected = false;
    let purchaseListener: { remove: () => void } | null = null;
    let errorListener: { remove: () => void } | null = null;

    const processPurchase = async (purchase: Purchase, fromRestore = false) => {
      if (
        purchase.purchaseState !== 'purchased' ||
        !purchase.purchaseToken ||
        (purchase.storeId && purchase.storeId !== 'play')
      ) {
        return;
      }

      const product = IAP_PRODUCTS.find((entry) => entry.id === purchase.productId);
      if (!product) return;

      const receiptKey = purchase.purchaseToken;
      if (processingPurchaseTokensRef.current.has(receiptKey)) return;
      processingPurchaseTokensRef.current.add(receiptKey);
      try {
        const stored = await readGameStorage(PROCESSED_PURCHASES_KEY);
        const parsed: unknown = stored ? JSON.parse(stored) : [];
        const processed = Array.isArray(parsed)
          ? parsed.filter((token): token is string => typeof token === 'string')
          : [];

        if (!processed.includes(receiptKey)) {
          await onGrantRef.current(product, receiptKey);
          const next = [...processed, receiptKey].slice(-500);
          await writeGameStorage(PROCESSED_PURCHASES_KEY, JSON.stringify(next));
        }

        if (
          product.kind === 'consumable' ||
          !isPlayPurchaseAcknowledged(purchase)
        ) {
          await finishTransaction({
            purchase,
            isConsumable: product.kind === 'consumable',
          });
        }
        if (!fromRestore) {
          setToast({ kind: 'success', message: 'Purchase successful!' });
        }
        setActiveProductId(null);
      } catch (error) {
        if (!active) return;
        reportGameError(error, { action: 'billing.process-purchase' });
        setToast({
          kind: 'error',
          message: 'Purchase verification could not be completed. Please restore purchases.',
        });
      } finally {
        processingPurchaseTokensRef.current.delete(receiptKey);
      }
    };

    const start = async () => {
      try {
        connected = await initConnection();
        if (!connected) throw new Error(PAYMENT_UNAVAILABLE);

        purchaseListener = purchaseUpdatedListener((purchase) => {
          void processPurchase(purchase);
        });
        errorListener = purchaseErrorListener((error) => {
          if (!active) return;
          setActiveProductId(null);
          setToast({
            kind: 'cancelled',
            message: error.message || 'Purchase cancelled.',
          });
        });

        const storeProducts = await fetchProducts({
          skus: IAP_PRODUCTS.map((product) => product.id),
          type: 'all',
        });
        const prices: Record<string, string> = {};
        for (const product of storeProducts ?? []) {
          if (typeof product.displayPrice === 'string' && product.displayPrice.trim()) {
            prices[product.id] = product.displayPrice;
          }
          if (
            product.type === 'subs' &&
            'subscriptionOffers' in product &&
            Array.isArray(product.subscriptionOffers)
          ) {
            subscriptionOffersRef.current[product.id] = product.subscriptionOffers;
          }
        }
        if (!active) return;
        setLocalizedPrices(prices);
        const missingIds = IAP_PRODUCTS
          .filter((product) => !prices[product.id])
          .map((product) => product.id);
        setPriceLoadError(missingIds.length > 0);

        const purchases = await getAvailablePurchases();
        for (const purchase of purchases) {
          await processPurchase(purchase, true);
        }
      } catch (error) {
        if (!active) return;
        reportGameError(error, { action: 'billing.initialize' });
        setPriceLoadError(true);
      }
    };

    void start();
    return () => {
      active = false;
      purchaseListener?.remove();
      errorListener?.remove();
      if (connected) {
        void endConnection().catch((error: unknown) => {
          console.error('Failed to close Google Play Billing connection:', error);
        });
      }
    };
  }, []);

  const getPriceLabel = useCallback((productId: string) => {
    const product = IAP_PRODUCTS.find((entry) => entry.id === productId);
    if (!product) return '';
    const localizedPrice = localizedPrices[productId];
    return localizedPrice
      ? product.kind === 'subscription'
        ? `${localizedPrice} / month`
        : localizedPrice
      : product.priceLabel;
  }, [localizedPrices]);

  const purchase = useCallback(async (productId: string) => {
    const product = IAP_PRODUCTS.find((entry) => entry.id === productId);
    if (!product) {
      setToast({ kind: 'error', message: 'This offer is not available.' });
      return;
    }
    if (Platform.OS !== 'android') {
      setToast({ kind: 'error', message: PAYMENT_UNAVAILABLE });
      return;
    }

    setActiveProductId(product.id);
    setToast(null);
    try {
      if (product.kind === 'subscription') {
        const offers = subscriptionOffersRef.current[product.id] ?? [];
        const offerToken = offers
          .map((offer) => offer.offerTokenAndroid)
          .find((token): token is string => Boolean(token));
        await requestPurchase({
          request: {
            google: {
              skus: [product.id],
              subscriptionOffers: offerToken
                ? [{ sku: product.id, offerToken }]
                : undefined,
            },
          },
          type: 'subs',
        });
      } else {
        await requestPurchase({
          request: { google: { skus: [product.id] } },
          type: 'in-app',
        });
      }
    } catch (error) {
      setActiveProductId(null);
      reportGameError(error, { action: `billing.purchase:${product.id}` });
      setToast({ kind: 'error', message: PAYMENT_UNAVAILABLE });
    }
  }, []);

  const restore = useCallback(async () => {
    if (Platform.OS !== 'android') {
      setToast({ kind: 'error', message: PAYMENT_UNAVAILABLE });
      return;
    }
    setIsRestoring(true);
    setToast(null);
    try {
      const purchases = await getAvailablePurchases();
      const stored = await readGameStorage(PROCESSED_PURCHASES_KEY);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      const processed = new Set(
        Array.isArray(parsed)
          ? parsed.filter((token): token is string => typeof token === 'string')
          : [],
      );
      let restored = false;
      for (const purchase of purchases) {
        const product = IAP_PRODUCTS.find((entry) => entry.id === purchase.productId);
        const receiptKey = purchase.purchaseToken;
        if (
          product?.kind !== 'subscription' ||
          purchase.purchaseState !== 'purchased' ||
          !receiptKey ||
          (purchase.storeId && purchase.storeId !== 'play')
        ) continue;

        restored = true;
        if (processingPurchaseTokensRef.current.has(receiptKey)) continue;

        processingPurchaseTokensRef.current.add(receiptKey);
        try {
          if (!processed.has(receiptKey)) {
            await onGrantRef.current(product, receiptKey);
            processed.add(receiptKey);
            await writeGameStorage(
              PROCESSED_PURCHASES_KEY,
              JSON.stringify([...processed].slice(-500)),
            );
          }
          if (!isPlayPurchaseAcknowledged(purchase)) {
            await finishTransaction({ purchase, isConsumable: false });
          }
        } finally {
          processingPurchaseTokensRef.current.delete(receiptKey);
        }
      }
      setToast({
        kind: restored ? 'success' : 'cancelled',
        message: restored
          ? 'Purchases restored.'
          : 'No active purchases to restore.',
      });
    } catch (error) {
      reportGameError(error, { action: 'billing.restore' });
      setToast({ kind: 'error', message: PAYMENT_UNAVAILABLE });
    } finally {
      setIsRestoring(false);
    }
  }, []);

  return {
    purchase,
    restore,
    activeProductId,
    isRestoring,
    toast,
    getPriceLabel,
    priceLoadError,
    clearToast: () => setToast(null),
  };
}
