export const SHOP_ITEMS = [
  {
    id: 'coins_100',
    packageId: 'coins_100',
    productId: 'coins_100',
    title: '100 Coins',
    description: 'A small coin pack',
    icon: '🪙',
    fallbackPrice: '₹49',
  },
  {
    id: 'coins_500',
    packageId: 'coins_500',
    productId: 'coins_500',
    title: '500 Coins',
    description: 'Most popular coin pack',
    icon: '🪙',
    fallbackPrice: '₹199',
  },
  {
    id: 'coins_2000',
    packageId: 'coins_2000',
    productId: 'coins_2000',
    title: '2,000 Coins',
    description: 'Best value coin pack',
    icon: '🪙',
    fallbackPrice: '₹599',
  },
] as const;

export type ShopProductId = (typeof SHOP_ITEMS)[number]['id'];

export interface RevenueCatShopOffer {
  id: ShopProductId;
  title: string;
  description: string;
  icon: string;
  price: string;
  available: boolean;
}

export interface RevenueCatShopState {
  configured: boolean;
  offers: RevenueCatShopOffer[];
  message?: string;
}

export function createUnconfiguredShopState(message: string): RevenueCatShopState {
  return {
    configured: false,
    offers: SHOP_ITEMS.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      icon: item.icon,
      price: item.fallbackPrice,
      available: false,
    })),
    message,
  };
}