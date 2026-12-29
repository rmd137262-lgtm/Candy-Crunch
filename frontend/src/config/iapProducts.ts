export type BoosterRewardKey = 'hand' | 'bomb' | 'hammer' | 'colorBomb' | 'stripedBrush';

export type IapProduct = {
  id: string;
  title: string;
  priceInr: number;
  priceLabel: string;
  coins: number;
  boosters: Partial<Record<BoosterRewardKey, number>>;
  extraMoves?: number;
  subscriptionDays?: number;
  badge?: 'MOST POPULAR' | 'GOOD VALUE' | 'BEST VALUE';
  featured?: boolean;
  kind: 'consumable' | 'subscription';
};

export const IAP_PRODUCTS: IapProduct[] = [
  {
    id: 'starter_pack_19',
    title: 'Starter Pack',
    priceInr: 20,
    priceLabel: '₹20',
    coins: 150,
    boosters: {},
    featured: true,
    kind: 'consumable',
  },
  {
    id: 'value_pack_29',
    title: 'Value Pack',
    priceInr: 30,
    priceLabel: '₹30',
    coins: 260,
    boosters: { hammer: 1 },
    featured: true,
    kind: 'consumable',
  },
  {
    id: 'popular_pack_49',
    title: 'Popular Pack',
    priceInr: 50,
    priceLabel: '₹50',
    coins: 500,
    boosters: { colorBomb: 1 },
    extraMoves: 5,
    badge: 'MOST POPULAR',
    featured: true,
    kind: 'consumable',
  },
  {
    id: 'remove_ads_monthly_199',
    title: 'Remove Ads',
    priceInr: 200,
    priceLabel: '₹200 / month',
    coins: 0,
    boosters: {},
    subscriptionDays: 30,
    kind: 'subscription',
  },
  {
    id: 'coins_99',
    title: 'Sweet Stack',
    priceInr: 100,
    priceLabel: '₹100',
    coins: 1100,
    boosters: { stripedBrush: 1 },
    kind: 'consumable',
  },
  {
    id: 'coins_199',
    title: 'Candy Chest',
    priceInr: 200,
    priceLabel: '₹200',
    coins: 2400,
    boosters: { colorBomb: 2 },
    kind: 'consumable',
  },
  {
    id: 'coins_399',
    title: 'Good Value Bundle',
    priceInr: 400,
    priceLabel: '₹400',
    coins: 5200,
    boosters: { hammer: 3, colorBomb: 2 },
    badge: 'GOOD VALUE',
    kind: 'consumable',
  },
  {
    id: 'coins_799',
    title: 'Booster Bundle',
    priceInr: 800,
    priceLabel: '₹800',
    coins: 11000,
    boosters: { hand: 1, bomb: 1, hammer: 1, colorBomb: 2 },
    kind: 'consumable',
  },
  {
    id: 'coins_1499',
    title: 'Super Booster Bundle',
    priceInr: 1500,
    priceLabel: '₹1,500',
    coins: 22000,
    boosters: { hand: 2, bomb: 2, hammer: 3, colorBomb: 3 },
    kind: 'consumable',
  },
  {
    id: 'coins_2999',
    title: 'Mega Booster Bundle',
    priceInr: 3000,
    priceLabel: '₹3,000',
    coins: 46000,
    boosters: { hand: 5, bomb: 5, hammer: 5, colorBomb: 5 },
    kind: 'consumable',
  },
  {
    id: 'coins_4999',
    title: 'Ultra Booster Bundle',
    priceInr: 5000,
    priceLabel: '₹5,000',
    coins: 80000,
    boosters: { hand: 9, bomb: 9, hammer: 9, colorBomb: 8 },
    kind: 'consumable',
  },
  {
    id: 'mega_vault_8099',
    title: 'Ultimate Booster Vault',
    priceInr: 8100,
    priceLabel: '₹8,100',
    coins: 140000,
    boosters: { hand: 15, bomb: 15, hammer: 15, colorBomb: 15 },
    badge: 'BEST VALUE',
    kind: 'consumable',
  },
];

export const FEATURED_PRODUCTS = IAP_PRODUCTS.filter((product) => product.featured);
export const MORE_PRODUCTS = IAP_PRODUCTS.filter(
  (product) => !product.featured && product.kind === 'consumable',
);
export const REMOVE_ADS_PRODUCT = IAP_PRODUCTS.find(
  (product) => product.kind === 'subscription',
)!;
