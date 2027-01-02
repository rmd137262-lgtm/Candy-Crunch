import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  ActivityIndicator,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  ScrollView,
  Modal,
  useWindowDimensions,
  Platform,
  ImageBackground,
  Share,
  BackHandler,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import {
  createInterstitialAd,
  createRewardedAd,
  getInterstitialAdUnitId,
  getRewardedAdUnitId,
  initializeMobileAds,
  type InterstitialAdHandle,
  type RewardedAdHandle,
} from '../lib/rewardedAds';
import {
  initializeUnityAds,
  isUnityAdsAvailable,
  loadUnityAd,
  showUnityAd,
  UNITY_ADS_CONFIG,
  UnityAdsBanner,
} from '../lib/unityAds';
import {
  createLevelPlayInterstitialAd,
  createLevelPlayRewardedAd,
  initializeLevelPlay,
  isLevelPlayConfigured,
  LEVELPLAY_ADS_CONFIG,
  LevelPlayBanner,
} from '../lib/levelplayAds';
import type {
  LevelPlayInterstitialAd,
  LevelPlayRewardedAd,
} from 'unity-levelplay-mediation';
import {
  getBoardProfile,
  getLevelBalance,
  seededRandom,
  type BoardProfile,
} from '../lib/levelBalancer';
import { ShopModal, BoosterPurchaseModal } from '../src/components/ShopModal';
import {
  type BoosterRewardKey,
  type IapProduct,
} from '../src/config/iapProducts';
import { usePurchase } from '../src/hooks/usePurchase';
import {
  readGameStorage,
  repairBoardCells,
  reportGameError,
  setGameErrorContext,
  writeGameStorage,
} from '../src/utils/gameHealthMonitor';
export { ErrorBoundary } from 'expo-router';

const ZERO_ANIMATION = new Animated.Value(0);

let ROWS = 9;
let COLS = 7;
const STARTING_MOVES = 20;
const EXTRA_MOVES_AMOUNT = 5;
const EXTRA_MOVES_COIN_COST = 100;
const UNITY_AD_RETRY_DELAY_MS = 5000;
const HIGHEST_UNLOCKED_LEVEL_KEY = 'candy-crunch-highest-unlocked-level';
const PLAYER_INVENTORY_STORAGE_KEY = 'candy-crunch-player-inventory';
const PLAYER_LIVES_STORAGE_KEY = 'candy-crunch-player-lives';
const FORCED_INTERSTITIALS_STORAGE_KEY = 'candy-crunch-forced-interstitials';
const MAX_LIVES = 5;
const LIFE_RECHARGE_MS = 30 * 60 * 1000;
const CANDY_SHATTER_DURATION_MS = 520;
const MAX_EXPLOSION_PARTICLES = 28;
const MAX_MATCH_BURST_PARTICLES = 64;
const COLOR_BOMB_BOLT_TRAVEL_MS = 350;
const COLOR_BOMB_LIGHTNING_HOLD_MS = 950;
let tileSize = 34;
let boardWidth = tileSize * 7;
let boardHeight = tileSize * 9;

const MAP_SEAM_HEIGHT = 190;
const ENABLE_MAP_POSITION_DEBUG = false;

const BASE_CANDIES = ['red', 'blue', 'egg', 'star', 'purple_gold', 'green'];

const CANDY_ASSETS: { [key: string]: any } = {
  red: require('../assets/images/candy_red.png'),
  blue: require('../assets/images/candy_blue.png'),
  egg: require('../assets/images/candy_egg.png'),
  star: require('../assets/images/candy_star.png'),
  purple_gold: require('../assets/images/candy_purple_gold.png'),
  green: require('../assets/images/candy_egg.png'),
  bomb: require('../assets/images/candy_bomb.png'),
  fish: require('../assets/images/candy_fish_booster.png'),
};

const candyImageSize = (item: string) => ({
  width: tileSize,
  height: tileSize,
});

type TileInteractionHandlers = {
  handleBoardPointerUp: (event: any, index: number) => void;
};

type CandyTileProps = {
  index: number;
  item: string;
  isPlayable: boolean;
  isFlying: boolean;
  outerEdges: { top: boolean; right: boolean; bottom: boolean; left: boolean };
  outerCorners: { topLeft: boolean; topRight: boolean; bottomRight: boolean; bottomLeft: boolean };
  candyId: string;
  isCrate: boolean;
  crateHitPoints: number;
  crateSource: any;
  isHandSelected: boolean;
  isMatched: boolean;
  isShattering: boolean;
  isDragged: boolean;
  isSwapTarget: boolean;
  isSpinningBomb: boolean;
  isHinted: boolean;
  hintAnimation: Animated.Value;
  impactAnimation: Animated.Value | null;
  dropAnimation: Animated.Value;
  settleAnimation: Animated.Value;
  matchAnimation: Animated.Value;
  spinInterpolate: Animated.AnimatedInterpolation<string>;
  panResponder: ReturnType<typeof PanResponder.create>;
  interactionHandlers: React.MutableRefObject<TileInteractionHandlers>;
};

const CandyTile = React.memo(
  ({
    index,
    item,
    isPlayable,
    isFlying,
    outerEdges,
    outerCorners,
    candyId,
    isCrate,
    crateHitPoints,
    crateSource,
    isHandSelected,
    isMatched,
    isShattering,
    isDragged,
    isSwapTarget,
    isSpinningBomb,
    isHinted,
    hintAnimation,
    impactAnimation,
    dropAnimation,
    settleAnimation,
    matchAnimation,
    spinInterpolate,
    panResponder,
    interactionHandlers,
  }: CandyTileProps) => !isPlayable ? (
    <View
      pointerEvents="none"
      style={[styles.tile, { width: tileSize, height: tileSize, opacity: 0, borderWidth: 0, backgroundColor: 'transparent' }]}
    />
  ) : (
    <View
      style={[
        styles.tile,
        { width: tileSize, height: tileSize },
        {
          borderTopWidth: outerEdges.top ? 4 : 0.5,
          borderRightWidth: outerEdges.right ? 4 : 0.5,
          borderBottomWidth: outerEdges.bottom ? 4 : 0.5,
          borderLeftWidth: outerEdges.left ? 4 : 0.5,
          borderTopColor: outerEdges.top ? '#49D2FF' : 'rgba(115, 209, 255, 0.48)',
          borderRightColor: outerEdges.right ? '#49D2FF' : 'rgba(115, 209, 255, 0.48)',
          borderBottomColor: outerEdges.bottom ? '#49D2FF' : 'rgba(115, 209, 255, 0.48)',
          borderLeftColor: outerEdges.left ? '#49D2FF' : 'rgba(115, 209, 255, 0.48)',
          borderTopLeftRadius: outerCorners.topLeft ? 10 : 0,
          borderTopRightRadius: outerCorners.topRight ? 10 : 0,
          borderBottomRightRadius: outerCorners.bottomRight ? 10 : 0,
          borderBottomLeftRadius: outerCorners.bottomLeft ? 10 : 0,
          backgroundColor: '#087BCC',
          zIndex: isCrate ? 0 : 1,
        },
        Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none' } as any),
        isHandSelected && {
          borderWidth: 2,
          borderColor: '#FFD700',
          backgroundColor: 'rgba(255, 215, 0, 0.22)',
        },
      ]}
      {...(Platform.OS === 'web' ? {} : panResponder.panHandlers)}
      onPointerUp={
        Platform.OS === 'web'
          ? (event) => interactionHandlers.current.handleBoardPointerUp(event, index)
          : undefined
      }
    >
      {isCrate ? (
        <View
          pointerEvents="none"
          style={{
            width: tileSize,
            height: tileSize,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Image
            source={crateSource}
            style={{ width: tileSize * 2.1, height: tileSize * 2.1 }}
            resizeMode="contain"
          />
          {crateHitPoints > 1 ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 1,
                right: 1,
                minWidth: Math.max(18, tileSize * 0.3),
                height: Math.max(18, tileSize * 0.3),
                paddingHorizontal: 3,
                borderRadius: 12,
                borderWidth: 2,
                borderColor: '#FFE7A0',
                backgroundColor: '#62321E',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 2,
                elevation: 3,
              }}
            >
              <Text style={{ color: '#FFF8DD', fontSize: Math.max(10, tileSize * 0.18), fontWeight: '900' }}>
                {crateHitPoints}
              </Text>
            </View>
          ) : null}
        </View>
      ) : item && !isShattering ? (
        <Animated.View
          style={[
            styles.candyClip,
            { width: tileSize, height: tileSize },
            {
              transform: [
                { translateY: dropAnimation },
                ...(isHinted
                  ? [
                      {
                        translateY: hintAnimation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -tileSize * 0.07],
                        }),
                      },
                      {
                        scale: hintAnimation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.04],
                        }),
                      },
                    ]
                  : []),
                {
                  scaleX: settleAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.06],
                  }),
                },
                {
                  scaleY: settleAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0.9],
                  }),
                },
                ...(impactAnimation
                  ? [
                      {
                        translateX: impactAnimation.interpolate({
                          inputRange: [0, 0.25, 0.29, 0.33, 0.37, 0.41, 0.45, 0.49, 0.53, 0.57, 0.61, 0.65, 0.69, 0.73, 0.77, 0.81, 0.85, 0.89, 0.93, 0.97, 1],
                          outputRange: [0, 0, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -3, 3, -2, 2, 0],
                        }),
                      },
                      {
                        scale: impactAnimation.interpolate({
                          inputRange: [0, 0.26, 0.92, 1],
                          outputRange: [1, 1, 1, 0.42],
                        }),
                      },
                    ]
                  : []),
                ...(isMatched
                  ? [
                      {
                        scale: matchAnimation.interpolate({
                          inputRange: [0, 0.45, 1],
                          outputRange: [1, 1.2, 0.2],
                        }),
                      },
                    ]
                  : []),
              ],
              opacity: isMatched
                ? (isSpinningBomb
                    ? 0
                    : matchAnimation.interpolate({
                        inputRange: [0, 0.45, 1],
                        outputRange: [1, 0.9, 0],
                      }))
                : impactAnimation
                  ? impactAnimation.interpolate({
                      inputRange: [0, 0.26, 0.92, 1],
                      outputRange: [1, 1, 1, 0],
                    })
                  : 1,
            },
          ]}
        >
          {renderCandyAppearance(
            item,
            tileSize,
            isDragged || isSwapTarget || isSpinningBomb || isFlying,
            spinInterpolate,
          )}
        </Animated.View>
      ) : null}
    </View>
  ),
  (previous, next) =>
    previous.index === next.index &&
    previous.item === next.item &&
    previous.isPlayable === next.isPlayable &&
    previous.isFlying === next.isFlying &&
    previous.outerEdges.top === next.outerEdges.top &&
    previous.outerEdges.right === next.outerEdges.right &&
    previous.outerEdges.bottom === next.outerEdges.bottom &&
    previous.outerEdges.left === next.outerEdges.left &&
    previous.outerCorners.topLeft === next.outerCorners.topLeft &&
    previous.outerCorners.topRight === next.outerCorners.topRight &&
    previous.outerCorners.bottomRight === next.outerCorners.bottomRight &&
    previous.outerCorners.bottomLeft === next.outerCorners.bottomLeft &&
    previous.candyId === next.candyId &&
    previous.isCrate === next.isCrate &&
    previous.crateHitPoints === next.crateHitPoints &&
    previous.crateSource === next.crateSource &&
    previous.isHandSelected === next.isHandSelected &&
    previous.isMatched === next.isMatched &&
    previous.isShattering === next.isShattering &&
    previous.isDragged === next.isDragged &&
    previous.isSwapTarget === next.isSwapTarget &&
    previous.isSpinningBomb === next.isSpinningBomb &&
    previous.isHinted === next.isHinted &&
    previous.hintAnimation === next.hintAnimation &&
    previous.impactAnimation === next.impactAnimation &&
    previous.dropAnimation === next.dropAnimation &&
    previous.settleAnimation === next.settleAnimation &&
    previous.matchAnimation === next.matchAnimation &&
    previous.spinInterpolate === next.spinInterpolate &&
    previous.panResponder === next.panResponder &&
    previous.interactionHandlers === next.interactionHandlers,
);
CandyTile.displayName = 'CandyTile';

const CANDY_PARTICLE_COLORS: { [key: string]: string } = {
  red: '#FF1744',
  orange: '#FF8A00',
  blue: '#00E5FF',
  egg: '#00E676',
  star: '#FFEA00',
  purple_gold: '#D500F9',
  green: '#43D46F',
  bomb: '#FFFFFF',
};

type CandySpecial = { kind: 'fish' | 'striped_h' | 'striped_v'; color: string };

const getCandySpecial = (item: string): CandySpecial | null => {
  const [kind, ...colorParts] = item.split('_');
  if (kind === 'fish') {
    return { kind: 'fish', color: colorParts.join('_') || 'red' };
  }
  if (kind !== 'striped') return null;
  const [direction, ...stripedColor] = colorParts;
  if (direction !== 'h' && direction !== 'v') return null;
  return { kind: direction === 'h' ? 'striped_h' : 'striped_v', color: stripedColor.join('_') };
};

const getCandyColor = (item: string): string | null => {
  const special = getCandySpecial(item);
  if (special) return special.color;
  return BASE_CANDIES.includes(item) ? item : null;
};

const isColorSpecial = (item: string) => getCandySpecial(item) !== null;

const renderCandyAppearance = (
  item: string,
  size: number,
  hidden = false,
  spinInterpolate?: Animated.AnimatedInterpolation<string>,
) => {
  const special = getCandySpecial(item);
  const hiddenStyle = hidden ? styles.hiddenCandy : null;
  const color = special ? CANDY_PARTICLE_COLORS[special.color] || '#FFFFFF' : undefined;

  if (item === 'bomb') {
    return (
      <Animated.Image
        source={CANDY_ASSETS.bomb}
        style={[
          { width: size, height: size },
          hiddenStyle,
          spinInterpolate ? { transform: [{ rotate: spinInterpolate }] } : null,
        ]}
        resizeMode="stretch"
      />
    );
  }
  if (special?.kind === 'fish') {
    return (
      <View
        style={[
          { width: size, height: size },
          styles.specialCandyGlow,
          { shadowColor: color, backgroundColor: 'rgba(255,255,255,0.12)' },
          hiddenStyle,
        ]}
      >
        <Image
          source={CANDY_ASSETS.fish}
          style={{ width: size * 0.92, height: size * 0.92, tintColor: color }}
          resizeMode="contain"
        />
      </View>
    );
  }
  if (special?.kind === 'striped_h' || special?.kind === 'striped_v') {
    const vertical = special.kind === 'striped_v';
    return (
      <View style={[{ width: size, height: size }, styles.stripedCandyWrap, hiddenStyle]}>
        <Image
          fadeDuration={0}
          source={CANDY_ASSETS[special.color as keyof typeof CANDY_ASSETS]}
          style={{ width: size * 0.92, height: size * 0.92 }}
          resizeMode="stretch"
        />
        <View
          pointerEvents="none"
          style={[
            styles.stripedCandyBeam,
            vertical
              ? { width: size * 0.16, height: size * 0.82 }
              : { width: size * 0.82, height: size * 0.16 },
            { shadowColor: color, backgroundColor: '#FFFFFF' },
          ]}
        />
      </View>
    );
  }
  return (
    <Image
      fadeDuration={0}
      source={CANDY_ASSETS[item as keyof typeof CANDY_ASSETS]}
      style={[
        candyImageSize(item),
        item === 'green' ? { tintColor: CANDY_PARTICLE_COLORS.green } : null,
        hiddenStyle,
      ]}
      resizeMode="stretch"
    />
  );
};

const darkenHexColor = (color: string) => {
  const hex = color.slice(1);
  const channels = [0, 2, 4].map((offset) =>
    Math.round(parseInt(hex.slice(offset, offset + 2), 16) * 0.52)
      .toString(16)
      .padStart(2, '0'),
  );
  return `#${channels.join('')}`;
};

const HOME_MAP_BACKGROUND_NAMES = ['map_bg_1.png', 'map_bg_2.png', 'map_bg_3.png'] as const;
type HomeMapBackgroundName = (typeof HOME_MAP_BACKGROUND_NAMES)[number];
type HomeMapPointConfig = { levelId: number; x: number; y: number };
type HomeMapLevelPoint = HomeMapPointConfig & { tileFromBottom: number };

const MAP_POINTS_BY_BACKGROUND: Record<
  HomeMapBackgroundName,
  readonly HomeMapPointConfig[]
> = {
  'map_bg_1.png': [
    { levelId: 1, x: 0.371, y: 0.927 },
    { levelId: 2, x: 0.538, y: 0.834 },
    { levelId: 3, x: 0.693, y: 0.764 },
    { levelId: 4, x: 0.542, y: 0.699 },
    { levelId: 5, x: 0.364, y: 0.644 },
    { levelId: 6, x: 0.446, y: 0.558 },
    { levelId: 7, x: 0.509, y: 0.457 },
    { levelId: 8, x: 0.508, y: 0.356 },
    { levelId: 9, x: 0.412, y: 0.246 },
    { levelId: 10, x: 0.379, y: 0.151 },
    { levelId: 11, x: 0.536, y: 0.098 },
    { levelId: 12, x: 0.438, y: 0.006 },
  ],
  'map_bg_2.png': [
    { levelId: 13, x: 0.32, y: 0.931 },
    { levelId: 14, x: 0.493, y: 0.866 },
    { levelId: 15, x: 0.673, y: 0.763 },
    { levelId: 16, x: 0.496, y: 0.693 },
    { levelId: 17, x: 0.325, y: 0.618 },
    { levelId: 18, x: 0.455, y: 0.536 },
    { levelId: 19, x: 0.691, y: 0.49 },
    { levelId: 20, x: 0.517, y: 0.425 },
    { levelId: 21, x: 0.342, y: 0.377 },
    { levelId: 22, x: 0.384, y: 0.29 },
    { levelId: 23, x: 0.5, y: 0.182 },
    { levelId: 24, x: 0.414, y: 0.085 },
  ],
  'map_bg_3.png': [
    { levelId: 25, x: 0.287, y: 0.969 },
    { levelId: 26, x: 0.472, y: 0.862 },
    { levelId: 27, x: 0.683, y: 0.774 },
    { levelId: 28, x: 0.49, y: 0.699 },
    { levelId: 29, x: 0.33, y: 0.618 },
    { levelId: 30, x: 0.518, y: 0.558 },
    { levelId: 31, x: 0.658, y: 0.484 },
    { levelId: 32, x: 0.459, y: 0.429 },
    { levelId: 33, x: 0.315, y: 0.35 },
    { levelId: 34, x: 0.511, y: 0.283 },
    { levelId: 35, x: 0.699, y: 0.209 },
  ],
};

const MAP_CONFIGS = [
  {
    name: 'Candy Land',
    bg: require('../assets/images/map_bg_3.png'),
    pointsByBackground: MAP_POINTS_BY_BACKGROUND,
  },
];

const HOME_MAP_BACKGROUNDS = [
  require('../assets/images/map_bg_1.png'),
  require('../assets/images/map_bg_2.png'),
  require('../assets/images/map_bg_3.png'),
];
const HOME_MAP_CONFIGURED_POINTS: HomeMapLevelPoint[] = HOME_MAP_BACKGROUND_NAMES.flatMap(
  (backgroundName, tileFromBottom) =>
    MAP_CONFIGS[0].pointsByBackground[backgroundName].map((point) => ({
      ...point,
      tileFromBottom,
    })),
);
const INITIAL_HOME_MAP_LEVEL_COUNT = HOME_MAP_CONFIGURED_POINTS.length;

const getHomeMapPointForLevel = (levelId: number): HomeMapLevelPoint => {
  const cycleIndex = Math.floor((levelId - 1) / INITIAL_HOME_MAP_LEVEL_COUNT);
  const point = HOME_MAP_CONFIGURED_POINTS[(levelId - 1) % INITIAL_HOME_MAP_LEVEL_COUNT];
  return {
    ...point,
    levelId: cycleIndex * INITIAL_HOME_MAP_LEVEL_COUNT + point.levelId,
    tileFromBottom: cycleIndex * HOME_MAP_BACKGROUNDS.length + point.tileFromBottom,
  };
};

type HomeMapDebugPoint = {
  levelId: number;
  tileFromBottom: number;
  x: number;
  y: number;
};

const TARGET_ASSETS: Record<string, any> = {
  crate: require('../assets/images/target_bakery_crate.png'),
  chocolate: require('../assets/images/target_chocolate_biscuit.png'),
  framed_jelly: require('../assets/images/target_framed_jelly.png'),
  strawberry: require('../assets/images/target_strawberry_jelly.png'),
};

const GAME_LEVELS = [
  {
    id: 1,
    moves: 26,
    cols: 7,
    rows: 9,
    crates: [
      39,
      40,
      41,
      46,
      47,
      48,
      53
    ],
    targetType: "crate"
  },
  {
    id: 2,
    moves: 31,
    cols: 7,
    rows: 9,
    crates: [
      46,
      47,
      49,
      51,
      52,
      53,
      55
    ],
    targetType: "strawberry"
  },
  {
    id: 3,
    moves: 25,
    cols: 7,
    rows: 9,
    crates: [
      39,
      40,
      41,
      42,
      43,
      44,
      45,
      46,
      47
    ],
    targetType: "chocolate"
  },
  {
    id: 4,
    moves: 24,
    cols: 7,
    rows: 9,
    crates: [
      28,
      29,
      30,
      35,
      36,
      37,
      42,
      43,
      44,
      50,
      51
    ],
    targetType: "framed_jelly"
  },
  {
    id: 5,
    moves: 24,
    cols: 7,
    rows: 9,
    crates: [
      21,
      23,
      24,
      25,
      27,
      49,
      50,
      51,
      52,
      53
    ],
    targetType: "crate"
  },
  {
    id: 6,
    moves: 23,
    cols: 7,
    rows: 9,
    crates: [
      14,
      15,
      21,
      22,
      35,
      36,
      37,
      52,
      53,
      54,
      59,
      60
    ],
    targetType: "strawberry"
  },
  {
    id: 7,
    moves: 23,
    cols: 7,
    rows: 9,
    crates: [
      30,
      31,
      32,
      37,
      38,
      39,
      44,
      45,
      46,
      51,
      52,
      53,
      58,
      59
    ],
    targetType: "chocolate"
  },
  {
    id: 8,
    moves: 22,
    cols: 7,
    rows: 9,
    crates: [
      16,
      17,
      18,
      23,
      24,
      25,
      42,
      44,
      45,
      46,
      48,
      56,
      57
    ],
    targetType: "framed_jelly"
  },
  {
    id: 9,
    moves: 22,
    cols: 7,
    rows: 9,
    crates: [
      21,
      23,
      25,
      27,
      35,
      37,
      39,
      41,
      49,
      51,
      53,
      55,
      57,
      59,
      61
    ],
    targetType: "crate"
  },
  {
    id: 10,
    moves: 20,
    cols: 7,
    rows: 9,
    crates: [
      28,
      30,
      31,
      32,
      34,
      42,
      44,
      45,
      46,
      48,
      56,
      57,
      58
    ],
    targetType: "strawberry"
  },
  {
    id: 11,
    moves: 20,
    cols: 7,
    rows: 9,
    crates: [
      14,
      16,
      17,
      18,
      20,
      35,
      37,
      38,
      39,
      41,
      56,
      58,
      59,
      60,
      62
    ],
    targetType: "chocolate"
  }
];

type LevelObjective = 'crates' | 'collect' | 'hybrid';
type GeneratedSpecial = { index: number; type: 'fish' | 'striped_h' | 'striped_v'; color: string };
type GeneratedLevelConfig = {
  id: number;
  rows: number;
  cols: number;
  moves: number;
  crates: number[];
  reinforcedCrates: number[];
  targetType: 'crate';
  objective: LevelObjective;
  collectionColor: string;
  collectionTarget: number;
  preplacedSpecials: GeneratedSpecial[];
  isHardLevel: boolean;
};

const createFallbackBoardProfile = (level: number, rows: number, cols: number): BoardProfile => {
  const mask = Array(rows * cols).fill(1);
  return {
    level,
    rows,
    cols,
    mask,
    activeCellCount: mask.length,
    cutoutRatio: 0,
    horizontalMatchLanes: rows,
    verticalMatchLanes: cols,
    columnHeights: Array(cols).fill(rows),
  };
};

const fallbackBoardProfiles = new Map<string, BoardProfile>();
const fallbackStartLevels = new Map<string, number>();
const getAutoBoardProfile = (level: number, rows = 9, cols = 7): BoardProfile => {
  const dimensionsKey = `${rows}x${cols}`;
  const fallbackKey = `${rows}x${cols}:level-${level}`;
  const cachedFallback = fallbackBoardProfiles.get(fallbackKey);
  if (cachedFallback) return cachedFallback;
  const fallbackStart = fallbackStartLevels.get(dimensionsKey);
  if (fallbackStart !== undefined && level >= fallbackStart) {
    const fallback = createFallbackBoardProfile(level, rows, cols);
    fallbackBoardProfiles.set(fallbackKey, fallback);
    return fallback;
  }
  try {
    return getBoardProfile(level, rows, cols);
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith('Unable to generate a unique playable board shape')) {
      throw error;
    }
    console.warn(`Using the safe full-grid fallback for level ${level}: ${error.message}`);
    fallbackStartLevels.set(dimensionsKey, level);
    const fallback = createFallbackBoardProfile(level, rows, cols);
    fallbackBoardProfiles.set(fallbackKey, fallback);
    return fallback;
  }
};

const getAutoBoardMask = (level: number, rows = 9, cols = 7) =>
  getAutoBoardProfile(level, rows, cols).mask;

const getObjectiveForLevel = (level: number): LevelObjective => {
  if (level >= 10) {
    const phase = level % 3;
    return phase === 1 ? 'collect' : phase === 2 ? 'hybrid' : 'crates';
  }
  if (level >= 8) return 'crates';
  return level >= 4 && level % 2 === 0 ? 'collect' : 'crates';
};

const generateLevelConfig = (
  level: number,
  boardMask: number[],
  targetCountOverride?: number,
): GeneratedLevelConfig => {
  const rows = 9;
  const cols = 7;
  const profile = getAutoBoardProfile(level, rows, cols);
  const activeCells = boardMask
    .map((active, index) => (active === 1 ? index : -1))
    .filter((index) => index >= 0);
  const authored = GAME_LEVELS.find((entry) => entry.id === level);
  const objective = getObjectiveForLevel(level);
  const defaultCrateCount = authored?.crates.length ?? Math.max(6, Math.round(activeCells.length * 0.2));
  const targetCount =
    objective === 'collect'
      ? 0
      : Math.max(0, Math.min(activeCells.length, targetCountOverride ?? defaultCrateCount));
  const random = seededRandom((level ^ 0x6d2b79f5) >>> 0);
  const centerIndex = Math.floor(rows / 2) * cols + Math.floor(cols / 2);
  const centerCrates =
    targetCount % 2 === 1 && boardMask[centerIndex] === 1 ? [centerIndex] : [];
  const crateSet = new Set(centerCrates);
  const symmetricPairs: [number, number][] = [];
  activeCells.forEach((index) => {
    const mirror = boardMask.length - 1 - index;
    if (mirror <= index || boardMask[mirror] !== 1) return;
    symmetricPairs.push([index, mirror]);
  });
  const rankedPairs = symmetricPairs
    .map((pair) => {
      const row = Math.floor(pair[0] / cols);
      const col = pair[0] % cols;
      return {
        pair,
        priority:
          Math.abs(row - (rows - 1) / 2) +
          Math.abs(col - (cols - 1) / 2) * 0.45 +
          random(),
      };
    })
    .sort((first, second) => first.priority - second.priority);
  const selectedPairs: [number, number][] = [];
  for (const { pair } of rankedPairs) {
    if (crateSet.size + 2 > targetCount) continue;
    crateSet.add(pair[0]);
    crateSet.add(pair[1]);
    selectedPairs.push(pair);
  }

  const crates = Array.from(crateSet).sort((first, second) => first - second);
  const reinforcedCrates =
    level < 8
      ? []
      : selectedPairs
          .filter((_, index) => index % 2 === 0)
          .flatMap((pair) => pair)
          .filter((index) => crateSet.has(index));
  const availableForSpecials = activeCells.filter((index) => !crateSet.has(index));
  for (let index = availableForSpecials.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [availableForSpecials[index], availableForSpecials[swapIndex]] = [
      availableForSpecials[swapIndex],
      availableForSpecials[index],
    ];
  }
  const preplacedSpecials: GeneratedSpecial[] = [];
  const specialTypes: GeneratedSpecial['type'][] = [];
  if (level % 4 === 0) {
    specialTypes.push(level % 8 === 0 ? 'fish' : 'striped_v');
  }
  specialTypes.forEach((type, index) => {
    const cell = availableForSpecials[index];
    if (cell === undefined) return;
    preplacedSpecials.push({
      index: cell,
      type,
      color: BASE_CANDIES[(level + index) % Math.min(5, BASE_CANDIES.length)],
    });
  });
  const collectionColor = BASE_CANDIES[(level + 1) % 4];
  const collectionTarget =
    objective === 'collect'
      ? Math.min(30, 8 + Math.floor(level * 0.75))
      : objective === 'hybrid'
        ? Math.min(24, 6 + Math.floor(level * 0.5))
        : 0;
  const balanced = getLevelBalance(
    level,
    profile,
    authored?.moves,
    targetCountOverride ?? (objective === 'collect' ? 0 : defaultCrateCount),
  );
  const totalCrateHitPoints = crates.length + reinforcedCrates.length;
  const objectiveMoves = Math.ceil(totalCrateHitPoints / 8) + Math.ceil(collectionTarget / 8);

  return {
    id: level,
    rows,
    cols,
    moves: Math.max(12, Math.min(40, balanced.moves + objectiveMoves)),
    crates,
    reinforcedCrates,
    targetType: 'crate',
    objective,
    collectionColor,
    collectionTarget,
    preplacedSpecials,
    isHardLevel: level % 5 === 0,
  };
};

const generateRuntimeLevel = (level: number) => {
  const profile = getAutoBoardProfile(level);
  const mask = getAutoBoardMask(level, profile.rows, profile.cols);
  const initialConfig = generateLevelConfig(level, mask);
  const targetCount =
    initialConfig.objective === 'collect'
      ? 0
      : getLevelBalance(
          level,
          profile,
          GAME_LEVELS.find((entry) => entry.id === level)?.moves,
          initialConfig.crates.length,
        ).targetCount;
  const config = generateLevelConfig(level, mask, targetCount);
  const balance = getLevelBalance(
    level,
    profile,
    GAME_LEVELS.find((entry) => entry.id === level)?.moves,
    initialConfig.objective === 'collect' ? 0 : initialConfig.crates.length,
  );
  config.moves = Math.max(
    12,
    Math.min(
      40,
      balance.moves +
        Math.ceil((config.crates.length + config.reinforcedCrates.length) / 8) +
        Math.ceil(config.collectionTarget / 8),
    ),
  );
  return { profile, mask, config };
};

let bgmInstance: Audio.Sound | null = null;
let bgmStartPromise: Promise<void> | null = null;
let bgmStopPromise: Promise<void> | null = null;
let isMusicMutedState = false;
let musicVolumeState = 1;
let soundEffectsVolumeState = 1;
const activeEffectSounds = new Map<Audio.Sound, number>();

const playEffect = async (asset: any, volume = 1.0) => {
  const effectVolume = volume * soundEffectsVolumeState;
  if (effectVolume <= 0) return;
  let sound: Audio.Sound | null = null;
  try {
    const created = await Audio.Sound.createAsync(asset, { volume: effectVolume });
    const effectSound = created.sound;
    sound = effectSound;
    activeEffectSounds.set(effectSound, volume);
    await effectSound.playAsync();
    effectSound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        activeEffectSounds.delete(effectSound);
        void effectSound.unloadAsync().catch((error: unknown) => {
          reportGameError(error, { action: 'audio.unload-effect' });
        });
      }
    });
  } catch (error) {
    if (sound) {
      activeEffectSounds.delete(sound);
      void sound.unloadAsync().catch((unloadError: unknown) => {
        reportGameError(unloadError, { action: 'audio.unload-failed-effect' });
      });
    }
    reportGameError(error, { action: 'audio.play-effect' });
  }
};

const triggerHapticImpact = (style: Haptics.ImpactFeedbackStyle) => {
  void Haptics.impactAsync(style).catch((error) => {
    console.error('Failed to trigger haptic feedback:', error);
  });
};

const soundManager = {
  playPop: () => playEffect(require('../assets/sounds/candy_pop.wav')),
  playBlast: () => playEffect(require('../assets/sounds/blast.mp3')),
  playSwap: () => playEffect(require('../assets/sounds/match_pop.mp3')),
  playCombo: () => playEffect(require('../assets/sounds/combo.wav')),
  playSpecialCreate: () => playEffect(require('../assets/sounds/combo.wav'), 0.65),
  playFishFlight: () => playEffect(require('../assets/sounds/match_pop.mp3'), 0.8),
  playFishImpact: () => playEffect(require('../assets/sounds/blast.mp3')),
  playStripedBlast: () => playEffect(require('../assets/sounds/blast.mp3'), 0.8),
  playInvalid: () => playEffect(require('../assets/sounds/invalid_move.wav')),
  playWin: () => playEffect(require('../assets/sounds/win.mp3')),
  playOver: () => playEffect(require('../assets/sounds/over.wav')),
  playBGM: async () => {
    if (bgmStopPromise) await bgmStopPromise;
    if (isMusicMutedState || bgmInstance) return;

    const startPromise =
      bgmStartPromise ??
      (async () => {
        let sound: Audio.Sound | null = null;
        try {
          const created = await Audio.Sound.createAsync(
            require('../assets/sounds/bgm_map.mp3'),
            { isLooping: true, volume: 0.4 * musicVolumeState },
          );
          sound = created.sound;
          bgmInstance = sound;
          await sound.playAsync();
        } catch (error) {
          console.error('Failed to start background music:', error);
          if (sound) {
            if (bgmInstance === sound) bgmInstance = null;
            await sound.unloadAsync().catch((unloadError) => {
              console.error('Failed to unload background music after a playback error:', unloadError);
            });
          }
        }
      })();
    bgmStartPromise = startPromise;
    try {
      await startPromise;
    } finally {
      if (bgmStartPromise === startPromise) bgmStartPromise = null;
    }
  },
  stopBGM: async () => {
    if (bgmStopPromise) return bgmStopPromise;
    if (bgmStartPromise) await bgmStartPromise;

    const sound = bgmInstance;
    bgmInstance = null;
    if (!sound) return;

    const stopPromise = (async () => {
      try {
        await sound.stopAsync();
      } catch (error) {
        console.error('Failed to stop background music:', error);
      }
      try {
        await sound.unloadAsync();
      } catch (error) {
        console.error('Failed to unload background music:', error);
      }
    })();
    bgmStopPromise = stopPromise;
    try {
      await stopPromise;
    } finally {
      if (bgmStopPromise === stopPromise) bgmStopPromise = null;
    }
  },
  toggleMute: async () => {
    isMusicMutedState = !isMusicMutedState;
    if (bgmInstance) {
      try {
        await bgmInstance.setIsMutedAsync(isMusicMutedState);
      } catch (error) {
        reportGameError(error, { action: 'audio.toggle-mute' });
      }
    }
    return isMusicMutedState;
  },
  setMusicMuted: async (muted: boolean) => {
    isMusicMutedState = muted;
    if (bgmInstance) {
      try {
        await bgmInstance.setIsMutedAsync(muted);
      } catch (error) {
        reportGameError(error, { action: 'audio.set-mute' });
      }
    }
    return isMusicMutedState;
  },
  getMuted: () => isMusicMutedState,
  setMusicVolume: (volume: number) => {
    musicVolumeState = Math.max(0, Math.min(1, volume));
    if (bgmInstance) {
      void bgmInstance.setVolumeAsync(0.4 * musicVolumeState).catch((error) => {
        console.error('Failed to update background music volume:', error);
      });
    }
    return musicVolumeState;
  },
  getMusicVolume: () => musicVolumeState,
  setSfxVolume: (volume: number) => {
    soundEffectsVolumeState = Math.max(0, Math.min(1, volume));
    activeEffectSounds.forEach((baseVolume, sound) => {
      void sound.setVolumeAsync(baseVolume * soundEffectsVolumeState).catch((error) => {
        console.error('Failed to update sound effects volume:', error);
      });
    });
    return soundEffectsVolumeState;
  },
  getSfxVolume: () => soundEffectsVolumeState,
};

type VolumeSliderProps = {
  icon: string;
  label: string;
  value: number;
  onValueChange: (value: number) => void;
};

const VolumeSlider = ({ icon, label, value, onValueChange }: VolumeSliderProps) => {
  const trackWidth = useRef(0);
  const updateValue = (locationX: number) => {
    if (trackWidth.current <= 0) return;
    const rawValue = Math.max(0, Math.min(1, locationX / trackWidth.current));
    onValueChange(rawValue < 0.02 ? 0 : rawValue > 0.98 ? 1 : rawValue);
  };

  return (
    <View style={styles.volumeSliderRow}>
      <Text style={styles.volumeSliderIcon}>{icon}</Text>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 1, now: value }}
        onLayout={(event) => {
          trackWidth.current = event.nativeEvent.layout.width;
        }}
        onStartShouldSetResponder={() => true}
        onStartShouldSetResponderCapture={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => updateValue(event.nativeEvent.locationX)}
        onResponderMove={(event) => updateValue(event.nativeEvent.locationX)}
        onResponderTerminationRequest={() => false}
        style={styles.volumeSliderTouchArea}
      >
        <View style={styles.volumeSliderTrack}>
          <View style={[styles.volumeSliderFill, { width: `${value * 100}%` }]} />
          <View style={[styles.volumeSliderThumb, { left: `${value * 100}%` }]} />
        </View>
      </View>
    </View>
  );
};

type ColorBombBolt = {
  id: string;
  color: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  points: { x: number; y: number }[];
};

type ColorBombCrack = {
  id: string;
  index: number;
  x: number;
  y: number;
  color: string;
  progress: Animated.Value;
};

const createColorBombLightningPoints = (
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
) => {
  const deltaX = targetX - startX;
  const deltaY = targetY - startY;
  const distance = Math.hypot(deltaX, deltaY);
  const segmentCount = Math.max(5, Math.min(9, Math.ceil(distance / 80)));
  const normalX = -deltaY / (distance || 1);
  const normalY = deltaX / (distance || 1);
  const jitter = Math.min(20, tileSize * 0.32);

  return Array.from({ length: segmentCount + 1 }, (_, pointIndex) => {
    const progress = pointIndex / segmentCount;
    const offset = pointIndex === 0 || pointIndex === segmentCount
      ? 0
      : (Math.random() * 2 - 1) * jitter;
    return {
      x: startX + deltaX * progress + normalX * offset,
      y: startY + deltaY * progress + normalY * offset,
    };
  });
};

type SpecialCreation =
  | { index: number; type: 'bomb' }
  | { index: number; type: 'fish' | 'striped_h' | 'striped_v'; color: string };

type FlyingFishEffect = {
  id: string;
  sourceIndex: number;
  targetIndex: number;
  color: string;
  progress: Animated.Value;
};

type StripedBeamEffect = {
  id: string;
  direction: 'row' | 'column';
  index: number;
  color: string;
  progress: Animated.Value;
};

type CandyShatterChunk = {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rotation: number;
  progress: Animated.Value;
  width: number;
  height: number;
  color: string;
  edgeColor: string;
  cornerRadii: [number, number, number, number];
};

type ExplosionParticle = {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  rotation: number;
  progress: Animated.Value;
  size: number;
  color: string;
  showBurst?: boolean;
  isGlint?: boolean;
};

const CodeConfettiParticle = React.memo(({ particle }: { particle: ExplosionParticle }) => {
  const progress = particle.progress;
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, particle.dx],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [0, particle.dy * 0.52, particle.dy + particle.size * 2.2],
  });
  const particleOpacity = progress.interpolate({
    inputRange: [0, 0.12, 0.74, 1],
    outputRange: [0, 1, 0.88, 0],
  });
  const particleScale = progress.interpolate({
    inputRange: [0, 0.22, 0.52, 1],
    outputRange: [0.25, 1.22, 0.94, 0.38],
  });
  const ringSize = particle.size * 3.4;

  return (
    <>
      {particle.showBurst ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: particle.x - ringSize / 2,
              top: particle.y - ringSize / 2,
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              borderWidth: Math.max(1.5, particle.size * 0.12),
              borderColor: '#FFFFFF',
              opacity: progress.interpolate({
                inputRange: [0, 0.08, 0.6, 1],
                outputRange: [0, 0.95, 0.48, 0],
              }),
              shadowColor: '#FFE46B',
              shadowOpacity: 0.95,
              shadowRadius: 10,
              elevation: 8,
              transform: [
                {
                  scale: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.28, 2.25],
                  }),
                },
              ],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: particle.x - particle.size,
              top: particle.y - particle.size,
              width: particle.size * 2,
              height: particle.size * 2,
              borderRadius: particle.size,
              backgroundColor: '#FFFFFF',
              opacity: progress.interpolate({
                inputRange: [0, 0.04, 0.16, 0.34, 1],
                outputRange: [0, 1, 0.82, 0, 0],
              }),
              shadowColor: '#FFF4A3',
              shadowOpacity: 1,
              shadowRadius: 12,
              transform: [
                {
                  scale: progress.interpolate({
                    inputRange: [0, 0.08, 0.24, 1],
                    outputRange: [0.2, 1.7, 0.55, 0.3],
                  }),
                },
              ],
            }}
          />
        </>
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: particle.x - particle.size / 2,
          top: particle.y - particle.size / 2,
          width: particle.size,
          height: particle.size,
          opacity: particleOpacity,
          transform: [
            { translateX },
            { translateY },
            {
              rotate: progress.interpolate({
                inputRange: [0, 1],
                outputRange: ['0deg', `${particle.rotation}deg`],
              }),
            },
            { scale: particleScale },
          ],
        }}
      >
        <View
          style={{
            width: particle.isGlint ? particle.size * 0.16 : particle.size * 0.34,
            height: particle.isGlint ? particle.size : particle.size * 0.88,
            alignSelf: 'center',
            borderRadius: particle.size * 0.2,
            backgroundColor: particle.color,
            shadowColor: particle.color,
            shadowOpacity: 0.9,
            shadowRadius: 5,
            elevation: 5,
          }}
        >
          {particle.isGlint ? (
            <View
              style={{
                position: 'absolute',
                left: -particle.size * 0.42,
                top: particle.size * 0.42,
                width: particle.size,
                height: particle.size * 0.16,
                borderRadius: particle.size,
                backgroundColor: '#FFFFFF',
              }}
            />
          ) : (
            <View
              style={{
                position: 'absolute',
                top: 1,
                left: 1,
                width: particle.size * 0.1,
                height: particle.size * 0.28,
                borderRadius: 2,
                backgroundColor: 'rgba(255,255,255,0.86)',
              }}
            />
          )}
        </View>
      </Animated.View>
    </>
  );
});
CodeConfettiParticle.displayName = 'CodeConfettiParticle';

type BoosterType = BoosterRewardKey;
type BoosterCounts = Record<BoosterType, number>;
type PlayerInventory = {
  coins: number;
  boosters: BoosterCounts;
  adsWatchedCount: number;
  processedPurchaseTokens?: string[];
  rewardAdProgress?: RewardAdProgress;
  extraMoves?: number;
  adFreeUntil?: number;
};
type PlayerLives = {
  count: number;
  nextLifeAt: number | null;
};
type RewardAdItemId = 'colorBomb' | 'bomb' | 'hammer' | 'brush' | 'hand';
type RewardAdProgress = Record<RewardAdItemId, number>;
type RewardedAdPurpose = 'free-reward' | 'life-refill' | 'extra-moves' | 'booster';
const REWARD_AD_ITEMS: {
  id: RewardAdItemId;
  title: string;
  amount: string;
  target: number;
  booster: BoosterType;
}[] = [
  { id: 'colorBomb', title: '+1 Color Bomb', amount: 'Color Bomb Booster', target: 5, booster: 'colorBomb' },
  { id: 'bomb', title: '+1 Bomb', amount: 'Bomb Booster', target: 4, booster: 'bomb' },
  { id: 'hammer', title: '+1 Hammer', amount: 'Hammer Booster', target: 3, booster: 'hammer' },
  { id: 'brush', title: '+1 Brush / Paint', amount: 'Brush / Paint Booster', target: 3, booster: 'stripedBrush' },
  { id: 'hand', title: '+1 Hand / Swap', amount: 'Hand / Swap Booster', target: 2, booster: 'hand' },
];
const DEFAULT_REWARD_AD_PROGRESS: RewardAdProgress = {
  colorBomb: 0,
  bomb: 0,
  hammer: 0,
  brush: 0,
  hand: 0,
};
const AnimatedRewardTouchable = Animated.createAnimatedComponent(TouchableOpacity);
type RewardTouchableProps = React.ComponentProps<typeof TouchableOpacity>;
const RewardTouchable = ({ onPressIn, onPressOut, style, ...props }: RewardTouchableProps) => {
  const scale = useRef(new Animated.Value(1)).current;
  const animateScale = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      speed: 28,
      bounciness: 4,
      useNativeDriver: true,
    }).start();
  };
  return (
    <AnimatedRewardTouchable
      {...props}
      style={[style, { transform: [{ scale }] }]}
      onPressIn={(event) => {
        animateScale(0.94);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateScale(1);
        onPressOut?.(event);
      }}
    />
  );
};
const DEFAULT_PLAYER_INVENTORY: PlayerInventory = {
  coins: 150,
  boosters: { hand: 3, bomb: 2, hammer: 5, colorBomb: 0, stripedBrush: 0 },
  adsWatchedCount: 0,
  processedPurchaseTokens: [],
  rewardAdProgress: { ...DEFAULT_REWARD_AD_PROGRESS },
  extraMoves: 0,
  adFreeUntil: 0,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const storedCount = (value: unknown, fallback: number, maximum = 1_000_000) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? Math.min(value, maximum)
    : fallback;

const normalizePlayerLives = (value: PlayerLives, now = Date.now()): PlayerLives => {
  if (value.count >= MAX_LIVES) return { count: MAX_LIVES, nextLifeAt: null };
  const firstLifeAt = value.nextLifeAt ?? now + LIFE_RECHARGE_MS;
  if (now < firstLifeAt) return { count: value.count, nextLifeAt: firstLifeAt };
  const restored = Math.floor((now - firstLifeAt) / LIFE_RECHARGE_MS) + 1;
  const count = Math.min(MAX_LIVES, value.count + restored);
  return {
    count,
    nextLifeAt: count === MAX_LIVES ? null : firstLifeAt + restored * LIFE_RECHARGE_MS,
  };
};

const parsePlayerInventory = (serialized: string | null): PlayerInventory => {
  if (!serialized) {
    return {
      ...DEFAULT_PLAYER_INVENTORY,
      boosters: { ...DEFAULT_PLAYER_INVENTORY.boosters },
      processedPurchaseTokens: [],
      rewardAdProgress: { ...DEFAULT_REWARD_AD_PROGRESS },
    };
  }
  const parsed: unknown = JSON.parse(serialized);
  if (!isRecord(parsed)) throw new Error('Stored player inventory must be an object.');
  const storedBoosters = isRecord(parsed.boosters) ? parsed.boosters : {};
  const storedRewardAdProgress = isRecord(parsed.rewardAdProgress)
    ? parsed.rewardAdProgress
    : {};
  return {
    coins: storedCount(parsed.coins, DEFAULT_PLAYER_INVENTORY.coins),
    boosters: {
      hand: storedCount(storedBoosters.hand, DEFAULT_PLAYER_INVENTORY.boosters.hand),
      bomb: storedCount(storedBoosters.bomb, DEFAULT_PLAYER_INVENTORY.boosters.bomb),
      hammer: storedCount(storedBoosters.hammer, DEFAULT_PLAYER_INVENTORY.boosters.hammer),
      colorBomb: storedCount(storedBoosters.colorBomb, DEFAULT_PLAYER_INVENTORY.boosters.colorBomb),
      stripedBrush: storedCount(
        storedBoosters.stripedBrush,
        DEFAULT_PLAYER_INVENTORY.boosters.stripedBrush,
      ),
    },
    adsWatchedCount: storedCount(parsed.adsWatchedCount, 0, 11),
    processedPurchaseTokens: Array.isArray(parsed.processedPurchaseTokens)
      ? parsed.processedPurchaseTokens.filter(
          (token): token is string => typeof token === 'string',
        ).slice(-500)
      : [],
    rewardAdProgress: {
      colorBomb: storedCount(storedRewardAdProgress.colorBomb, 0, 4),
      bomb: storedCount(storedRewardAdProgress.bomb, 0, 3),
      hammer: storedCount(storedRewardAdProgress.hammer, 0, 2),
      brush: storedCount(storedRewardAdProgress.brush, 0, 2),
      hand: storedCount(storedRewardAdProgress.hand, 0, 1),
    },
    extraMoves: storedCount(parsed.extraMoves, 0),
    adFreeUntil: storedCount(parsed.adFreeUntil, 0, Number.MAX_SAFE_INTEGER),
  };
};
type TargetId = 'crate' | 'collection';
type TargetFlight = {
  id: string;
  targetId: TargetId;
  progress: Animated.Value;
  pop: Animated.Value;
  generation: number;
  source: any;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  arcHeight: number;
  rotation: number;
};

function CandyCharacter({
  size,
  matchSignal,
  cheerSignal,
}: {
  size: number;
  matchSignal: number;
  cheerSignal: number;
}) {
  const breathing = useRef(new Animated.Value(0)).current;
  const blink = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const cheer = useRef(new Animated.Value(0)).current;
  const joyful = useRef(new Animated.Value(0)).current;
  const [sparkle, setSparkle] = useState(false);

  useEffect(() => {
    const idle = Animated.loop(
      Animated.sequence([
        Animated.timing(breathing, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathing, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const blinking = Animated.loop(
      Animated.sequence([
        Animated.delay(2100),
        Animated.timing(blink, { toValue: 1, duration: 90, useNativeDriver: true }),
        Animated.timing(blink, { toValue: 0, duration: 110, useNativeDriver: true }),
      ]),
    );
    idle.start();
    blinking.start();
    return () => {
      idle.stop();
      blinking.stop();
    };
  }, [blink, breathing]);

  useEffect(() => {
    if (matchSignal === 0) return;
    setSparkle(true);
    bounce.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.spring(bounce, {
          toValue: 1,
          speed: 28,
          bounciness: 12,
          useNativeDriver: true,
        }),
        Animated.spring(bounce, {
          toValue: 0,
          speed: 20,
          bounciness: 8,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(joyful, { toValue: 1, duration: 100, useNativeDriver: true }),
        Animated.delay(500),
        Animated.timing(joyful, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]),
    ]).start(() => setSparkle(false));
  }, [bounce, joyful, matchSignal]);

  useEffect(() => {
    if (cheerSignal === 0) return;
    setSparkle(true);
    cheer.setValue(0);
    Animated.sequence([
      Animated.timing(cheer, { toValue: 1, duration: 620, easing: Easing.out(Easing.back(1.7)), useNativeDriver: true }),
      Animated.timing(cheer, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]).start(() => setSparkle(false));
  }, [cheer, cheerSignal]);

  const idleY = breathing.interpolate({ inputRange: [0, 1], outputRange: [1, -1.5] });
  const matchY = bounce.interpolate({ inputRange: [0, 0.45, 1], outputRange: [0, -size * 0.18, 0] });
  const cheerY = cheer.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0, -size * 0.3, size * 0.04, 0] });
  const faceScale = cheer.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [1, 1.16, 1.08, 1] });
  const matchScale = bounce.interpolate({ inputRange: [0, 0.45, 1], outputRange: [1, 1.14, 1] });
  const combinedFaceScale = Animated.multiply(faceScale, matchScale);
  const faceRotate = breathing.interpolate({ inputRange: [0, 1], outputRange: ['-2deg', '2deg'] });
  const eyeScaleY = blink.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 0.12, 1] });
  const happySmile = joyful.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.35] });
  const glowOpacity = Animated.add(
    joyful.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.62] }),
    cheer.interpolate({ inputRange: [0, 1], outputRange: [0, 0.38] }),
  );

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.characterGlow,
          {
            width: size * 1.15,
            height: size * 1.15,
            borderRadius: size,
            opacity: glowOpacity,
            transform: [
              {
                scale: cheer.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.88, 1.3],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.characterHead,
          {
            width: size,
            height: size,
            transform: [
              { translateY: Animated.add(idleY, Animated.add(matchY, cheerY)) },
              { rotate: faceRotate },
              { scale: combinedFaceScale },
            ],
          },
        ]}
      >
        <View style={[styles.characterFace, { width: size * 0.82, height: size * 0.82, borderRadius: size * 0.42 }]}>
          <View style={[styles.characterHair, { width: size * 0.44, height: size * 0.25, top: size * 0.025 }]} />
          <View style={[styles.characterHairDot, { left: size * 0.3, top: size * 0.03, width: size * 0.15, height: size * 0.15, borderRadius: size * 0.1 }]} />
          <View style={[styles.characterEyeRow, { top: size * 0.35, gap: size * 0.14 }]}>
            {[0, 1].map((eye) => (
              <Animated.View
                key={eye}
                style={[
                  styles.characterEye,
                  { width: size * 0.09, height: size * 0.14, borderRadius: size * 0.07, transform: [{ scaleY: eyeScaleY }] },
                ]}
              >
                <View style={[styles.characterEyeGlint, { width: size * 0.035, height: size * 0.035, borderRadius: size * 0.02 }]} />
              </Animated.View>
            ))}
          </View>
          <View style={[styles.characterCheek, styles.characterCheekLeft, { top: size * 0.53, width: size * 0.16, height: size * 0.08, borderRadius: size * 0.1 }]} />
          <View style={[styles.characterCheek, styles.characterCheekRight, { top: size * 0.53, width: size * 0.16, height: size * 0.08, borderRadius: size * 0.1 }]} />
          <Animated.View
            style={[
              styles.characterSmile,
              {
                top: size * 0.52,
                width: size * 0.28,
                height: size * 0.14,
                borderBottomLeftRadius: size * 0.14,
                borderBottomRightRadius: size * 0.14,
                transform: [{ scaleX: happySmile }],
              },
            ]}
          />
        </View>
      </Animated.View>
      {sparkle ? (
        <>
          <Text style={[styles.characterSparkle, { top: size * 0.02, right: size * 0.02, fontSize: size * 0.27 }]}>✦</Text>
          <Text style={[styles.characterSparkle, { bottom: size * 0.12, left: size * 0.02, fontSize: size * 0.2 }]}>✧</Text>
        </>
      ) : null}
    </View>
  );
}

export default function GameScreen() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isLandscape = screenWidth > screenHeight;
  const mapWidth = screenWidth;
  const mapHeight = screenHeight - 85;
  const boosterButtonSize = isLandscape ? 36 : 52;
  const maxBoardTileSize = Math.min(
    128,
    Math.max(76, Math.min(screenWidth / COLS, screenHeight / ROWS)),
  );
  const initialTileSize = Math.floor(
    Math.min(
      maxBoardTileSize,
      screenWidth / (COLS + 0.5),
      screenHeight / (ROWS + 1.5),
    ),
  );
  const insets = useSafeAreaInsets();
  const [boardCellSize, setBoardCellSize] = useState(initialTileSize);
  tileSize = boardCellSize;
  boardWidth = tileSize * COLS;
  boardHeight = tileSize * ROWS;
  const renderedBoardWidth = boardCellSize * COLS;
  const renderedBoardHeight = boardCellSize * ROWS;
  const boardFieldSizeRef = useRef({ width: 0, height: 0 });
  const updateBoardCellSize = (
    width: number,
    height: number,
    reservedHeight: number,
    rows = ROWS,
    cols = COLS,
  ) => {
    if (width <= 24 || height <= reservedHeight + 24) return;
    const nextTileSize = Math.max(
      1,
      Math.floor(
        Math.min(
          maxBoardTileSize,
          (width - 24) / cols,
          (height - reservedHeight - 24) / rows,
        ),
      ),
    );
    tileSize = nextTileSize;
    boardWidth = tileSize * cols;
    boardHeight = tileSize * rows;
    setBoardCellSize((currentSize) =>
      currentSize === nextTileSize ? currentSize : nextTileSize,
    );
  };
  const [isLoading, setIsLoading] = useState(true);
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 2500,
      useNativeDriver: false,
    }).start(() => setIsLoading(false));
  }, [progressAnim]);
  const [screen, setScreen] = useState<'home' | 'game'>('home');
  useEffect(() => {
  if (screen === 'home') {
    soundManager.playBGM();
  } else {
    void soundManager.stopBGM();
  }
}, [screen]);
  const [currentLevel, setCurrentLevel] = useState<number>(1);
  const [highestUnlockedLevel, setHighestUnlockedLevel] = useState<number>(1);
  const [levelProgressLoaded, setLevelProgressLoaded] = useState(false);
  const [debugMapPoints, setDebugMapPoints] = useState<HomeMapDebugPoint[]>(() =>
    HOME_MAP_CONFIGURED_POINTS.map((point) => ({ ...point })),
  );
  const [selectedDebugMapPointId, setSelectedDebugMapPointId] = useState(1);
  const [debugMapEditMode, setDebugMapEditMode] = useState(false);
  const [debugMapPanelExpanded, setDebugMapPanelExpanded] = useState(false);
  const [debugCoordinatesModalVisible, setDebugCoordinatesModalVisible] = useState(false);
  const [debugCoordinatesOutput, setDebugCoordinatesOutput] = useState('');
  const nextDebugMapPointIdRef = useRef(INITIAL_HOME_MAP_LEVEL_COUNT + 1);
  const homeMapScrollRef = useRef<ScrollView | null>(null);
  const initialHomeMapScrollPendingRef = useRef(true);
  const mapScrollOffsetRef = useRef(0);
  const debugMapTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const homeMapPageCount = Math.max(
    HOME_MAP_BACKGROUNDS.length,
    getHomeMapPointForLevel(highestUnlockedLevel).tileFromBottom + 1,
  );
  const orderedDebugMapPoints = useMemo(
    () => [...debugMapPoints].sort((a, b) => a.levelId - b.levelId),
    [debugMapPoints],
  );
  const selectedDebugMapPoint =
    orderedDebugMapPoints.find((point) => point.levelId === selectedDebugMapPointId) ??
    orderedDebugMapPoints[0];
  useEffect(() => {
    if (screen !== 'home') initialHomeMapScrollPendingRef.current = true;
  }, [screen]);
  useEffect(() => {
    setGameErrorContext({ screen, level: currentLevel, action: 'gameplay' });
  }, [currentLevel, screen]);
  const lvlCfg = useMemo(() => generateRuntimeLevel(currentLevel).config, [currentLevel]);
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const activeModalRef = useRef(activeModal);
  const [musicMuted, setMusicMuted] = useState(soundManager.getMuted());
  const [musicVolume, setMusicVolume] = useState(soundManager.getMusicVolume());
  const [sfxVolume, setSfxVolume] = useState(soundManager.getSfxVolume());
  const lastSfxVolume = useRef(sfxVolume || 1);
  const [boardMask, setBoardMask] = useState<number[]>(Array(ROWS * COLS).fill(1));
  const boardMaskRef = useRef<number[]>(Array(ROWS * COLS).fill(1));
  const [board, setBoard] = useState<string[]>([]);
  const candyPoolRef = useRef<string[]>(BASE_CANDIES.slice(0, 4));
  const [shards, setShards] = useState<ExplosionParticle[]>([]);
  const [candyShatterChunks, setCandyShatterChunks] = useState<CandyShatterChunk[]>([]);
  const [burstDots, setBurstDots] = useState<ExplosionParticle[]>([]);
  const burstGenerationRef = useRef(0);
  const shatterGenerationRef = useRef(0);
  const [moves, setMoves] = useState<number>(STARTING_MOVES);
  const [crateCells, setCrateCells] = useState<number[]>([]);
  const [crateTargetRemaining, setCrateTargetRemaining] = useState(0);
  const [collectionRemaining, setCollectionRemaining] = useState(0);
  const [targetHudWidth, setTargetHudWidth] = useState(0);
  const [comboText, setComboText] = useState<string | null>(null);
  const [showSugarCrush, setShowSugarCrush] = useState(false);
  const [score, setScore] = useState(0);
  const [characterMatchSignal, setCharacterMatchSignal] = useState(0);
  const [characterCheerSignal, setCharacterCheerSignal] = useState(0);
  const [targetFlights, setTargetFlights] = useState<TargetFlight[]>([]);
  const targetFlightTimeoutsRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const completedTargetFlightsRef = useRef(new Set<string>());
  const targetFlightSequenceRef = useRef(0);
  const pendingTargetFlightsRef = useRef(0);
  const pendingStableBoardRef = useRef<{ board: string[]; remainingMoves: number } | null>(null);
  const finishStableBoardRef = useRef<(stableBoard: string[], remainingMoves: number) => void>(
    () => {},
  );
  const [boosterCounts, setBoosterCounts] = useState<BoosterCounts>(
    DEFAULT_PLAYER_INVENTORY.boosters,
  );
  const [coins, setCoins] = useState(DEFAULT_PLAYER_INVENTORY.coins);
  const [extraMoves, setExtraMoves] = useState(DEFAULT_PLAYER_INVENTORY.extraMoves ?? 0);
  const [adFreeUntil, setAdFreeUntil] = useState(DEFAULT_PLAYER_INVENTORY.adFreeUntil ?? 0);
  const [boosterShopTarget, setBoosterShopTarget] = useState<BoosterType | null>(null);
  const [forcedInterstitialCount, setForcedInterstitialCount] = useState(0);
  const [showRemoveAdsNudge, setShowRemoveAdsNudge] = useState(false);
  const [rewardAdProgress, setRewardAdProgress] = useState<RewardAdProgress>({
    ...DEFAULT_REWARD_AD_PROGRESS,
  });
  const [activeRewardAdItem, setActiveRewardAdItem] = useState<RewardAdItemId | null>(null);
  const [lives, setLives] = useState(MAX_LIVES);
  const [lifeCountdown, setLifeCountdown] = useState(0);
  const [livesLoaded, setLivesLoaded] = useState(false);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [rewardedAdLoaded, setRewardedAdLoaded] = useState(false);
  const [rewardedAdLoading, setRewardedAdLoading] = useState(false);
  const [rewardedAdShowing, setRewardedAdShowing] = useState(false);
  const [unityAdsInitialized, setUnityAdsInitialized] = useState(false);
  const [unityRewardedAdLoaded, setUnityRewardedAdLoaded] = useState(false);
  const [unityRewardedAdLoading, setUnityRewardedAdLoading] = useState(false);
  const [unityRewardedAdShowing, setUnityRewardedAdShowing] = useState(false);
  const [unityInterstitialAdLoaded, setUnityInterstitialAdLoaded] = useState(false);
  const [levelPlayInitialized, setLevelPlayInitialized] = useState(false);
  const [levelPlayRewardedAdLoaded, setLevelPlayRewardedAdLoaded] = useState(false);
  const [levelPlayRewardedAdLoading, setLevelPlayRewardedAdLoading] = useState(false);
  const [levelPlayRewardedAdShowing, setLevelPlayRewardedAdShowing] = useState(false);
  const [levelPlayInterstitialAdLoaded, setLevelPlayInterstitialAdLoaded] = useState(false);
  const [levelPlayBannerFallback, setLevelPlayBannerFallback] = useState(false);
  const [extraMovesPurchasePending, setExtraMovesPurchasePending] = useState(false);
  const hasRewardedAdReady =
    rewardedAdLoaded || unityRewardedAdLoaded || levelPlayRewardedAdLoaded;
  const isRewardedAdShowing =
    rewardedAdShowing || unityRewardedAdShowing || levelPlayRewardedAdShowing;
  const [rewardedAdError, setRewardedAdError] = useState<string | null>(null);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [activeBooster, setActiveBooster] = useState<BoosterType | null>(null);
  const [handFirstIndex, setHandFirstIndex] = useState<number | null>(null);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [result, setResult] = useState<'win' | 'lose' | null>(null);
  const resultRef = useRef(result);
  useEffect(() => {
    activeModalRef.current = activeModal;
  }, [activeModal]);
  useEffect(() => {
    resultRef.current = result;
  }, [result]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen !== 'game') return false;
      if (activeModal !== null) {
        setActiveModal(null);
        return true;
      }
      if (result !== null) return true;

      setActiveModal('settings');
      return true;
    });

    return () => subscription.remove();
  }, [activeModal, result, screen]);
  useEffect(() => {
    if (Platform.OS !== 'web' || screen !== 'game' || typeof window === 'undefined') return;

    const handleBrowserBack = () => {
      window.history.pushState(window.history.state, '');
      if (activeModalRef.current !== null) {
        activeModalRef.current = null;
        setActiveModal(null);
      } else if (resultRef.current === null) {
        activeModalRef.current = 'settings';
        setActiveModal('settings');
      }
    };

    window.history.pushState(window.history.state, '');
    window.addEventListener('popstate', handleBrowserBack);
    return () => window.removeEventListener('popstate', handleBrowserBack);
  }, [screen]);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [hintedMatchIndices, setHintedMatchIndices] = useState<number[]>([]);
  const [hintActivity, setHintActivity] = useState(0);
  const [colorBombBolts, setColorBombBolts] = useState<ColorBombBolt[]>([]);
  const [flyingFishEffect, setFlyingFishEffect] = useState<FlyingFishEffect | null>(null);
  const [stripedBeamEffects, setStripedBeamEffects] = useState<StripedBeamEffect[]>([]);
  const [colorBombCracks, setColorBombCracks] = useState<ColorBombCrack[]>([]);
  const [spinningBombIndex, setSpinningBombIndex] = useState<number | null>(null);
  const [bombOverlayPosition, setBombOverlayPosition] = useState<{
    x: number;
    y: number;
    liftX: number;
    liftY: number;
  } | null>(null);
  const [supernovaCenter, setSupernovaCenter] = useState<{ x: number; y: number } | null>(null);
  const [showSupernova, setShowSupernova] = useState(false);
  const bombSpinAnim = useRef(new Animated.Value(0)).current;
  const bombRingSpinAnim = useRef(new Animated.Value(0)).current;
  const bombLiftAnim = useRef(new Animated.Value(0)).current;
  const bombHaloAnim = useRef(new Animated.Value(0)).current;
  const bombBlastAnim = useRef(new Animated.Value(0)).current;
  const supernovaAnim = useRef(new Animated.Value(0)).current;
  const screenShakeAnim = useRef(new Animated.Value(0)).current;
  const bombSpinLoop = useRef<Animated.CompositeAnimation | null>(null);
  const bombRingSpinLoop = useRef<Animated.CompositeAnimation | null>(null);
  const bombHaloLoop = useRef<Animated.CompositeAnimation | null>(null);
  const [matchedIndicesState, setMatchedIndicesState] = useState<number[]>([]);
  const [shatteringIndices, setShatteringIndices] = useState<number[]>([]);

  const boardRef = useRef<string[]>([]);
  const candyIdsRef = useRef<string[]>([]);
  const nextCandyIdRef = useRef(0);
  const tileDropAnimsRef = useRef(new Map<string, Animated.Value>());
  const tileSettleAnimsRef = useRef(new Map<string, Animated.Value>());
  const tileMatchAnimsRef = useRef(new Map<string, Animated.Value>());
  const hintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hintLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const hintMoveFinderRef = useRef<
    (currentBoard: string[], blockedCells?: number[]) => number[] | null
  >(() => null);
  const tileInteractionHandlersRef = useRef<TileInteractionHandlers>({
    handleBoardPointerUp: () => {},
  });
  const movesRef = useRef<number>(STARTING_MOVES);
  const crateRef = useRef<number[]>([]);
  const crateHitPointsRef = useRef(new Map<number, number>());
  const objectiveRef = useRef<LevelObjective>('crates');
  const collectionColorRef = useRef('red');
  const collectionRemainingRef = useRef(0);
  const targetBadgeScale = useRef<Record<TargetId, Animated.Value>>({
    crate: new Animated.Value(1),
    collection: new Animated.Value(1),
  }).current;
  const targetCountScale = useRef<Record<TargetId, Animated.Value>>({
    crate: new Animated.Value(1),
    collection: new Animated.Value(1),
  }).current;
  const targetBadgeFlash = useRef<Record<TargetId, Animated.Value>>({
    crate: new Animated.Value(0),
    collection: new Animated.Value(0),
  }).current;
  const sugarCrushStartedRef = useRef(false);
  const cascadeCountRef = useRef(1);
  const comboTextAnim = useRef(new Animated.Value(0)).current;
  const boosterCountsRef = useRef<BoosterCounts>(DEFAULT_PLAYER_INVENTORY.boosters);
  const coinsRef = useRef(DEFAULT_PLAYER_INVENTORY.coins);
  const processedPurchaseTokensRef = useRef<string[]>([]);
  const extraMovesRef = useRef(DEFAULT_PLAYER_INVENTORY.extraMoves ?? 0);
  const adFreeUntilRef = useRef(DEFAULT_PLAYER_INVENTORY.adFreeUntil ?? 0);
  const adsWatchedCountRef = useRef(DEFAULT_PLAYER_INVENTORY.adsWatchedCount);
  const rewardAdProgressRef = useRef<RewardAdProgress>({ ...DEFAULT_REWARD_AD_PROGRESS });
  const rewardAdItemRef = useRef<RewardAdItemId>('colorBomb');
  const boosterRewardTypeRef = useRef<BoosterType>('hammer');
  const livesRef = useRef<PlayerLives>({ count: MAX_LIVES, nextLifeAt: null });
  const lossLifeChargedRef = useRef(false);
  const rewardedAdPurposeRef = useRef<RewardedAdPurpose>('free-reward');
  const inventoryWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const inventoryReadyRef = useRef<{ promise: Promise<void>; resolve: () => void } | null>(null);
  if (inventoryReadyRef.current === null) {
    let resolveInventoryReady = () => {};
    const promise = new Promise<void>((resolve) => {
      resolveInventoryReady = resolve;
    });
    inventoryReadyRef.current = { promise, resolve: resolveInventoryReady };
  }
  const extraMovesPurchasePendingRef = useRef(false);
  const rewardedAdRef = useRef<RewardedAdHandle | null>(null);
  const interstitialAdRef = useRef<InterstitialAdHandle | null>(null);
  const interstitialAdLoadedRef = useRef(false);
  const levelPlayRewardedAdRef = useRef<LevelPlayRewardedAd | null>(null);
  const levelPlayInterstitialAdRef = useRef<LevelPlayInterstitialAd | null>(null);
  const levelPlayMountedRef = useRef(false);
  const levelPlayRewardedLoadInFlightRef = useRef(false);
  const levelPlayInterstitialLoadInFlightRef = useRef(false);
  const levelPlayRewardedRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const levelPlayInterstitialRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const levelPlayBannerRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const levelPlayRewardedLoadRef = useRef<() => void>(() => {});
  const levelPlayInterstitialLoadRef = useRef<() => void>(() => {});
  const pendingLevelPlayRewardedResolveRef = useRef<((shown: boolean) => void) | null>(null);
  const pendingLevelPlayInterstitialResolveRef = useRef<((shown: boolean) => void) | null>(null);
  const levelPlayRewardEarnedRef = useRef(false);
  const activeFullScreenAdRef = useRef<'rewarded' | 'interstitial' | null>(null);
  const pendingInterstitialResolveRef = useRef<((closed: boolean) => void) | null>(null);
  const unityAdsMountedRef = useRef(false);
  const unityRewardedLoadInFlightRef = useRef(false);
  const unityInterstitialLoadInFlightRef = useRef(false);
  const unityRewardedRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unityInterstitialRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const levelCompleteAdStartedRef = useRef(false);
  const rewardProcessingRef = useRef(false);
  const rewardEarnedInCurrentAdRef = useRef(false);
  const activeBoosterRef = useRef<BoosterType | null>(null);
  const gameOverRef = useRef<boolean>(false);
  const touchStartRef = useRef<{ x: number; y: number; index: number } | null>(null);
  const dragPosition = useRef(new Animated.ValueXY()).current;
  const swapPosition = useRef(new Animated.ValueXY()).current;
  const isAnimatingRef = useRef(false);
  const tilePanRespondersRef = useRef<ReturnType<typeof PanResponder.create>[]>([]);
  const handleSwipeMoveRef = useRef<
    (startIndex: number, direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => void
  >(() => {});
  const handleBoosterBoardTapRef = useRef<(index: number) => void>(() => {});
  const spinAnim = useRef(new Animated.Value(0)).current;
  const currentLevelFloat = useRef(new Animated.Value(0)).current;
  const currentLevelPulse = useRef(new Animated.Value(0)).current;
  const scorePulse = useRef(new Animated.Value(1)).current;
  const hintAnimation = useRef(new Animated.Value(0)).current;
  const targetFlightGeneration = useRef(0);
  const specialResolutionGenerationRef = useRef(0);
  const boardAnimationFailsafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repairInterruptedBoardRef = useRef<() => void>(() => {});
  const colorBombResolutionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const colorBombLightningIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const gameRootRef = useRef<View>(null);
  const boardContainerRef = useRef<View>(null);
  const boardGridRef = useRef<View>(null);
  const boardGridBoundsRef = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const targetBadgeRefs = useRef<Partial<Record<TargetId, View>>>({});

  const resetHintIdleTimer = () => {
    if (hintTimeoutRef.current) {
      clearTimeout(hintTimeoutRef.current);
      hintTimeoutRef.current = null;
    }
    hintLoopRef.current?.stop();
    hintLoopRef.current = null;
    hintAnimation.stopAnimation();
    hintAnimation.setValue(0);
    setHintedMatchIndices([]);
    setHintActivity((activity) => activity + 1);
  };

  const finishBoardAnimation = () => {
    isAnimatingRef.current = false;
    if (boardAnimationFailsafeRef.current) {
      clearTimeout(boardAnimationFailsafeRef.current);
      boardAnimationFailsafeRef.current = null;
    }
    resetHintIdleTimer();
  };
  const beginBoardAnimation = () => {
    isAnimatingRef.current = true;
    if (boardAnimationFailsafeRef.current) clearTimeout(boardAnimationFailsafeRef.current);
    boardAnimationFailsafeRef.current = setTimeout(() => {
      console.error('Board animation timed out; clearing transient animation state.');
      specialResolutionGenerationRef.current += 1;
      targetFlightGeneration.current += 1;
      if (colorBombResolutionTimeoutRef.current) {
        clearTimeout(colorBombResolutionTimeoutRef.current);
        colorBombResolutionTimeoutRef.current = null;
      }
      if (colorBombLightningIntervalRef.current) {
        clearInterval(colorBombLightningIntervalRef.current);
        colorBombLightningIntervalRef.current = null;
      }
      dragPosition.stopAnimation();
      swapPosition.stopAnimation();
      dragPosition.setValue({ x: 0, y: 0 });
      swapPosition.setValue({ x: 0, y: 0 });
      tileDropAnimsRef.current.forEach((animation) => {
        animation.stopAnimation();
        animation.setValue(0);
      });
      tileSettleAnimsRef.current.forEach((animation) => {
        animation.stopAnimation();
        animation.setValue(0);
      });
      bombSpinLoop.current?.stop();
      bombSpinLoop.current = null;
      bombRingSpinLoop.current?.stop();
      bombRingSpinLoop.current = null;
      bombHaloLoop.current?.stop();
      bombHaloLoop.current = null;
      bombLiftAnim.stopAnimation();
      bombHaloAnim.stopAnimation();
      bombBlastAnim.stopAnimation();
      supernovaAnim.stopAnimation();
      screenShakeAnim.stopAnimation();
      setDraggedIndex(null);
      setSwapTargetIndex(null);
      setMatchedIndicesState([]);
      setShatteringIndices([]);
      setFlyingFishEffect(null);
      setStripedBeamEffects([]);
      setColorBombBolts([]);
      setColorBombCracks([]);
      setSpinningBombIndex(null);
      setBombOverlayPosition(null);
      setSupernovaCenter(null);
      setShowSupernova(false);
      touchStartRef.current = null;
      repairInterruptedBoard();
      isAnimatingRef.current = false;
      boardAnimationFailsafeRef.current = null;
    }, 8000);
  };
  useEffect(() => () => {
    if (boardAnimationFailsafeRef.current) clearTimeout(boardAnimationFailsafeRef.current);
    if (colorBombResolutionTimeoutRef.current) {
      clearTimeout(colorBombResolutionTimeoutRef.current);
    }
    if (colorBombLightningIntervalRef.current) {
      clearInterval(colorBombLightningIntervalRef.current);
    }
    bombRingSpinLoop.current?.stop();
    targetFlightGeneration.current += 1;
    targetFlightTimeoutsRef.current.forEach((timeout) => clearTimeout(timeout));
    targetFlightTimeoutsRef.current.clear();
  }, []);

  const createCandyId = () => `candy-${++nextCandyIdRef.current}`;
  const getCandyDropAnimation = (candyId: string) => {
    let animation = tileDropAnimsRef.current.get(candyId);
    if (!animation) {
      animation = new Animated.Value(0);
      tileDropAnimsRef.current.set(candyId, animation);
    }
    return animation;
  };
  const getCandySettleAnimation = (candyId: string) => {
    let animation = tileSettleAnimsRef.current.get(candyId);
    if (!animation) {
      animation = new Animated.Value(0);
      tileSettleAnimsRef.current.set(candyId, animation);
    }
    return animation;
  };
  const getCandyMatchAnimation = (candyId: string) => {
    let animation = tileMatchAnimsRef.current.get(candyId);
    if (!animation) {
      animation = new Animated.Value(0);
      tileMatchAnimsRef.current.set(candyId, animation);
    }
    return animation;
  };
  const persistPlayerInventory = useCallback((inventory: PlayerInventory) => {
    const write = inventoryWriteQueueRef.current.then(() =>
      writeGameStorage(PLAYER_INVENTORY_STORAGE_KEY, JSON.stringify(inventory)),
    );
    inventoryWriteQueueRef.current = write.catch((error) => {
      reportGameError(error, { action: 'storage.persist-player-inventory' });
    });
    return write;
  }, []);
  const updatePlayerInventory = useCallback((inventory: PlayerInventory) => {
    const updatedInventory: PlayerInventory = {
      ...inventory,
      processedPurchaseTokens:
        inventory.processedPurchaseTokens ?? processedPurchaseTokensRef.current,
      rewardAdProgress: inventory.rewardAdProgress ?? rewardAdProgressRef.current,
      extraMoves: inventory.extraMoves ?? extraMovesRef.current,
      adFreeUntil: inventory.adFreeUntil ?? adFreeUntilRef.current,
    };
    boosterCountsRef.current = updatedInventory.boosters;
    coinsRef.current = updatedInventory.coins;
    extraMovesRef.current = updatedInventory.extraMoves ?? 0;
    adFreeUntilRef.current = updatedInventory.adFreeUntil ?? 0;
    adsWatchedCountRef.current = updatedInventory.adsWatchedCount;
    processedPurchaseTokensRef.current =
      updatedInventory.processedPurchaseTokens ?? [];
    rewardAdProgressRef.current = updatedInventory.rewardAdProgress ?? {
      ...DEFAULT_REWARD_AD_PROGRESS,
    };
    setBoosterCounts(updatedInventory.boosters);
    setCoins(updatedInventory.coins);
    setExtraMoves(updatedInventory.extraMoves ?? 0);
    setAdFreeUntil(updatedInventory.adFreeUntil ?? 0);
    setRewardAdProgress(rewardAdProgressRef.current);
    return persistPlayerInventory(updatedInventory);
  }, [persistPlayerInventory]);

  const loadUnityRewardedAd = useCallback(() => {
    if (!unityAdsMountedRef.current || unityRewardedLoadInFlightRef.current) return;
    unityRewardedLoadInFlightRef.current = true;
    setUnityRewardedAdLoading(true);
    void loadUnityAd(UNITY_ADS_CONFIG.rewardedPlacementId)
      .then(() => {
        if (unityRewardedRetryTimerRef.current) {
          clearTimeout(unityRewardedRetryTimerRef.current);
          unityRewardedRetryTimerRef.current = null;
        }
        if (unityAdsMountedRef.current) setUnityRewardedAdLoaded(true);
      })
      .catch((error: unknown) => {
        console.error('Failed to load Unity rewarded ad:', error);
        if (!unityAdsMountedRef.current) return;
        setUnityRewardedAdLoaded(false);
        if (!unityRewardedRetryTimerRef.current) {
          unityRewardedRetryTimerRef.current = setTimeout(() => {
            unityRewardedRetryTimerRef.current = null;
            loadUnityRewardedAd();
          }, UNITY_AD_RETRY_DELAY_MS);
        }
      })
      .finally(() => {
        unityRewardedLoadInFlightRef.current = false;
        if (unityAdsMountedRef.current) setUnityRewardedAdLoading(false);
      });
  }, []);

  const loadUnityInterstitialAd = useCallback(() => {
    if (!unityAdsMountedRef.current || unityInterstitialLoadInFlightRef.current) return;
    unityInterstitialLoadInFlightRef.current = true;
    void loadUnityAd(UNITY_ADS_CONFIG.interstitialPlacementId)
      .then(() => {
        if (unityInterstitialRetryTimerRef.current) {
          clearTimeout(unityInterstitialRetryTimerRef.current);
          unityInterstitialRetryTimerRef.current = null;
        }
        if (unityAdsMountedRef.current) setUnityInterstitialAdLoaded(true);
      })
      .catch((error: unknown) => {
        console.error('Failed to load Unity interstitial:', error);
        if (!unityAdsMountedRef.current) return;
        setUnityInterstitialAdLoaded(false);
        if (!unityInterstitialRetryTimerRef.current) {
          unityInterstitialRetryTimerRef.current = setTimeout(() => {
            unityInterstitialRetryTimerRef.current = null;
            loadUnityInterstitialAd();
          }, UNITY_AD_RETRY_DELAY_MS);
        }
      })
      .finally(() => {
        unityInterstitialLoadInFlightRef.current = false;
      });
  }, []);

  const scheduleLevelPlayRewardedRetry = useCallback(() => {
    if (!levelPlayMountedRef.current || levelPlayRewardedRetryTimerRef.current) return;
    levelPlayRewardedRetryTimerRef.current = setTimeout(() => {
      levelPlayRewardedRetryTimerRef.current = null;
      levelPlayRewardedLoadRef.current();
    }, UNITY_AD_RETRY_DELAY_MS);
  }, []);

  const loadLevelPlayRewardedAd = useCallback(() => {
    const ad = levelPlayRewardedAdRef.current;
    if (
      !levelPlayMountedRef.current ||
      !ad ||
      levelPlayRewardedLoadInFlightRef.current
    ) return;
    levelPlayRewardedLoadInFlightRef.current = true;
    setLevelPlayRewardedAdLoading(true);
    void Promise.resolve()
      .then(() => ad.loadAd())
      .catch((error: unknown) => {
        console.error('Failed to load LevelPlay rewarded ad:', error);
        levelPlayRewardedLoadInFlightRef.current = false;
        if (!levelPlayMountedRef.current) return;
        setLevelPlayRewardedAdLoaded(false);
        setLevelPlayRewardedAdLoading(false);
        scheduleLevelPlayRewardedRetry();
      });
  }, [scheduleLevelPlayRewardedRetry]);
  levelPlayRewardedLoadRef.current = loadLevelPlayRewardedAd;

  const scheduleLevelPlayInterstitialRetry = useCallback(() => {
    if (!levelPlayMountedRef.current || levelPlayInterstitialRetryTimerRef.current) return;
    levelPlayInterstitialRetryTimerRef.current = setTimeout(() => {
      levelPlayInterstitialRetryTimerRef.current = null;
      levelPlayInterstitialLoadRef.current();
    }, UNITY_AD_RETRY_DELAY_MS);
  }, []);

  const loadLevelPlayInterstitialAd = useCallback(() => {
    const ad = levelPlayInterstitialAdRef.current;
    if (
      !levelPlayMountedRef.current ||
      !ad ||
      levelPlayInterstitialLoadInFlightRef.current
    ) return;
    levelPlayInterstitialLoadInFlightRef.current = true;
    void Promise.resolve()
      .then(() => ad.loadAd())
      .catch((error: unknown) => {
        console.error('Failed to load LevelPlay interstitial:', error);
        levelPlayInterstitialLoadInFlightRef.current = false;
        if (!levelPlayMountedRef.current) return;
        setLevelPlayInterstitialAdLoaded(false);
        scheduleLevelPlayInterstitialRetry();
      });
  }, [scheduleLevelPlayInterstitialRetry]);
  levelPlayInterstitialLoadRef.current = loadLevelPlayInterstitialAd;

  const handleLevelPlayBannerLoaded = useCallback(() => {
    if (levelPlayBannerRetryTimerRef.current) {
      clearTimeout(levelPlayBannerRetryTimerRef.current);
      levelPlayBannerRetryTimerRef.current = null;
    }
    setLevelPlayBannerFallback(false);
  }, []);

  const handleLevelPlayBannerFailed = useCallback((error: unknown) => {
    console.error('Failed to load LevelPlay banner:', error);
    setLevelPlayBannerFallback(true);
    if (!levelPlayMountedRef.current || levelPlayBannerRetryTimerRef.current) return;
    levelPlayBannerRetryTimerRef.current = setTimeout(() => {
      levelPlayBannerRetryTimerRef.current = null;
      setLevelPlayBannerFallback(false);
    }, UNITY_AD_RETRY_DELAY_MS);
  }, []);

  const grantPurchasedProduct = useCallback(async (
    product: IapProduct,
    purchaseToken: string,
  ) => {
    await inventoryReadyRef.current?.promise;
    if (processedPurchaseTokensRef.current.includes(purchaseToken)) {
      await persistPlayerInventory({
        coins: coinsRef.current,
        boosters: boosterCountsRef.current,
        adsWatchedCount: adsWatchedCountRef.current,
        processedPurchaseTokens: processedPurchaseTokensRef.current,
        rewardAdProgress: rewardAdProgressRef.current,
        extraMoves: extraMovesRef.current,
        adFreeUntil: adFreeUntilRef.current,
      });
      return;
    }
    const boosters = { ...boosterCountsRef.current };
    Object.entries(product.boosters).forEach(([key, amount]) => {
      const booster = key as BoosterType;
      boosters[booster] += amount ?? 0;
    });
    const subscriptionUntil = product.subscriptionDays
      ? Math.max(Date.now(), adFreeUntilRef.current) + product.subscriptionDays * 24 * 60 * 60 * 1000
      : adFreeUntilRef.current;
    await updatePlayerInventory({
      coins: coinsRef.current + product.coins,
      boosters,
      adsWatchedCount: adsWatchedCountRef.current,
      processedPurchaseTokens: [
        ...processedPurchaseTokensRef.current,
        purchaseToken,
      ].slice(-500),
      extraMoves: extraMovesRef.current + (product.extraMoves ?? 0),
      adFreeUntil: subscriptionUntil,
    });
    if (product.subscriptionDays) {
      setShowRemoveAdsNudge(false);
      setForcedInterstitialCount(0);
      void writeGameStorage(FORCED_INTERSTITIALS_STORAGE_KEY, '0').catch((error) => {
        console.error('Failed to reset forced interstitial count after ad-free purchase:', error);
      });
    }
  }, [persistPlayerInventory, updatePlayerInventory]);
  const purchaseFlow = usePurchase(grantPurchasedProduct);

  const persistLives = useCallback((value: PlayerLives) => {
    livesRef.current = value;
    setLives(value.count);
    setLifeCountdown(
      value.nextLifeAt === null ? 0 : Math.max(0, Math.ceil((value.nextLifeAt - Date.now()) / 1000)),
    );
    writeGameStorage(PLAYER_LIVES_STORAGE_KEY, JSON.stringify(value)).catch((error) => {
      console.error('Failed to persist player lives:', error);
    });
  }, []);

  const creditOneLifeFromAd = () => {
    const now = Date.now();
    const currentLives = normalizePlayerLives(livesRef.current, now);
    const count = Math.min(MAX_LIVES, currentLives.count + 1);
    persistLives({
      count,
      nextLifeAt: count === MAX_LIVES
        ? null
        : currentLives.nextLifeAt ?? now + LIFE_RECHARGE_MS,
    });
    setRewardToast('+1 life earned!');
  };

  const continueWithExtraMoves = () => {
    const updatedMoves = movesRef.current + EXTRA_MOVES_AMOUNT;
    movesRef.current = updatedMoves;
    setMoves(updatedMoves);
    gameOverRef.current = false;
    setGameOver(false);
    setResult(null);
  };

  const chargeLifeForLoss = useCallback(() => {
    if (lossLifeChargedRef.current) return;
    lossLifeChargedRef.current = true;
    const now = Date.now();
    const currentLives = normalizePlayerLives(livesRef.current, now);
    if (currentLives.count > 0) {
      const count = currentLives.count - 1;
      persistLives({
        count,
        nextLifeAt: currentLives.nextLifeAt ?? now + LIFE_RECHARGE_MS,
      });
    }
  }, [persistLives]);

  const handleEarnedReward = async () => {
    if (rewardProcessingRef.current) return;
    rewardProcessingRef.current = true;
    if (rewardedAdPurposeRef.current === 'life-refill') {
      creditOneLifeFromAd();
      rewardProcessingRef.current = false;
      return;
    }
    if (rewardedAdPurposeRef.current === 'extra-moves') {
      continueWithExtraMoves();
      rewardProcessingRef.current = false;
      return;
    }
    if (rewardedAdPurposeRef.current === 'booster') {
      const booster = boosterRewardTypeRef.current;
      try {
        await updatePlayerInventory({
          coins: coinsRef.current,
          boosters: {
            ...boosterCountsRef.current,
            [booster]: boosterCountsRef.current[booster] + 1,
          },
          adsWatchedCount: adsWatchedCountRef.current,
        });
        setRewardToast(`Free ${booster} booster earned!`);
        activeBoosterRef.current = booster;
        setActiveBooster(booster);
        setActiveModal(null);
      } catch (error) {
        console.error('Rewarded booster was earned, but inventory could not be saved:', error);
        setRewardToast('Reward earned, but saving failed. Please keep the app open and try again.');
      } finally {
        rewardProcessingRef.current = false;
      }
      return;
    }
    const rewardItem = REWARD_AD_ITEMS.find(({ id }) => id === rewardAdItemRef.current);
    if (!rewardItem) {
      rewardProcessingRef.current = false;
      throw new Error(`Unknown rewarded-ad item: ${rewardAdItemRef.current}`);
    }
    const nextProgress = { ...rewardAdProgressRef.current };
    const nextCount = nextProgress[rewardItem.id] + 1;
    const completed = nextCount >= rewardItem.target;
    nextProgress[rewardItem.id] = completed ? 0 : nextCount;
    const nextInventory: PlayerInventory = {
      coins: coinsRef.current,
      boosters: { ...boosterCountsRef.current },
      adsWatchedCount: adsWatchedCountRef.current,
      rewardAdProgress: nextProgress,
    };
    if (completed) {
      nextInventory.boosters[rewardItem.booster] += 1;
    }
    const rewardMessage = completed
      ? `+1 ${rewardItem.amount.replace(' Booster', '')} Added!`
      : `${rewardItem.title}: ${nextCount} / ${rewardItem.target} Ads`;

    try {
      await updatePlayerInventory(nextInventory);
      setRewardToast(rewardMessage);
    } catch (error) {
      console.error('Reward was earned, but inventory could not be saved:', error);
      setRewardToast('Reward earned, but saving failed. Please keep the app open and try again.');
    } finally {
      rewardProcessingRef.current = false;
    }
  };
  const handleEarnedRewardRef = useRef(handleEarnedReward);
  useEffect(() => {
    handleEarnedRewardRef.current = handleEarnedReward;
  });
  const handleEarnedRewardSafely = () => {
    void handleEarnedRewardRef.current().catch((error: unknown) => {
      rewardProcessingRef.current = false;
      console.error('Failed to process an earned ad reward:', error);
      setRewardToast('Reward was earned, but saving failed. Please keep the app open and try again.');
    });
  };

  const showLevelPlayRewardedAd = async () => {
    const ad = levelPlayRewardedAdRef.current;
    if (!ad || !levelPlayRewardedAdLoaded) return false;
    try {
      if (!(await ad.isAdReady())) {
        setLevelPlayRewardedAdLoaded(false);
        loadLevelPlayRewardedAd();
        return false;
      }
    } catch (error) {
      console.error('Could not check LevelPlay rewarded ad readiness:', error);
      setLevelPlayRewardedAdLoaded(false);
      loadLevelPlayRewardedAd();
      return false;
    }

    setLevelPlayRewardedAdLoaded(false);
    setLevelPlayRewardedAdShowing(true);
    levelPlayRewardEarnedRef.current = false;
    return new Promise<boolean>((resolve) => {
      pendingLevelPlayRewardedResolveRef.current = resolve;
      void ad.showAd().catch((error: unknown) => {
        console.error('Failed to show LevelPlay rewarded ad:', error);
        setLevelPlayRewardedAdShowing(false);
        loadLevelPlayRewardedAd();
        const finish = pendingLevelPlayRewardedResolveRef.current;
        pendingLevelPlayRewardedResolveRef.current = null;
        finish?.(false);
      });
    });
  };

  const showRewardedAd = async () => {
    if (activeFullScreenAdRef.current || isRewardedAdShowing) return;
    activeFullScreenAdRef.current = 'rewarded';
    setRewardToast(null);
    setRewardedAdError(null);
    try {
      if (levelPlayRewardedAdLoaded) {
        const shown = await showLevelPlayRewardedAd();
        if (shown) return;
      }
      if (unityRewardedAdLoaded && !unityRewardedAdShowing) {
        rewardEarnedInCurrentAdRef.current = false;
        setUnityRewardedAdLoaded(false);
        setUnityRewardedAdShowing(true);
        try {
          const completed = await showUnityAd(UNITY_ADS_CONFIG.rewardedPlacementId);
          loadUnityRewardedAd();
          if (completed) {
            rewardEarnedInCurrentAdRef.current = true;
            await handleEarnedRewardRef.current();
          } else {
            setRewardToast(
              rewardedAdPurposeRef.current === 'life-refill'
                ? 'Ad not completed. Your lives were not refilled.'
                : 'No reward this time. Complete the next ad to earn progress.',
            );
          }
        } catch (error) {
          console.error('Failed to show Unity rewarded ad:', error);
          loadUnityRewardedAd();
          setRewardedAdError('Could not show the ad. Please try again.');
        } finally {
          rewardEarnedInCurrentAdRef.current = false;
          setUnityRewardedAdShowing(false);
        }
        return;
      }

      const ad = rewardedAdRef.current;
      if (!ad || !rewardedAdLoaded || rewardedAdShowing) return;
      rewardEarnedInCurrentAdRef.current = false;
      setRewardedAdLoaded(false);
      setRewardedAdShowing(true);
      try {
        await ad.show();
      } catch (error) {
        console.error('Failed to show rewarded ad:', error);
        setRewardedAdShowing(false);
        setRewardedAdError('Could not show the ad. Please try again.');
        setRewardedAdLoading(true);
        try {
          ad.load();
        } catch (loadError) {
          console.error('Failed to reload rewarded ad after show error:', loadError);
          setRewardedAdLoading(false);
        }
      }
    } finally {
      activeFullScreenAdRef.current = null;
    }
  };
  const watchFreeReward = async (itemId: RewardAdItemId) => {
    if (activeFullScreenAdRef.current || !hasRewardedAdReady || !inventoryLoaded) return;
    rewardAdItemRef.current = itemId;
    rewardedAdPurposeRef.current = 'free-reward';
    setActiveRewardAdItem(itemId);
    try {
      await showRewardedAd();
    } finally {
      setActiveRewardAdItem(null);
    }
  };
  const retryRewardedAdLoad = () => {
    setRewardedAdError(null);
    if (rewardedAdRef.current) {
      setRewardedAdLoading(true);
      try {
        rewardedAdRef.current.load();
      } catch (error) {
        console.error('Failed to retry rewarded ad load:', error);
        setRewardedAdLoading(false);
        setRewardedAdError('Could not load a rewarded ad. Please try again later.');
      }
    }
    if (unityAdsInitialized) loadUnityRewardedAd();
    if (levelPlayRewardedAdRef.current) loadLevelPlayRewardedAd();
  };

  const showLevelCompleteInterstitial = () => {
    const ad = interstitialAdRef.current;
    if (!ad || !interstitialAdLoadedRef.current || pendingInterstitialResolveRef.current) {
      return Promise.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      pendingInterstitialResolveRef.current = resolve;
      const handleShowError = (error: unknown) => {
        console.error('Failed to show level-complete interstitial:', error);
        interstitialAdLoadedRef.current = false;
        try {
          ad.load();
        } catch (loadError) {
          console.error('Failed to reload interstitial after show error:', loadError);
        }
        const finish = pendingInterstitialResolveRef.current;
        pendingInterstitialResolveRef.current = null;
        finish?.(false);
      };
      try {
        void ad.show().catch(handleShowError);
      } catch (error) {
        handleShowError(error);
      }
    });
  };

  const recordForcedInterstitial = () => {
    const nextCount = forcedInterstitialCount + 1;
    setForcedInterstitialCount(nextCount);
    void writeGameStorage(FORCED_INTERSTITIALS_STORAGE_KEY, String(nextCount)).catch((error) => {
      console.error('Failed to persist forced interstitial count:', error);
    });
    if (nextCount >= 3) setShowRemoveAdsNudge(true);
  };

  const showLevelPlayInterstitialAd = async () => {
    const ad = levelPlayInterstitialAdRef.current;
    if (!ad || !levelPlayInterstitialAdLoaded) return false;
    try {
      if (!(await ad.isAdReady())) {
        setLevelPlayInterstitialAdLoaded(false);
        loadLevelPlayInterstitialAd();
        return false;
      }
    } catch (error) {
      console.error('Could not check LevelPlay interstitial readiness:', error);
      setLevelPlayInterstitialAdLoaded(false);
      loadLevelPlayInterstitialAd();
      return false;
    }

    setLevelPlayInterstitialAdLoaded(false);
    return new Promise<boolean>((resolve) => {
      pendingLevelPlayInterstitialResolveRef.current = resolve;
      void ad.showAd().catch((error: unknown) => {
        console.error('Failed to show LevelPlay interstitial:', error);
        loadLevelPlayInterstitialAd();
        const finish = pendingLevelPlayInterstitialResolveRef.current;
        pendingLevelPlayInterstitialResolveRef.current = null;
        finish?.(false);
      });
    });
  };

  const showTransitionInterstitial = async () => {
    if (
      !inventoryLoaded ||
      adFreeUntilRef.current > Date.now() ||
      activeFullScreenAdRef.current ||
      isRewardedAdShowing
    ) return false;
    activeFullScreenAdRef.current = 'interstitial';
    try {
      if (levelPlayInterstitialAdLoaded) {
        const shown = await showLevelPlayInterstitialAd();
        if (shown) {
          recordForcedInterstitial();
          return true;
        }
      }

      if (unityInterstitialAdLoaded) {
        setUnityInterstitialAdLoaded(false);
        try {
          await showUnityAd(UNITY_ADS_CONFIG.interstitialPlacementId);
          loadUnityInterstitialAd();
          recordForcedInterstitial();
          return true;
        } catch (error) {
          console.error('Failed to show Unity level-complete interstitial:', error);
          loadUnityInterstitialAd();
        }
      }

      const shown = await showLevelCompleteInterstitial();
      if (shown) recordForcedInterstitial();
      return shown;
    } finally {
      activeFullScreenAdRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    unityAdsMountedRef.current = true;
    if (Platform.OS !== 'android' || !isUnityAdsAvailable()) {
      return () => {
        cancelled = true;
        unityAdsMountedRef.current = false;
      };
    }

    void initializeUnityAds()
      .then((initialized) => {
        if (!initialized || cancelled) return;
        setUnityAdsInitialized(true);
        loadUnityRewardedAd();
        loadUnityInterstitialAd();
      })
      .catch((error: unknown) => {
        if (!cancelled) console.error('Failed to initialize Unity Ads:', error);
      });

    return () => {
      cancelled = true;
      unityAdsMountedRef.current = false;
      if (unityRewardedRetryTimerRef.current) {
        clearTimeout(unityRewardedRetryTimerRef.current);
        unityRewardedRetryTimerRef.current = null;
      }
      if (unityInterstitialRetryTimerRef.current) {
        clearTimeout(unityInterstitialRetryTimerRef.current);
        unityInterstitialRetryTimerRef.current = null;
      }
    };
  }, [loadUnityInterstitialAd, loadUnityRewardedAd]);

  useEffect(() => {
    let cancelled = false;
    levelPlayMountedRef.current = true;
    if (Platform.OS !== 'android' || !isLevelPlayConfigured()) {
      return () => {
        cancelled = true;
        levelPlayMountedRef.current = false;
      };
    }

    void initializeLevelPlay()
      .then((initialized) => {
        if (!initialized || cancelled) return;

        const rewardedAd = createLevelPlayRewardedAd(
          LEVELPLAY_ADS_CONFIG.rewardedAdUnitId,
        );
        const interstitialAd = createLevelPlayInterstitialAd(
          LEVELPLAY_ADS_CONFIG.interstitialAdUnitId,
        );
        if (!rewardedAd || !interstitialAd) {
          throw new Error('LevelPlay ad units are unavailable on this platform.');
        }
        levelPlayRewardedAdRef.current = rewardedAd;
        levelPlayInterstitialAdRef.current = interstitialAd;

        rewardedAd.setListener({
          onAdLoaded: () => {
            levelPlayRewardedLoadInFlightRef.current = false;
            if (levelPlayRewardedRetryTimerRef.current) {
              clearTimeout(levelPlayRewardedRetryTimerRef.current);
              levelPlayRewardedRetryTimerRef.current = null;
            }
            setLevelPlayRewardedAdLoaded(true);
            setLevelPlayRewardedAdLoading(false);
          },
          onAdLoadFailed: (error) => {
            console.error('LevelPlay rewarded load failed:', error);
            levelPlayRewardedLoadInFlightRef.current = false;
            setLevelPlayRewardedAdLoaded(false);
            setLevelPlayRewardedAdLoading(false);
            scheduleLevelPlayRewardedRetry();
          },
          onAdDisplayed: () => setLevelPlayRewardedAdShowing(true),
          onAdDisplayFailed: (error) => {
            console.error('LevelPlay rewarded display failed:', error);
            setLevelPlayRewardedAdShowing(false);
            loadLevelPlayRewardedAd();
            const finish = pendingLevelPlayRewardedResolveRef.current;
            pendingLevelPlayRewardedResolveRef.current = null;
            finish?.(false);
          },
          onAdClosed: () => {
            setLevelPlayRewardedAdShowing(false);
            loadLevelPlayRewardedAd();
            const finish = pendingLevelPlayRewardedResolveRef.current;
            pendingLevelPlayRewardedResolveRef.current = null;
            finish?.(true);
          },
          onAdRewarded: () => {
            if (levelPlayRewardEarnedRef.current) return;
            levelPlayRewardEarnedRef.current = true;
            handleEarnedRewardSafely();
          },
        });

        interstitialAd.setListener({
          onAdLoaded: () => {
            levelPlayInterstitialLoadInFlightRef.current = false;
            if (levelPlayInterstitialRetryTimerRef.current) {
              clearTimeout(levelPlayInterstitialRetryTimerRef.current);
              levelPlayInterstitialRetryTimerRef.current = null;
            }
            setLevelPlayInterstitialAdLoaded(true);
          },
          onAdLoadFailed: (error) => {
            console.error('LevelPlay interstitial load failed:', error);
            levelPlayInterstitialLoadInFlightRef.current = false;
            setLevelPlayInterstitialAdLoaded(false);
            scheduleLevelPlayInterstitialRetry();
          },
          onAdDisplayed: () => {},
          onAdDisplayFailed: (error) => {
            console.error('LevelPlay interstitial display failed:', error);
            loadLevelPlayInterstitialAd();
            const finish = pendingLevelPlayInterstitialResolveRef.current;
            pendingLevelPlayInterstitialResolveRef.current = null;
            finish?.(false);
          },
          onAdClosed: () => {
            loadLevelPlayInterstitialAd();
            const finish = pendingLevelPlayInterstitialResolveRef.current;
            pendingLevelPlayInterstitialResolveRef.current = null;
            finish?.(true);
          },
        });

        setLevelPlayInitialized(true);
        loadLevelPlayRewardedAd();
        loadLevelPlayInterstitialAd();
      })
      .catch((error: unknown) => {
        if (!cancelled) console.error('Failed to initialize LevelPlay:', error);
      });

    return () => {
      cancelled = true;
      levelPlayMountedRef.current = false;
      [
        levelPlayRewardedRetryTimerRef,
        levelPlayInterstitialRetryTimerRef,
        levelPlayBannerRetryTimerRef,
      ].forEach((timerRef) => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = null;
      });
      const finishRewarded = pendingLevelPlayRewardedResolveRef.current;
      pendingLevelPlayRewardedResolveRef.current = null;
      finishRewarded?.(false);
      const finishInterstitial = pendingLevelPlayInterstitialResolveRef.current;
      pendingLevelPlayInterstitialResolveRef.current = null;
      finishInterstitial?.(false);
      const rewardedAd = levelPlayRewardedAdRef.current;
      const interstitialAd = levelPlayInterstitialAdRef.current;
      levelPlayRewardedAdRef.current = null;
      levelPlayInterstitialAdRef.current = null;
      if (rewardedAd) {
        void rewardedAd.remove().catch((error: unknown) => {
          console.error('Failed to remove LevelPlay rewarded ad:', error);
        });
      }
      if (interstitialAd) {
        void interstitialAd.remove().catch((error: unknown) => {
          console.error('Failed to remove LevelPlay interstitial:', error);
        });
      }
    };
  }, [
    loadLevelPlayInterstitialAd,
    loadLevelPlayRewardedAd,
    scheduleLevelPlayInterstitialRetry,
    scheduleLevelPlayRewardedRetry,
  ]);

  useEffect(() => {
    let cancelled = false;
    const restorePlayerInventory = async () => {
      try {
        const inventory = parsePlayerInventory(
          await readGameStorage(PLAYER_INVENTORY_STORAGE_KEY),
        );
        if (cancelled) return;
        boosterCountsRef.current = inventory.boosters;
        coinsRef.current = inventory.coins;
        processedPurchaseTokensRef.current = inventory.processedPurchaseTokens ?? [];
        extraMovesRef.current = inventory.extraMoves ?? 0;
        adFreeUntilRef.current = inventory.adFreeUntil ?? 0;
        adsWatchedCountRef.current = inventory.adsWatchedCount;
        rewardAdProgressRef.current = inventory.rewardAdProgress ?? {
          ...DEFAULT_REWARD_AD_PROGRESS,
        };
        setBoosterCounts(inventory.boosters);
        setCoins(inventory.coins);
        setExtraMoves(inventory.extraMoves ?? 0);
        setAdFreeUntil(inventory.adFreeUntil ?? 0);
        setRewardAdProgress(rewardAdProgressRef.current);
      } catch (error) {
        console.error('Failed to restore player inventory:', error);
      } finally {
        if (!cancelled) setInventoryLoaded(true);
        inventoryReadyRef.current?.resolve();
      }
    };

    void restorePlayerInventory();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    readGameStorage(FORCED_INTERSTITIALS_STORAGE_KEY)
      .then((stored) => {
        const count = stored === null ? 0 : Number(stored);
        if (cancelled || !Number.isSafeInteger(count) || count < 0) return;
        setForcedInterstitialCount(count);
        if (count >= 3 && adFreeUntilRef.current <= Date.now()) {
          setShowRemoveAdsNudge(true);
        }
      })
      .catch((error) => console.error('Failed to restore forced interstitial count:', error));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const restoreLives = async () => {
      try {
        const serialized = await readGameStorage(PLAYER_LIVES_STORAGE_KEY);
        let restored: PlayerLives = { count: MAX_LIVES, nextLifeAt: null };
        if (serialized) {
          const parsed: unknown = JSON.parse(serialized);
          if (!isRecord(parsed)) throw new Error('Stored player lives must be an object.');
          restored = normalizePlayerLives({
            count: storedCount(parsed.count, MAX_LIVES, MAX_LIVES),
            nextLifeAt:
              typeof parsed.nextLifeAt === 'number' && Number.isFinite(parsed.nextLifeAt)
                ? parsed.nextLifeAt
                : null,
          });
        }
        if (cancelled) return;
        livesRef.current = restored;
        setLives(restored.count);
        setLifeCountdown(
          restored.nextLifeAt === null
            ? 0
            : Math.max(0, Math.ceil((restored.nextLifeAt - Date.now()) / 1000)),
        );
        if (serialized && restored.nextLifeAt !== JSON.parse(serialized).nextLifeAt) {
          await writeGameStorage(PLAYER_LIVES_STORAGE_KEY, JSON.stringify(restored));
        }
      } catch (error) {
        console.error('Failed to restore player lives:', error);
      } finally {
        if (!cancelled) setLivesLoaded(true);
      }
    };
    void restoreLives();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!livesLoaded) return;
    const interval = setInterval(() => {
      const current = livesRef.current;
      const updated = normalizePlayerLives(current);
      if (updated.count !== current.count || updated.nextLifeAt !== current.nextLifeAt) {
        persistLives(updated);
      } else if (updated.nextLifeAt !== null) {
        setLifeCountdown(Math.max(0, Math.ceil((updated.nextLifeAt - Date.now()) / 1000)));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [livesLoaded, persistLives]);

  useEffect(() => {
    let cancelled = false;
    const unsubscribers: (() => void)[] = [];
    let rewardedRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let interstitialRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let rewardedAd: RewardedAdHandle | null = null;
    let interstitialAd: InterstitialAdHandle | null = null;

    if (Platform.OS !== 'android') {
      setRewardedAdLoading(false);
      setRewardedAdError('Production ads are currently configured for Android only.');
      return () => {};
    }

    const rewardedAdUnitId = getRewardedAdUnitId();
    const interstitialAdUnitId = getInterstitialAdUnitId();
    if (!rewardedAdUnitId || !interstitialAdUnitId) {
      setRewardedAdLoading(false);
      setRewardedAdError('Production rewarded ads are not configured.');
      return () => {};
    }

    setRewardedAdLoading(true);
    setRewardedAdError(null);

    const scheduleRewardedRetry = () => {
      if (cancelled || rewardedRetryTimer) return;
      rewardedRetryTimer = setTimeout(() => {
        rewardedRetryTimer = null;
        loadRewardedAd();
      }, 5000);
    };
    const loadRewardedAd = () => {
      if (cancelled || !rewardedAd) return;
      setRewardedAdLoading(true);
      try {
        rewardedAd.load();
      } catch (error) {
        console.error('Failed to preload rewarded ad:', error);
        setRewardedAdLoading(false);
        setRewardedAdError('Rewarded ad unavailable. Retrying automatically.');
        scheduleRewardedRetry();
      }
    };
    const scheduleInterstitialRetry = () => {
      if (cancelled || interstitialRetryTimer) return;
      interstitialRetryTimer = setTimeout(() => {
        interstitialRetryTimer = null;
        loadInterstitialAd();
      }, 5000);
    };
    const loadInterstitialAd = () => {
      if (cancelled || !interstitialAd) return;
      try {
        interstitialAd.load();
      } catch (error) {
        console.error('Failed to preload interstitial ad:', error);
        scheduleInterstitialRetry();
      }
    };

    void initializeMobileAds()
      .then((initialized) => {
        if (cancelled) return;
        if (!initialized) {
          setRewardedAdLoading(false);
          setRewardedAdError('Google Mobile Ads is unavailable in this app environment.');
          return;
        }
        rewardedAd = createRewardedAd(rewardedAdUnitId);
        interstitialAd = createInterstitialAd(interstitialAdUnitId);
        if (!rewardedAd || !interstitialAd) {
          setRewardedAdLoading(false);
          setRewardedAdError('Google Mobile Ads is unavailable on this platform.');
          return;
        }
        rewardedAdRef.current = rewardedAd;
        interstitialAdRef.current = interstitialAd;
        unsubscribers.push(
          rewardedAd.addLoadedListener(() => {
            if (rewardedRetryTimer) {
              clearTimeout(rewardedRetryTimer);
              rewardedRetryTimer = null;
            }
            setRewardedAdLoaded(true);
            setRewardedAdLoading(false);
            setRewardedAdError(null);
          }),
          rewardedAd.addEarnedRewardListener(() => {
            if (rewardEarnedInCurrentAdRef.current) return;
            rewardEarnedInCurrentAdRef.current = true;
            handleEarnedRewardSafely();
          }),
          rewardedAd.addClosedListener(() => {
            setRewardedAdShowing(false);
            setRewardedAdLoaded(false);
            if (!rewardEarnedInCurrentAdRef.current) {
              setRewardToast(
                rewardedAdPurposeRef.current === 'life-refill'
                  ? 'Ad not completed. Your lives were not refilled.'
                  : 'No reward this time. Complete the next ad to earn progress.',
              );
            }
            rewardEarnedInCurrentAdRef.current = false;
            loadRewardedAd();
          }),
          rewardedAd.addErrorListener((error) => {
            console.error('Rewarded ad error:', error);
            setRewardedAdLoaded(false);
            setRewardedAdLoading(false);
            setRewardedAdShowing(false);
            setRewardedAdError('Rewarded ad unavailable. Please try again later.');
            scheduleRewardedRetry();
          }),
          interstitialAd.addLoadedListener(() => {
            if (interstitialRetryTimer) {
              clearTimeout(interstitialRetryTimer);
              interstitialRetryTimer = null;
            }
            interstitialAdLoadedRef.current = true;
          }),
          interstitialAd.addClosedListener(() => {
            if (interstitialRetryTimer) {
              clearTimeout(interstitialRetryTimer);
              interstitialRetryTimer = null;
            }
            interstitialAdLoadedRef.current = false;
            const finish = pendingInterstitialResolveRef.current;
            pendingInterstitialResolveRef.current = null;
            finish?.(true);
            loadInterstitialAd();
          }),
          interstitialAd.addErrorListener((error) => {
            console.error('Interstitial ad error:', error);
            interstitialAdLoadedRef.current = false;
            const finish = pendingInterstitialResolveRef.current;
            pendingInterstitialResolveRef.current = null;
            finish?.(false);
            scheduleInterstitialRetry();
          }),
        );
        loadRewardedAd();
        loadInterstitialAd();
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to initialize Google Mobile Ads:', error);
        setRewardedAdLoading(false);
        setRewardedAdError('Could not initialize rewarded ads.');
      });

    return () => {
      cancelled = true;
      if (rewardedRetryTimer) clearTimeout(rewardedRetryTimer);
      if (interstitialRetryTimer) clearTimeout(interstitialRetryTimer);
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      rewardedAdRef.current = null;
      interstitialAdRef.current = null;
      interstitialAdLoadedRef.current = false;
      pendingInterstitialResolveRef.current = null;
    };
  }, []);
    useEffect(() => {
    Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 2500,
        useNativeDriver: true,
      })
    ).start();
  }, [spinAnim]);
  useEffect(() => {
    const floatAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(currentLevelFloat, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(currentLevelFloat, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(currentLevelPulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(currentLevelPulse, {
          toValue: 0,
          duration: 1000,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    floatAnimation.start();
    pulseAnimation.start();

    return () => {
      floatAnimation.stop();
      pulseAnimation.stop();
    };
  }, [currentLevelFloat, currentLevelPulse]);

  const spinInterpolate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  useEffect(() => {
    movesRef.current = moves;
  }, [moves]);

  useEffect(() => {
    gameOverRef.current = gameOver;
  }, [gameOver]);

  useEffect(() => {
    let cancelled = false;
    const restoreLevelProgress = async () => {
      try {
        const savedLevel = await readGameStorage(HIGHEST_UNLOCKED_LEVEL_KEY);
        const parsedLevel = savedLevel === null ? 1 : Number(savedLevel);
        const restoredLevel = Number.isInteger(parsedLevel)
          ? Math.max(1, parsedLevel)
          : 1;
        if (!cancelled) {
          setHighestUnlockedLevel(restoredLevel);
          setCurrentLevel(restoredLevel);
        }
      } catch (error) {
        console.error('Failed to restore unlocked level progress:', error);
      } finally {
        if (!cancelled) setLevelProgressLoaded(true);
      }
    };

    void restoreLevelProgress();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (result !== 'win') return;

    const nextUnlockedLevel = Math.max(highestUnlockedLevel, currentLevel + 1);
    if (nextUnlockedLevel === highestUnlockedLevel) return;

    setHighestUnlockedLevel(nextUnlockedLevel);
    void writeGameStorage(HIGHEST_UNLOCKED_LEVEL_KEY, String(nextUnlockedLevel)).catch((error) => {
      console.error('Failed to save unlocked level progress:', error);
    });
  }, [currentLevel, highestUnlockedLevel, result]);

  const triggerBoardBurst = (
    indices: number[],
    isCrateBreak = false,
    sourceBoard?: string[],
  ) => {
    soundManager.playPop();
    if (!isCrateBreak && indices.length > 0) {
      setCharacterMatchSignal((signal) => signal + 1);
    }
    const generation = ++burstGenerationRef.current;
    shatterGenerationRef.current += 1;
    setCandyShatterChunks([]);
    const now = Date.now();
    const particlesPerCandy = Math.max(
      1,
      Math.min(4, Math.floor(MAX_MATCH_BURST_PARTICLES / Math.max(1, indices.length))),
    );
    const particles: ExplosionParticle[] = indices.flatMap((idx, candyIndex) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const cx = col * tileSize + tileSize / 2;
      const cy = row * tileSize + tileSize / 2;

      const rawItem = sourceBoard?.[idx] ?? boardRef.current?.[idx] ?? board[idx];
      const itemKey = String(
        typeof rawItem === 'object' && rawItem !== null
          ? ((rawItem as any).type ?? (rawItem as any).name ?? (rawItem as any).id ?? '')
          : rawItem
      );

      let pColor = isCrateBreak
        ? '#8D6E63'
        : CANDY_PARTICLE_COLORS[getCandyColor(itemKey) || itemKey];

      if (!pColor && !isCrateBreak) {
        if (itemKey.includes('blue')) pColor = '#00E5FF';
        else if (itemKey.includes('orange')) pColor = '#FF8A00';
        else if (itemKey.includes('egg')) pColor = '#00E676';
        else if (itemKey.includes('star')) pColor = '#FFEA00';
        else if (itemKey.includes('purple')) pColor = '#D500F9';
        else pColor = '#FF1744';
      }

      return Array.from({ length: particlesPerCandy }, (_, particleIndex) => {
        const isGlint = particlesPerCandy > 1 && particleIndex === particlesPerCandy - 1;
        const angle =
          (Math.PI * 2 * particleIndex) / particlesPerCandy + Math.random() * 0.55;
        const speed = tileSize * (0.48 + Math.random() * 0.5);
        return {
          id: `shard_${generation}_${now}_${idx}_${candyIndex}_${particleIndex}`,
          x: cx,
          y: cy,
          dx: Math.cos(angle) * speed,
          dy: Math.sin(angle) * speed - tileSize * 0.18,
          rotation: (Math.random() < 0.5 ? -1 : 1) * (150 + Math.random() * 270),
          progress: new Animated.Value(0),
          color: isGlint ? '#FFFFFF' : pColor,
          size: tileSize * (isGlint ? 0.34 : 0.16 + Math.random() * 0.08),
          showBurst: isGlint,
          isGlint,
        };
      });
    });
    const newShards = particles.filter((particle) => !particle.isGlint);
    const newDots = particles.filter((particle) => particle.isGlint);

    setShards(newShards);
    setBurstDots(newDots);
    const animations = [
      ...particles.map((particle) =>
        Animated.timing(particle.progress, {
          toValue: 1,
          duration: particle.isGlint ? 260 : 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ),
    ];
    if (animations.length > 0) {
      Animated.parallel(animations).start(({ finished }) => {
        if (!finished || generation !== burstGenerationRef.current) return;
        setShards([]);
        setBurstDots([]);
      });
    }
  };

  const triggerCandyShatter = (indices: number[], sourceBoard: string[]) => {
    const newChunks: CandyShatterChunk[] = [];
    const now = Date.now();
    const generation = ++shatterGenerationRef.current;
    const particleLimit = Math.max(
      0,
      MAX_EXPLOSION_PARTICLES - shards.length - burstDots.length,
    );
    const sampledCount = Math.min(indices.length, Math.floor(particleLimit / 4));
    const sampledIndices = Array.from({ length: sampledCount }, (_, index) =>
      indices[Math.floor((index * indices.length) / sampledCount)],
    );

    sampledIndices.forEach((index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      const centerX = col * tileSize + tileSize / 2;
      const centerY = row * tileSize + tileSize / 2;
      const itemKey = String(sourceBoard[index] ?? '');
      const color = CANDY_PARTICLE_COLORS[getCandyColor(itemKey) || itemKey] || '#FF1744';
      const count = 4;

      for (let chunkIndex = 0; chunkIndex < count; chunkIndex++) {
        const angle = (Math.PI * 2 * chunkIndex) / count + (Math.random() - 0.5) * 0.35;
        const speed = tileSize * (0.28 + Math.random() * 0.22);
        const width = tileSize * (0.25 + Math.random() * 0.1);
        const height = tileSize * (0.25 + Math.random() * 0.1);

        newChunks.push({
          id: `candy-shatter-${now}-${index}-${chunkIndex}`,
          x: centerX,
          y: centerY,
          dx: Math.cos(angle) * speed,
          dy: Math.sin(angle) * speed - tileSize * 0.12,
          rotation: (Math.random() < 0.5 ? -1 : 1) * (110 + Math.random() * 240),
          progress: new Animated.Value(0),
          width,
          height,
          color,
          edgeColor: darkenHexColor(color),
          cornerRadii: [
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
          ],
        });
      }
    });

    setCandyShatterChunks(newChunks);
    const animations = newChunks.map((chunk) =>
      Animated.timing(chunk.progress, {
        toValue: 1,
        duration: CANDY_SHATTER_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    if (animations.length > 0) {
      Animated.parallel(animations).start(({ finished }) => {
        if (finished && generation === shatterGenerationRef.current) {
          setCandyShatterChunks([]);
        }
      });
    }
  };

  const pulseTargetBadge = (targetId: TargetId) => {
    const values = [targetBadgeScale[targetId], targetCountScale[targetId]];
    values.forEach((value) => {
      value.stopAnimation();
      value.setValue(1);
      Animated.sequence([
        Animated.timing(value, {
          toValue: 1.32,
          duration: 75,
          easing: Easing.out(Easing.back(1.7)),
          useNativeDriver: true,
        }),
        Animated.timing(value, {
          toValue: 1,
          duration: 125,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    });
    const flash = targetBadgeFlash[targetId];
    flash.stopAnimation();
    flash.setValue(0);
    Animated.timing(flash, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  };

  const completeTargetFlight = (id: string, targetId: TargetId, generation: number) => {
    if (
      generation !== targetFlightGeneration.current ||
      completedTargetFlightsRef.current.has(id)
    ) {
      return;
    }

    completedTargetFlightsRef.current.add(id);
    const timeout = targetFlightTimeoutsRef.current.get(id);
    if (timeout) {
      clearTimeout(timeout);
      targetFlightTimeoutsRef.current.delete(id);
    }
    setTargetFlights((flights) => flights.filter((flight) => flight.id !== id));
    if (targetId === 'crate') {
      setCrateTargetRemaining((count) => Math.max(0, count - 1));
    } else {
      setCollectionRemaining((count) => Math.max(0, count - 1));
    }
    pulseTargetBadge(targetId);
    pendingTargetFlightsRef.current = Math.max(0, pendingTargetFlightsRef.current - 1);
    if (pendingTargetFlightsRef.current === 0 && pendingStableBoardRef.current) {
      const pendingBoard = pendingStableBoardRef.current;
      pendingStableBoardRef.current = null;
      finishStableBoardRef.current(pendingBoard.board, pendingBoard.remainingMoves);
    }
  };

  const triggerFlyToTarget = (
    targetId: TargetId,
    indices: number[],
    sourceAsset?: any,
  ) => {
    const root = gameRootRef.current;
    const boardView = boardContainerRef.current;
    const targetView = targetBadgeRefs.current[targetId];
    const generation = targetFlightGeneration.current;
    const targetAsset =
      sourceAsset ||
      (targetId === 'crate' ? TARGET_ASSETS.crate : CANDY_ASSETS[collectionColorRef.current]);

    indices.forEach((index, flightIndex) => {
      const id = [
        'target-flight',
        generation,
        ++targetFlightSequenceRef.current,
        targetId,
        index,
        flightIndex,
      ].join('-');
      pendingTargetFlightsRef.current += 1;
      const fallbackDelay = root && boardView && targetView ? 1600 : 870;
      targetFlightTimeoutsRef.current.set(
        id,
        setTimeout(() => completeTargetFlight(id, targetId, generation), fallbackDelay),
      );
      if (!root || !boardView || !targetView) return;

      root.measureInWindow((rootX, rootY) => {
        if (generation !== targetFlightGeneration.current) return;
        boardView.measureInWindow((boardX, boardY) => {
          if (generation !== targetFlightGeneration.current) return;
          targetView.measureInWindow((targetX, targetY, targetWidth, targetHeight) => {
            if (
              generation !== targetFlightGeneration.current ||
              completedTargetFlightsRef.current.has(id)
            ) {
              return;
            }

            const startX = boardX - rootX + 7 + (index % COLS) * tileSize + tileSize / 2;
            const startY =
              boardY - rootY + 7 + Math.floor(index / COLS) * tileSize + tileSize / 2;
            const targetCenterX = targetX - rootX + targetWidth / 2;
            const targetCenterY = targetY - rootY + targetHeight / 2;
            const progress = new Animated.Value(0);
            const pop = new Animated.Value(0);
            setTargetFlights((flights) => [
              ...flights,
              {
                id,
                targetId,
                progress,
                pop,
                generation,
                source: targetAsset,
                startX,
                startY,
                targetX: targetCenterX,
                targetY: targetCenterY,
                arcHeight: Math.min(64, Math.max(20, Math.abs(targetCenterY - startY) * 0.08 + 16)),
                rotation: (flightIndex % 2 === 0 ? 1 : -1) * 16,
              },
            ]);
            Animated.sequence([
              Animated.timing(pop, {
                toValue: 1,
                duration: 65,
                easing: Easing.out(Easing.back(1.25)),
                useNativeDriver: true,
              }),
              Animated.timing(progress, {
                toValue: 1,
                duration: 330,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
            ]).start(({ finished }) => {
              if (finished) completeTargetFlight(id, targetId, generation);
            });
          });
        });
      });
    });
  };

  const addScore = (points: number) => {
    if (points <= 0) return;
    setScore((currentScore) => currentScore + points);
    Animated.sequence([
      Animated.spring(scorePulse, {
        toValue: 1.12,
        speed: 30,
        bounciness: 7,
        useNativeDriver: true,
      }),
      Animated.spring(scorePulse, {
        toValue: 1,
        speed: 24,
        bounciness: 4,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const showCascadeCombo = (cascadeNumber: number) => {
    if (cascadeNumber < 2) return;
    const labels = ['SWEET!', 'TASTY!', 'DELICIOUS!', 'DIVINE!'];
    const label = labels[Math.min(cascadeNumber - 2, labels.length - 1)];
    setComboText(label);
    comboTextAnim.stopAnimation();
    comboTextAnim.setValue(0);
    soundManager.playCombo();
    Animated.sequence([
      Animated.spring(comboTextAnim, {
        toValue: 1,
        speed: 20,
        bounciness: 12,
        useNativeDriver: true,
      }),
      Animated.delay(650),
      Animated.timing(comboTextAnim, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setComboText(null);
    });
  };

  const isPlayableIndex = (index: number) => boardMaskRef.current[index] === 1;
  const getBlockedCellSet = (blockedCells: number[] = crateRef.current) => {
    const blocked = new Set(blockedCells);
    boardMaskRef.current.forEach((active, index) => {
      if (active !== 1) blocked.add(index);
    });
    return blocked;
  };

  const nextLevel = () => {
    const nextLvl = currentLevel + 1;

    if (nextLvl > highestUnlockedLevel) {
      setHighestUnlockedLevel(nextLvl);
      void writeGameStorage(HIGHEST_UNLOCKED_LEVEL_KEY, String(nextLvl)).catch((error) => {
        console.error('Failed to save unlocked level progress:', error);
      });
    }
    try {
      if (!resetGame(nextLvl, true)) return;
      setScreen('game');
    } catch (error) {
      console.error(`Failed to start level ${nextLvl}:`, error);
      alert('Could not start the next level. Please try again.');
    }
  };

  const resetGame = (targetLvl?: number, allowNewlyUnlockedLevel = false) => {
    const lvlNum = typeof targetLvl === "number" ? targetLvl : currentLevel;
    const justUnlockedNextLevel =
      allowNewlyUnlockedLevel && result === 'win' && lvlNum === currentLevel + 1;
    if (
      !levelProgressLoaded ||
      !inventoryLoaded ||
      (lvlNum > highestUnlockedLevel && !justUnlockedNextLevel)
    ) return false;
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
    const authoredLevel = GAME_LEVELS.find((level) => level.id === lvlNum);
    const runtimeLevel = generateRuntimeLevel(lvlNum);
    const lvlCfg = runtimeLevel.config;
    const levelRandom = seededRandom((lvlNum ^ 0x4f1bbcdc) >>> 0);
    lossLifeChargedRef.current = false;
    levelCompleteAdStartedRef.current = false;
    COLS = lvlCfg.cols;
    ROWS = lvlCfg.rows;
    const boardFieldSize = boardFieldSizeRef.current;
    updateBoardCellSize(boardFieldSize.width, boardFieldSize.height, 0, ROWS, COLS);
    const profile = runtimeLevel.profile;
    const balance = getLevelBalance(
      lvlNum,
      profile,
      authoredLevel?.moves,
      lvlCfg.objective === 'collect' ? 0 : lvlCfg.crates.length,
    );
    const activeMask = runtimeLevel.mask;
    boardMaskRef.current = activeMask;
    setBoardMask(activeMask);
    candyPoolRef.current = BASE_CANDIES.slice(0, balance.candyColorCount);
    setMoves(lvlCfg.moves);
    setResult(null);
    const startingCrates = lvlCfg.crates;
    crateRef.current = startingCrates;
    crateHitPointsRef.current = new Map(
      startingCrates.map((index) => [index, lvlCfg.reinforcedCrates.includes(index) ? 2 : 1]),
    );
    objectiveRef.current = lvlCfg.objective;
    collectionColorRef.current = lvlCfg.collectionColor;
    collectionRemainingRef.current = lvlCfg.collectionTarget;
    setCollectionRemaining(lvlCfg.collectionTarget);
    sugarCrushStartedRef.current = false;
    cascadeCountRef.current = 1;
    setComboText(null);
    comboTextAnim.stopAnimation();
    comboTextAnim.setValue(0);
    setShowSugarCrush(false);
    specialResolutionGenerationRef.current += 1;
    targetFlightGeneration.current += 1;
    if (colorBombResolutionTimeoutRef.current) {
      clearTimeout(colorBombResolutionTimeoutRef.current);
      colorBombResolutionTimeoutRef.current = null;
    }
    targetFlightTimeoutsRef.current.forEach((timeout) => clearTimeout(timeout));
    targetFlightTimeoutsRef.current.clear();
    completedTargetFlightsRef.current.clear();
    pendingTargetFlightsRef.current = 0;
    pendingStableBoardRef.current = null;
    setTargetFlights([]);
    if (colorBombLightningIntervalRef.current) {
      clearInterval(colorBombLightningIntervalRef.current);
      colorBombLightningIntervalRef.current = null;
    }
    setColorBombBolts([]);
    setFlyingFishEffect(null);
    setStripedBeamEffects([]);
    setColorBombCracks([]);
    setSpinningBombIndex(null);
    setBombOverlayPosition(null);
    setSupernovaCenter(null);
    setShowSupernova(false);
    bombSpinLoop.current?.stop();
    bombSpinLoop.current = null;
    bombRingSpinLoop.current?.stop();
    bombRingSpinLoop.current = null;
    bombHaloLoop.current?.stop();
    bombHaloLoop.current = null;
    bombLiftAnim.stopAnimation();
    bombHaloAnim.stopAnimation();
    bombBlastAnim.stopAnimation();
    supernovaAnim.stopAnimation();
    screenShakeAnim.stopAnimation();
    const initialCrateHitPoints = Array.from(crateHitPointsRef.current.values()).reduce(
      (total, hitPoints) => total + hitPoints,
      0,
    );
    setCrateTargetRemaining(initialCrateHitPoints);
    setScore(0);
    targetBadgeScale.crate.setValue(1);
    targetBadgeScale.collection.setValue(1);
    targetCountScale.crate.setValue(1);
    targetCountScale.collection.setValue(1);
    scorePulse.setValue(1);
    const crateSet = new Set(startingCrates);
    let newBoard: string[] = [];

    for (let index = 0; index < ROWS * COLS; index++) {
      const r = Math.floor(index / COLS);
      const c = index % COLS;
      if (activeMask[index] !== 1) {
        newBoard.push('');
        continue;
      }
      let candy = candyPoolRef.current[Math.floor(levelRandom() * candyPoolRef.current.length)];
      if (!crateSet.has(index)) {
        for (let attempt = 0; attempt < 16; attempt++) {
          candy = candyPoolRef.current[Math.floor(levelRandom() * candyPoolRef.current.length)];
          const horizontal =
            c >= 2 &&
            !crateSet.has(index - 1) &&
            !crateSet.has(index - 2) &&
            newBoard[index - 1] === candy &&
            newBoard[index - 2] === candy;
          const vertical =
            r >= 2 &&
            !crateSet.has(index - COLS) &&
            !crateSet.has(index - COLS * 2) &&
            newBoard[index - COLS] === candy &&
            newBoard[index - COLS * 2] === candy;
          if (!horizontal && !vertical) break;
        }
      }
      newBoard.push(candy);
    }

    lvlCfg.preplacedSpecials.forEach((special) => {
      if (activeMask[special.index] !== 1 || crateSet.has(special.index)) return;
      newBoard[special.index] = `${special.type}_${special.color}`;
    });
    const targetCandyColor =
      lvlCfg.objective === 'crates' ? balance.targetCandyColor : lvlCfg.collectionColor;
    const targetCandyCount = Math.min(
      balance.requiredTargetCandyCount,
      profile.activeCellCount - startingCrates.length,
    );
    let placedTargetCandies = newBoard.filter(
      (item, index) =>
        activeMask[index] === 1 &&
        !crateSet.has(index) &&
        getCandyColor(item) === targetCandyColor,
    ).length;
    const targetPlacementOrder = newBoard
      .map((_, index) => index)
      .filter(
        (index) =>
          activeMask[index] === 1 &&
          !crateSet.has(index) &&
          !lvlCfg.preplacedSpecials.some((special) => special.index === index) &&
          getCandyColor(newBoard[index]) !== targetCandyColor,
      );
    for (let index = targetPlacementOrder.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(levelRandom() * (index + 1));
      [targetPlacementOrder[index], targetPlacementOrder[swapIndex]] = [
        targetPlacementOrder[swapIndex],
        targetPlacementOrder[index],
      ];
    }
    for (const index of targetPlacementOrder) {
      if (placedTargetCandies >= targetCandyCount) break;
      newBoard[index] = targetCandyColor;
      placedTargetCandies++;
    }

    const initialCandyIds = newBoard.map((item) => (item ? createCandyId() : ''));
    const playableStart = ensurePlayableBoard(
      newBoard,
      initialCandyIds,
      startingCrates,
      levelRandom,
    );
    newBoard = playableStart.board;
    setCrateCells(startingCrates);
    candyIdsRef.current = playableStart.candyIds;
    tileDropAnimsRef.current.clear();
    tileSettleAnimsRef.current.clear();
    tileMatchAnimsRef.current.clear();
    boardRef.current = newBoard;
    setBoard(newBoard);
    setMoves(lvlCfg.moves);
    movesRef.current = lvlCfg.moves;
    setGameOver(false);
    gameOverRef.current = false;
    finishBoardAnimation();
    touchStartRef.current = null;
    setResult(null);
    setMatchedIndicesState([]);
    setShatteringIndices([]);
    burstGenerationRef.current += 1;
    shatterGenerationRef.current += 1;
    setShards([]);
    setCandyShatterChunks([]);
    setBurstDots([]);
    setCurrentLevel(lvlNum);
    return true;
  };
  const getIndicesMatchesWithSpecials = (
    currentBoard: string[],
    blockedCells = crateRef.current,
    preferredSpecialIndices: number[] = [],
  ) => {
    let matched = new Set<number>();
    const blocked = getBlockedCellSet(blockedCells);
    let specialCreations: SpecialCreation[] = [];

    for (let row = 0; row < ROWS - 1; row++) {
      for (let col = 0; col < COLS - 1; col++) {
        const square = [row * COLS + col, row * COLS + col + 1, (row + 1) * COLS + col, (row + 1) * COLS + col + 1];
        const color = getCandyColor(currentBoard[square[0]] || '');
        if (
          !color ||
          square.some((index) => blocked.has(index) || getCandyColor(currentBoard[index] || '') !== color)
        ) {
          continue;
        }
        square.forEach((index) => matched.add(index));
        const preferredIndex = preferredSpecialIndices.find((index) => square.includes(index));
        specialCreations.push({
          index: preferredIndex ?? square[0],
          type: 'fish',
          color,
        });
      }
    }

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; ) {
        const start = r * COLS + c;
        const color = getCandyColor(currentBoard[start] || '');
        if (!color || blocked.has(start)) {
          c++;
          continue;
        }
        let len = 1;
        while (c + len < COLS) {
          const idx = r * COLS + (c + len);
          if (getCandyColor(currentBoard[idx] || '') === color && !blocked.has(idx)) {
            len++;
          } else {
            break;
          }
        }
        if (len >= 3) {
          for (let k = 0; k < len; k++) matched.add(r * COLS + (c + k));
          if (len >= 5) {
            specialCreations.push({
              index: r * COLS + (c + Math.floor(len / 2)),
              type: 'bomb',
            });
          }else if (len === 4) {
            const runStart = r * COLS + c;
            const specialIndex =
              preferredSpecialIndices.find((index) => index >= runStart && index < runStart + len) ??
              runStart + Math.floor(len / 2);
            specialCreations.push({ index: specialIndex, type: 'striped_v', color });
          }
        }
        c += len;
      }
    }

    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; ) {
        const start = r * COLS + c;
        const color = getCandyColor(currentBoard[start] || '');
        if (!color || blocked.has(start)) {
          r++;
          continue;
        }
        let len = 1;
        while (r + len < ROWS) {
          const idx = (r + len) * COLS + c;
          if (getCandyColor(currentBoard[idx] || '') === color && !blocked.has(idx)) {
            len++;
          } else {
            break;
          }
        }
        if (len >= 3) {
          for (let k = 0; k < len; k++) matched.add((r + k) * COLS + c);
          if (len >= 5) {
            specialCreations.push({
              index: (r + Math.floor(len / 2)) * COLS + c,
              type: 'bomb',
            });
          } else if (len === 4) {
            const runStart = r * COLS + c;
            const specialIndex =
              preferredSpecialIndices.find(
                (index) =>
                  index >= runStart &&
                  index < runStart + len * COLS &&
                  (index - runStart) % COLS === 0,
              ) ?? runStart + Math.floor(len / 2) * COLS;
            specialCreations.push({ index: specialIndex, type: 'striped_h', color });
          }
        }
        r += len;
      }
    }

    return { matched: Array.from(matched), specialCreations };
  };

  const getPossibleMoves = (
    currentBoard: string[],
    blockedCells = crateRef.current,
    moveLimit = Number.POSITIVE_INFINITY,
  ): [number, number][] => {
    if (moveLimit <= 0) return [];
    const blocked = getBlockedCellSet(blockedCells);
    const possibleMoves: [number, number][] = [];
    for (let index = 0; index < currentBoard.length; index++) {
      if (blocked.has(index) || !currentBoard[index]) continue;
      const neighbors = [
        index % COLS < COLS - 1 ? index + 1 : -1,
        Math.floor(index / COLS) < ROWS - 1 ? index + COLS : -1,
      ];
      for (const neighbor of neighbors) {
        if (neighbor < 0 || blocked.has(neighbor) || !currentBoard[neighbor]) continue;
        const firstCandy = currentBoard[index];
        const secondCandy = currentBoard[neighbor];
        let isValidMove = false;
        if (
          (isColorSpecial(firstCandy) && isColorSpecial(secondCandy)) ||
          firstCandy === 'bomb' ||
          secondCandy === 'bomb'
        ) {
          isValidMove = true;
        } else {
          const swapped = [...currentBoard];
          swapped[index] = secondCandy;
          swapped[neighbor] = firstCandy;
          const result = getIndicesMatchesWithSpecials(swapped, blockedCells);
          isValidMove =
            result.matched.includes(index) || result.matched.includes(neighbor);
        }
        if (!isValidMove) continue;
        possibleMoves.push([index, neighbor]);
        if (possibleMoves.length >= moveLimit) return possibleMoves;
      }
    }
    return possibleMoves;
  };

  const hasPossibleMoves = (
    currentBoard: string[],
    blockedCells = crateRef.current,
    minimumMoves = 2,
  ) => getPossibleMoves(currentBoard, blockedCells, minimumMoves).length;

  const findHintMove = (
    currentBoard: string[],
    blockedCells = crateRef.current,
  ): number[] | null => {
    const blocked = getBlockedCellSet(blockedCells);
    const crateTargetCells = blockedCells.filter(
      (index) => index >= 0 && index < currentBoard.length,
    );
    const collectionTargetColor =
      objectiveRef.current !== 'crates' && collectionRemainingRef.current > 0
        ? collectionColorRef.current
        : null;
    const candidates: {
      matchedIndices: number[];
      distanceFromTarget: number;
      isTargetAdjacent: boolean;
    }[] = [];

    getPossibleMoves(currentBoard, blockedCells).forEach(([firstIndex, secondIndex]) => {
      const swapped = [...currentBoard];
      swapped[firstIndex] = currentBoard[secondIndex];
      swapped[secondIndex] = currentBoard[firstIndex];
      const { matched } = getIndicesMatchesWithSpecials(swapped, blockedCells);
      const matchingColors = new Set(
        [firstIndex, secondIndex]
          .filter((index) => matched.includes(index))
          .map((index) => getCandyColor(swapped[index]))
          .filter((color): color is string => color !== null),
      );
      let priorityMatchIndices = matched.filter((index) =>
        matchingColors.has(getCandyColor(swapped[index]) || ''),
      );

      const bombIndex =
        currentBoard[firstIndex] === 'bomb'
          ? firstIndex
          : currentBoard[secondIndex] === 'bomb'
            ? secondIndex
            : -1;
      let bombMatchColor: string | null = null;
      if (priorityMatchIndices.length === 0) {
        const otherIndex = bombIndex === firstIndex ? secondIndex : firstIndex;
        bombMatchColor = bombIndex >= 0 ? getCandyColor(swapped[otherIndex] || '') : null;
        if (bombMatchColor) {
          priorityMatchIndices = swapped.reduce<number[]>((indices, item, index) => {
            if (!blocked.has(index) && getCandyColor(item || '') === bombMatchColor) {
              indices.push(index);
            }
            return indices;
          }, []);
        }
      }

      if (priorityMatchIndices.length === 0) return;

      const matchedSwapIndices = [firstIndex, secondIndex].filter((index) =>
        matched.includes(index),
      );
      const hintColor =
        matchedSwapIndices
          .map((index) => getCandyColor(swapped[index] || ''))
          .find((color): color is string => color !== null) ??
        bombMatchColor ??
        getCandyColor(swapped[priorityMatchIndices[0]] || '');
      if (!hintColor) return;

      const matchingCells = new Set(
        priorityMatchIndices.filter(
          (index) => getCandyColor(swapped[index] || '') === hintColor,
        ),
      );
      let matchedIndices: number[];
      if (bombMatchColor && matchedSwapIndices.length === 0) {
        matchedIndices = Array.from(matchingCells);
      } else {
        const seeds = matchedSwapIndices.filter(
          (index) => getCandyColor(swapped[index] || '') === hintColor,
        );
        if (seeds.length === 0) {
          const firstMatchingCell = priorityMatchIndices.find((index) =>
            matchingCells.has(index),
          );
          if (firstMatchingCell !== undefined) seeds.push(firstMatchingCell);
        }

        const matchGroup = new Set<number>();
        const pending = [...seeds];
        while (pending.length > 0) {
          const index = pending.pop();
          if (index === undefined) continue;
          if (!matchingCells.has(index) || matchGroup.has(index)) continue;
          matchGroup.add(index);

          const column = index % COLS;
          const neighbors = [
            column > 0 ? index - 1 : -1,
            column < COLS - 1 ? index + 1 : -1,
            index >= COLS ? index - COLS : -1,
            index + COLS < currentBoard.length ? index + COLS : -1,
          ];
          neighbors.forEach((neighbor) => {
            if (neighbor >= 0 && matchingCells.has(neighbor) && !matchGroup.has(neighbor)) {
              pending.push(neighbor);
            }
          });
        }
        matchedIndices = Array.from(matchGroup);
      }

      if (
        matchedIndices.length === 0 ||
        matchedIndices.some(
          (index) => getCandyColor(swapped[index] || '') !== hintColor,
        )
      ) {
        return;
      }

      const hintCellIndices = matchedIndices.map((index) =>
        index === firstIndex ? secondIndex : index === secondIndex ? firstIndex : index,
      );
      if (
        hintCellIndices.some(
          (index) => getCandyColor(currentBoard[index] || '') !== hintColor,
        )
      ) {
        return;
      }

      const matchedIndexSet = new Set(priorityMatchIndices);
      const targetCells = new Set(crateTargetCells);
      if (collectionTargetColor) {
        swapped.forEach((item, index) => {
          if (
            !blocked.has(index) &&
            !matchedIndexSet.has(index) &&
            getCandyColor(item || '') === collectionTargetColor
          ) {
            targetCells.add(index);
          }
        });
      }

      const matchedCollectionTarget = Boolean(
        collectionTargetColor &&
          priorityMatchIndices.some(
            (index) => getCandyColor(swapped[index] || '') === collectionTargetColor,
          ),
      );
      let distanceFromTarget = Number.POSITIVE_INFINITY;
      priorityMatchIndices.forEach((matchedIndex) => {
        targetCells.forEach((targetIndex) => {
          const distance =
            Math.abs((matchedIndex % COLS) - (targetIndex % COLS)) +
            Math.abs(
              Math.floor(matchedIndex / COLS) - Math.floor(targetIndex / COLS),
            );
          distanceFromTarget = Math.min(distanceFromTarget, distance);
        });
      });

      candidates.push({
        matchedIndices: hintCellIndices,
        distanceFromTarget,
        isTargetAdjacent: matchedCollectionTarget || distanceFromTarget <= 1,
      });
    });

    if (candidates.length === 0) return null;
    const nonTargetCandidates = candidates.filter(
      (candidate) => !candidate.isTargetAdjacent,
    );
    const rankedCandidates =
      nonTargetCandidates.length > 0 ? nonTargetCandidates : candidates;
    return rankedCandidates.reduce((best, candidate) =>
      candidate.distanceFromTarget > best.distanceFromTarget ? candidate : best,
    ).matchedIndices;
  };
  hintMoveFinderRef.current = findHintMove;

  useEffect(() => {
    if (hintTimeoutRef.current) {
      clearTimeout(hintTimeoutRef.current);
      hintTimeoutRef.current = null;
    }
    hintLoopRef.current?.stop();
    hintLoopRef.current = null;
    hintAnimation.stopAnimation();
    hintAnimation.setValue(0);
    setHintedMatchIndices([]);

    if (
      screen !== 'game' ||
      board.length === 0 ||
      gameOver ||
      result !== null ||
      activeModal !== null ||
      activeBooster !== null ||
      moves <= 0 ||
      showSugarCrush ||
      isAnimatingRef.current
    ) {
      return;
    }

    hintTimeoutRef.current = setTimeout(() => {
      hintTimeoutRef.current = null;
      if (
        screen !== 'game' ||
        gameOverRef.current ||
        resultRef.current !== null ||
        activeModalRef.current !== null ||
        activeBoosterRef.current !== null ||
        movesRef.current <= 0 ||
        isAnimatingRef.current ||
        touchStartRef.current !== null
      ) {
        return;
      }
      const move = hintMoveFinderRef.current(boardRef.current, crateRef.current);
      if (!move || move.length === 0) return;

      setHintedMatchIndices(move);
      hintAnimation.setValue(0);
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(hintAnimation, {
            toValue: 1,
            duration: 520,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(hintAnimation, {
            toValue: 0,
            duration: 520,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      );
      hintLoopRef.current = animation;
      animation.start();
    }, 4000);

    return () => {
      if (hintTimeoutRef.current) {
        clearTimeout(hintTimeoutRef.current);
        hintTimeoutRef.current = null;
      }
      hintLoopRef.current?.stop();
      hintLoopRef.current = null;
      hintAnimation.stopAnimation();
    };
  }, [
    activeBooster,
    activeModal,
    board,
    boardMask,
    crateCells,
    gameOver,
    hintActivity,
    hintAnimation,
    moves,
    result,
    screen,
    showSugarCrush,
  ]);

  const ensurePlayableBoard = (
    sourceBoard: string[],
    sourceCandyIds: string[],
    blockedCells = crateRef.current,
    random: () => number = Math.random,
  ) => {
    const blocked = getBlockedCellSet(blockedCells);
    const movableIndices = sourceBoard
      .map((_, index) => index)
      .filter((index) => !blocked.has(index));
    let nextBoard = [...sourceBoard];
    let nextCandyIds = [...sourceCandyIds];
    const hasTwoMovesAndNoMatches = () =>
      getIndicesMatchesWithSpecials(nextBoard, blockedCells).matched.length === 0 &&
      hasPossibleMoves(nextBoard, blockedCells, 2) >= 2;

    if (hasTwoMovesAndNoMatches()) {
      return { board: nextBoard, candyIds: nextCandyIds, shuffled: false };
    }

    for (let attempt = 0; attempt < 5000; attempt++) {
      for (let index = movableIndices.length - 1; index > 0; index--) {
        const swapIndex = Math.floor(random() * (index + 1));
        const first = movableIndices[index];
        const second = movableIndices[swapIndex];
        [nextBoard[first], nextBoard[second]] = [nextBoard[second], nextBoard[first]];
        [nextCandyIds[first], nextCandyIds[second]] = [nextCandyIds[second], nextCandyIds[first]];
      }
      if (hasTwoMovesAndNoMatches()) {
        return { board: nextBoard, candyIds: nextCandyIds, shuffled: true };
      }
    }
    throw new Error('Unable to shuffle the board into a playable state with two available moves.');
  };

  const repairInterruptedBoard = (repairMatches = true) => {
    const expectedLength = ROWS * COLS;
    if (
      boardMaskRef.current.length !== expectedLength ||
      boardMaskRef.current.some((cell) => cell !== 0 && cell !== 1)
    ) {
      reportGameError(
        new Error('Board mask length did not match the active level dimensions.'),
        { action: 'board.recovery', screen: 'game', level: currentLevel },
      );
      boardMaskRef.current = Array(expectedLength).fill(1);
      setBoardMask(boardMaskRef.current);
    }

    const health = repairBoardCells({
      board: boardRef.current,
      mask: boardMaskRef.current,
      expectedLength,
      isValidCell: (cell) => {
        if (typeof cell !== 'string') return false;
        const color = getCandyColor(cell);
        return cell === 'bomb' || (color !== null && BASE_CANDIES.includes(color));
      },
      createCell: (_index, isPlayable) => {
        if (!isPlayable) return '';
        const pool = candyPoolRef.current.length > 0 ? candyPoolRef.current : BASE_CANDIES;
        return pool[Math.floor(Math.random() * pool.length)] ?? BASE_CANDIES[0];
      },
    });
    let repairedBoard = health.board;
    let didRepair = health.repaired;
    const blocked = new Set(crateRef.current);
    const staleMatches = repairMatches
      ? getIndicesMatchesWithSpecials(repairedBoard, crateRef.current).matched
      : [];

    if (staleMatches.length > 0) {
      repairedBoard = [...repairedBoard];
      for (let index = 0; index < expectedLength; index += 1) {
        if (boardMaskRef.current[index] !== 1 || blocked.has(index)) continue;
        const row = Math.floor(index / COLS);
        const col = index % COLS;
        const samePlayableColor = (candidateIndex: number, color: string) =>
          boardMaskRef.current[candidateIndex] === 1 &&
          !blocked.has(candidateIndex) &&
          getCandyColor(repairedBoard[candidateIndex] ?? '') === color;
        const candidates = [...BASE_CANDIES];
        const offset = Math.floor(Math.random() * candidates.length);
        candidates.push(...candidates.splice(0, offset));
        const replacement = candidates.find((color) => {
          const horizontalMatch =
            col >= 2 &&
            samePlayableColor(index - 1, color) &&
            samePlayableColor(index - 2, color);
          const verticalMatch =
            row >= 2 &&
            samePlayableColor(index - COLS, color) &&
            samePlayableColor(index - COLS * 2, color);
          const squareMatch =
            row >= 1 &&
            col >= 1 &&
            samePlayableColor(index - 1, color) &&
            samePlayableColor(index - COLS, color) &&
            samePlayableColor(index - COLS - 1, color);
          return !horizontalMatch && !verticalMatch && !squareMatch;
        });
        if (replacement && repairedBoard[index] !== replacement) {
          repairedBoard[index] = replacement;
          didRepair = true;
        }
      }
    }

    const previousBoard = boardRef.current;
    const nextCandyIds = Array.from({ length: expectedLength }, (_, index) => {
      const currentId = candyIdsRef.current[index];
      if (!repairedBoard[index]) return '';
      return currentId && previousBoard[index] === repairedBoard[index]
        ? currentId
        : createCandyId();
    });
    if (candyIdsRef.current.length !== expectedLength) didRepair = true;

    if (didRepair) {
      boardRef.current = repairedBoard;
      candyIdsRef.current = nextCandyIds;
      setBoard(repairedBoard);
      reportGameError(
        new Error('Recovered invalid board cells or an interrupted match resolution.'),
        { action: 'board.auto-recovery', screen: 'game', level: currentLevel },
      );
    }
  };

  useEffect(() => {
    repairInterruptedBoardRef.current = () => repairInterruptedBoard();
  });

  useEffect(() => {
    if (screen !== 'game' || board.length === 0 || isAnimatingRef.current) return;
    repairInterruptedBoardRef.current();
  }, [board, currentLevel, screen]);

    const applyGravityAndFillNow = (
  currentBoard: string[],
  matchedIndices: number[],
  remainingMoves: number,
  specialCreations: SpecialCreation[] = [],
  directCrateHits: number[] = [],
  suppressAdjacentCrateHits = false,
  skipMatchedBurst = false,
  shatterMatchedCandies = false,
) => {
  beginBoardAnimation();
  soundManager.playPop();
  setMatchedIndicesState(matchedIndices);

  if (matchedIndices.length > 0) {
    if (shatterMatchedCandies) {
      setShatteringIndices(matchedIndices);
      if (!skipMatchedBurst) triggerBoardBurst(matchedIndices, false, currentBoard);
      triggerCandyShatter(matchedIndices, currentBoard);
    } else {
      setShatteringIndices([]);
      if (!skipMatchedBurst) triggerBoardBurst(matchedIndices, false, currentBoard);
    }
    addScore(matchedIndices.length * 60);
  }

  const matchAnimations: Animated.CompositeAnimation[] = [];
  matchedIndices.forEach((index) => {
    const candyId = candyIdsRef.current[index];
    if (!candyId) return;
    const matchAnimation = getCandyMatchAnimation(candyId);
    matchAnimation.stopAnimation();
    matchAnimation.setValue(0);
    matchAnimations.push(
      Animated.sequence([
        Animated.timing(matchAnimation, {
          toValue: 0.45,
          duration: 65,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(matchAnimation, {
          toValue: 1,
          duration: 65,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
  });

  const clearAndRefill = () => {
    if (!isAnimatingRef.current) return;
    setMatchedIndicesState([]);
    if (shatterMatchedCandies) setShatteringIndices([]);
    soundManager.playPop();

    const newBoard = [...currentBoard];
    const newCandyIds = [...candyIdsRef.current];
    const sourceRows: (number | undefined)[] = newBoard.map((_, index) =>
      newCandyIds[index] ? Math.floor(index / COLS) : undefined,
    );
    const remainingCrateHitPoints = new Map(crateHitPointsRef.current);
    crateRef.current.forEach((index) => {
      if (!remainingCrateHitPoints.has(index)) remainingCrateHitPoints.set(index, 1);
    });
    const remainingCrates = new Set(remainingCrateHitPoints.keys());
    const isBlockedCell = (index: number) =>
      !isPlayableIndex(index) || remainingCrates.has(index);
    const crateHitIndices = new Set(directCrateHits.filter((index) => remainingCrates.has(index)));
    const collectedIndices: number[] = [];

    // Match hui candies ko hatana & neighbor crates check
    matchedIndices.forEach((idx) => {
      if (!isPlayableIndex(idx)) return;
      if (
        objectiveRef.current !== 'crates' &&
        getCandyColor(currentBoard[idx] || '') === collectionColorRef.current
      ) {
        collectedIndices.push(idx);
      }
      newBoard[idx] = '';
      newCandyIds[idx] = '';
      sourceRows[idx] = undefined;

      if (!suppressAdjacentCrateHits) {
        const r = Math.floor(idx / COLS);
        const c = idx % COLS;

        [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([nr, nc]) => {
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
          const neighbor = nr * COLS + nc;

          if (isPlayableIndex(neighbor) && remainingCrates.has(neighbor)) {
            crateHitIndices.add(neighbor);
          }
        });
      }
    });

    crateHitIndices.forEach((index) => {
      const hitPoints = remainingCrateHitPoints.get(index) ?? 1;
      if (hitPoints > 1) {
        remainingCrateHitPoints.set(index, hitPoints - 1);
      } else {
        remainingCrateHitPoints.delete(index);
        remainingCrates.delete(index);
      }
    });
    const updatedCrates = Array.from(remainingCrates);
    crateRef.current = updatedCrates;
    crateHitPointsRef.current = remainingCrateHitPoints;
    setCrateCells(updatedCrates);
    if (crateHitIndices.size > 0) {
      triggerBoardBurst(Array.from(crateHitIndices), true, currentBoard);
      triggerFlyToTarget('crate', Array.from(crateHitIndices), TARGET_ASSETS.crate);
      addScore(crateHitIndices.size * 60);
    }
    if (collectedIndices.length > 0) {
      const collectedCount = Math.min(collectionRemainingRef.current, collectedIndices.length);
      if (collectedCount > 0) {
        collectionRemainingRef.current -= collectedCount;
        triggerFlyToTarget(
          'collection',
          collectedIndices.slice(0, collectedCount),
          CANDY_ASSETS[collectionColorRef.current],
        );
        addScore(collectedCount * 60);
      }
    }

    specialCreations.forEach((special) => {
      if (!isPlayableIndex(special.index)) return;
      newBoard[special.index] =
        special.type === 'bomb' ? 'bomb' : `${special.type}_${special.color}`;
      if (special.type !== 'bomb') {
        soundManager.playSpecialCreate();
        triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
      }
      if (!newCandyIds[special.index]) {
        newCandyIds[special.index] = createCandyId();
        sourceRows[special.index] = Math.floor(special.index / COLS);
      }
    });

    const isEmptyCell = (item: string | undefined) => !item || item === 'empty';

    while (true) {
      for (let col = 0; col < COLS; col++) {
        let segmentTop = 0;
        while (segmentTop < ROWS) {
          if (isBlockedCell(segmentTop * COLS + col)) {
            segmentTop++;
            continue;
          }

          let segmentBottom = segmentTop;
          while (
            segmentBottom + 1 < ROWS &&
            !isBlockedCell((segmentBottom + 1) * COLS + col)
          ) {
            segmentBottom++;
          }

          const candies: { item: string; id: string; sourceRow: number }[] = [];
          for (let row = segmentBottom; row >= segmentTop; row--) {
            const index = row * COLS + col;
            if (!isEmptyCell(newBoard[index])) {
              candies.push({
                item: newBoard[index],
                id: newCandyIds[index],
                sourceRow: sourceRows[index] ?? row,
              });
            }
            newBoard[index] = '';
            newCandyIds[index] = '';
            sourceRows[index] = undefined;
          }

          candies.forEach((candy, offset) => {
            const targetRow = segmentBottom - offset;
            const targetIndex = targetRow * COLS + col;
            newBoard[targetIndex] = candy.item;
            newCandyIds[targetIndex] = candy.id;
            sourceRows[targetIndex] = candy.sourceRow;
          });

          segmentTop = segmentBottom + 1;
        }
      }

      let movedDiagonally = false;
      for (let row = 1; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const targetIndex = row * COLS + col;
          const blockerAbove = targetIndex - COLS;
          if (
            isBlockedCell(targetIndex) ||
            !isEmptyCell(newBoard[targetIndex]) ||
            !isBlockedCell(blockerAbove)
          ) {
            continue;
          }

          const sourceColumns = col > 0 ? [col - 1, col + 1] : [col + 1];
          for (const sourceCol of sourceColumns) {
            if (sourceCol < 0 || sourceCol >= COLS) continue;
            const sourceIndex = (row - 1) * COLS + sourceCol;
            if (isBlockedCell(sourceIndex) || isEmptyCell(newBoard[sourceIndex])) continue;

            newBoard[targetIndex] = newBoard[sourceIndex];
            newCandyIds[targetIndex] = newCandyIds[sourceIndex];
            sourceRows[targetIndex] = sourceRows[sourceIndex];
            newBoard[sourceIndex] = '';
            newCandyIds[sourceIndex] = '';
            sourceRows[sourceIndex] = undefined;
            movedDiagonally = true;
            break;
          }
        }
      }

      if (movedDiagonally) continue;

      // Refill from the top of each crate-bounded column segment.
      for (let col = 0; col < COLS; col++) {
        let segmentTop = 0;
        while (segmentTop < ROWS) {
          if (isBlockedCell(segmentTop * COLS + col)) {
            segmentTop++;
            continue;
          }

          let segmentBottom = segmentTop;
          while (
            segmentBottom + 1 < ROWS &&
            !isBlockedCell((segmentBottom + 1) * COLS + col)
          ) {
            segmentBottom++;
          }

          for (let row = segmentTop; row <= segmentBottom; row++) {
            const index = row * COLS + col;
            if (!isEmptyCell(newBoard[index])) break;
            newBoard[index] =
              candyPoolRef.current[Math.floor(Math.random() * candyPoolRef.current.length)];
            newCandyIds[index] = createCandyId();
            sourceRows[index] = segmentTop - (row - segmentTop) - 1;
          }

          segmentTop = segmentBottom + 1;
        }
      }

      const hasEmptyNonCrateCells = newBoard.some(
        (item, index) => isPlayableIndex(index) && !remainingCrates.has(index) && isEmptyCell(item),
      );
      if (!hasEmptyNonCrateCells) break;
    }

    setMoves(remainingMoves);
    movesRef.current = remainingMoves;

    const anims: Animated.CompositeAnimation[] = [];
    for (let index = 0; index < newBoard.length; index++) {
      const candyId = newCandyIds[index];
      if (!newBoard[index] || !candyId) continue;

      const fromRow = sourceRows[index] ?? Math.floor(index / COLS);
      const toRow = Math.floor(index / COLS);
      if (fromRow === toRow) continue;

      const dropAnimation = getCandyDropAnimation(candyId);
      const settleAnimation = getCandySettleAnimation(candyId);
      dropAnimation.stopAnimation();
      settleAnimation.stopAnimation();
      dropAnimation.setValue((fromRow - toRow) * tileSize);
      settleAnimation.setValue(0);
      const fallDuration = Math.min(190, 80 + Math.abs(fromRow - toRow) * 14);
      anims.push(Animated.sequence([
        Animated.timing(dropAnimation, {
          toValue: 0,
          duration: fallDuration,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.parallel([
          Animated.sequence([
            Animated.timing(dropAnimation, {
              toValue: -tileSize * 0.045,
              duration: 34,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(dropAnimation, {
              toValue: 0,
              duration: 56,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(settleAnimation, {
              toValue: 1,
              duration: 36,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(settleAnimation, {
              toValue: 0,
              duration: 76,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]),
      ]));
    }

    candyIdsRef.current = newCandyIds;
    for (const [candyId] of tileDropAnimsRef.current) {
      if (!newCandyIds.includes(candyId)) tileDropAnimsRef.current.delete(candyId);
    }
    for (const [candyId] of tileSettleAnimsRef.current) {
      if (!newCandyIds.includes(candyId)) tileSettleAnimsRef.current.delete(candyId);
    }
    for (const [candyId] of tileMatchAnimsRef.current) {
      if (!newCandyIds.includes(candyId)) tileMatchAnimsRef.current.delete(candyId);
    }
    boardRef.current = newBoard;
    setBoard(newBoard);

    const continueCascade = () => {
      const nextCheck = getIndicesMatchesWithSpecials(newBoard);
      if (nextCheck.matched.length > 0) {
        cascadeCountRef.current += 1;
        showCascadeCombo(cascadeCountRef.current);
        applyGravityAndFill(
          newBoard,
          nextCheck.matched,
          movesRef.current,
          nextCheck.specialCreations,
          [],
          false,
          false,
          true,
        );
      } else {
        const playableBoard = ensurePlayableBoard(newBoard, newCandyIds, updatedCrates);
        if (playableBoard.shuffled) {
          boardRef.current = playableBoard.board;
          candyIdsRef.current = playableBoard.candyIds;
          setBoard(playableBoard.board);
        }
        finishBoardAnimation();
        finishStableBoard(playableBoard.board, movesRef.current);
      }
    };

    if (anims.length > 0) {
      Animated.parallel(anims).start(({ finished }) => {
        if (!finished) {
          if (!isAnimatingRef.current) return;
          tileDropAnimsRef.current.forEach((animation) => {
            animation.stopAnimation();
            animation.setValue(0);
          });
          tileSettleAnimsRef.current.forEach((animation) => {
            animation.stopAnimation();
            animation.setValue(0);
          });
        }
        continueCascade();
      });
    } else {
      continueCascade();
    }

  };

  if (matchAnimations.length > 0) {
    Animated.parallel(matchAnimations).start(clearAndRefill);
  } else {
    clearAndRefill();
  }
};

  const triggerSpecialShake = (heavy: boolean) => {
    screenShakeAnim.stopAnimation();
    screenShakeAnim.setValue(0);
    const values = heavy ? [1, 2, 3, 4, 0] : [1, 2, 0];
    Animated.sequence(
      values.map((value, index) =>
        Animated.timing(screenShakeAnim, {
          toValue: value,
          duration: heavy ? (index === values.length - 1 ? 120 : 48) : 42,
          useNativeDriver: true,
        }),
      ),
    ).start();
  };

  const applyGravityAndFill = (
    currentBoard: string[],
    matchedIndices: number[],
    remainingMoves: number,
    specialCreations: SpecialCreation[] = [],
    directCrateHits: number[] = [],
    suppressAdjacentCrateHits = false,
    skipMatchedBurst = false,
    shatterMatchedCandies = false,
  ) => {
    const resolvedMatches = new Set(matchedIndices.filter(isPlayableIndex));
    const resolvedCrates = new Set(directCrateHits.filter(isPlayableIndex));
    const pendingSpecials = matchedIndices.filter(
      (index) =>
        isPlayableIndex(index) &&
        !crateRef.current.includes(index) &&
        isColorSpecial(currentBoard[index] || ''),
    );
    const activatedSpecials = new Set<number>();
    const generation = specialResolutionGenerationRef.current;
    beginBoardAnimation();

    const addBlastCell = (index: number) => {
      if (index < 0 || index >= currentBoard.length || !isPlayableIndex(index)) return;
      if (crateRef.current.includes(index)) {
        resolvedCrates.add(index);
        return;
      }
      resolvedMatches.add(index);
      if (isColorSpecial(currentBoard[index] || '') && !activatedSpecials.has(index)) {
        pendingSpecials.push(index);
      }
    };

    const resolveSpecials = async () => {
      while (pendingSpecials.length > 0) {
        const specialIndex = pendingSpecials.shift()!;
        if (activatedSpecials.has(specialIndex)) continue;
        activatedSpecials.add(specialIndex);
        const special = getCandySpecial(currentBoard[specialIndex] || '');
        if (!special) continue;

        if (special.kind === 'fish') {
          const crateTargets = crateRef.current.filter(isPlayableIndex);
          const collectionTargets =
            objectiveRef.current === 'crates'
              ? []
              : currentBoard
                  .map((item, index) =>
                    isPlayableIndex(index) &&
                    !crateRef.current.includes(index) &&
                    getCandyColor(item) === collectionColorRef.current
                      ? index
                      : -1,
                  )
                  .filter((index) => index >= 0);
          const playableTargets = boardMaskRef.current
            .map((active, index) => (active === 1 ? index : -1))
            .filter((index) => index >= 0);
          const targets =
            crateTargets.length > 0
              ? crateTargets
              : collectionTargets.length > 0
                ? collectionTargets
                : playableTargets;
          if (targets.length === 0) continue;
          const targetIndex = targets[Math.floor(Math.random() * targets.length)];
          const effect: FlyingFishEffect = {
            id: `flying-fish-${Date.now()}-${specialIndex}`,
            sourceIndex: specialIndex,
            targetIndex,
            color: special.color,
            progress: new Animated.Value(0),
          };
          soundManager.playFishFlight();
          setFlyingFishEffect(effect);
          await new Promise<void>((resolve) => {
            Animated.timing(effect.progress, {
              toValue: 1,
              duration: 620,
              easing: Easing.inOut(Easing.cubic),
              useNativeDriver: true,
            }).start(() => {
              setFlyingFishEffect((current) => current?.id === effect.id ? null : current);
              resolve();
            });
          });
          if (generation !== specialResolutionGenerationRef.current) return;

          soundManager.playFishImpact();
          triggerHapticImpact(Haptics.ImpactFeedbackStyle.Heavy);
          triggerSpecialShake(true);
          const targetRow = Math.floor(targetIndex / COLS);
          const targetCol = targetIndex % COLS;
          const blastCells: number[] = [];
          for (
            let row = Math.max(0, targetRow - 1);
            row <= Math.min(ROWS - 1, targetRow + 1);
            row++
          ) {
            for (
              let col = Math.max(0, targetCol - 1);
              col <= Math.min(COLS - 1, targetCol + 1);
              col++
            ) {
              const index = row * COLS + col;
              if (!isPlayableIndex(index)) continue;
              blastCells.push(index);
              addBlastCell(index);
            }
          }
          triggerBoardBurst(blastCells, false, currentBoard);
        } else {
          soundManager.playStripedBlast();
          triggerHapticImpact(Haptics.ImpactFeedbackStyle.Medium);
          triggerSpecialShake(false);
          const clearsColumn = special.kind === 'striped_v';
          const row = Math.floor(specialIndex / COLS);
          const col = specialIndex % COLS;
          const beam: StripedBeamEffect = {
            id: `striped-beam-${Date.now()}-${specialIndex}`,
            direction: clearsColumn ? 'column' : 'row',
            index: clearsColumn ? col : row,
            color: CANDY_PARTICLE_COLORS[special.color] || '#FFFFFF',
            progress: new Animated.Value(0),
          };
          setStripedBeamEffects((current) => [...current, beam]);
          await new Promise<void>((resolve) => {
            Animated.timing(beam.progress, {
              toValue: 1,
              duration: 300,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }).start(() => {
              setStripedBeamEffects((current) => current.filter((entry) => entry.id !== beam.id));
              resolve();
            });
          });
          if (generation !== specialResolutionGenerationRef.current) return;

          const lineCells: number[] = [];
          if (clearsColumn) {
            for (let lineRow = 0; lineRow < ROWS; lineRow++) {
              const index = lineRow * COLS + col;
              if (!isPlayableIndex(index)) continue;
              lineCells.push(index);
              addBlastCell(index);
            }
          } else {
            for (let lineCol = 0; lineCol < COLS; lineCol++) {
              const index = row * COLS + lineCol;
              if (!isPlayableIndex(index)) continue;
              lineCells.push(index);
              addBlastCell(index);
            }
          }
          triggerBoardBurst(lineCells, false, currentBoard);
        }
      }

      if (generation !== specialResolutionGenerationRef.current) return;
      applyGravityAndFillNow(
        currentBoard,
        Array.from(resolvedMatches),
        remainingMoves,
        specialCreations,
        Array.from(resolvedCrates),
        suppressAdjacentCrateHits || activatedSpecials.size > 0,
        skipMatchedBurst,
        shatterMatchedCandies,
      );
    };

    void resolveSpecials().catch((error) => {
      console.error('Failed to resolve special candy:', error);
      if (generation === specialResolutionGenerationRef.current) {
        setFlyingFishEffect(null);
        setStripedBeamEffects([]);
        finishBoardAnimation();
      }
    });
  };

  const finishLevelWin = () => {
    if (gameOverRef.current) return;
    setGameOver(true);
    gameOverRef.current = true;
    setShowSugarCrush(false);
    if (levelCompleteAdStartedRef.current) return;
    levelCompleteAdStartedRef.current = true;
    void showTransitionInterstitial()
      .catch((error) => {
        console.error('Failed to show the level-complete interstitial:', error);
        return false;
      })
      .then(() => {
        setCharacterCheerSignal((signal) => signal + 1);
        setResult('win');
        soundManager.playWin();
      });
  };

  const finishLevelLoss = () => {
    if (gameOverRef.current) return;
    setGameOver(true);
    gameOverRef.current = true;
    chargeLifeForLoss();
    setResult('lose');
    soundManager.playOver();
  };

  const startSugarCrush = (stableBoard: string[], remainingMoves: number) => {
    sugarCrushStartedRef.current = true;
    setShowSugarCrush(true);
    soundManager.playCombo();
    triggerHapticImpact(Haptics.ImpactFeedbackStyle.Heavy);
    const candidates = stableBoard
      .map((_, index) => index)
      .filter(
        (index) =>
          isPlayableIndex(index) &&
          !crateRef.current.includes(index) &&
          Boolean(stableBoard[index]),
      );
    for (let index = candidates.length - 1; index > 0; index--) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
    }
    const convertedIndices = candidates.slice(0, Math.min(remainingMoves, candidates.length));
    if (convertedIndices.length === 0) {
      finishLevelWin();
      return;
    }

    const sugarBoard = [...stableBoard];
    convertedIndices.forEach((index) => {
      const color = candyPoolRef.current[Math.floor(Math.random() * candyPoolRef.current.length)];
      const roll = Math.random();
      sugarBoard[index] =
        roll < 0.42
          ? `fish_${color}`
          : `striped_${roll < 0.71 ? 'h' : 'v'}_${color}`;
    });
    boardRef.current = sugarBoard;
    setBoard(sugarBoard);
    setMoves(0);
    movesRef.current = 0;
    applyGravityAndFill(sugarBoard, convertedIndices, 0, [], [], true, true);
  };

  const finishStableBoard = (stableBoard: string[], remainingMoves: number) => {
    const cratesComplete =
      objectiveRef.current === 'collect' || crateHitPointsRef.current.size === 0;
    const collectionComplete =
      objectiveRef.current === 'crates' || collectionRemainingRef.current <= 0;
    if (cratesComplete && collectionComplete) {
      if (pendingTargetFlightsRef.current > 0) {
        pendingStableBoardRef.current = { board: stableBoard, remainingMoves };
        return;
      }
      if (remainingMoves > 0 && !sugarCrushStartedRef.current) {
        startSugarCrush(stableBoard, remainingMoves);
      } else {
        finishLevelWin();
      }
      return;
    }
    if (remainingMoves <= 0) finishLevelLoss();
  };
  finishStableBoardRef.current = finishStableBoard;

  const deactivateBooster = () => {
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
  };

  const consumeBooster = (booster: BoosterType) => {
    const inventory: PlayerInventory = {
      coins: coinsRef.current,
      boosters: {
        ...boosterCountsRef.current,
        [booster]: Math.max(0, boosterCountsRef.current[booster] - 1),
      },
      adsWatchedCount: adsWatchedCountRef.current,
    };
    void updatePlayerInventory(inventory).catch((error) => {
      console.error('Booster was used, but inventory could not be saved:', error);
    });
  };

  const selectBooster = (booster: BoosterType) => {
    if (gameOverRef.current || isAnimatingRef.current) return;
    if (activeBoosterRef.current === booster) {
      deactivateBooster();
      soundManager.playPop();
      return;
    }
    if (boosterCountsRef.current[booster] <= 0) {
      setBoosterShopTarget(booster);
      setActiveModal('boosterQuick');
      return;
    }

    activeBoosterRef.current = booster;
    setActiveBooster(booster);
    setHandFirstIndex(null);
    soundManager.playPop();
  };

  const completeHandSwap = (firstIndex: number, secondIndex: number) => {
    cascadeCountRef.current = 1;
    const currentBoard = [...boardRef.current];
    const swappedCandyIds = [...candyIdsRef.current];
    const swappedBoard = [...currentBoard];
    [swappedBoard[firstIndex], swappedBoard[secondIndex]] = [
      swappedBoard[secondIndex],
      swappedBoard[firstIndex],
    ];
    [swappedCandyIds[firstIndex], swappedCandyIds[secondIndex]] = [
      swappedCandyIds[secondIndex],
      swappedCandyIds[firstIndex],
    ];

    const dx = ((secondIndex % COLS) - (firstIndex % COLS)) * tileSize;
    const dy = (Math.floor(secondIndex / COLS) - Math.floor(firstIndex / COLS)) * tileSize;
    try {
      beginBoardAnimation();
      setDraggedIndex(firstIndex);
      setSwapTargetIndex(secondIndex);
      dragPosition.setValue({ x: 0, y: 0 });
      swapPosition.setValue({ x: 0, y: 0 });

      Animated.parallel([
        Animated.timing(dragPosition, {
          toValue: { x: dx, y: dy },
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(swapPosition, {
          toValue: { x: -dx, y: -dy },
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        let animationContinues = false;
        try {
          clearDrag();
          if (!finished) return;
          boardRef.current = swappedBoard;
          candyIdsRef.current = swappedCandyIds;
          setBoard(swappedBoard);
          consumeBooster('hand');
          deactivateBooster();

          const { matched, specialCreations } = getIndicesMatchesWithSpecials(
            swappedBoard,
            crateRef.current,
            [firstIndex, secondIndex],
          );
          if (matched.length > 0) {
            applyGravityAndFill(
              swappedBoard,
              matched,
              movesRef.current,
              specialCreations,
              [],
              false,
              false,
              true,
            );
            animationContinues = true;
          }
        } finally {
          if (!animationContinues) {
            try {
              clearDrag();
            } finally {
              finishBoardAnimation();
            }
          }
        }
      });
    } catch (error) {
      try {
        clearDrag();
      } finally {
        finishBoardAnimation();
      }
      throw error;
    }
  };

  const handleBoosterBoardTap = (index: number) => {
    const booster = activeBoosterRef.current;
    if (!booster || gameOverRef.current || isAnimatingRef.current) return;

    const currentBoard = boardRef.current;
    const isCrate = crateRef.current.includes(index);
    if (index < 0 || index >= currentBoard.length) return;
    if (!isPlayableIndex(index)) return;

    if (booster === 'hand') {
      if (isCrate || !currentBoard[index]) return;

      if (handFirstIndex === null) {
        setHandFirstIndex(index);
        return;
      }

      if (handFirstIndex === index) {
        setHandFirstIndex(null);
        return;
      }

      const firstRow = Math.floor(handFirstIndex / COLS);
      const firstCol = handFirstIndex % COLS;
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      const adjacent = Math.abs(firstRow - row) + Math.abs(firstCol - col) === 1;
      if (adjacent && !crateRef.current.includes(handFirstIndex) && currentBoard[handFirstIndex]) {
        soundManager.playSwap();
        completeHandSwap(handFirstIndex, index);
      } else {
        setHandFirstIndex(index);
      }
      return;
    }

    if (booster === 'hammer') {
      if (!isCrate && !currentBoard[index]) return;
      soundManager.playBlast();
      consumeBooster('hammer');
      deactivateBooster();
      applyGravityAndFill(
        currentBoard,
        isCrate ? [] : [index],
        movesRef.current,
        [],
        isCrate ? [index] : [],
        true,
      );
      return;
    }

    if (booster === 'stripedBrush') {
      const row = Math.floor(index / COLS);
      const hitCandies: number[] = [];
      const hitCrates: number[] = [];
      for (let col = 0; col < COLS; col++) {
        const targetIndex = row * COLS + col;
        if (!isPlayableIndex(targetIndex)) continue;
        if (crateRef.current.includes(targetIndex)) hitCrates.push(targetIndex);
        else if (currentBoard[targetIndex]) hitCandies.push(targetIndex);
      }
      if (hitCandies.length === 0 && hitCrates.length === 0) return;
      soundManager.playBlast();
      consumeBooster('stripedBrush');
      deactivateBooster();
      applyGravityAndFill(currentBoard, hitCandies, movesRef.current, [], hitCrates, true);
      return;
    }

    if (booster === 'colorBomb') {
      if (isCrate || !currentBoard[index]) return;
      soundManager.playBlast();
      consumeBooster('colorBomb');
      deactivateBooster();
      executeColorBumperBlast(index, currentBoard[index], index, false);
      return;
    }

    const hitCandies: number[] = [];
    const hitCrates: number[] = [];
    const centerRow = Math.floor(index / COLS);
    const centerCol = index % COLS;
    for (let row = Math.max(0, centerRow - 1); row <= Math.min(ROWS - 1, centerRow + 1); row++) {
      for (let col = Math.max(0, centerCol - 1); col <= Math.min(COLS - 1, centerCol + 1); col++) {
        const targetIndex = row * COLS + col;
        if (crateRef.current.includes(targetIndex)) {
          hitCrates.push(targetIndex);
        } else if (currentBoard[targetIndex]) {
          hitCandies.push(targetIndex);
        }
      }
    }

    if (hitCandies.length === 0 && hitCrates.length === 0) return;
    soundManager.playBlast();
    consumeBooster('bomb');
    deactivateBooster();
    applyGravityAndFill(
      currentBoard,
      hitCandies,
      movesRef.current,
      [],
      hitCrates,
      true,
    );
  };

  const executeColorBumperBlast = (
    bombIndex: number,
    targetColor: string,
    otherIndex: number,
    consumesMove = true,
  ) => {
    beginBoardAnimation();
    setSpinningBombIndex(bombIndex);
    setBombOverlayPosition(null);
    setShowSupernova(false);
    if (colorBombLightningIntervalRef.current) {
      clearInterval(colorBombLightningIntervalRef.current);
      colorBombLightningIntervalRef.current = null;
    }
    setColorBombBolts([]);
    setColorBombCracks([]);
    bombLiftAnim.setValue(0);
    bombHaloAnim.setValue(0);
    bombBlastAnim.setValue(0);
    supernovaAnim.setValue(0);
    screenShakeAnim.setValue(0);
    bombSpinAnim.setValue(0);
    bombRingSpinAnim.setValue(0);

    bombSpinLoop.current?.stop();
    bombSpinLoop.current = Animated.loop(Animated.timing(bombSpinAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.linear,
      useNativeDriver: true,
    }));
    bombSpinLoop.current.start();
    bombRingSpinLoop.current?.stop();
    bombRingSpinLoop.current = Animated.loop(Animated.timing(bombRingSpinAnim, {
      toValue: 1,
      duration: 1100,
      easing: Easing.linear,
      useNativeDriver: true,
    }));
    bombRingSpinLoop.current.start();
    bombHaloLoop.current = Animated.loop(
      Animated.sequence([
        Animated.timing(bombHaloAnim, {
          toValue: 1,
          duration: 170,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(bombHaloAnim, {
          toValue: 0,
          duration: 170,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    bombHaloLoop.current.start();

    soundManager.playBlast();

    const blastBoard = [...boardRef.current];
    const clearsAllColors = targetColor === 'bomb';
    const targetCandyColor = getCandyColor(targetColor) || targetColor;
    const matchedIndices: number[] = [bombIndex];
    const targetIndices: number[] = [];

    blastBoard.forEach((candy, idx) => {
      if (
        (clearsAllColors || getCandyColor(candy || '') === targetCandyColor) &&
        idx !== bombIndex &&
        isPlayableIndex(idx) &&
        !crateRef.current.includes(idx)
      ) {
        matchedIndices.push(idx);
        targetIndices.push(idx);
      }
    });

    const remainingMoves = Math.max(0, movesRef.current - (consumesMove ? 1 : 0));
    const generation = targetFlightGeneration.current;
    const activationStartedAt = Date.now();
    let detonationStarted = false;
    let blastResolved = false;
    const finishBlast = () => {
      if (blastResolved || generation !== targetFlightGeneration.current) return;
      blastResolved = true;
      if (colorBombResolutionTimeoutRef.current) {
        clearTimeout(colorBombResolutionTimeoutRef.current);
        colorBombResolutionTimeoutRef.current = null;
      }
      if (colorBombLightningIntervalRef.current) {
        clearInterval(colorBombLightningIntervalRef.current);
        colorBombLightningIntervalRef.current = null;
      }
      bombLiftAnim.stopAnimation();
      bombBlastAnim.stopAnimation();
      supernovaAnim.stopAnimation();
      screenShakeAnim.stopAnimation();
      bombSpinLoop.current?.stop();
      bombSpinLoop.current = null;
      bombRingSpinLoop.current?.stop();
      bombRingSpinLoop.current = null;
      bombHaloLoop.current?.stop();
      bombHaloLoop.current = null;
      setShowSupernova(false);
      setSupernovaCenter(null);
      setColorBombBolts([]);
      setColorBombCracks([]);
      setShatteringIndices([]);
      setMatchedIndicesState([]);
      setSpinningBombIndex(null);
      setBombOverlayPosition(null);
      applyGravityAndFill(blastBoard, matchedIndices, remainingMoves, [], [], false, true);
    };
    colorBombResolutionTimeoutRef.current = setTimeout(() => {
      console.error('Color Bomb animation timed out; resolving the blast safely.');
      finishBlast();
    }, 8000);
    const detonateBlast = (centerX: number, centerY: number) => {
      if (
        generation !== targetFlightGeneration.current ||
        detonationStarted ||
        blastResolved
      ) {
        return;
      }
      detonationStarted = true;
      setSupernovaCenter({ x: centerX, y: centerY });
      setShowSupernova(true);
      triggerBoardBurst([bombIndex, ...targetIndices], false, blastBoard);
      bombBlastAnim.setValue(0);
      supernovaAnim.setValue(0);
      screenShakeAnim.setValue(0);

      Animated.sequence([
        Animated.timing(screenShakeAnim, {
          toValue: 1,
          duration: 55,
          useNativeDriver: true,
        }),
        Animated.timing(screenShakeAnim, {
          toValue: 2,
          duration: 55,
          useNativeDriver: true,
        }),
        Animated.timing(screenShakeAnim, {
          toValue: 3,
          duration: 55,
          useNativeDriver: true,
        }),
        Animated.timing(screenShakeAnim, {
          toValue: 4,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(screenShakeAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      Animated.timing(bombBlastAnim, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();

      Animated.sequence([
        Animated.timing(supernovaAnim, {
          toValue: 1,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(supernovaAnim, {
          toValue: 0,
          duration: 410,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (generation !== targetFlightGeneration.current || blastResolved) return;
        if (!finished) {
          finishBlast();
          return;
        }
        finishBlast();
      });
    };
    if (!gameRootRef.current || !boardContainerRef.current) {
      triggerBoardBurst(matchedIndices, false, blastBoard);
      finishBlast();
      return;
    }

    gameRootRef.current.measureInWindow((rootX, rootY) => {
      boardContainerRef.current?.measureInWindow((boardX, boardY) => {
        if (generation !== targetFlightGeneration.current) return;

        const bombStartX =
          boardX - rootX + 6 + (bombIndex % COLS) * tileSize + tileSize / 2;
        const bombStartY =
          boardY - rootY + 6 + Math.floor(bombIndex / COLS) * tileSize + tileSize / 2;
        const hoverX = boardX - rootX + 6 + boardWidth / 2;
        const hoverY = boardY - rootY + 6 + boardHeight / 2;
        setBombOverlayPosition({
          x: bombStartX - tileSize / 2,
          y: bombStartY - tileSize / 2,
          liftX: hoverX - bombStartX,
          liftY: hoverY - bombStartY,
        });
        setSupernovaCenter({ x: hoverX, y: hoverY });

        Animated.timing(bombLiftAnim, {
          toValue: 1,
          duration: 350,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (generation !== targetFlightGeneration.current || blastResolved) return;
          if (!finished) {
            finishBlast();
            return;
          }

          setMatchedIndicesState([bombIndex]);
          if (targetIndices.length === 0) {
            Animated.delay(Math.max(0, 1800 - (Date.now() - activationStartedAt))).start(() => {
              detonateBlast(hoverX, hoverY);
            });
            return;
          }

          const boltColors = ['#00F5FF', '#FFF45C', '#FF4DCE', '#8A5CFF', '#FF963B'];
          const bolts: ColorBombBolt[] = [];
          const cracks: ColorBombCrack[] = [];
          const impactAnimations: Animated.CompositeAnimation[] = [];

          targetIndices.forEach((index, boltIndex) => {
            const targetX =
              boardX - rootX + 6 + (index % COLS) * tileSize + tileSize / 2;
            const targetY =
              boardY - rootY + 6 + Math.floor(index / COLS) * tileSize + tileSize / 2;
            const progress = new Animated.Value(0);
            const color = boltColors[boltIndex % boltColors.length];
            const id = `color-bomb-bolt-${generation}-${index}`;

            bolts.push({
              id,
              color,
              startX: hoverX,
              startY: hoverY,
              targetX,
              targetY,
              progress: 0,
              points: createColorBombLightningPoints(hoverX, hoverY, targetX, targetY),
            });
            cracks.push({
              id: `color-bomb-crack-${generation}-${index}`,
              index,
              x: targetX,
              y: targetY,
              color,
              progress,
            });
            impactAnimations.push(
              Animated.timing(progress, {
                toValue: 1,
                duration: COLOR_BOMB_BOLT_TRAVEL_MS + COLOR_BOMB_LIGHTNING_HOLD_MS,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
            );
          });

          setColorBombBolts(bolts);
          setColorBombCracks(cracks);
          const lightningStartedAt = Date.now();
          let lastJitterAt = lightningStartedAt;
          colorBombLightningIntervalRef.current = setInterval(() => {
            if (generation !== targetFlightGeneration.current || blastResolved) return;
            const now = Date.now();
            const shouldJitter = now - lastJitterAt >= 55;
            if (shouldJitter) lastJitterAt = now;
            setColorBombBolts((currentBolts) =>
              currentBolts.map((bolt) => ({
                ...bolt,
                progress: Math.min(1, (now - lightningStartedAt) / COLOR_BOMB_BOLT_TRAVEL_MS),
                points: shouldJitter
                  ? createColorBombLightningPoints(
                      bolt.startX,
                      bolt.startY,
                      bolt.targetX,
                      bolt.targetY,
                    )
                  : bolt.points,
              })),
            );
          }, 16);
          Animated.parallel(impactAnimations).start(({ finished: impactsFinished }) => {
            if (colorBombLightningIntervalRef.current) {
              clearInterval(colorBombLightningIntervalRef.current);
              colorBombLightningIntervalRef.current = null;
            }
            if (generation !== targetFlightGeneration.current || blastResolved) return;
            if (!impactsFinished) {
              finishBlast();
              return;
            }
            setMatchedIndicesState(matchedIndices);
            setShatteringIndices(matchedIndices);
            triggerCandyShatter(
              targetIndices.filter((index) => !isColorSpecial(blastBoard[index] || '')),
              blastBoard,
            );
            detonateBlast(hoverX, hoverY);
          });
        });
      });
    });
  };
    const getSwapTarget = (startIndex: number, direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    if (gameOverRef.current || movesRef.current <= 0 || isAnimatingRef.current) return -1;

    const row = Math.floor(startIndex / COLS);
    const col = startIndex % COLS;
    let targetIndex = -1;

    if (direction === 'LEFT' && col > 0) targetIndex = startIndex - 1;
    if (direction === 'RIGHT' && col < COLS - 1) targetIndex = startIndex + 1;
    if (direction === 'UP' && row > 0) targetIndex = startIndex - COLS;
    if (direction === 'DOWN' && row < ROWS - 1) targetIndex = startIndex + COLS;

    if (targetIndex === -1) return -1;
    const isSwappableCell = (index: number) =>
      isPlayableIndex(index) &&
      Boolean(boardRef.current[index]) &&
      !crateRef.current.includes(index);
    if (!isSwappableCell(startIndex) || !isSwappableCell(targetIndex)) return -1;

    return targetIndex;
  };
  const getSwipeThreshold = () => Math.max(10, Math.min(12, tileSize * 0.3));
  const getSwipeDirection = (dx: number, dy: number): 'UP' | 'DOWN' | 'LEFT' | 'RIGHT' =>
    Math.abs(dx) > Math.abs(dy)
      ? dx > 0 ? 'RIGHT' : 'LEFT'
      : dy < 0 ? 'UP' : 'DOWN';

  const handleSwipeMove = (startIndex: number, direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    resetHintIdleTimer();
    const targetIndex = getSwapTarget(startIndex, direction);
    if (targetIndex === -1) return;
    cascadeCountRef.current = 1;

    const currentBoard = [...boardRef.current];
    const currentCandyIds = [...candyIdsRef.current];
    const piece1 = currentBoard[startIndex];
    const piece2 = currentBoard[targetIndex];

    const dx = ((targetIndex % COLS) - (startIndex % COLS)) * tileSize;
    const dy = (Math.floor(targetIndex / COLS) - Math.floor(startIndex / COLS)) * tileSize;

    soundManager.playSwap();
    try {
      beginBoardAnimation();
      setDraggedIndex(startIndex);
      setSwapTargetIndex(targetIndex);
      dragPosition.setValue({ x: 0, y: 0 });
      swapPosition.setValue({ x: 0, y: 0 });

      Animated.parallel([
        Animated.timing(dragPosition, {
          toValue: { x: dx, y: dy },
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(swapPosition, {
          toValue: { x: -dx, y: -dy },
          duration: 110,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        let animationContinues = false;
        try {
          if (!finished) return;
          if (isColorSpecial(piece1) && isColorSpecial(piece2)) {
            clearDrag();
            const swapped = [...currentBoard];
            const swappedCandyIds = [...currentCandyIds];
            swapped[startIndex] = piece2;
            swapped[targetIndex] = piece1;
            [swappedCandyIds[startIndex], swappedCandyIds[targetIndex]] = [
              swappedCandyIds[targetIndex],
              swappedCandyIds[startIndex],
            ];
            const remainingMoves = Math.max(0, movesRef.current - 1);
            boardRef.current = swapped;
            candyIdsRef.current = swappedCandyIds;
            setBoard(swapped);
            applyGravityAndFill(swapped, [startIndex, targetIndex], remainingMoves);
            animationContinues = true;
            return;
          }
          if (piece1 === 'bomb' || piece2 === 'bomb') {
            const bombIndex = piece1 === 'bomb' ? startIndex : targetIndex;
            const otherPiece = piece1 === 'bomb' ? piece2 : piece1;
            const otherIndex = piece1 === 'bomb' ? targetIndex : startIndex;
            clearDrag();
            executeColorBumperBlast(bombIndex, otherPiece, otherIndex);
            animationContinues = true;
            return;
          }

          const swapped = [...currentBoard];
          const swappedCandyIds = [...currentCandyIds];
          swapped[startIndex] = piece2;
          swapped[targetIndex] = piece1;
          [swappedCandyIds[startIndex], swappedCandyIds[targetIndex]] = [
            swappedCandyIds[targetIndex],
            swappedCandyIds[startIndex],
          ];

          const { matched, specialCreations } = getIndicesMatchesWithSpecials(
            swapped,
            crateRef.current,
            [startIndex, targetIndex],
          );
          const isValidMatch =
            matched.includes(startIndex) || matched.includes(targetIndex);

          if (!isValidMatch) {
            soundManager.playInvalid();
            Animated.parallel([
              Animated.timing(dragPosition, {
                toValue: { x: 0, y: 0 },
                duration: 110,
                easing: Easing.out(Easing.back(1.15)),
                useNativeDriver: true,
              }),
              Animated.timing(swapPosition, {
                toValue: { x: 0, y: 0 },
                duration: 110,
                easing: Easing.out(Easing.back(1.15)),
                useNativeDriver: true,
              }),
            ]).start(() => {
              try {
                clearDrag();
              } finally {
                finishBoardAnimation();
              }
            });
            animationContinues = true;
            return;
          }

          clearDrag();
          const remainingMoves = movesRef.current - 1;
          boardRef.current = swapped;
          candyIdsRef.current = swappedCandyIds;
          setBoard(swapped);
          applyGravityAndFill(
            swapped,
            matched,
            remainingMoves,
            specialCreations,
            [],
            false,
            false,
            true,
          );
          animationContinues = true;
        } finally {
          if (!animationContinues) {
            try {
              clearDrag();
            } finally {
              finishBoardAnimation();
            }
          }
        }
      });
    } catch (error) {
      try {
        clearDrag();
      } finally {
        finishBoardAnimation();
      }
      throw error;
    }
  };

  const getPointerPosition = (event: any) => {
    const native = event?.nativeEvent ?? event;
    const point = native.changedTouches?.[0] ?? native.touches?.[0] ?? native;
    return {
      x: point.pageX ?? point.clientX ?? 0,
      y: point.pageY ?? point.clientY ?? 0,
    };
  };

  const getBoardCellIndex = (pageX: number, pageY: number) => {
    const { x, y, width, height } = boardGridBoundsRef.current;
    const localX = pageX - x;
    const localY = pageY - y;
    if (width <= 0 || height <= 0 || localX < 0 || localY < 0 || localX >= width || localY >= height) {
      return -1;
    }

    const fromCol = Math.floor(localX / tileSize);
    const fromRow = Math.floor(localY / tileSize);
    if (fromCol < 0 || fromCol >= COLS || fromRow < 0 || fromRow >= ROWS) return -1;
    return fromRow * COLS + fromCol;
  };

  const handlePointerDown = (event: any, index: number) => {
    resetHintIdleTimer();
    const boosterActive = activeBoosterRef.current !== null;
    if (gameOverRef.current || (!boosterActive && movesRef.current <= 0)) return;
    const { x, y } = getPointerPosition(event);
    const boardIndex = getBoardCellIndex(x, y);
    const startIndex = boardIndex >= 0 ? boardIndex : index;
    if (
      !isPlayableIndex(startIndex) ||
      (!boosterActive && crateRef.current.includes(startIndex))
    ) {
      return;
    }
    touchStartRef.current = { x, y, index: startIndex };
  };

  const handleBoardPointerDown = (event: any) => {
    const { x, y } = getPointerPosition(event);
    const index = getBoardCellIndex(x, y);
    if (index >= 0) handlePointerDown(event, index);
  };

  const handlePointerMove = (event: any) => {
    if (!touchStartRef.current || isAnimatingRef.current) return;
    const { x, y } = getPointerPosition(event);
    const dx = x - touchStartRef.current.x;
    const dy = y - touchStartRef.current.y;
    const threshold = getSwipeThreshold();

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      if (activeBoosterRef.current) {
        touchStartRef.current = null;
        return;
      }

      const startIndex = touchStartRef.current.index;
      touchStartRef.current = null;

      handleSwipeMove(startIndex, getSwipeDirection(dx, dy));
    }
  };

  const handleBoardPointerUp = (event: any, index: number) => {
    resetHintIdleTimer();
    const start = touchStartRef.current;
    if (!start) return;

    const { x, y } = getPointerPosition(event);
    const dx = x - start.x;
    const dy = y - start.y;
    const threshold = getSwipeThreshold();
    touchStartRef.current = null;

    if (activeBoosterRef.current) {
      const releaseIndex = getBoardCellIndex(x, y);
      if (
        start.index === (releaseIndex >= 0 ? releaseIndex : index) &&
        Math.abs(dx) <= threshold &&
        Math.abs(dy) <= threshold
      ) {
        handleBoosterBoardTap(start.index);
      }
      return;
    }

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      handleSwipeMoveRef.current(start.index, getSwipeDirection(dx, dy));
    }
  };

  tileInteractionHandlersRef.current = { handleBoardPointerUp };

  const handlePointerUp = (event: any) => {
    resetHintIdleTimer();
    const start = touchStartRef.current;
    if (!start) return;
    const { x, y } = getPointerPosition(event);
    const dx = x - start.x;
    const dy = y - start.y;
    const threshold = getSwipeThreshold();
    touchStartRef.current = null;

    if (
      !activeBoosterRef.current &&
      (Math.abs(dx) > threshold || Math.abs(dy) > threshold)
    ) {
      handleSwipeMoveRef.current(start.index, getSwipeDirection(dx, dy));
    }
  };

  const handlePointerCancel = () => {
    resetHintIdleTimer();
    touchStartRef.current = null;
  };

  const clearDrag = () => {
    dragPosition.setValue({ x: 0, y: 0 });
    swapPosition.setValue({ x: 0, y: 0 });
    setDraggedIndex(null);
    setSwapTargetIndex(null);
  };

  handleSwipeMoveRef.current = handleSwipeMove;
  handleBoosterBoardTapRef.current = handleBoosterBoardTap;
  if (tilePanRespondersRef.current.length !== ROWS * COLS) {
    tilePanRespondersRef.current = Array.from({ length: ROWS * COLS }, (_, index) => {
      let swipeHandled = false;
      let swipeStartIndex = index;

      return PanResponder.create({
        onStartShouldSetPanResponder: (event) => {
          const { x, y } = getPointerPosition(event);
          const boardIndex = getBoardCellIndex(x, y);
          const touchIndex = boardIndex >= 0 ? boardIndex : index;
          return (
            !gameOverRef.current &&
            !isAnimatingRef.current &&
            isPlayableIndex(touchIndex) &&
            (activeBoosterRef.current !== null ||
              (movesRef.current > 0 && !crateRef.current.includes(touchIndex)))
          );
        },
        onPanResponderGrant: (event) => {
          resetHintIdleTimer();
          swipeHandled = false;
          const { x, y } = getPointerPosition(event);
          const boardIndex = getBoardCellIndex(x, y);
          swipeStartIndex = boardIndex >= 0 ? boardIndex : index;
        },
        onPanResponderMove: (_, gestureState) => {
          if (swipeHandled) return;
          if (isAnimatingRef.current) {
            swipeHandled = true;
            return;
          }

          const { dx, dy } = gestureState;
          const threshold = getSwipeThreshold();
          if (Math.abs(dx) <= threshold && Math.abs(dy) <= threshold) return;

          swipeHandled = true;
          if (activeBoosterRef.current) return;

          handleSwipeMoveRef.current(
            swipeStartIndex,
            getSwipeDirection(dx, dy),
          );
        },
        onPanResponderRelease: (_, gestureState) => {
          resetHintIdleTimer();
          touchStartRef.current = null;
          if (swipeHandled) return;
          swipeHandled = true;
          const threshold = getSwipeThreshold();
          const crossedSwipeThreshold =
            Math.abs(gestureState.dx) > threshold ||
            Math.abs(gestureState.dy) > threshold;
          if (activeBoosterRef.current) {
            if (!crossedSwipeThreshold) handleBoosterBoardTapRef.current(index);
          } else if (crossedSwipeThreshold) {
            handleSwipeMoveRef.current(
              swipeStartIndex,
              getSwipeDirection(gestureState.dx, gestureState.dy),
            );
          }
        },
        onPanResponderTerminate: () => {
          resetHintIdleTimer();
          swipeHandled = true;
          touchStartRef.current = null;
        },
        onPanResponderTerminationRequest: () => false,
      });
    });
  }

  const crateSet = new Set(crateCells);
  const matchedIndicesSet = new Set(matchedIndicesState);
  const shatteringIndicesSet = new Set(shatteringIndices);
  const impactAnimationsByIndex = new Map(
    colorBombCracks.map((crack) => [crack.index, crack.progress]),
  );
  const renderBoosterIcon = (booster: BoosterType, fontSize = 26) => {
    if (booster === 'hand') return <Text style={{ fontSize }}>🖐️</Text>;
    if (booster === 'bomb') return <Text style={{ fontSize }}>💣</Text>;
    if (booster === 'stripedBrush') return <Text style={{ fontSize }}>🖌️</Text>;
    if (booster === 'colorBomb') {
      return (
        <Image
          source={CANDY_ASSETS.bomb}
          style={{ width: fontSize + 10, height: fontSize + 10 }}
          resizeMode="contain"
        />
      );
    }

    return (
      <View style={{ width: 32, height: 32, transform: [{ rotate: '-35deg' }] }}>
        <View style={{
          position: 'absolute',
          left: 13,
          top: 10,
          width: 7,
          height: 21,
          borderRadius: 3,
          backgroundColor: '#8D5524',
          borderWidth: 1,
          borderColor: '#F4C095',
        }} />
        <View style={{
          position: 'absolute',
          left: 4,
          top: 4,
          width: 25,
          height: 10,
          borderRadius: 3,
          backgroundColor: '#DDE4EC',
          borderWidth: 1,
          borderColor: '#FFFFFF',
        }} />
        <View style={{
          position: 'absolute',
          left: 4,
          top: 4,
          width: 8,
          height: 10,
          borderTopLeftRadius: 3,
          borderBottomLeftRadius: 3,
          backgroundColor: '#8F9AA8',
        }} />
      </View>
    );
  };
  const renderRewardBoosterIcon = (booster: BoosterType) => {
    if (booster === 'hammer') {
      return <View style={styles.rewardHammerIcon}>{renderBoosterIcon('hammer', 32)}</View>;
    }
    if (booster === 'hand') {
      return (
        <View style={styles.rewardHandIcon}>
          {[0, 1, 2, 3].map((finger) => (
            <View key={finger} style={[styles.rewardHandFinger, { left: 3 + finger * 6 }]} />
          ))}
          <View style={styles.rewardHandPalm} />
          <View style={styles.rewardHandThumb} />
        </View>
      );
    }
    if (booster === 'bomb') {
      return (
        <View style={styles.rewardBombIcon}>
          <View style={styles.rewardBombFuse} />
          <View style={styles.rewardBombFuseSpark} />
          <View style={styles.rewardBombShine} />
        </View>
      );
    }
    if (booster === 'stripedBrush') {
      return (
        <View style={styles.rewardBrushIcon}>
          <View style={styles.rewardBrushHandle} />
          <View style={styles.rewardBrushFerrule} />
          <View style={styles.rewardBrushHead} />
          <View style={styles.rewardBrushBristles} />
        </View>
      );
    }
    return (
      <Image
        source={CANDY_ASSETS.bomb}
        style={styles.rewardRowIconImage}
        resizeMode="contain"
      />
    );
  };
  const currentLevelTranslateY = currentLevelFloat.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -5],
  });
  const currentLevelScale = currentLevelPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.07],
  });
  const currentLevelGlowOpacity = currentLevelPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.08, 0.3],
  });
  const currentLevelGlowScale = currentLevelPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.35],
  });

  const handleReferApp = async () => {
    const referralMessage =
      'Join me in Candy Crunch! Play now: https://play.google.com/store/apps/details?id=com.rashiddigitalstudio.candycrunch';

    try {
      if (
        Platform.OS === 'web' &&
        typeof navigator !== 'undefined' &&
        typeof navigator.share !== 'function'
      ) {
        if (!navigator.clipboard?.writeText) {
          throw new Error('Sharing and clipboard are unavailable in this browser.');
        }
        await navigator.clipboard.writeText(referralMessage);
        alert('Referral link copied. Share it with your friends!');
        return;
      }

      await Share.share({ message: referralMessage, title: 'Play Candy Crunch' });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      console.error('Failed to share Candy Crunch referral:', error);
      alert('Could not share the referral link. Please try again.');
    }
  };

  const handleMusicToggle = async () => {
    try {
      const muted = await soundManager.toggleMute();
      setMusicMuted(muted);
      if (!muted) await soundManager.playBGM();
    } catch (error) {
      console.error('Failed to toggle background music:', error);
      setMusicMuted(soundManager.getMuted());
    }
  };

  const handleSfxVolumeChange = (volume: number) => {
    const updatedVolume = soundManager.setSfxVolume(volume);
    if (updatedVolume > 0) lastSfxVolume.current = updatedVolume;
    setSfxVolume(updatedVolume);
  };

  const handleSfxToggle = () => {
    handleSfxVolumeChange(sfxVolume > 0 ? 0 : lastSfxVolume.current);
  };

  const handleMusicVolumeChange = async (volume: number) => {
    const updatedVolume = soundManager.setMusicVolume(volume);
    setMusicVolume(updatedVolume);
    const shouldMute = updatedVolume === 0;
    if (shouldMute === musicMuted) return;

    try {
      await soundManager.setMusicMuted(shouldMute);
      setMusicMuted(shouldMute);
      if (!shouldMute) await soundManager.playBGM();
    } catch (error) {
      console.error('Failed to update background music volume:', error);
      setMusicMuted(soundManager.getMuted());
    }
  };

  const handleExitLevel = () => {
    soundManager.playPop();
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
    setActiveModal(null);
    setScreen('home');
  };

  const handleResultHome = () => {
    if (result === 'win') {
      const nextLvl = Math.max(highestUnlockedLevel, currentLevel + 1);
      setCurrentLevel(nextLvl);
      setHighestUnlockedLevel(nextLvl);
      void writeGameStorage(HIGHEST_UNLOCKED_LEVEL_KEY, String(nextLvl)).catch((error) => {
        console.error('Failed to save unlocked level progress:', error);
      });
    }
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
    setResult(null);
    setScreen('home');
  };

  const startLevel = (levelId: number) => {
    if (
      !levelProgressLoaded ||
      !livesLoaded ||
      !inventoryLoaded ||
      !Number.isInteger(levelId) ||
      levelId < 1 ||
      levelId > highestUnlockedLevel
    ) return;
    if (livesRef.current.count <= 0) {
      setRewardToast(null);
      setActiveModal('lives');
      return;
    }
    try {
      if (!resetGame(levelId)) return;
      setScreen('game');
    } catch (error) {
      console.error(`Failed to start level ${levelId}:`, error);
      alert('Could not start this level. Please try again.');
    }
  };

  const buyShopBooster = async (booster: BoosterType, price: number) => {
    if (!inventoryLoaded) return false;
    if (coinsRef.current < price) {
      alert('Not enough coins. Earn more coins and try again.');
      return false;
    }
    const inventory: PlayerInventory = {
      coins: coinsRef.current - price,
      boosters: {
        ...boosterCountsRef.current,
        [booster]: boosterCountsRef.current[booster] + 1,
      },
      adsWatchedCount: adsWatchedCountRef.current,
    };
    try {
      await updatePlayerInventory(inventory);
      return true;
    } catch (error) {
      console.error('Failed to buy booster:', error);
      alert('Your purchase could not be saved. Please try again.');
      return false;
    }
  };

  const buyQuickBooster = async (booster: BoosterType, price: number) => {
    if (await buyShopBooster(booster, price)) {
      activeBoosterRef.current = booster;
      setActiveBooster(booster);
      setActiveModal(null);
    }
  };

  const watchAdForBooster = (booster: BoosterType) => {
    if (!hasRewardedAdReady || isRewardedAdShowing) return;
    boosterRewardTypeRef.current = booster;
    rewardedAdPurposeRef.current = 'booster';
    setRewardToast(null);
    void showRewardedAd();
  };

  const refillLivesWithCoins = async () => {
    if (!inventoryLoaded || !livesLoaded || livesRef.current.count >= MAX_LIVES) return;
    if (coinsRef.current < 50) {
      alert('You need 50 coins to refill your lives.');
      return;
    }
    const inventory: PlayerInventory = {
      coins: coinsRef.current - 50,
      boosters: { ...boosterCountsRef.current },
      adsWatchedCount: adsWatchedCountRef.current,
    };
    try {
      await updatePlayerInventory(inventory);
      persistLives({ count: MAX_LIVES, nextLifeAt: null });
      setRewardToast('Lives refilled!');
    } catch (error) {
      console.error('Failed to refill lives with coins:', error);
      alert('Your purchase could not be saved. Please try again.');
    }
  };

  const buyExtraMovesWithCoins = async () => {
    if (!inventoryLoaded || extraMovesPurchasePendingRef.current) return;
    const currentCoins = coinsRef.current;
    if (currentCoins < EXTRA_MOVES_COIN_COST) return;

    extraMovesPurchasePendingRef.current = true;
    setExtraMovesPurchasePending(true);
    const nextInventory: PlayerInventory = {
      coins: currentCoins - EXTRA_MOVES_COIN_COST,
      boosters: { ...boosterCountsRef.current },
      adsWatchedCount: adsWatchedCountRef.current,
    };
    try {
      await updatePlayerInventory(nextInventory);
      continueWithExtraMoves();
    } catch (error) {
      console.error('Failed to buy extra moves with coins:', error);
      alert('Your purchase could not be saved. Please try again.');
    } finally {
      extraMovesPurchasePendingRef.current = false;
      setExtraMovesPurchasePending(false);
    }
  };

  const handlePurchaseExtraMoves = () => {
    setActiveModal('shop');
    void purchaseFlow.purchase('starter_pack_19');
  };

  const continueWithPurchasedExtraMoves = async () => {
    if (extraMovesRef.current < EXTRA_MOVES_AMOUNT) return;
    try {
      await updatePlayerInventory({
        coins: coinsRef.current,
        boosters: { ...boosterCountsRef.current },
        adsWatchedCount: adsWatchedCountRef.current,
        extraMoves: extraMovesRef.current - EXTRA_MOVES_AMOUNT,
      });
      continueWithExtraMoves();
    } catch (error) {
      console.error('Failed to use purchased extra moves:', error);
      alert('Your continue could not be saved. Please try again.');
    }
  };

  const watchAdForExtraMoves = () => {
    if (!hasRewardedAdReady || isRewardedAdShowing) return;
    rewardedAdPurposeRef.current = 'extra-moves';
    setRewardToast(null);
    void showRewardedAd();
  };

  const watchAdForLives = () => {
    rewardedAdPurposeRef.current = 'life-refill';
    setRewardToast(null);
    void showRewardedAd();
  };

  const changeDebugMapPoint = (direction: -1 | 1) => {
    if (!ENABLE_MAP_POSITION_DEBUG || orderedDebugMapPoints.length === 0) return;
    const selectedIndex = orderedDebugMapPoints.findIndex(
      (point) => point.levelId === selectedDebugMapPointId,
    );
    const startIndex = selectedIndex < 0 ? 0 : selectedIndex;
    const nextIndex =
      (startIndex + direction + orderedDebugMapPoints.length) % orderedDebugMapPoints.length;
    setSelectedDebugMapPointId(orderedDebugMapPoints[nextIndex].levelId);
  };

  const addDebugMapPoint = () => {
    if (!ENABLE_MAP_POSITION_DEBUG) return;
    const pointId = nextDebugMapPointIdRef.current;
    nextDebugMapPointIdRef.current += 1;
    setDebugMapPoints((points) => [
      ...points,
      {
        levelId: pointId,
        tileFromBottom: selectedDebugMapPoint?.tileFromBottom ?? 0,
        x: 0.5,
        y: 0.5,
      },
    ]);
    setSelectedDebugMapPointId(pointId);
    setDebugMapEditMode(true);
    setDebugMapPanelExpanded(false);
  };

  const deleteDebugMapPoint = () => {
    if (
      !ENABLE_MAP_POSITION_DEBUG ||
      !selectedDebugMapPoint ||
      orderedDebugMapPoints.length <= 1
    ) {
      return;
    }
    const selectedIndex = orderedDebugMapPoints.findIndex(
      (point) => point.levelId === selectedDebugMapPoint.levelId,
    );
    const nextPoint =
      selectedIndex === 0
        ? orderedDebugMapPoints[1]
        : orderedDebugMapPoints[selectedIndex - 1];
    setDebugMapPoints((points) =>
      points.filter((point) => point.levelId !== selectedDebugMapPoint.levelId),
    );
    setSelectedDebugMapPointId(nextPoint.levelId);
  };

  const showDebugMapCoordinates = () => {
    if (!ENABLE_MAP_POSITION_DEBUG) return;
    const coordinates = `const MAP_POINTS_BY_BACKGROUND = {\n${HOME_MAP_BACKGROUND_NAMES.map(
      (backgroundName, backgroundIndex) => {
        const points = orderedDebugMapPoints
          .filter(
            (point) =>
              Math.min(point.tileFromBottom, HOME_MAP_BACKGROUNDS.length - 1) ===
              backgroundIndex,
          )
          .map(
            (point) =>
              `    { levelId: ${point.levelId}, x: ${point.x.toFixed(3)}, y: ${point.y.toFixed(3)} }`,
          );
        return `  '${backgroundName}': [\n${points.join(',\n')}\n  ]`;
      },
    ).join(',\n')}\n};`;

    console.log('Updated map coordinates grouped by background:\n', coordinates);
    setDebugCoordinatesOutput(coordinates);
    setDebugCoordinatesModalVisible(true);
  };

  const placeSelectedDebugMapPoint = (pageX: number, pageY: number) => {
    if (!ENABLE_MAP_POSITION_DEBUG || !debugMapEditMode || !selectedDebugMapPoint) return;
    const contentY = mapScrollOffsetRef.current + pageY;
    const pageIndex = Math.floor(contentY / mapHeight);
    const tileFromBottom = homeMapPageCount - 1 - pageIndex;
    const mapX = Math.max(0, Math.min(1, pageX / mapWidth));
    const mapY = Math.max(0, Math.min(1, (contentY - pageIndex * mapHeight) / mapHeight));
    setDebugMapPoints((points) =>
      points.map((point) =>
        point.levelId === selectedDebugMapPoint.levelId
          ? {
              ...point,
              tileFromBottom,
              x: Math.round(mapX * 1000) / 1000,
              y: Math.round(mapY * 1000) / 1000,
            }
          : point,
      ),
    );
  };

   if (isLoading) {
    const barWidth = progressAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0%', '100%'],
    });
    return (
      <ImageBackground
        source={require('../assets/images/loading_screen.png')}
        style={loadingStyles.fullScreen}
        resizeMode="cover"
      >
        <View style={loadingStyles.bottomBox}>
          <View style={loadingStyles.barBackground}>
            <Animated.View style={[loadingStyles.barFill, { width: barWidth }]} />
          </View>
        </View>
      </ImageBackground>
    );
  }
  if (screen === 'home') {
    const visibleLevelCount = Math.max(
      INITIAL_HOME_MAP_LEVEL_COUNT,
      highestUnlockedLevel,
    );
    const mapPageCount = homeMapPageCount;
    const mapContentHeight = mapHeight * mapPageCount;
    const debugPointIds = new Set(debugMapPoints.map((point) => point.levelId));
    const progressionPointEntries = Array.from(
      { length: Math.max(0, highestUnlockedLevel - INITIAL_HOME_MAP_LEVEL_COUNT) },
      (_, index) => {
        const levelId = INITIAL_HOME_MAP_LEVEL_COUNT + index + 1;
        return getHomeMapPointForLevel(levelId);
      },
    ).filter((point) => !debugPointIds.has(point.levelId));
    const mapLevelPoints = ENABLE_MAP_POSITION_DEBUG
      ? [...orderedDebugMapPoints, ...progressionPointEntries].map((point) => ({
          ...point,
          pageIndex: mapPageCount - 1 - point.tileFromBottom,
        }))
      : Array.from({ length: visibleLevelCount }, (_, index) => {
          const levelId = index + 1;
          const point = getHomeMapPointForLevel(levelId);
          return {
            ...point,
            pageIndex: mapPageCount - 1 - point.tileFromBottom,
          };
        });
    return (
      <View style={styles.homeScreen}>
        <ExpoStatusBar style="dark" />
        <View
          style={[
            styles.homeHeader,
            isLandscape && styles.homeHeaderLandscape,
            { top: Platform.OS === 'ios' ? 45 : insets.top + 7 },
          ]}
        >
          <View pointerEvents="none" style={styles.homeHeaderStripeLayer}>
            {Array.from({ length: 18 }, (_, index) => (
              <View
                key={`home-header-stripe-${index}`}
                style={[styles.homeHeaderStripe, { left: index * 27 - 8 }]}
              />
            ))}
          </View>
          <View pointerEvents="none" style={styles.homeHeaderGloss} />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Invite a friend to play Candy Crunch"
            onPress={() => { void handleReferApp(); }}
            style={styles.inviteButton}
          >
            <Text style={styles.inviteIcon}>🎁</Text>
            <Text style={styles.inviteText}>INVITE</Text>
          </TouchableOpacity>
          <View style={styles.homeAvatarBadge}>
            <View style={styles.homeAvatarFrame}>
              <CandyCharacter
                size={39}
                matchSignal={characterMatchSignal}
                cheerSignal={characterCheerSignal}
              />
            </View>
            <View style={styles.homeLevelBadge}>
              <Text style={styles.homeLevelBadgeText}>{highestUnlockedLevel}</Text>
            </View>
          </View>
          {ENABLE_MAP_POSITION_DEBUG ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                debugMapPanelExpanded
                  ? 'Hide map position editor'
                  : 'Show map position editor'
              }
              accessibilityState={{ expanded: debugMapPanelExpanded }}
              onPress={() => setDebugMapPanelExpanded((expanded) => !expanded)}
              style={styles.mapDebugHeaderToggle}
            >
              <Text style={styles.mapDebugHeaderToggleText}>
                {debugMapEditMode ? 'MAP ON' : 'MAP'}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.homeHeaderActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Lives ${lives} of ${MAX_LIVES}. Tap to refill.`}
              onPress={() => {
                setRewardToast(null);
                setActiveModal('lives');
              }}
              style={styles.homeStatusPill}
            >
              <Text style={styles.homePillIcon}>❤️</Text>
              <View>
                <Text style={styles.homePillValue}>{lives}</Text>
                <Text style={styles.homePillTag}>
                  {lives >= MAX_LIVES
                    ? 'FULL'
                    : `${String(Math.floor(lifeCountdown / 60)).padStart(2, '0')}:${String(lifeCountdown % 60).padStart(2, '0')}`}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={`Open booster shop. ${coins} coins.`}
              onPress={() => setActiveModal('shop')}
              style={styles.homeStatusPill}
            >
              <Text style={styles.homePillIcon}>🪙</Text>
              <View>
                <Text style={styles.homePillValue}>{coins}</Text>
                <Text style={styles.homePillTag}>COINS</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Open settings"
              onPress={() => setActiveModal('settings')}
              style={styles.homeGearButton}
            >
              <Text style={styles.homeGearGlyph}>⚙️</Text>
            </TouchableOpacity>
          </View>
        </View>

        {showRemoveAdsNudge && adFreeUntil <= Date.now() ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Get 30 days without forced ads"
            onPress={() => {
              setShowRemoveAdsNudge(false);
              setForcedInterstitialCount(0);
              void writeGameStorage(FORCED_INTERSTITIALS_STORAGE_KEY, '0').catch((error) => {
                console.error('Failed to reset forced interstitial prompt count:', error);
              });
              setActiveModal('shop');
            }}
            style={[
              styles.removeAdsNudge,
              { top: Platform.OS === 'ios' ? 119 : insets.top + 82 },
            ]}
          >
            <Text style={styles.removeAdsNudgeText}>
              ✨  NO FORCED ADS · 30 DAYS  ·  {purchaseFlow.getPriceLabel('remove_ads_monthly_199')}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Dismiss ad-free offer"
              onPress={(event) => {
                event.stopPropagation();
                setShowRemoveAdsNudge(false);
                setForcedInterstitialCount(0);
                void writeGameStorage(FORCED_INTERSTITIALS_STORAGE_KEY, '0').catch((error) => {
                  console.error('Failed to dismiss forced interstitial prompt:', error);
                });
              }}
              style={styles.removeAdsNudgeClose}
            >
              <Text style={styles.removeAdsNudgeCloseText}>×</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        ) : null}

        <ScrollView
          ref={homeMapScrollRef}
          style={[
            StyleSheet.absoluteFill,
            {
              flex: 1,
              bottom: (isLandscape ? 60 : 86) + (Platform.OS === 'ios' ? 34 : 24),
            },
          ]}
          contentContainerStyle={{ height: mapContentHeight, minHeight: mapContentHeight }}
          scrollEnabled={true}
          showsVerticalScrollIndicator={false}
          bounces={false}
          scrollEventThrottle={16}
          onContentSizeChange={() => {
            if (!initialHomeMapScrollPendingRef.current || !homeMapScrollRef.current) return;
            homeMapScrollRef.current.scrollToEnd({ animated: false });
            initialHomeMapScrollPendingRef.current = false;
          }}
          onScroll={(event) => {
            mapScrollOffsetRef.current = event.nativeEvent.contentOffset.y;
          }}
        >
          <View
            style={{ width: mapWidth, height: mapContentHeight, position: 'relative' }}
            onPointerDown={
              ENABLE_MAP_POSITION_DEBUG
                ? (event) => {
                    if (!debugMapEditMode) return;
                    debugMapTouchStartRef.current = {
                      x: event.nativeEvent.pageX,
                      y: event.nativeEvent.pageY,
                    };
                  }
                : undefined
            }
            onPointerUp={
              ENABLE_MAP_POSITION_DEBUG
                ? (event) => {
                    const touchStart = debugMapTouchStartRef.current;
                    debugMapTouchStartRef.current = null;
                    if (!debugMapEditMode || !touchStart) return;
                    const { pageX, pageY } = event.nativeEvent;
                    if (Math.hypot(pageX - touchStart.x, pageY - touchStart.y) > 12) return;
                    placeSelectedDebugMapPoint(pageX, pageY);
                  }
                : undefined
            }
          >
            {Array.from({ length: mapPageCount }, (_, page) => {
              const tileIndex = mapPageCount - 1 - page;
              return (
                <Image
                  key={`map-page-background-${page}`}
                  source={HOME_MAP_BACKGROUNDS[tileIndex % HOME_MAP_BACKGROUNDS.length]}
                  style={{
                    position: 'absolute',
                    top: page * mapHeight,
                    width: mapWidth,
                    height: mapHeight,
                  }}
                  resizeMode="stretch"
                  fadeDuration={0}
                />
              );
            })}
            {Array.from({ length: mapPageCount - 1 }, (_, index) => index + 1).map((page) => (
              <View
                key={`map-seam-transition-${page}`}
                pointerEvents="none"
                style={[
                  styles.mapSeamTransition,
                  {
                    top: page * mapHeight - MAP_SEAM_HEIGHT / 2,
                    width: mapWidth,
                    height: MAP_SEAM_HEIGHT,
                  },
                ]}
              >
                <LinearGradient
                  colors={[
                    'rgba(190, 239, 251, 0)',
                    'rgba(190, 239, 251, 0.14)',
                    'rgba(148, 225, 246, 0.36)',
                    'rgba(148, 225, 246, 0.62)',
                    'rgba(148, 225, 246, 0.36)',
                    'rgba(190, 239, 251, 0.14)',
                    'rgba(190, 239, 251, 0)',
                  ]}
                  locations={[0, 0.12, 0.28, 0.5, 0.72, 0.88, 1]}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  style={styles.mapSeamMist}
                />
                <View
                  style={[
                    styles.mapSeamCloud,
                    { left: -mapWidth * 0.08, top: 26, width: mapWidth * 0.55 },
                  ]}
                />
                <View
                  style={[
                    styles.mapSeamCloud,
                    styles.mapSeamCloudLower,
                    { left: mapWidth * 0.2, top: 17, width: mapWidth * 0.32 },
                  ]}
                />
                <View
                  style={[
                    styles.mapSeamCloud,
                    { right: -mapWidth * 0.08, bottom: 18, width: mapWidth * 0.5 },
                  ]}
                />
                <LinearGradient
                  colors={['#E6F9FD', '#B5ECF8', '#E6F9FD']}
                  start={{ x: 0, y: 0.4 }}
                  end={{ x: 1, y: 0.6 }}
                  style={[
                    styles.mapSeamRiverBank,
                    {
                      top: (MAP_SEAM_HEIGHT - 68) / 2,
                      transform: [{ rotate: '-3.5deg' }],
                    },
                  ]}
                />
                <LinearGradient
                  colors={['#D6F5FC', '#80D8F1', '#A8E8F8', '#D6F5FC']}
                  start={{ x: 0, y: 0.3 }}
                  end={{ x: 1, y: 0.8 }}
                  style={[
                    styles.mapSeamRiver,
                    {
                      top: (MAP_SEAM_HEIGHT - 50) / 2,
                      transform: [{ rotate: '-3.5deg' }],
                    },
                  ]}
                />
                <View
                  style={[styles.mapSeamWaveHighlight, { left: '12%', top: 82 }]}
                />
                <View
                  style={[
                    styles.mapSeamWaveHighlight,
                    styles.mapSeamWaveHighlightShort,
                    { right: '16%', top: 102 },
                  ]}
                />
                {[0, 1, 2, 3, 4].map((foamIndex) => (
                  <View
                    key={`map-seam-foam-${page}-${foamIndex}`}
                    style={[
                      styles.mapSeamFoam,
                      {
                        left: `${8 + foamIndex * 21}%`,
                        top: foamIndex % 2 === 0 ? 82 : 103,
                      },
                    ]}
                  />
                ))}
              </View>
            ))}
            {mapLevelPoints.map(({ levelId, pageIndex, x, y }) => {
              const spotSize = 42;
              const origLeft = x * mapWidth - spotSize / 2;
              const origTop = pageIndex * mapHeight + y * mapHeight - spotSize / 2;
              const isUnlocked = levelProgressLoaded && levelId <= highestUnlockedLevel;
              const isCurrentLevel = levelProgressLoaded && levelId === highestUnlockedLevel;
              const markerStyle = {
                position: 'relative' as const,
                width: spotSize,
                height: spotSize,
                alignItems: 'center' as const,
                justifyContent: 'center' as const,
              };
              const markerContent = (
                <>
                  {ENABLE_MAP_POSITION_DEBUG &&
                  selectedDebugMapPoint?.levelId === levelId ? (
                    <View pointerEvents="none" style={styles.mapDebugSelectedRing} />
                  ) : null}
                  {isCurrentLevel && (
                    <Animated.View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: -4,
                        top: -4,
                        width: spotSize + 8,
                        height: spotSize + 8,
                        borderRadius: (spotSize + 8) / 2,
                        backgroundColor: '#FFD700',
                        opacity: currentLevelGlowOpacity,
                        transform: [{ scale: currentLevelGlowScale }],
                      }}
                    />
                  )}
                  <Image
                    fadeDuration={0}
                    source={require('../assets/images/level_button_active.png')}
                    style={{ width: 34, height: 34 }}
                    resizeMode="contain"
                  />
                  <Text style={{ position: 'absolute', color: '#FFF', fontWeight: '900', fontSize: 13, textShadowColor: 'rgba(0,0,0,0.7)', textShadowOffset: { width: 1, height: 1 }, textShadowRadius: 2, marginTop: -2 }}>
                    {levelId}
                  </Text>
                  {isCurrentLevel && (
                    <View
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        top: -42,
                        alignItems: 'center',
                        zIndex: 20,
                      }}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 19,
                          backgroundColor: '#FF4F8B',
                          borderWidth: 3,
                          borderColor: '#FFD700',
                          alignItems: 'center',
                          justifyContent: 'center',
                          elevation: 6,
                        }}
                      >
                        <Text style={{ fontSize: 18 }}>👑</Text>
                      </View>
                      <View
                        style={{
                          width: 0,
                          height: 0,
                          borderLeftWidth: 6,
                          borderRightWidth: 6,
                          borderTopWidth: 8,
                          borderLeftColor: 'transparent',
                          borderRightColor: 'transparent',
                          borderTopColor: '#FFD700',
                          marginTop: -1,
                        }}
                      />
                    </View>
                  )}
                </>
              );

              return (
                <TouchableOpacity
                  key={`lvl_${levelId}`}
                  disabled={!isUnlocked && !ENABLE_MAP_POSITION_DEBUG}
                  activeOpacity={isUnlocked ? 0.8 : 1}
                  accessibilityRole="button"
                  accessibilityLabel={
                    ENABLE_MAP_POSITION_DEBUG
                      ? `Edit map position for level ${levelId}`
                      : `Open level ${levelId}`
                  }
                  style={{
                    position: 'absolute',
                    left: origLeft,
                    top: origTop,
                    width: spotSize,
                    height: spotSize,
                    justifyContent: 'center',
                    alignItems: 'center',
                    zIndex: isCurrentLevel ? 20 : 10,
                    opacity: isUnlocked ? 1 : 0.45,
                  }}
                  onPress={() => {
                    if (ENABLE_MAP_POSITION_DEBUG) {
                      if (
                        !debugMapEditMode &&
                        debugMapPoints.some((point) => point.levelId === levelId)
                      ) {
                        setSelectedDebugMapPointId(levelId);
                      }
                      return;
                    }
                    if (isUnlocked) startLevel(levelId);
                  }}
                >
                  {isCurrentLevel ? (
                    <Animated.View
                      style={[
                        markerStyle,
                        {
                          transform: [
                            { translateY: currentLevelTranslateY },
                            { scale: currentLevelScale },
                          ],
                        },
                      ]}
                    >
                      {markerContent}
                    </Animated.View>
                  ) : (
                    <View style={markerStyle}>{markerContent}</View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {ENABLE_MAP_POSITION_DEBUG && debugMapPanelExpanded && selectedDebugMapPoint ? (
          <View
            style={[
              styles.mapDebugPanel,
              {
                top:
                  Platform.OS === 'ios'
                    ? 116
                    : insets.top + 78,
              },
            ]}
          >
            <View style={styles.mapDebugTopRow}>
              <Text style={styles.mapDebugTitle}>
                POINT {String(orderedDebugMapPoints.findIndex(
                  (point) => point.levelId === selectedDebugMapPoint.levelId,
                ) + 1).padStart(2, '0')} / {orderedDebugMapPoints.length}
              </Text>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: debugMapEditMode }}
                accessibilityLabel={`Map edit mode ${debugMapEditMode ? 'on' : 'off'}`}
                onPress={() => {
                  setDebugMapEditMode((enabled) => !enabled);
                  setDebugMapPanelExpanded(false);
                  debugMapTouchStartRef.current = null;
                }}
                style={[
                  styles.mapDebugModeButton,
                  debugMapEditMode && styles.mapDebugModeButtonActive,
                ]}
              >
                <Text style={styles.mapDebugButtonText}>
                  {debugMapEditMode ? 'EDIT ON' : 'EDIT OFF'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous map point"
                onPress={() => changeDebugMapPoint(-1)}
                style={styles.mapDebugNavButton}
              >
                <Text style={styles.mapDebugButtonText}>‹ PREV</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next map point"
                onPress={() => changeDebugMapPoint(1)}
                style={styles.mapDebugNavButton}
              >
                <Text style={styles.mapDebugButtonText}>NEXT ›</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add map point"
                onPress={addDebugMapPoint}
                style={styles.mapDebugAddButton}
              >
                <Text style={styles.mapDebugButtonText}>+ ADD</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete selected map point"
                accessibilityState={{ disabled: orderedDebugMapPoints.length <= 1 }}
                disabled={orderedDebugMapPoints.length <= 1}
                onPress={deleteDebugMapPoint}
                style={[
                  styles.mapDebugDeleteButton,
                  orderedDebugMapPoints.length <= 1 && styles.mapDebugDisabledButton,
                ]}
              >
                <Text style={styles.mapDebugButtonText}>− DEL</Text>
              </Pressable>
            </View>
            <View style={styles.mapDebugBottomRow}>
              <Text selectable style={styles.mapDebugCoordinates}>
                {`${HOME_MAP_BACKGROUND_NAMES[Math.min(selectedDebugMapPoint.tileFromBottom, HOME_MAP_BACKGROUND_NAMES.length - 1)]} · X ${(selectedDebugMapPoint.x * 100).toFixed(1)}% · Y ${(selectedDebugMapPoint.y * 100).toFixed(1)}%`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View and copy all map coordinates grouped by background"
                onPress={showDebugMapCoordinates}
                style={styles.mapDebugCopyButton}
              >
                <Text style={styles.mapDebugCopyText}>COPY / VIEW</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {ENABLE_MAP_POSITION_DEBUG ? (
          <Modal
            visible={debugCoordinatesModalVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setDebugCoordinatesModalVisible(false)}
          >
            <View style={styles.mapCoordinatesModalOverlay}>
              <View style={styles.mapCoordinatesModalCard}>
                <Text style={styles.mapCoordinatesModalTitle}>MAP POSITION COORDINATES</Text>
                <Text style={styles.mapCoordinatesModalHint}>
                  Long-press to select and copy; the full array is also in the console.
                </Text>
                <TextInput
                  accessibilityLabel="Selectable map coordinates grouped by image"
                  value={debugCoordinatesOutput}
                  multiline
                  editable={false}
                  selectTextOnFocus
                  scrollEnabled
                  textAlignVertical="top"
                  style={styles.mapCoordinatesModalInput}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDebugCoordinatesModalVisible(false)}
                  style={styles.mapCoordinatesModalCloseButton}
                >
                  <Text style={styles.mapCoordinatesModalCloseText}>CLOSE</Text>
                </Pressable>
              </View>
            </View>
          </Modal>
        ) : null}

        <View
          style={[
            styles.homeDock,
            isLandscape && styles.homeDockLandscape,
            { bottom: Platform.OS === 'ios' ? 34 : 24 },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => setActiveModal('shop')}
            style={[styles.homeDockItem, isLandscape && styles.homeDockItemLandscape]}
          >
            <View style={[styles.homeDockIcon, styles.shopDockIcon, isLandscape && styles.homeDockIconLandscape]}>
              <Text style={[styles.homeDockEmoji, isLandscape && styles.homeDockEmojiLandscape]}>🛍️</Text>
            </View>
            <Text style={[styles.homeDockLabel, isLandscape && styles.homeDockLabelLandscape]}>Shop</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: true }}
            style={[
              styles.homeDockItem,
              styles.homeDockItemActive,
              isLandscape && styles.homeDockItemLandscape,
              isLandscape && styles.homeDockActiveLandscape,
            ]}
          >
            <View
              style={[
                styles.homeDockIcon,
                styles.homeDockIconActive,
                isLandscape && styles.homeDockIconActiveLandscape,
              ]}
            >
              <Text style={[styles.homeDockEmoji, isLandscape && styles.homeDockEmojiLandscape]}>🏰</Text>
            </View>
            <Text style={[styles.homeDockLabel, styles.homeDockLabelActive, isLandscape && styles.homeDockLabelLandscape]}>Home</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Earn boosters by watching rewarded ads"
            disabled={!inventoryLoaded}
            style={[
              styles.homeDockItem,
              isLandscape && styles.homeDockItemLandscape,
              { opacity: inventoryLoaded ? 1 : 0.55 },
            ]}
            onPress={() => {
              rewardedAdPurposeRef.current = 'free-reward';
              setRewardToast(null);
              setActiveModal('earn');
            }}
          >
            <View style={styles.earnDockIconWrap}>
              <View
                style={[
                  styles.homeDockIcon,
                  styles.earnDockIcon,
                  isLandscape && styles.homeDockIconLandscape,
                ]}
              >
                <Text style={[styles.homeDockEmoji, isLandscape && styles.homeDockEmojiLandscape]}>🎬</Text>
              </View>
              <View style={styles.freeRibbon}><Text style={styles.freeRibbonText}>FREE</Text></View>
            </View>
            <Text style={[styles.homeDockLabel, isLandscape && styles.homeDockLabelLandscape]}>Earn</Text>
          </TouchableOpacity>
        </View>

        <ShopModal
          visible={activeModal === 'shop'}
          onClose={() => setActiveModal(null)}
          coins={coins}
          adFreeUntil={adFreeUntil}
          onPurchase={(productId) => { void purchaseFlow.purchase(productId); }}
          onRestore={() => { void purchaseFlow.restore(); }}
          activeProductId={purchaseFlow.activeProductId}
          isRestoring={purchaseFlow.isRestoring}
          toast={purchaseFlow.toast}
          clearToast={purchaseFlow.clearToast}
          getPriceLabel={purchaseFlow.getPriceLabel}
          priceLoadError={purchaseFlow.priceLoadError}
        />
        <BoosterPurchaseModal
          visible={activeModal === 'boosterQuick'}
          booster={boosterShopTarget}
          coins={coins}
          boosterCount={boosterShopTarget ? boosterCounts[boosterShopTarget] : 0}
          rewardAdAvailable={hasRewardedAdReady && !isRewardedAdShowing}
          onClose={() => setActiveModal(null)}
          onBuyWithCoins={(booster, price) => { void buyQuickBooster(booster, price); }}
          onWatchAd={watchAdForBooster}
          onBuyStarter={() => {
            setActiveModal('shop');
            void purchaseFlow.purchase('starter_pack_19');
          }}
          starterPriceLabel={purchaseFlow.getPriceLabel('starter_pack_19')}
        />

        <Modal
          visible={activeModal === 'lives'}
          transparent
          animationType="fade"
          onRequestClose={() => setActiveModal(null)}
        >
          <View style={styles.homeModalBackdrop}>
            <Pressable onPress={() => setActiveModal(null)} style={StyleSheet.absoluteFill} />
            <View style={styles.homeModalCard}>
              <View pointerEvents="none" style={styles.homeModalShine} />
              <View style={styles.homeModalHeader}>
                <Text style={styles.homeModalTitle}>❤️ EXTRA LIVES</Text>
                <TouchableOpacity style={styles.homeModalClose} onPress={() => setActiveModal(null)}>
                  <Text style={styles.homeModalCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.livesModalCount}>{'❤️'.repeat(lives)}{'🤍'.repeat(MAX_LIVES - lives)}</Text>
              <Text style={styles.homeModalSubtitle}>
                {lives >= MAX_LIVES
                  ? 'You have full lives!'
                  : `Next life in ${String(Math.floor(lifeCountdown / 60)).padStart(2, '0')}:${String(lifeCountdown % 60).padStart(2, '0')}`}
              </Text>
              {lives < MAX_LIVES ? (
                <>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={!inventoryLoaded || !livesLoaded}
                    onPress={() => { void refillLivesWithCoins(); }}
                    style={styles.lifeRefillButton}
                  >
                    <Text style={styles.lifeRefillButtonText}>REFILL ALL — 🪙 50</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={!hasRewardedAdReady || isRewardedAdShowing}
                    onPress={watchAdForLives}
                    style={[
                      styles.rewardWatchButton,
                      (!hasRewardedAdReady || isRewardedAdShowing) &&
                        styles.rewardWatchButtonDisabled,
                    ]}
                  >
                    <View pointerEvents="none" style={styles.rewardWatchGloss} />
                    <View style={styles.rewardPlayIcon} />
                    <Text style={styles.rewardWatchText}>
                      {isRewardedAdShowing
                        ? 'Ad in progress...'
                        : hasRewardedAdReady
                          ? 'Watch Ad for +1 Life'
                          : rewardedAdLoading || unityRewardedAdLoading || levelPlayRewardedAdLoading
                            ? 'Loading Ad...'
                            : 'Ad unavailable'}
                    </Text>
                  </TouchableOpacity>
                  {rewardedAdError ? <Text style={styles.rewardAdError}>{rewardedAdError}</Text> : null}
                  {rewardedAdError && rewardedAdRef.current ? (
                    <TouchableOpacity onPress={retryRewardedAdLoad} style={styles.rewardRetryButton}>
                      <Text style={styles.rewardRetryText}>Try Again</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : null}
              {rewardToast ? <Text style={styles.livesRewardToast}>{rewardToast}</Text> : null}
            </View>
          </View>
        </Modal>

        <Modal
          visible={activeModal === 'settings'}
          transparent
          animationType="fade"
          onRequestClose={() => setActiveModal(null)}
        >
          <View style={styles.homeModalBackdrop}>
            <Pressable onPress={() => setActiveModal(null)} style={StyleSheet.absoluteFill} />
            <View style={styles.homeModalCard}>
              <View pointerEvents="none" style={styles.homeModalShine} />
              <View style={styles.homeModalHeader}>
                <Text style={styles.homeModalTitle}>⚙️ SETTINGS</Text>
                <TouchableOpacity style={styles.homeModalClose} onPress={() => setActiveModal(null)}>
                  <Text style={styles.homeModalCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={styles.settingsRow} onPress={() => { void handleMusicToggle(); }}>
                <Text style={styles.settingsRowText}>Music</Text>
                <Text style={styles.settingsRowValue}>{musicMuted ? 'OFF' : 'ON'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.settingsRow} onPress={handleSfxToggle}>
                <Text style={styles.settingsRowText}>Sound effects</Text>
                <Text style={styles.settingsRowValue}>{sfxVolume > 0 ? 'ON' : 'OFF'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Earn Modal */}
        <Modal
          visible={activeModal === 'earn'}
          transparent
          animationType="fade"
          onRequestClose={() => setActiveModal(null)}
        >
          <View style={styles.rewardBackdrop}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close free rewards popup"
              onPress={() => setActiveModal(null)}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={['#FF5CA8', '#D92B7A']}
              locations={[0, 1]}
              style={[styles.rewardCard, { maxHeight: screenHeight - 4 }]}
            >
              <View pointerEvents="none" style={styles.rewardCardShine} />
              <View style={styles.rewardHeader}>
                <View style={styles.rewardTitleBadge}>
                  <Text style={styles.rewardTitle}>FREE REWARDS</Text>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close free rewards popup"
                  onPress={() => setActiveModal(null)}
                  style={styles.rewardCloseButton}
                >
                  <View style={[styles.rewardCloseLine, { transform: [{ rotate: '45deg' }] }]} />
                  <View style={[styles.rewardCloseLine, { transform: [{ rotate: '-45deg' }] }]} />
                </TouchableOpacity>
              </View>
              <View style={styles.rewardRows}>
                {REWARD_AD_ITEMS.map((item) => {
                  const progress = rewardAdProgress[item.id] ?? 0;
                  const adIsReady = hasRewardedAdReady && !isRewardedAdShowing;
                  const isActive = activeRewardAdItem === item.id;
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.rewardRowCard,
                        item.id === 'hand' && styles.rewardRowCardLast,
                      ]}
                    >
                      <View style={styles.rewardRowIconBadge}>
                        <LinearGradient
                          colors={['#FFF1A8', '#FFC43D']}
                          style={StyleSheet.absoluteFill}
                        />
                        {item.id === 'colorBomb' ? (
                          <Image
                            source={CANDY_ASSETS.bomb}
                            style={styles.rewardRowIconImage}
                            resizeMode="contain"
                          />
                        ) : (
                          renderRewardBoosterIcon(item.booster)
                        )}
                      </View>
                      <View style={styles.rewardRowDetails}>
                        <Text style={styles.rewardItemTitle}>{item.title}</Text>
                        <View style={styles.rewardRowProgressLine}>
                          <View
                            accessibilityLabel={`${progress} of ${item.target} ads`}
                            accessibilityRole="progressbar"
                            accessibilityValue={{ min: 0, max: item.target, now: progress }}
                            style={styles.rewardItemTrack}
                          >
                            <LinearGradient
                              colors={['#FFB703', '#FF8C00']}
                              style={[styles.rewardItemFill, { width: `${(progress / item.target) * 100}%` }]}
                            />
                          </View>
                          <Text style={styles.rewardItemCount}>
                            {progress} / {item.target} Ads
                          </Text>
                        </View>
                      </View>
                      <RewardTouchable
                        accessibilityRole="button"
                        accessibilityLabel={`Watch ad for ${item.title}`}
                        disabled={!inventoryLoaded || !adIsReady || activeRewardAdItem !== null}
                        activeOpacity={0.78}
                        onPress={() => { void watchFreeReward(item.id); }}
                        style={styles.rewardItemWatchButton}
                      >
                        <LinearGradient
                          colors={['#2ED573', '#1E9E52']}
                          style={StyleSheet.absoluteFill}
                        />
                        <View pointerEvents="none" style={styles.rewardWatchGloss} />
                        {isActive ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <View style={styles.rewardPlayIcon} />
                        )}
                        <Text style={[styles.rewardWatchText, styles.rewardItemWatchText]}>
                          {isActive ? 'WATCHING' : 'WATCH'}
                        </Text>
                      </RewardTouchable>
                    </View>
                  );
                })}
              </View>
              {rewardToast || (!hasRewardedAdReady && !isRewardedAdShowing) ? (
                <View
                  style={[
                    styles.rewardAdStatus,
                    rewardToast && styles.rewardAdStatusSuccess,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    accessibilityLiveRegion="polite"
                    accessibilityRole={rewardedAdError && !rewardToast ? 'alert' : undefined}
                    style={styles.rewardAdStatusText}
                  >
                    {rewardToast ??
                      rewardedAdError ??
                      (rewardedAdLoading ||
                      unityRewardedAdLoading ||
                      levelPlayRewardedAdLoading
                        ? 'Loading rewarded ad...'
                        : 'Ads are temporarily unavailable')}
                  </Text>
                  {!hasRewardedAdReady &&
                  !isRewardedAdShowing &&
                  !rewardedAdLoading &&
                  !unityRewardedAdLoading &&
                  !levelPlayRewardedAdLoading ? (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={retryRewardedAdLoad}
                      style={styles.rewardRetryButton}
                    >
                      <Text style={styles.rewardRetryText}>Retry</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}
            </LinearGradient>
          </View>
        </Modal>
      </View>
    );
  }
  const targetBadges: { id: TargetId; label: string; count: number; source: any }[] = [];
  if (lvlCfg.objective !== 'collect') {
    targetBadges.push({
      id: 'crate',
      label: 'Crates',
      count: crateTargetRemaining,
      source: TARGET_ASSETS.crate,
    });
  }
  if (lvlCfg.objective !== 'crates') {
    targetBadges.push({
      id: 'collection',
      label: `${lvlCfg.collectionColor} candies`,
      count: collectionRemaining,
      source: CANDY_ASSETS[lvlCfg.collectionColor],
    });
  }
  const targetTrayAvailableWidth = targetHudWidth > 0
    ? Math.max(52, targetHudWidth - 71)
    : 120;
  const targetIconSize = targetBadges.length > 0
    ? Math.min(
        isLandscape ? 26 : 48,
        Math.max(
          20,
          (targetTrayAvailableWidth - 16 - (targetBadges.length - 1) * 4) /
            targetBadges.length,
        ),
      )
    : 0;
  const targetTrayWidth =
    targetBadges.length * targetIconSize +
    Math.max(0, targetBadges.length - 1) * 4 +
    16;
    return (
    <View
      ref={gameRootRef}
      style={[
        styles.gameContainer,
        { paddingTop: insets.top + (isLandscape ? 2 : 10) },
      ]}
    >
      <ExpoStatusBar style="light" />
      <ShopModal
        visible={activeModal === 'shop'}
        onClose={() => setActiveModal(null)}
        coins={coins}
        adFreeUntil={adFreeUntil}
        onPurchase={(productId) => { void purchaseFlow.purchase(productId); }}
        onRestore={() => { void purchaseFlow.restore(); }}
        activeProductId={purchaseFlow.activeProductId}
        isRestoring={purchaseFlow.isRestoring}
        toast={purchaseFlow.toast}
        clearToast={purchaseFlow.clearToast}
        getPriceLabel={purchaseFlow.getPriceLabel}
        priceLoadError={purchaseFlow.priceLoadError}
      />
      <BoosterPurchaseModal
        visible={activeModal === 'boosterQuick'}
        booster={boosterShopTarget}
        coins={coins}
        boosterCount={boosterShopTarget ? boosterCounts[boosterShopTarget] : 0}
        rewardAdAvailable={hasRewardedAdReady && !isRewardedAdShowing}
        onClose={() => setActiveModal(null)}
        onBuyWithCoins={(booster, price) => { void buyQuickBooster(booster, price); }}
        onWatchAd={watchAdForBooster}
        onBuyStarter={() => {
          setActiveModal('shop');
          void purchaseFlow.purchase('starter_pack_19');
        }}
        starterPriceLabel={purchaseFlow.getPriceLabel('starter_pack_19')}
      />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <ImageBackground
          source={require('../assets/images/gameplay_map_bg.png')}
          resizeMode="cover"
          style={[
            StyleSheet.absoluteFillObject,
            { width: '100%', height: '100%' },
          ]}
        />
      </View>
      <View style={[styles.kitchenHeader, isLandscape && styles.kitchenHeaderLandscape]}>
        <View pointerEvents="none" style={styles.headerTopGlint} />
        <View style={[styles.topTableBar, isLandscape && styles.topTableBarLandscape]}>
          <View style={[styles.movesMedallion, isLandscape && styles.movesMedallionLandscape]}>
            <View pointerEvents="none" style={styles.medallionTopGlint} />
            <Text style={[styles.movesCaption, isLandscape && styles.movesCaptionLandscape]}>MOVES</Text>
            <View style={[styles.movesNumberWrap, isLandscape && styles.movesNumberWrapLandscape]}>
              <Text style={[styles.movesNumber, styles.movesNumberOutline, isLandscape && styles.movesNumberLandscape]}>{moves}</Text>
              <Text style={[styles.movesNumber, isLandscape && styles.movesNumberLandscape]}>{moves}</Text>
            </View>
          </View>

          <View style={styles.headerCenter}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }}>
              <Text style={styles.levelOverline}>LEVEL {currentLevel}</Text>
              {lvlCfg.isHardLevel ? (
                <Text style={{ color: '#FF8D36', fontSize: 10, fontWeight: '900', textShadowColor: '#54220B', textShadowRadius: 4 }}>
                  HARD LEVEL
                </Text>
              ) : null}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Open shop. ${coins} coins.`}
                onPress={() => setActiveModal('shop')}
                style={styles.gameCoinPill}
              >
                <Text style={styles.gameCoinPillText}>🪙 {coins.toLocaleString('en-IN')} +</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.starProgressTrack, isLandscape && styles.starProgressTrackLandscape]}>
              <View
                style={[
                  styles.starProgressFill,
                  { width: `${Math.min(100, (score / 10000) * 100)}%` },
                ]}
              />
              {[25, 50, 80].map((milestone, index) => (
                <View
                  key={`star-milestone-${index}`}
                  style={[styles.starMilestone, { left: `${milestone}%` }]}
                >
                  <Text
                    style={[
                      styles.progressStar,
                      score >= [2500, 5000, 8000][index] && styles.progressStarEarned,
                    ]}
                  >
                    ★
                  </Text>
                </View>
              ))}
            </View>
            <View
              style={[styles.centerHudBottom, isLandscape && styles.centerHudBottomLandscape]}
              onLayout={({ nativeEvent }) => {
                const width = Math.round(nativeEvent.layout.width);
                setTargetHudWidth((current) => current === width ? current : width);
              }}
            >
              <View style={styles.targetBadgesRow}>
                <View
                  accessibilityLabel="Level targets"
                  style={[
                    styles.targetTray,
                    { width: targetTrayWidth, height: targetIconSize + 10 },
                  ]}
                >
                  <LinearGradient
                    colors={['#FFFEF8', '#FFF4E4', '#F5DEC7']}
                    style={[StyleSheet.absoluteFill, styles.targetTrayGradient]}
                  />
                  <View pointerEvents="none" style={styles.targetTrayGloss} />
                  <View style={styles.targetTrayItems}>
                    {targetBadges.map((target) => (
                      <Animated.View
                        key={target.id}
                        ref={(view) => {
                          if (view && typeof view === 'object' && 'measureInWindow' in view) {
                            targetBadgeRefs.current[target.id] = view;
                          } else {
                            delete targetBadgeRefs.current[target.id];
                          }
                        }}
                        accessibilityRole="progressbar"
                        accessibilityLabel={`${target.label}: ${target.count} remaining`}
                        accessibilityValue={{ min: 0, max: 1000000, now: target.count }}
                        style={[
                          styles.targetTrayItem,
                          {
                            width: targetIconSize,
                            height: targetIconSize,
                            transform: [{ scale: targetBadgeScale[target.id] }],
                          },
                        ]}
                      >
                        <Image
                          source={target.source}
                          style={{ width: targetIconSize, height: targetIconSize }}
                          resizeMode="contain"
                        />
                        <Animated.View
                          pointerEvents="none"
                          style={{
                            position: 'absolute',
                            width: targetIconSize,
                            height: targetIconSize,
                            borderRadius: targetIconSize / 2,
                            backgroundColor: 'rgba(255,255,255,0.22)',
                            opacity: targetBadgeFlash[target.id].interpolate({
                              inputRange: [0, 0.14, 0.52, 1],
                              outputRange: [0, 0.95, 0.48, 0],
                            }),
                            alignItems: 'center',
                            justifyContent: 'center',
                            transform: [
                              {
                                scale: targetBadgeFlash[target.id].interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [0.65, 1.25],
                                }),
                              },
                            ],
                          }}
                        >
                          <Text
                            style={{
                              color: '#FFFFFF',
                              fontSize: targetIconSize * 0.64,
                              lineHeight: targetIconSize * 0.72,
                              fontWeight: '900',
                              textShadowColor: '#FFF8C6',
                              textShadowRadius: 8,
                            }}
                          >
                            ✦
                          </Text>
                        </Animated.View>
                        <Animated.View
                          style={[
                            styles.targetCountTextWrap,
                            { transform: [{ scale: targetCountScale[target.id] }] },
                          ]}
                        >
                          <Text style={[styles.targetHudCount, styles.targetHudCountOutline]}>
                            {target.count}
                          </Text>
                          <Text style={styles.targetHudCount}>{target.count}</Text>
                        </Animated.View>
                      </Animated.View>
                    ))}
                  </View>
                </View>
              </View>

              <Animated.View
                style={[
                  styles.scoreMedallion,
                  isLandscape && styles.scoreMedallionLandscape,
                  { transform: [{ scale: scorePulse }] },
                ]}
              >
                <View pointerEvents="none" style={styles.medallionTopGlint} />
                <Text style={[styles.scoreCaption, isLandscape && styles.scoreCaptionLandscape]}>SCORE</Text>
                <View style={[styles.scoreNumberWrap, isLandscape && styles.scoreNumberWrapLandscape]}>
                  <Text style={[styles.scoreHudNumber, styles.scoreNumberOutline, isLandscape && styles.scoreHudNumberLandscape]}>{score}</Text>
                  <Text style={[styles.scoreHudNumber, isLandscape && styles.scoreHudNumberLandscape]}>{score}</Text>
                </View>
              </Animated.View>
            </View>
          </View>

          <View style={[styles.mascotRing, isLandscape && styles.mascotRingLandscape]}>
            <View style={[styles.mascotInner, isLandscape && styles.mascotInnerLandscape]}>
              <CandyCharacter
                size={isLandscape ? 30 : 44}
                matchSignal={characterMatchSignal}
                cheerSignal={characterCheerSignal}
              />
            </View>
            <View pointerEvents="none" style={styles.mascotGlint} />
          </View>
        </View>
      </View>

      <Animated.View
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          boardFieldSizeRef.current = { width, height };
          updateBoardCellSize(width, height, 0);
        }}
        style={[
          styles.gameField,
          isLandscape && styles.gameFieldLandscape,
          {
            transform: [
              {
                translateX: screenShakeAnim.interpolate({
                  inputRange: [0, 1, 2, 3, 4],
                  outputRange: [0, -10, 10, -7, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View
          ref={boardContainerRef}
          style={[
            styles.boardContainer,
            { width: renderedBoardWidth + 14, height: renderedBoardHeight + 14 },
          ]}
        >
          <View
            ref={boardGridRef}
            onLayout={() => {
              boardGridRef.current?.measureInWindow((x, y, width, height) => {
                boardGridBoundsRef.current = { x, y, width, height };
              });
            }}
            style={[
              styles.board,
              { width: renderedBoardWidth, height: renderedBoardHeight },
            ]}
            // @ts-ignore
            onPointerDown={Platform.OS === 'web' ? handleBoardPointerDown : undefined}
            // @ts-ignore
            onPointerCancel={Platform.OS === 'web' ? handlePointerCancel : undefined}
            onPointerMove={Platform.OS === 'web' ? handlePointerMove : undefined}
            onTouchMove={Platform.OS === 'web' ? handlePointerMove : undefined}
            onPointerUp={Platform.OS === 'web' ? handlePointerUp : undefined}
            onTouchStart={Platform.OS !== 'web' ? handleBoardPointerDown : undefined}
            onTouchEnd={
              Platform.OS === 'web' ? handlePointerUp : handlePointerCancel
            }
            onTouchCancel={handlePointerCancel}
          >
            {/* Real Flying Shards that Scatter and Drop (Tukde hokar bikharne wala effect) */}
            {shards.map((particle) => (
              <Animated.View
                key={particle.id}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: particle.x,
                  top: particle.y,
                  width: particle.size,
                  height: particle.size * 0.7,
                  borderRadius: 2,
                  backgroundColor: particle.color,
                  opacity: particle.progress.interpolate({
                    inputRange: [0, 0.72, 1],
                    outputRange: [1, 0.92, 0],
                  }),
                  transform: [
                    {
                      translateX: particle.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, particle.dx],
                      }),
                    },
                    {
                      translateY: particle.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, particle.dy],
                      }),
                    },
                    {
                      rotate: particle.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', `${particle.rotation}deg`],
                      }),
                    },
                  ],
                  zIndex: 999999,
                  elevation: 99,
                }}
              />
            ))}

            {candyShatterChunks.map((chunk) => (
              <Animated.View
                key={chunk.id}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: chunk.x - chunk.width / 2,
                  top: chunk.y - chunk.height / 2,
                  width: chunk.width,
                  height: chunk.height,
                  borderTopLeftRadius: chunk.cornerRadii[0],
                  borderTopRightRadius: chunk.cornerRadii[1],
                  borderBottomRightRadius: chunk.cornerRadii[2],
                  borderBottomLeftRadius: chunk.cornerRadii[3],
                  borderWidth: Math.max(1, tileSize * 0.035),
                  borderColor: chunk.edgeColor,
                  backgroundColor: chunk.color,
                  opacity: chunk.progress.interpolate({
                    inputRange: [0, 0.7, 1],
                    outputRange: [1, 0.85, 0],
                  }),
                  shadowColor: chunk.edgeColor,
                  shadowOpacity: 0.65,
                  shadowRadius: 2,
                  elevation: 3,
                  transform: [
                    {
                      translateX: chunk.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, chunk.dx],
                      }),
                    },
                    {
                      translateY: chunk.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, chunk.dy],
                      }),
                    },
                    {
                      rotate: chunk.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', `${chunk.rotation}deg`],
                      }),
                    },
                  ],
                  zIndex: 1000000,
                }}
              >
                <View
                  style={{
                    position: 'absolute',
                    left: chunk.width * 0.12,
                    top: chunk.height * 0.12,
                    width: chunk.width * 0.48,
                    height: Math.max(2, chunk.height * 0.2),
                    borderRadius: chunk.height * 0.1,
                    backgroundColor: 'rgba(255,255,255,0.72)',
                    transform: [{ rotate: '-28deg' }],
                  }}
                />
              </Animated.View>
            ))}

            {burstDots.map((particle) => (
              <CodeConfettiParticle key={particle.id} particle={particle} />
            ))}

            {stripedBeamEffects.map((beam) => {
              const isRow = beam.direction === 'row';
              const opacity = beam.progress.interpolate({
                inputRange: [0, 0.08, 0.82, 1],
                outputRange: [0, 1, 0.92, 0],
              });
              const scale = beam.progress.interpolate({
                inputRange: [0, 0.18, 1],
                outputRange: [0.08, 1, 1.08],
              });
              return (
                <Animated.View
                  key={beam.id}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: isRow ? 0 : beam.index * tileSize + tileSize / 2 - 7,
                    top: isRow ? beam.index * tileSize + tileSize / 2 - 7 : 0,
                    width: isRow ? boardWidth : 14,
                    height: isRow ? 14 : boardHeight,
                    opacity,
                    zIndex: 1000,
                    elevation: 20,
                    transform: isRow ? [{ scaleX: scale }] : [{ scaleY: scale }],
                  }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      left: isRow ? 0 : 3,
                      top: isRow ? 3 : 0,
                      width: isRow ? '100%' : 8,
                      height: isRow ? 8 : '100%',
                      borderRadius: 8,
                      backgroundColor: beam.color,
                      shadowColor: beam.color,
                      shadowOpacity: 1,
                      shadowRadius: 14,
                      elevation: 16,
                    }}
                  />
                  <View
                    style={{
                      position: 'absolute',
                      left: isRow ? 0 : 5,
                      top: isRow ? 5 : 0,
                      width: isRow ? '100%' : 4,
                      height: isRow ? 4 : '100%',
                      borderRadius: 4,
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </Animated.View>
              );
            })}

            {flyingFishEffect ? (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: (flyingFishEffect.sourceIndex % COLS) * tileSize,
                  top: Math.floor(flyingFishEffect.sourceIndex / COLS) * tileSize,
                  width: tileSize,
                  height: tileSize,
                  zIndex: 1200,
                  elevation: 24,
                  shadowColor: CANDY_PARTICLE_COLORS[flyingFishEffect.color] || '#FFFFFF',
                  shadowOpacity: 1,
                  shadowRadius: 14,
                  transform: [
                    {
                      translateX: flyingFishEffect.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [
                          0,
                          ((flyingFishEffect.targetIndex % COLS) -
                            (flyingFishEffect.sourceIndex % COLS)) *
                            tileSize,
                        ],
                      }),
                    },
                    {
                      translateY: flyingFishEffect.progress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [
                          0,
                          (Math.floor(flyingFishEffect.targetIndex / COLS) -
                            Math.floor(flyingFishEffect.sourceIndex / COLS)) *
                            tileSize,
                        ],
                      }),
                    },
                    {
                      scale: flyingFishEffect.progress.interpolate({
                        inputRange: [0, 0.45, 1],
                        outputRange: [0.9, 1.22, 0.82],
                      }),
                    },
                    {
                      rotate: flyingFishEffect.progress.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: ['-8deg', '8deg', '0deg'],
                      }),
                    },
                  ],
                }}
              >
                {renderCandyAppearance(`fish_${flyingFishEffect.color}`, tileSize)}
              </Animated.View>
            ) : null}

            {board.map((item, index) => {
              const candyId = candyIdsRef.current[index] || '';
              const isMatched = matchedIndicesSet.has(index);
              const isShattering = isMatched && shatteringIndicesSet.has(index);
              const row = Math.floor(index / COLS);
              const col = index % COLS;
              const isActive = boardMask[index] === 1;
              const isActiveAt = (neighborRow: number, neighborCol: number) =>
                neighborRow >= 0 &&
                neighborRow < ROWS &&
                neighborCol >= 0 &&
                neighborCol < COLS &&
                boardMask[neighborRow * COLS + neighborCol] === 1;
              const outerEdges = {
                top: !isActiveAt(row - 1, col),
                right: !isActiveAt(row, col + 1),
                bottom: !isActiveAt(row + 1, col),
                left: !isActiveAt(row, col - 1),
              };
              return (
                <CandyTile
                  key={candyId || `slot-${index}`}
                  index={index}
                  item={item}
                  isPlayable={isActive}
                  isFlying={flyingFishEffect?.sourceIndex === index}
                  outerEdges={outerEdges}
                  outerCorners={{
                    topLeft: outerEdges.top && outerEdges.left,
                    topRight: outerEdges.top && outerEdges.right,
                    bottomRight: outerEdges.bottom && outerEdges.right,
                    bottomLeft: outerEdges.bottom && outerEdges.left,
                  }}
                  candyId={candyId}
                  isCrate={crateSet.has(index)}
                  crateHitPoints={crateHitPointsRef.current.get(index) ?? 1}
                  crateSource={TARGET_ASSETS[lvlCfg.targetType]}
                  isHandSelected={handFirstIndex === index && activeBooster === 'hand'}
                  isMatched={isMatched}
                  isShattering={isShattering}
                  isDragged={draggedIndex === index}
                  isSwapTarget={swapTargetIndex === index}
                  isSpinningBomb={spinningBombIndex === index}
                  isHinted={hintedMatchIndices.includes(index)}
                  hintAnimation={hintAnimation}
                  impactAnimation={impactAnimationsByIndex.get(index) ?? null}
                  dropAnimation={candyId ? getCandyDropAnimation(candyId) : ZERO_ANIMATION}
                  settleAnimation={candyId ? getCandySettleAnimation(candyId) : ZERO_ANIMATION}
                  matchAnimation={candyId ? getCandyMatchAnimation(candyId) : ZERO_ANIMATION}
                  spinInterpolate={spinInterpolate}
                  panResponder={tilePanRespondersRef.current[index]}
                  interactionHandlers={tileInteractionHandlersRef}
                />
              );
            })}

            {comboText ? (
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: boardHeight * 0.34,
                  left: 0,
                  right: 0,
                  zIndex: 1400,
                  alignItems: 'center',
                  opacity: comboTextAnim,
                  transform: [
                    {
                      scale: comboTextAnim.interpolate({
                        inputRange: [0, 0.55, 1],
                        outputRange: [0.55, 1.18, 1],
                      }),
                    },
                  ],
                }}
              >
                <Text
                  style={{
                    color: '#FFF26A',
                    fontSize: Math.max(28, tileSize * 0.62),
                    fontWeight: '900',
                    letterSpacing: 2,
                    textShadowColor: '#FF4D18',
                    textShadowOffset: { width: 0, height: 3 },
                    textShadowRadius: 12,
                  }}
                >
                  {comboText}
                </Text>
              </Animated.View>
            ) : null}
            {showSugarCrush ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: boardHeight * 0.44,
                  left: 0,
                  right: 0,
                  zIndex: 1500,
                  alignItems: 'center',
                }}
              >
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontSize: Math.max(25, tileSize * 0.54),
                    fontWeight: '900',
                    letterSpacing: 2,
                    textShadowColor: '#F04BAA',
                    textShadowOffset: { width: 0, height: 3 },
                    textShadowRadius: 14,
                  }}
                >
                  SUGAR CRUSH!
                </Text>
              </View>
            ) : null}

            {draggedIndex !== null && board[draggedIndex] ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.draggedCandy,
                  {
                    left: (draggedIndex % COLS) * tileSize,
                    top: Math.floor(draggedIndex / COLS) * tileSize,
                    width: tileSize,
                    height: tileSize,
                    transform: [
                      { translateX: dragPosition.x },
                      { translateY: dragPosition.y },
                    ],
                  },
                ]}
              >
                <View style={[styles.candyClip, { width: tileSize, height: tileSize }]}>
                  {renderCandyAppearance(board[draggedIndex], tileSize, false, spinInterpolate)}
                </View>
              </Animated.View>
            ) : null}

            {swapTargetIndex !== null && board[swapTargetIndex] ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.draggedCandy,
                  styles.swappingCandy,
                  {
                    left: (swapTargetIndex % COLS) * tileSize,
                    top: Math.floor(swapTargetIndex / COLS) * tileSize,
                    width: tileSize,
                    height: tileSize,
                    transform: [
                      { translateX: swapPosition.x },
                      { translateY: swapPosition.y },
                    ],
                  },
                ]}
              >
                <View style={[styles.candyClip, { width: tileSize, height: tileSize }]}>
                  {renderCandyAppearance(board[swapTargetIndex], tileSize, false, spinInterpolate)}
                </View>
              </Animated.View>
            ) : null}
          </View>
        </View>

        {/* Active booster selection hint */}
        {activeBooster && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 8,
              alignItems: 'center',
              zIndex: 20,
            }}
          >
            <View style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: '#FFF8E1',
              borderWidth: 3,
              borderColor: '#FFD700',
              alignItems: 'center',
              justifyContent: 'center',
              elevation: 8,
            }}>
              {renderBoosterIcon(activeBooster, 28)}
            </View>
            <Text style={{
              marginTop: 4,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 10,
              backgroundColor: 'rgba(20, 10, 40, 0.9)',
              color: '#FFF',
              fontSize: 10,
              fontWeight: 'bold',
            }}>
              {activeBooster === 'hand'
                ? handFirstIndex === null ? 'Select a candy' : 'Select an adjacent candy'
                : `Tap a cell to use ${
                    activeBooster === 'colorBomb'
                      ? 'Color Bomb'
                      : activeBooster === 'bomb'
                        ? 'Bomb'
                        : activeBooster === 'stripedBrush'
                          ? 'Striped Brush'
                          : 'Hammer'
                  }`}
            </Text>
          </View>
        )}
      </Animated.View>

      <View
        style={[
          styles.bottomGameControls,
          {
            paddingBottom: isLandscape
              ? Math.max(insets.bottom + 4, 4)
              : Math.max(insets.bottom + 18, 20),
          },
        ]}
      >
        {Platform.OS === 'android' &&
        (unityAdsInitialized || levelPlayInitialized) ? (
          levelPlayInitialized && !levelPlayBannerFallback ? (
            <LevelPlayBanner
              onLoaded={handleLevelPlayBannerLoaded}
              onFailed={handleLevelPlayBannerFailed}
              style={{
                width: '100%',
                height: 50,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            />
          ) : (
            unityAdsInitialized ? (
              <UnityAdsBanner
                style={{
                  width: '100%',
                  height: 50,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              />
            ) : null
          )
        ) : null}
        <View style={[styles.boosterBar, isLandscape && styles.boosterBarLandscape]}>
          {Array.from({ length: Math.ceil(screenWidth / 30) + 2 }, (_, index) => (
            <View
              key={`booster-stripe-${index}`}
              pointerEvents="none"
              style={{
                position: "absolute",
                left: index * 30 - 22,
                top: -20,
                width: 15,
                height: 130,
                backgroundColor: index % 2 === 0 ? "#FFF9FB" : "#FFD0E0",
                opacity: 0.8,
                transform: [{ rotate: "22deg" }],
              }}
            />
          ))}
          <View pointerEvents="none" style={{
            position: "absolute",
            top: 7,
            bottom: 7,
            left: 7,
            right: 7,
            borderRadius: 23,
            backgroundColor: "rgba(255,233,184,0.24)",
            borderWidth: 2,
            borderColor: "#FFF5D8",
          }} />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            activeOpacity={0.78}
            onPress={() => setActiveModal('settings')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
            ]}
          >
            <View
              style={[
                styles.settingsGearButton,
                isLandscape && styles.settingsGearButtonLandscape,
              ]}
            >
              <View pointerEvents="none" style={styles.settingsGearGlint} />
              <Text
                style={[
                  styles.settingsGearGlyph,
                  isLandscape && { fontSize: 18 },
                ]}
              >
                ⚙️
              </Text>
            </View>
            <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '900', marginTop: 3 }}>Settings</Text>
          </TouchableOpacity>
          {/* Booster 1: Hand */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => selectBooster('hand')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
              { opacity: boosterCounts.hand > 0 ? 1 : 0.45 },
            ]}
          >
            <View style={{
              width: '100%',
              maxWidth: boosterButtonSize,
              height: boosterButtonSize,
              borderRadius: 14,
              backgroundColor: "#8C45D8",
              justifyContent: "center",
              alignItems: "center",
              borderWidth: activeBooster === 'hand' ? 4 : 2.5,
              borderColor: activeBooster === 'hand' ? '#FFE76A' : '#F3D9FF',
              elevation: 6,
            }}>
              {renderBoosterIcon('hand')}
              <View style={{
                position: "absolute",
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                backgroundColor: "#F82775",
                borderRadius: 11,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: 2,
                borderColor: "#FFF"
              }}>
                <Text style={{ color: "#FFF", fontSize: 10, fontWeight: "900" }}>{boosterCounts.hand}</Text>
              </View>
            </View>
            <Text style={{ color: "#FFF", fontSize: 11, fontWeight: "900", marginTop: 4, textShadowColor: "#582087", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>Hand</Text>
          </TouchableOpacity>

          {/* Booster 2: Colour Bomb */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => selectBooster('bomb')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
              { opacity: boosterCounts.bomb > 0 ? 1 : 0.45 },
            ]}
          >
            <View style={{
              width: '100%',
              maxWidth: boosterButtonSize,
              height: boosterButtonSize,
              borderRadius: 14,
              backgroundColor: "#FFC629",
              justifyContent: "center",
              alignItems: "center",
              borderWidth: activeBooster === 'bomb' ? 4 : 2.5,
              borderColor: activeBooster === 'bomb' ? '#FFF' : '#FFF0A6',
              elevation: 7,
            }}>
              {renderBoosterIcon('bomb', 23)}
              <View style={{
                position: "absolute",
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                backgroundColor: "#F82775",
                borderRadius: 11,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: 2,
                borderColor: "#FFF"
              }}>
                <Text style={{ color: "#FFF", fontSize: 10, fontWeight: "900" }}>{boosterCounts.bomb}</Text>
              </View>
            </View>
            <Text style={{ color: "#FFF3B0", fontSize: 11, fontWeight: "900", marginTop: 4, textShadowColor: "#9B6500", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>Bomb</Text>
          </TouchableOpacity>

          {/* Booster 3: Hammer */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => selectBooster('hammer')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
              { opacity: boosterCounts.hammer > 0 ? 1 : 0.45 },
            ]}
          >
            <View style={{
              width: '100%',
              maxWidth: boosterButtonSize,
              height: boosterButtonSize,
              borderRadius: 14,
              backgroundColor: "#19B86A",
              justifyContent: "center",
              alignItems: "center",
              borderWidth: activeBooster === 'hammer' ? 4 : 2.5,
              borderColor: activeBooster === 'hammer' ? '#FFE76A' : '#C8FFE0',
              elevation: 6,
            }}>
              {renderBoosterIcon('hammer')}
              <View style={{
                position: "absolute",
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                backgroundColor: "#F82775",
                borderRadius: 11,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: 2,
                borderColor: "#FFF"
              }}>
                <Text style={{ color: "#FFF", fontSize: 10, fontWeight: "900" }}>{boosterCounts.hammer}</Text>
              </View>
            </View>
            <Text style={{ color: "#FFF", fontSize: 11, fontWeight: "900", marginTop: 4, textShadowColor: "#087342", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>Hammer</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Use Striped Brush. ${boosterCounts.stripedBrush} available.`}
            onPress={() => selectBooster('stripedBrush')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
              { opacity: boosterCounts.stripedBrush > 0 ? 1 : 0.45 },
            ]}
          >
            <View style={{
              width: '100%',
              maxWidth: boosterButtonSize,
              height: boosterButtonSize,
              borderRadius: 14,
              backgroundColor: '#E76B4A',
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: activeBooster === 'stripedBrush' ? 4 : 2.5,
              borderColor: activeBooster === 'stripedBrush' ? '#FFE76A' : '#FFE1B1',
              elevation: 6,
            }}>
              {renderBoosterIcon('stripedBrush', 21)}
              <View style={{
                position: 'absolute',
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                backgroundColor: '#F82775',
                borderRadius: 11,
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: 2,
                borderColor: '#FFF',
              }}>
                <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '900' }}>{boosterCounts.stripedBrush}</Text>
              </View>
            </View>
            <Text style={{ color: '#FFF', fontSize: 8, fontWeight: '900', marginTop: 3 }}>Striped</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Use Color Bomb. ${boosterCounts.colorBomb} available.`}
            onPress={() => selectBooster('colorBomb')}
            style={[
              styles.boosterActionButton,
              isLandscape && styles.boosterActionButtonLandscape,
              { opacity: boosterCounts.colorBomb > 0 ? 1 : 0.45 },
            ]}
          >
            <View style={{
              width: '100%',
              maxWidth: boosterButtonSize,
              height: boosterButtonSize,
              borderRadius: 14,
              backgroundColor: '#673AB7',
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: activeBooster === 'colorBomb' ? 4 : 2.5,
              borderColor: activeBooster === 'colorBomb' ? '#FFE76A' : '#E5D7FF',
              elevation: 7,
            }}>
              {renderBoosterIcon('colorBomb', 20)}
              <View style={{
                position: 'absolute',
                top: -4,
                right: -4,
                width: 21,
                height: 21,
                backgroundColor: '#F82775',
                borderRadius: 11,
                justifyContent: 'center',
                alignItems: 'center',
                borderWidth: 2,
                borderColor: '#FFF',
              }}>
                <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '900' }}>{boosterCounts.colorBomb}</Text>
              </View>
            </View>
            <Text style={{ color: '#FFF', fontSize: 8, fontWeight: '900', marginTop: 3 }}>Color Bomb</Text>
          </TouchableOpacity>
        </View>
      </View>

      {result ? (
        <View style={styles.resultOverlay}>
          {result === 'lose' ? (
            <View style={styles.movesTopControls}>
              <View style={styles.movesCoinBalance}>
                <Text style={styles.movesCoinBalanceText}>🪙  {coins.toLocaleString('en-IN')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close out of moves"
                onPress={handleResultHome}
                style={styles.movesCloseButton}
              >
                <Text style={styles.movesCloseText}>×</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.resultCard, result === 'lose' && styles.outOfMovesCard]}>
            {result === 'lose' ? (
              <LinearGradient
                colors={['#FF6A9B', '#D64DCE', '#8B5CF6']}
                style={styles.outOfMovesTitleBar}
              >
                <Text style={[styles.resultTitle, styles.outOfMovesTitle]}>OUT OF MOVES</Text>
              </LinearGradient>
            ) : (
              <Text style={styles.resultTitle}>LEVEL COMPLETE!</Text>
            )}
            <Text style={[styles.resultMessage, result === 'lose' && styles.outOfMovesMessage]}>
              {result === 'win'
                ? lvlCfg.objective === 'collect'
                  ? `You collected every ${lvlCfg.collectionColor} candy!`
                  : lvlCfg.objective === 'hybrid'
                    ? 'You cleared the crates and collection target!'
                    : 'You cleared every crate!'
                : `${crateTargetRemaining + collectionRemaining} targets left`}
            </Text>
            {result === 'lose' ? (
              <>
                <View style={styles.movesMainTray}>
                  <View style={styles.movesMainIcon}>
                    <Text style={styles.movesMainIconText}>+5</Text>
                    <Text style={styles.movesMainIconLabel}>MOVES</Text>
                  </View>
                  {extraMoves >= EXTRA_MOVES_AMOUNT ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => { void continueWithPurchasedExtraMoves(); }}
                      style={styles.movesMainTrayButton}
                    >
                      <LinearGradient
                        colors={['#42D77A', '#18AF57', '#08753A']}
                        style={styles.movesGreenButtonGradient}
                      >
                        <Text style={styles.movesGreenButtonText}>Play on  🎟️  +5</Text>
                      </LinearGradient>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={!inventoryLoaded || coins < EXTRA_MOVES_COIN_COST || extraMovesPurchasePending}
                      onPress={() => { void buyExtraMovesWithCoins(); }}
                      style={[
                        styles.movesMainTrayButton,
                        (!inventoryLoaded || coins < EXTRA_MOVES_COIN_COST || extraMovesPurchasePending) && styles.resultOfferDisabled,
                      ]}
                    >
                      <LinearGradient
                        colors={['#42D77A', '#18AF57', '#08753A']}
                        style={styles.movesGreenButtonGradient}
                      >
                        <Text style={styles.movesGreenButtonText}>Play on  🪙  {EXTRA_MOVES_COIN_COST}</Text>
                      </LinearGradient>
                    </Pressable>
                  )}
                </View>
                <View style={styles.movesAdCard}>
                  <View style={styles.movesAdTray}>
                    <View style={styles.movesPlusBadge}><Text style={styles.movesPlusText}>+5</Text></View>
                    <View style={styles.movesAdBooster}>
                      {renderBoosterIcon('bomb', 20)}
                      <Text style={styles.movesAdBoosterCount}>×1</Text>
                    </View>
                    <Text style={styles.movesAdMovesText}>Moves</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!hasRewardedAdReady || isRewardedAdShowing}
                    onPress={watchAdForExtraMoves}
                    style={[
                      styles.movesAdButton,
                      (!hasRewardedAdReady || isRewardedAdShowing) && styles.resultOfferDisabled,
                    ]}
                  >
                    <LinearGradient
                      colors={['#A85CF4', '#7B42D9', '#4E2BA2']}
                      style={styles.movesPurpleButtonGradient}
                    >
                      <Text style={styles.movesPurpleButtonText}>▶  Free with ads</Text>
                    </LinearGradient>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Buy the 19 rupee starter pack with 150 coins"
                  onPress={handlePurchaseExtraMoves}
                  style={styles.movesOfferPill}
                >
                  <Text style={styles.movesOfferPillText}>
                    Get 150 Coins · {purchaseFlow.getPriceLabel('starter_pack_19')}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable onPress={nextLevel} style={styles.resultPrimary}>
                  <Text style={styles.resultPrimaryText}>NEXT LEVEL</Text>
                </Pressable>
                <Pressable onPress={handleResultHome} style={styles.resultSecondary}>
                  <Text style={styles.resultSecondaryText}>HOME</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      ) : null}

      <Modal
        visible={activeModal === 'settings'}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.pauseBackdrop}>
          <View style={styles.pauseCardOuter}>
            <View style={styles.pauseCardFace}>
              <View pointerEvents="none" style={styles.pauseCardGlint} />
              <View style={styles.pauseTitleBadge}>
                <View pointerEvents="none" style={styles.pauseTitleGlint} />
                <View style={[styles.pauseLeaf, styles.pauseLeafLeft]} />
                <View style={[styles.pauseLeaf, styles.pauseLeafRight]} />
                <Text style={styles.pauseTitle}>Pause</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close pause menu"
                onPress={() => setActiveModal(null)}
                style={styles.pauseCloseButton}
              >
                <View pointerEvents="none" style={styles.pauseCloseGlint} />
                <Text style={styles.pauseCloseGlyph}>×</Text>
              </TouchableOpacity>

              <View style={styles.pauseIconRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={sfxVolume > 0 ? 'Mute sound effects' : 'Unmute sound effects'}
                  accessibilityState={{ selected: sfxVolume > 0 }}
                  onPress={handleSfxToggle}
                  style={[styles.pauseIconButton, styles.pauseSfxButton]}
                >
                  <View pointerEvents="none" style={styles.pauseIconGlint} />
                  <View style={styles.pauseSpeakerIcon}>
                    <View style={styles.pauseSpeakerBody} />
                    <View style={styles.pauseSpeakerCone} />
                    <View style={styles.pauseSpeakerWave} />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={musicMuted ? 'Unmute background music' : 'Mute background music'}
                  accessibilityState={{ selected: !musicMuted }}
                  onPress={() => { void handleMusicToggle(); }}
                  style={[
                    styles.pauseIconButton,
                    styles.pauseMusicButton,
                    musicMuted && styles.pauseIconButtonMuted,
                  ]}
                >
                  <View pointerEvents="none" style={styles.pauseIconGlint} />
                  <Text style={styles.pauseIconGlyph}>♫</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Exit level to level map"
                  onPress={handleExitLevel}
                  style={[styles.pauseIconButton, styles.pauseExitButton]}
                >
                  <View pointerEvents="none" style={styles.pauseIconGlint} />
                  <Text style={styles.pauseIconGlyph}>↩</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Restart level"
                  onPress={() => {
                    setActiveModal(null);
                    void showTransitionInterstitial()
                      .catch((error) => {
                        console.error('Failed to show restart interstitial:', error);
                        return false;
                      })
                      .then(() => {
                        try {
                          if (!resetGame(currentLevel)) return;
                        } catch (error) {
                          console.error(`Failed to restart level ${currentLevel}:`, error);
                          alert('Could not restart this level. Please try again.');
                        }
                      });
                  }}
                  style={[styles.pauseIconButton, styles.pauseRestartButton]}
                >
                  <View pointerEvents="none" style={styles.pauseIconGlint} />
                  <Text style={styles.pauseRestartGlyph}>⟳</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.pauseSliders}>
                <VolumeSlider
                  icon="🔊"
                  label="Sound effects volume"
                  value={sfxVolume}
                  onValueChange={handleSfxVolumeChange}
                />
                <VolumeSlider
                  icon="🎵"
                  label="Background music volume"
                  value={musicVolume}
                  onValueChange={(volume) => { void handleMusicVolumeChange(volume); }}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {targetFlights.map((flight) => {
          const popScale = flight.pop.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.22],
          });
          const shrinkScale = flight.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0.78],
          });
          const flightScale = Animated.multiply(popScale, shrinkScale);
          const rotation = flight.progress.interpolate({
            inputRange: [0, 1],
            outputRange: ['0deg', `${flight.rotation}deg`],
          });
          const glowOpacity = flight.pop.interpolate({
            inputRange: [0, 0.25, 0.75, 1],
            outputRange: [0, 0.9, 0.8, 0],
          });
          const tokenSize = Math.max(30, tileSize * 0.76);
          const linearY = flight.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [
              flight.startY - tokenSize / 2,
              flight.targetY - tokenSize / 2,
            ],
          });
          const arc = Animated.multiply(
            Animated.multiply(flight.progress, Animated.subtract(1, flight.progress)),
            flight.arcHeight * 4,
          );
          const tokenX = flight.progress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [
              flight.startX - tokenSize / 2,
              (flight.startX + flight.targetX) / 2 - tokenSize / 2,
              flight.targetX - tokenSize / 2,
            ],
          });
          const tokenY = Animated.subtract(linearY, arc);
          const sparkSize = Math.max(6, tokenSize * 0.18);

          return (
            <React.Fragment key={flight.id}>
              <Animated.View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: -tokenSize * 0.2,
                  top: -tokenSize * 0.2,
                  width: tokenSize * 1.4,
                  height: tokenSize * 1.4,
                  borderRadius: tokenSize,
                  backgroundColor: 'rgba(255,255,255,0.24)',
                  borderWidth: 2,
                  borderColor: '#FFFFFF',
                  opacity: glowOpacity,
                  shadowColor: '#D9F3FF',
                  shadowOpacity: 0.9,
                  shadowRadius: 10,
                  zIndex: 599,
                  transform: [
                    { translateX: tokenX },
                    { translateY: tokenY },
                    { scale: flight.pop.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.2] }) },
                  ],
                }}
              />
              {[0.06, 0.12, 0.18, 0.24, 0.31, 0.38, 0.45, 0.52].map(
                (trailOffset, sparkIndex) => {
                  const trailProgress = flight.progress.interpolate({
                    inputRange: [0, trailOffset, 1],
                    outputRange: [0, 0, 1 - trailOffset],
                  });
                  const trailLinearY = trailProgress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [
                      flight.startY - tokenSize / 2,
                      flight.targetY - tokenSize / 2,
                    ],
                  });
                  const trailArc = Animated.multiply(
                    Animated.multiply(
                      trailProgress,
                      Animated.subtract(1, trailProgress),
                    ),
                    flight.arcHeight * 4,
                  );
                  const trailX = trailProgress.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [
                      flight.startX - tokenSize / 2,
                      (flight.startX + flight.targetX) / 2 - tokenSize / 2,
                      flight.targetX - tokenSize / 2,
                    ],
                  });
                  const trailY = Animated.subtract(trailLinearY, trailArc);
                  const starSize = sparkSize * (sparkIndex % 3 === 0 ? 1.15 : 0.72);
                  const opacity = flight.progress.interpolate({
                    inputRange: [
                      0,
                      trailOffset,
                      trailOffset + 0.1,
                      trailOffset + 0.38,
                      1,
                    ],
                    outputRange: [0, 0, 1, 0.42, 0],
                  });

                  return (
                    <Animated.Text
                      key={`${flight.id}-spark-${sparkIndex}`}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: -starSize / 2,
                        top: -starSize / 2,
                        width: starSize,
                        height: starSize,
                        color: '#FFFFFF',
                        fontSize: starSize,
                        lineHeight: starSize,
                        textAlign: 'center',
                        opacity,
                        textShadowColor: '#FFFFFF',
                        textShadowRadius: 7,
                        transform: [
                          { translateX: trailX },
                          { translateY: trailY },
                          {
                            scale: flight.progress.interpolate({
                              inputRange: [0, 0.5, 1],
                              outputRange: [0.35, 1, 0.25],
                            }),
                          },
                        ],
                      }}
                    >
                      ✦
                    </Animated.Text>
                  );
                },
              )}
              <Animated.Image
                source={flight.source}
                resizeMode="contain"
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  width: tokenSize,
                  height: tokenSize,
                  zIndex: 600,
                  transform: [
                    { translateX: tokenX },
                    { translateY: tokenY },
                    { rotate: rotation },
                    { scale: flightScale },
                  ],
                }}
              />
            </React.Fragment>
          );
        })}
      </View>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { zIndex: 1050, elevation: 35 }]}
      >
        {colorBombBolts.map((bolt) => {
          const pathLength = bolt.points.reduce((length, point, pointIndex) => {
            if (pointIndex === 0) return length;
            const previousPoint = bolt.points[pointIndex - 1];
            return length + Math.hypot(
              point.x - previousPoint.x,
              point.y - previousPoint.y,
            );
          }, 0);
          let traversedLength = 0;
          const revealedLength = pathLength * bolt.progress;

          return (
            <React.Fragment key={bolt.id}>
              {bolt.points.slice(1).map((point, segmentIndex) => {
                const previousPoint = bolt.points[segmentIndex];
                const fullDeltaX = point.x - previousPoint.x;
                const fullDeltaY = point.y - previousPoint.y;
                const fullSegmentLength = Math.hypot(fullDeltaX, fullDeltaY);
                const visibleLength = Math.min(
                  fullSegmentLength,
                  Math.max(0, revealedLength - traversedLength),
                );
                traversedLength += fullSegmentLength;
                if (visibleLength <= 0.5) return null;

                const revealRatio = visibleLength / fullSegmentLength;
                const deltaX = fullDeltaX * revealRatio;
                const deltaY = fullDeltaY * revealRatio;
                const segmentLength = visibleLength;
                const segmentAngle = `${Math.atan2(deltaY, deltaX)}rad`;
                const segmentEndX = previousPoint.x + deltaX;
                const segmentEndY = previousPoint.y + deltaY;
                const midpointX = (segmentEndX + previousPoint.x) / 2;
                const midpointY = (segmentEndY + previousPoint.y) / 2;
                const layers = [
                  { width: 9, color: bolt.color, opacity: 0.28, glow: 7 },
                  { width: 3.5, color: bolt.color, opacity: 0.78, glow: 4 },
                  { width: 1.3, color: '#FFFFFF', opacity: 1, glow: 3 },
                ];

                return layers.map((layer, layerIndex) => (
                  <View
                    key={`${bolt.id}-${segmentIndex}-${layerIndex}`}
                    style={{
                      position: 'absolute',
                      left: midpointX - segmentLength / 2,
                      top: midpointY - layer.width / 2,
                      width: segmentLength + 2,
                      height: layer.width,
                      borderRadius: layer.width,
                      backgroundColor: layer.color,
                      opacity: layer.opacity,
                      shadowColor: layer.color,
                      shadowOpacity: 1,
                      shadowRadius: layer.glow,
                      elevation: layerIndex === 0 ? 14 : 8,
                      transform: [{ rotate: segmentAngle }],
                    }}
                  />
                ));
              })}
            </React.Fragment>
          );
        })}
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {colorBombCracks.map((crack) => {
          const opacity = crack.progress.interpolate({
            inputRange: [0, 0.26, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.96, 1],
            outputRange: [0, 0, 0.3, 0.16, 0.32, 0.16, 0.3, 0.16, 0.3, 0.18, 0],
          });
          const coreOpacity = crack.progress.interpolate({
            inputRange: [0, 0.26, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.96, 1],
            outputRange: [0, 0, 0.9, 0.5, 0.95, 0.5, 0.9, 0.5, 0.9, 0.45, 0],
          });
          const scale = crack.progress.interpolate({
            inputRange: [0, 0.28, 0.36, 0.9, 1],
            outputRange: [0.3, 0.7, 1, 1.15, 0.2],
          });
          const flareSize = Math.max(12, tileSize * 0.22);
          const coreSize = Math.max(3, tileSize * 0.055);
          return (
            <React.Fragment key={crack.id}>
              <Animated.View
                style={{
                  position: 'absolute',
                  left: crack.x - flareSize / 2,
                  top: crack.y - flareSize / 2,
                  width: flareSize,
                  height: flareSize,
                  zIndex: 1100,
                  opacity,
                  borderRadius: flareSize,
                  backgroundColor: crack.color,
                  borderColor: crack.color,
                  borderWidth: 1,
                  shadowColor: crack.color,
                  shadowOpacity: 1,
                  shadowRadius: 8,
                  elevation: 10,
                  transform: [{ scale }],
                }}
              />
              <Animated.View
                style={{
                  position: 'absolute',
                  left: crack.x - coreSize / 2,
                  top: crack.y - coreSize / 2,
                  width: coreSize,
                  height: coreSize,
                  zIndex: 1101,
                  opacity: coreOpacity,
                  borderRadius: coreSize,
                  backgroundColor: '#FFFFFF',
                  shadowColor: '#FFFFFF',
                  shadowOpacity: 1,
                  shadowRadius: 5,
                  elevation: 12,
                  transform: [{ scale }],
                }}
              />
            </React.Fragment>
          );
        })}
      </View>
      {bombOverlayPosition ? (
        <React.Fragment>
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: bombOverlayPosition.x - tileSize * 0.45,
              top: bombOverlayPosition.y - tileSize * 0.45,
              width: tileSize * 1.9,
              height: tileSize * 1.9,
              zIndex: 1299,
              elevation: 49,
              opacity: bombBlastAnim.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [1, 0, 0],
              }),
              borderRadius: tileSize,
              borderWidth: 2,
              borderColor: '#9EFFFF',
              borderStyle: 'dashed',
              shadowColor: '#00E5FF',
              shadowOpacity: 1,
              shadowRadius: 13,
              transform: [
                {
                  translateX: bombLiftAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, bombOverlayPosition.liftX],
                  }),
                },
                {
                  translateY: bombLiftAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, bombOverlayPosition.liftY],
                  }),
                },
                {
                  scale: Animated.multiply(
                    bombLiftAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.45],
                    }),
                    bombBlastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.16],
                    }),
                  ),
                },
                {
                  rotate: bombRingSpinAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '360deg'],
                  }),
                },
              ],
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: bombOverlayPosition.x,
              top: bombOverlayPosition.y,
              width: tileSize,
              height: tileSize,
              zIndex: 1300,
              elevation: 50,
              opacity: bombBlastAnim.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [1, 0, 0],
              }),
              transform: [
                {
                  translateX: bombLiftAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, bombOverlayPosition.liftX],
                  }),
                },
                {
                  translateY: bombLiftAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, bombOverlayPosition.liftY],
                  }),
                },
                {
                  scale: Animated.multiply(
                    bombLiftAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.45],
                    }),
                    bombBlastAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.16],
                    }),
                  ),
                },
                {
                  rotate: bombSpinAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', '360deg'],
                  }),
                },
              ],
            }}
          >
            <Animated.View
              style={{
                position: 'absolute',
                left: -tileSize * 0.38,
                top: -tileSize * 0.38,
                width: tileSize * 1.76,
                height: tileSize * 1.76,
                borderRadius: tileSize,
                backgroundColor: 'rgba(255, 232, 153, 0.48)',
                borderWidth: 3,
                borderColor: '#FFFDF1',
                shadowColor: '#FFD700',
                shadowOpacity: 1,
                shadowRadius: 24,
                elevation: 24,
                opacity: bombHaloAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.65, 1],
                }),
                transform: [
                  {
                    scale: bombHaloAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.88, 1.2],
                    }),
                  },
                ],
              }}
            />
            {Array.from({ length: 8 }, (_, index) => {
              const angle = (Math.PI * 2 * index) / 8;
              return (
                <View
                  key={`bomb-ember-${index}`}
                  style={{
                    position: 'absolute',
                    left: tileSize / 2 + Math.cos(angle) * tileSize * 0.48 - 3,
                    top: tileSize / 2 + Math.sin(angle) * tileSize * 0.48 - 3,
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: index % 2 === 0 ? '#FF4500' : '#FFA500',
                    shadowColor: '#FFD700',
                    shadowOpacity: 1,
                    shadowRadius: 8,
                    elevation: 15,
                  }}
                />
              );
            })}
            <Image
              source={CANDY_ASSETS.bomb}
              style={{ width: tileSize, height: tileSize }}
              resizeMode="stretch"
            />
          </Animated.View>
        </React.Fragment>
      ) : null}
      {showSupernova && supernovaCenter ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 1200, elevation: 40 }]}>
          <Animated.View
            style={{
              position: 'absolute',
              left: supernovaCenter.x - screenWidth * 0.72,
              top: supernovaCenter.y - screenWidth * 0.72,
              width: screenWidth * 1.44,
              height: screenWidth * 1.44,
              borderRadius: screenWidth,
              borderWidth: 8,
              borderColor: '#FFF4B0',
              shadowColor: '#FFFFFF',
              shadowOpacity: 1,
              shadowRadius: 30,
              opacity: supernovaAnim.interpolate({
                inputRange: [0, 0.15, 1],
                outputRange: [0, 1, 0],
              }),
              transform: [
                {
                  scale: supernovaAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.12, 1.55],
                  }),
                },
              ],
            }}
          />
          {Array.from({ length: 18 }, (_, index) => (
            <Animated.View
              key={`supernova-ray-${index}`}
              style={{
                position: 'absolute',
                left: supernovaCenter.x - 3,
                top: supernovaCenter.y - screenHeight * 0.58,
                width: 6,
                height: screenHeight * 1.16,
                backgroundColor: index % 2 === 0 ? '#FFFFFF' : '#FFF0A6',
                opacity: supernovaAnim.interpolate({
                  inputRange: [0, 0.12, 1],
                  outputRange: [0, 0.88, 0],
                }),
                transform: [
                  { rotate: `${index * 10}deg` },
                  {
                    scaleY: supernovaAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.15, 1],
                    }),
                  },
                ],
              }}
            />
          ))}
          <Animated.View
            style={{
              ...StyleSheet.absoluteFillObject,
              backgroundColor: '#FFF8E7',
              opacity: supernovaAnim.interpolate({
                inputRange: [0, 0.12, 0.32, 1],
                outputRange: [0, 0.96, 0.76, 0],
              }),
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cellBurst: { transform: [{ scale: 1.18 }], opacity: 0.85 },
  gameContainer: { flex: 1, backgroundColor: '#42C9F5' },
  characterGlow: {
    position: 'absolute',
    backgroundColor: '#FFF1A3',
    shadowColor: '#FFE76B',
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 8,
  },
  characterHead: { alignItems: 'center', justifyContent: 'center' },
  characterFace: {
    position: 'absolute',
    alignItems: 'center',
    backgroundColor: '#FFC982',
    borderWidth: 2,
    borderColor: '#FFF0BA',
    shadowColor: '#A55261',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 2,
    elevation: 4,
  },
  characterHair: {
    position: 'absolute',
    left: '28%',
    borderRadius: 12,
    backgroundColor: '#A83D66',
    transform: [{ rotate: '-12deg' }],
  },
  characterHairDot: {
    position: 'absolute',
    backgroundColor: '#F1789E',
    borderWidth: 1,
    borderColor: '#FFE8A7',
  },
  characterEyeRow: { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
  characterEye: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    backgroundColor: '#4C2940',
    overflow: 'hidden',
  },
  characterEyeGlint: { margin: 1, backgroundColor: '#FFFFFF' },
  characterCheek: { position: 'absolute', backgroundColor: '#F77991', opacity: 0.75 },
  characterCheekLeft: { left: '17%' },
  characterCheekRight: { right: '17%' },
  characterSmile: {
    position: 'absolute',
    borderBottomWidth: 2.5,
    borderBottomColor: '#9B3D55',
    borderLeftWidth: 1,
    borderLeftColor: '#9B3D55',
    borderRightWidth: 1,
    borderRightColor: '#9B3D55',
  },
  characterSparkle: {
    position: 'absolute',
    color: '#FFF6A9',
    fontWeight: '900',
    textShadowColor: '#E48AB2',
    textShadowRadius: 4,
  },
  homeScreen: { flex: 1, overflow: 'hidden', backgroundColor: '#F6AFCB' },
  mapSeamTransition: { position: 'absolute', left: 0, zIndex: 4, elevation: 4, overflow: 'hidden' },
  mapSeamMist: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  mapSeamCloud: {
    position: 'absolute',
    height: 45,
    borderRadius: 28,
    backgroundColor: 'rgba(248, 254, 255, 0.9)',
  },
  mapSeamCloudLower: { height: 30, opacity: 0.68 },
  mapSeamRiver: {
    position: 'absolute',
    left: '-15%',
    top: 43,
    width: '130%',
    height: 50,
    borderRadius: 40,
    borderWidth: 3,
    borderColor: 'rgba(238, 253, 255, 0.9)',
    shadowColor: '#59BDE0',
    shadowOpacity: 0.38,
    shadowRadius: 8,
    elevation: 5,
  },
  mapSeamRiverBank: {
    position: 'absolute',
    left: '-18%',
    top: 34,
    width: '136%',
    height: 68,
    borderRadius: 42,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.78)',
    shadowColor: '#67CBE8',
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  mapSeamWaveHighlight: {
    position: 'absolute',
    width: '47%',
    height: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    transform: [{ rotate: '-2deg' }],
  },
  mapSeamWaveHighlightShort: { width: '25%', opacity: 0.8, transform: [{ rotate: '2deg' }] },
  mapSeamFoam: {
    position: 'absolute',
    width: 23,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    transform: [{ rotate: '-12deg' }],
  },
  mapDebugHeaderToggle: {
    minWidth: 44,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#B7F0F8',
    backgroundColor: '#3F9AB8',
  },
  mapDebugHeaderToggleText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900' },
  mapDebugPanel: {
    position: 'absolute',
    left: 8,
    right: 8,
    zIndex: 45,
    elevation: 18,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#A8E5F5',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
  },
  mapDebugTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
  },
  mapDebugTitle: { color: '#287A9B', fontSize: 8, fontWeight: '900' },
  mapDebugCoordinates: {
    color: '#4C6570',
    flex: 1,
    fontSize: 8,
    fontWeight: '700',
    includeFontPadding: false,
  },
  mapDebugBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  mapDebugModeButton: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#DCEEF3',
  },
  mapDebugModeButtonActive: { backgroundColor: '#8DDCF2' },
  mapDebugNavButton: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#DDF5FC',
  },
  mapDebugAddButton: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#D9F2D8',
  },
  mapDebugDeleteButton: {
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#FCE4E4',
  },
  mapDebugDisabledButton: { opacity: 0.45 },
  mapDebugButtonText: { color: '#286E88', fontSize: 7, fontWeight: '900' },
  mapDebugCopyButton: {
    minWidth: 68,
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#286E88',
  },
  mapDebugCopyText: { color: '#FFFFFF', fontSize: 6, fontWeight: '900', textAlign: 'center' },
  mapCoordinatesModalOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(25, 45, 59, 0.68)',
  },
  mapCoordinatesModalCard: {
    width: '100%',
    maxWidth: 480,
    height: '82%',
    maxHeight: 700,
    padding: 14,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#A8E5F5',
    backgroundColor: '#FFFDF8',
  },
  mapCoordinatesModalTitle: {
    color: '#287A9B',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  mapCoordinatesModalHint: {
    color: '#607884',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 8,
  },
  mapCoordinatesModalInput: {
    flex: 1,
    minHeight: 220,
    padding: 10,
    borderWidth: 1,
    borderColor: '#B9DDE7',
    borderRadius: 12,
    backgroundColor: '#F3FAFC',
    color: '#304A55',
    fontSize: 11,
    lineHeight: 17,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    includeFontPadding: false,
  },
  mapCoordinatesModalCloseButton: {
    alignSelf: 'center',
    minWidth: 96,
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#286E88',
  },
  mapCoordinatesModalCloseText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  mapDebugSelectedRing: {
    position: 'absolute',
    left: -5,
    top: -5,
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: '#47C7E4',
    backgroundColor: 'rgba(225, 250, 255, 0.38)',
  },
  homeHeader: {
    position: 'absolute',
    left: 9,
    right: 9,
    height: 66,
    zIndex: 30,
    elevation: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: '#FFE6A2',
    backgroundColor: '#F48DB9',
    shadowColor: '#A33266',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.42,
    shadowRadius: 7,
  },
  homeHeaderLandscape: {
    left: 6,
    right: 6,
    height: 58,
    paddingHorizontal: 6,
    borderRadius: 21,
  },
  removeAdsNudge: {
    position: 'absolute',
    left: 18,
    right: 18,
    zIndex: 25,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingRight: 35,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFF0A4',
    backgroundColor: '#2F9654',
    elevation: 8,
  },
  removeAdsNudgeText: { color: '#FFF', fontSize: 10, fontWeight: '900', textAlign: 'center' },
  removeAdsNudgeClose: { position: 'absolute', right: 5, top: 4, width: 27, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.16)' },
  removeAdsNudgeCloseText: { color: '#FFF', fontSize: 22, lineHeight: 25, fontWeight: '900' },
  homeHeaderGloss: {
    position: 'absolute',
    top: 3,
    left: 13,
    right: 13,
    height: 17,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.42)',
  },
  homeHeaderStripeLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    borderRadius: 24,
  },
  homeHeaderStripe: {
    position: 'absolute',
    top: -12,
    width: 10,
    height: 90,
    backgroundColor: 'rgba(255,255,255,0.16)',
    transform: [{ rotate: '24deg' }],
  },
  inviteButton: {
    width: 74,
    height: 43,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 3,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FFF0BA',
    backgroundColor: '#E95291',
    shadowColor: '#A62A60',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 3,
    elevation: 4,
  },
  inviteIcon: { fontSize: 16 },
  inviteText: {
    color: '#FFFDF3',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.3,
    textShadowColor: '#A63264',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  homeAvatarBadge: {
    position: 'absolute',
    left: '50%',
    top: 3,
    width: 56,
    height: 56,
    marginLeft: -28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  homeAvatarFrame: {
    width: 51,
    height: 51,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFE9A6',
    backgroundColor: '#FFF2D6',
    shadowColor: '#963052',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.45,
    shadowRadius: 3,
    elevation: 5,
  },
  homeLevelBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#FFF1B6',
    backgroundColor: '#62C95E',
    elevation: 4,
  },
  homeLevelBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  homeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    zIndex: 1,
  },
  gameCoinPill: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FFE7A0',
    backgroundColor: '#FFF0BD',
  },
  gameCoinPillText: { color: '#8D5422', fontSize: 8, fontWeight: '900' },
  homeStatusPill: {
    width: 53,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFE9A8',
    backgroundColor: '#FFF5E7',
    shadowColor: '#9E375D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.32,
    shadowRadius: 2,
    elevation: 3,
  },
  homePillIcon: { fontSize: 13 },
  homePillValue: {
    color: '#853157',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 14,
  },
  homePillTag: {
    color: '#A3496C',
    fontSize: 6,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 8,
  },
  homeGearButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFF0B7',
    backgroundColor: '#E96C9C',
    elevation: 4,
  },
  homeGearGlyph: { fontSize: 18 },
  homeDock: {
    position: 'absolute',
    left: 18,
    right: 18,
    height: 86,
    zIndex: 30,
    elevation: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    paddingTop: 7,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: '#FFE9A8',
    backgroundColor: 'rgba(248, 169, 203, 0.96)',
    shadowColor: '#8D315A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.43,
    shadowRadius: 7,
  },
  homeDockLandscape: {
    left: 6,
    right: 6,
    height: 60,
    paddingHorizontal: 6,
    paddingTop: 2,
    borderRadius: 22,
  },
  homeDockItem: {
    flex: 1,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  homeDockItemLandscape: { height: 50 },
  homeDockActiveLandscape: { marginTop: -4 },
  homeDockItemActive: { marginTop: -13 },
  homeDockIcon: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    borderWidth: 2.5,
    borderColor: '#FFF4C7',
    shadowColor: '#792A51',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.43,
    shadowRadius: 3,
    elevation: 5,
  },
  homeDockIconLandscape: { width: 34, height: 34, borderRadius: 17 },
  shopDockIcon: { backgroundColor: '#B65DD1' },
  homeDockIconActive: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderColor: '#FFEFAC',
    backgroundColor: '#54C969',
    borderWidth: 3,
  },
  earnDockIcon: { backgroundColor: '#FFB62E' },
  homeDockIconActiveLandscape: { width: 40, height: 40, borderRadius: 20 },
  homeDockEmoji: { fontSize: 23 },
  homeDockEmojiLandscape: { fontSize: 18 },
  homeDockLabel: {
    color: '#FFFDF5',
    fontSize: 11,
    fontWeight: '900',
    textShadowColor: '#984266',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  homeDockLabelActive: { color: '#FFF4AE', fontSize: 12 },
  homeDockLabelLandscape: { fontSize: 9 },
  earnDockIconWrap: { position: 'relative' },
  freeRibbon: {
    position: 'absolute',
    top: -4,
    right: -15,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#FFF6D6',
    backgroundColor: '#F74766',
    transform: [{ rotate: '8deg' }],
  },
  freeRibbonText: { color: '#FFFFFF', fontSize: 7, fontWeight: '900' },
  homeModalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    backgroundColor: 'rgba(40, 13, 36, 0.74)',
  },
  homeModalCard: {
    width: '100%',
    maxWidth: 360,
    padding: 20,
    borderRadius: 27,
    borderWidth: 4,
    borderColor: '#FFF0B6',
    backgroundColor: '#F58EB7',
    shadowColor: '#37102E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 20,
    overflow: 'hidden',
  },
  homeModalShine: {
    position: 'absolute',
    top: 4,
    left: 14,
    right: 14,
    height: 54,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  homeModalHeader: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  homeModalTitle: {
    color: '#FFFDF1',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.7,
    textShadowColor: '#9B2F5A',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  homeModalClose: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFF0B8',
    backgroundColor: '#E84979',
    elevation: 5,
  },
  homeModalCloseText: { color: '#FFFFFF', fontSize: 25, lineHeight: 28, fontWeight: '900' },
  homeModalSubtitle: {
    marginBottom: 12,
    color: '#782F55',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  shopItem: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    marginTop: 8,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFF5DB',
    backgroundColor: 'rgba(255,249,230,0.91)',
  },
  shopItemIcon: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: '#FAD0E2',
  },
  shopItemEmoji: { fontSize: 23 },
  shopItemDetails: { flex: 1, paddingLeft: 9 },
  shopItemName: { color: '#793052', fontSize: 13, fontWeight: '900' },
  shopItemOwned: { color: '#A05273', fontSize: 10, fontWeight: '700' },
  shopBuyButton: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFF3B5',
    backgroundColor: '#58BF59',
    elevation: 4,
  },
  shopBuyText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    textShadowColor: '#347A35',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  livesModalCount: { marginVertical: 8, fontSize: 25, textAlign: 'center' },
  lifeRefillButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 9,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFF2B3',
    backgroundColor: '#E95C8B',
    elevation: 5,
  },
  lifeRefillButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  livesRewardToast: {
    marginTop: 9,
    padding: 9,
    borderRadius: 12,
    color: '#FFFFFF',
    backgroundColor: '#32974A',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  settingsRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 13,
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FFF5DB',
    backgroundColor: 'rgba(255,249,230,0.91)',
  },
  settingsRowText: { color: '#793052', fontSize: 14, fontWeight: '900' },
  settingsRowValue: { color: '#368D47', fontSize: 12, fontWeight: '900' },
  rewardBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(39, 8, 29, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  rewardCard: {
    width: '100%',
    maxWidth: 430,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 26,
    borderWidth: 5,
    borderColor: '#FFD23F',
    shadowColor: '#390D2B',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 15,
    elevation: 20,
    overflow: 'hidden',
  },
  rewardCardShine: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    height: 60,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  rewardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 34,
  },
  rewardTitleBadge: {
    paddingHorizontal: 20,
    paddingVertical: 3,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FFB7DD',
    borderBottomWidth: 4,
    borderBottomColor: '#8E1856',
    backgroundColor: '#E6328B',
    shadowColor: '#831347',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.55,
    shadowRadius: 4,
    elevation: 5,
  },
  rewardTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#8E1856',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  rewardCloseButton: {
    position: 'absolute',
    right: 0,
    top: -3,
    width: 30,
    height: 30,
    borderRadius: 16,
    backgroundColor: '#FF3B5C',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8C2548',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.55,
    shadowRadius: 3,
    elevation: 5,
  },
  rewardCloseLine: {
    position: 'absolute',
    width: 17,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
  rewardRows: { width: '100%' },
  rewardRowCard: {
    width: '100%',
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
    paddingHorizontal: 7,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    borderBottomWidth: 3,
    borderBottomColor: '#E8C5D8',
    backgroundColor: '#FFF9F2',
    shadowColor: '#6E174B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.24,
    shadowRadius: 4,
    elevation: 4,
  },
  rewardRowCardLast: { marginBottom: 0 },
  rewardRowIconBadge: {
    width: 48,
    height: 48,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 8,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#FFC43D',
    shadowColor: '#A85D18',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.28,
    shadowRadius: 3,
    elevation: 3,
  },
  rewardRowIconImage: { width: 42, height: 42 },
  rewardRowDetails: { flex: 1, minWidth: 0, justifyContent: 'center' },
  rewardItemTitle: {
    color: '#5A1846',
    fontSize: 13,
    fontWeight: '900',
    lineHeight: 16,
  },
  rewardRowProgressLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 6,
  },
  rewardItemTrack: {
    flex: 1,
    height: 10,
    overflow: 'hidden',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E7B8D1',
    backgroundColor: '#F2D7E8',
  },
  rewardItemFill: {
    height: '100%',
    borderRadius: 6,
  },
  rewardItemCount: {
    minWidth: 49,
    color: '#71304F',
    fontSize: 10,
    fontWeight: '900',
    textAlign: 'right',
  },
  rewardHammerIcon: { transform: [{ scale: 1.2 }] },
  rewardHandIcon: {
    width: 34,
    height: 38,
    position: 'relative',
    transform: [{ scale: 1.1 }],
  },
  rewardHandFinger: {
    position: 'absolute',
    top: 2,
    width: 5,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#F9D89A',
    backgroundColor: '#F0A84D',
  },
  rewardHandPalm: {
    position: 'absolute',
    left: 6,
    top: 15,
    width: 23,
    height: 19,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F9D89A',
    backgroundColor: '#EEA04C',
  },
  rewardHandThumb: {
    position: 'absolute',
    left: 0,
    top: 17,
    width: 13,
    height: 7,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#F9D89A',
    backgroundColor: '#F0A84D',
    transform: [{ rotate: '-35deg' }],
  },
  rewardBombIcon: {
    width: 31,
    height: 31,
    marginTop: 5,
    marginLeft: -2,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FFE0A0',
    backgroundColor: '#493544',
    transform: [{ rotate: '-22deg' }, { scale: 1.25 }],
  },
  rewardBombFuse: {
    position: 'absolute',
    right: -4,
    top: -5,
    width: 10,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D79A4D',
  },
  rewardBombFuseSpark: {
    position: 'absolute',
    right: -8,
    top: -10,
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FFE45A',
  },
  rewardBombShine: {
    position: 'absolute',
    left: 6,
    top: 5,
    width: 8,
    height: 5,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    opacity: 0.8,
  },
  rewardBrushIcon: {
    width: 36,
    height: 36,
    transform: [{ rotate: '-40deg' }, { scale: 1.15 }],
  },
  rewardBrushHandle: {
    position: 'absolute',
    left: 15,
    top: 15,
    width: 7,
    height: 20,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#F3D0A0',
    backgroundColor: '#B86A42',
  },
  rewardBrushFerrule: {
    position: 'absolute',
    left: 10,
    top: 11,
    width: 17,
    height: 8,
    borderRadius: 3,
    backgroundColor: '#D8E0E7',
  },
  rewardBrushHead: {
    position: 'absolute',
    left: 8,
    top: 2,
    width: 21,
    height: 12,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: '#E65A89',
  },
  rewardBrushBristles: {
    position: 'absolute',
    left: 10,
    top: 4,
    width: 16,
    height: 2,
    borderRadius: 2,
    backgroundColor: '#FFD1DF',
  },
  rewardItemWatchButton: {
    width: 88,
    height: 39,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    overflow: 'hidden',
    marginLeft: 8,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#B8FFD1',
    borderBottomWidth: 3,
    borderBottomColor: '#167A43',
    backgroundColor: '#1E9E52',
    shadowColor: '#14653C',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.38,
    shadowRadius: 3,
    elevation: 4,
  },
  rewardPlayIcon: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 8,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFFFFF',
  },
  rewardAdStatus: {
    minHeight: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 1,
    paddingHorizontal: 3,
  },
  rewardAdStatusSuccess: {
    paddingHorizontal: 8,
    borderRadius: 9,
    backgroundColor: '#7C174E',
  },
  rewardAdStatusText: {
    flex: 1,
    color: '#FFEAF4',
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
  },
  rewardAdError: {
    marginBottom: 9,
    color: '#7E2853',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  rewardWatchButton: {
    minHeight: 52,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#D4FFD9',
    backgroundColor: '#24B75E',
    shadowColor: '#126B3A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.55,
    shadowRadius: 5,
    elevation: 8,
  },
  rewardWatchButtonDisabled: { opacity: 0.58 },
  rewardWatchGloss: {
    position: 'absolute',
    left: 9,
    right: 9,
    top: 3,
    height: 17,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.27)',
  },
  rewardWatchText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textShadowColor: '#13713C',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  rewardItemWatchText: { fontSize: 11 },
  rewardRetryButton: { paddingHorizontal: 5, paddingVertical: 2 },
  rewardRetryText: { color: '#7C2450', fontSize: 10, fontWeight: '900', textDecorationLine: 'underline' },
  kitchenHeader: {
    width: '100%',
    backgroundColor: '#F493B8',
    paddingTop: 7,
    paddingBottom: 10,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    borderBottomWidth: 4,
    borderBottomColor: '#D94F83',
    shadowColor: '#9E315D',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.32,
    shadowRadius: 7,
    elevation: 12,
  },
  kitchenHeaderLandscape: {
    paddingTop: 0,
    paddingBottom: 0,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    borderBottomWidth: 2,
  },
  headerTopGlint: {
    position: 'absolute',
    top: 2,
    left: 12,
    right: 12,
    height: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.52)',
  },
  topTableBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 7,
    gap: 7,
  },
  topTableBarLandscape: { paddingHorizontal: 6, paddingVertical: 2, gap: 4 },
  movesMedallion: {
    width: 66,
    height: 83,
    flexShrink: 0,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: '#FFE7A3',
    backgroundColor: '#F44B91',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#9B164B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 9,
  },
  movesMedallionLandscape: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: 2,
  },
  medallionTopGlint: {
    position: 'absolute',
    top: 3,
    left: 8,
    right: 8,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.58)',
  },
  movesCaption: {
    color: '#FFF8FB',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#A80C51',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  movesCaptionLandscape: { fontSize: 7, letterSpacing: 0.5 },
  movesNumberWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center', minWidth: 48, height: 45 },
  movesNumberWrapLandscape: { minWidth: 34, height: 28 },
  movesNumber: {
    color: '#FFFFFF',
    fontSize: 35,
    lineHeight: 40,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#A80C51',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 3,
  },
  movesNumberLandscape: { fontSize: 23, lineHeight: 26 },
  movesNumberOutline: {
    position: 'absolute',
    color: '#A80C51',
    textShadowColor: '#8E1049',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  headerCenter: { flex: 1, minWidth: 0, justifyContent: 'center' },
  levelOverline: {
    color: '#922653',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 2,
  },
  starProgressTrack: {
    height: 28,
    borderRadius: 15,
    backgroundColor: '#81254C',
    borderWidth: 2,
    borderColor: '#F8C0D2',
    justifyContent: 'center',
    marginBottom: 7,
    shadowColor: '#762444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.45,
    shadowRadius: 3,
    elevation: 5,
  },
  starProgressTrackLandscape: { height: 14, marginBottom: 2, borderWidth: 1 },
  starProgressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 14,
    backgroundColor: '#E94983',
    borderRightWidth: 2,
    borderRightColor: '#FFD974',
  },
  starMilestone: {
    position: 'absolute',
    top: -5,
    marginLeft: -10,
    width: 20,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressStar: {
    color: '#C77B91',
    fontSize: 21,
    fontWeight: '900',
    textShadowColor: '#5D1836',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  progressStarEarned: {
    color: '#FFE763',
    textShadowColor: '#A75429',
    textShadowRadius: 4,
  },
  centerHudBottom: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  centerHudBottomLandscape: { gap: 2 },
  targetBadgesRow: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  targetTray: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#F6D4A0',
    borderBottomWidth: 3,
    borderBottomColor: '#D9A668',
    shadowColor: '#9E4A5E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.36,
    shadowRadius: 4,
    elevation: 7,
  },
  targetTrayGradient: {
    borderRadius: 13,
  },
  targetTrayGloss: {
    position: 'absolute',
    top: 2,
    left: 8,
    right: 8,
    height: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  targetTrayItems: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  targetTrayItem: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  targetCountTextWrap: {
    position: 'absolute',
    left: '50%',
    bottom: -3,
    minWidth: 20,
    height: 17,
    marginLeft: -10,
    paddingHorizontal: 2,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: '#1B3B6F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetHudCount: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#1B3B6F',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  targetHudCountOutline: {
    position: 'absolute',
    color: '#1B3B6F',
    textShadowColor: '#102447',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  scoreMedallion: {
    width: 65,
    height: 66,
    flexShrink: 0,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#FFF1B0',
    backgroundColor: '#FFC94D',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#A75A22',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.42,
    shadowRadius: 4,
    elevation: 7,
  },
  scoreMedallionLandscape: { width: 42, height: 42, borderRadius: 13, borderWidth: 2 },
  scoreCaption: {
    color: '#8A4B27',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  scoreCaptionLandscape: { fontSize: 6, marginTop: 0 },
  scoreNumberWrap: {
    position: 'relative',
    minWidth: 48,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNumberWrapLandscape: { minWidth: 34, height: 17 },
  scoreHudNumber: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#A34935',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  scoreHudNumberLandscape: { fontSize: 11 },
  scoreNumberOutline: {
    position: 'absolute',
    color: '#A34935',
    textShadowRadius: 1,
  },
  mascotRing: {
    width: 67,
    height: 67,
    flexShrink: 0,
    borderRadius: 34,
    borderWidth: 5,
    borderColor: '#FFE9A0',
    backgroundColor: '#DDA645',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#895329',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 5,
    elevation: 10,
  },
  mascotRingLandscape: { width: 45, height: 45, borderRadius: 23, borderWidth: 3 },
  mascotInner: {
    width: 53,
    height: 53,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: '#FFF8DF',
    backgroundColor: '#F4BDD0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mascotInnerLandscape: { width: 35, height: 35, borderRadius: 18, borderWidth: 1 },
  mascotGlint: {
    position: 'absolute',
    top: 5,
    left: 12,
    width: 25,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.58)',
    transform: [{ rotate: '-22deg' }],
  },
  settingsGearButton: {
    width: '100%',
    maxWidth: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: '#FFF8E9',
    borderTopColor: '#FFE0EE',
    borderBottomColor: '#A92058',
    backgroundColor: '#F04B91',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8E2251',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.48,
    shadowRadius: 3,
    elevation: 7,
  },
  settingsGearButtonLandscape: { height: 36, borderRadius: 11, borderWidth: 2 },
  settingsGearGlint: {
    position: 'absolute',
    top: 3,
    left: 6,
    right: 6,
    height: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.68)',
  },
  settingsGearGlyph: {
    color: '#FFF',
    fontSize: 23,
    textShadowColor: '#A71F5D',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  pauseBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 24, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  pauseCardOuter: {
    width: '86%',
    maxWidth: 420,
    borderRadius: 25,
    borderWidth: 5,
    borderTopColor: '#FFF08A',
    borderBottomColor: '#E79A20',
    borderLeftColor: '#F9C63F',
    borderRightColor: '#F9C63F',
    backgroundColor: '#9C541F',
    padding: 5,
    shadowColor: '#6A2E12',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.62,
    shadowRadius: 16,
    elevation: 24,
  },
  pauseCardFace: {
    minHeight: 194,
    borderRadius: 18,
    borderWidth: 3,
    borderTopColor: '#FFE281',
    borderBottomColor: '#8E481D',
    borderLeftColor: '#D88939',
    borderRightColor: '#D88939',
    backgroundColor: '#C97932',
    paddingTop: 31,
    paddingHorizontal: 14,
    paddingBottom: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseCardGlint: {
    position: 'absolute',
    top: 4,
    left: 18,
    right: 18,
    height: 10,
    borderRadius: 10,
    backgroundColor: 'rgba(255,247,205,0.62)',
  },
  pauseTitleBadge: {
    position: 'absolute',
    top: -20,
    left: '50%',
    marginLeft: -55,
    width: 110,
    height: 38,
    borderRadius: 20,
    borderWidth: 3,
    borderTopColor: '#FFF4A9',
    borderBottomColor: '#BD6C13',
    borderLeftColor: '#F8BE42',
    borderRightColor: '#F8BE42',
    backgroundColor: '#F5AF2F',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#763915',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 10,
  },
  pauseTitleGlint: {
    position: 'absolute',
    top: 3,
    left: 18,
    right: 18,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.58)',
  },
  pauseTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    textShadowColor: '#9A511D',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  pauseLeaf: {
    position: 'absolute',
    top: 9,
    width: 9,
    height: 15,
    borderRadius: 9,
    backgroundColor: '#65C653',
    borderWidth: 1.5,
    borderColor: '#D8F284',
  },
  pauseLeafLeft: { left: -7, transform: [{ rotate: '-35deg' }] },
  pauseLeafRight: { right: -7, transform: [{ rotate: '35deg' }] },
  pauseCloseButton: {
    position: 'absolute',
    top: -19,
    right: -14,
    width: 39,
    height: 39,
    borderRadius: 21,
    borderWidth: 3,
    borderTopColor: '#FFF3A7',
    borderBottomColor: '#B74612',
    borderLeftColor: '#F8C34A',
    borderRightColor: '#F8C34A',
    backgroundColor: '#F18424',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#783D17',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 11,
  },
  pauseCloseGlint: {
    position: 'absolute',
    top: 3,
    left: 7,
    right: 7,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.58)',
  },
  pauseCloseGlyph: {
    color: '#FFFFFF',
    fontSize: 27,
    lineHeight: 29,
    fontWeight: '900',
    marginTop: -2,
    textShadowColor: '#9D4D1D',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  pauseIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginTop: 2,
    marginBottom: 10,
  },
  pauseIconButton: {
    width: '22%',
    maxWidth: 64,
    aspectRatio: 1,
    borderRadius: 15,
    borderWidth: 3,
    borderTopColor: '#FFF5D6',
    borderLeftColor: '#FFE5A6',
    borderRightColor: '#D99542',
    borderBottomColor: '#844219',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#633018',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.55,
    shadowRadius: 5,
    elevation: 9,
  },
  pauseIconGlint: {
    position: 'absolute',
    top: 4,
    left: 7,
    right: 7,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.48)',
  },
  pauseSfxButton: {
    backgroundColor: '#F05231',
    borderTopColor: '#FFC07E',
    borderBottomColor: '#B92F20',
  },
  pauseMusicButton: {
    backgroundColor: '#8B50D6',
    borderTopColor: '#D9B6FF',
    borderBottomColor: '#51268C',
  },
  pauseExitButton: {
    backgroundColor: '#F4BD2C',
    borderTopColor: '#FFF3A7',
    borderBottomColor: '#B87B15',
  },
  pauseRestartButton: {
    backgroundColor: '#4EBC56',
    borderTopColor: '#C6F69C',
    borderBottomColor: '#227A38',
  },
  pauseIconButtonMuted: { opacity: 0.56 },
  pauseIconGlyph: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '900',
    textShadowColor: 'rgba(65,32,28,0.65)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  pauseRestartGlyph: {
    color: '#FFFFFF',
    fontSize: 39,
    lineHeight: 45,
    fontWeight: '900',
    marginTop: -3,
    textShadowColor: 'rgba(25,83,35,0.75)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  pauseSpeakerIcon: {
    width: 38,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseSpeakerBody: { width: 8, height: 12, backgroundColor: '#FFFFFF', borderRadius: 2 },
  pauseSpeakerCone: {
    width: 0,
    height: 0,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderRightWidth: 13,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#FFFFFF',
  },
  pauseSpeakerWave: {
    width: 11,
    height: 22,
    marginLeft: 2,
    borderRightWidth: 2,
    borderRightColor: '#FFFFFF',
    borderTopRightRadius: 15,
    borderBottomRightRadius: 15,
  },
  pauseSliders: { width: '100%', gap: 2 },
  volumeSliderRow: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  volumeSliderIcon: { width: 23, color: '#FFF7E4', fontSize: 17, textAlign: 'center' },
  volumeSliderTouchArea: {
    flex: 1,
    height: 34,
    justifyContent: 'center',
    overflow: 'visible',
  },
  volumeSliderTrack: {
    height: 9,
    width: '100%',
    borderRadius: 6,
    backgroundColor: 'rgba(91,44,24,0.65)',
    shadowColor: '#73391C',
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 3,
    borderWidth: 1,
    borderTopColor: 'rgba(77,35,17,0.9)',
    borderBottomColor: 'rgba(255,223,160,0.42)',
  },
  volumeSliderFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 6,
    backgroundColor: '#FFF2C7',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.72)',
  },
  volumeSliderThumb: {
    position: 'absolute',
    top: -8,
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 3,
    borderTopColor: '#FFF8C8',
    borderLeftColor: '#FFE78B',
    borderRightColor: '#E2A932',
    borderBottomColor: '#B9781E',
    backgroundColor: '#FFFFFF',
    transform: [{ translateX: -11.5 }],
    shadowColor: '#572C19',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.55,
    shadowRadius: 3,
    elevation: 7,
  },
  gameField: { flex: 1, minHeight: 0, justifyContent: 'center', alignItems: 'center' },
  gameFieldLandscape: { paddingHorizontal: 4 },
  bottomGameControls: { width: '100%', flexShrink: 0 },
  boosterActionButton: {
    flex: 1,
    minHeight: 84,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boosterActionButtonLandscape: { minHeight: 48, paddingVertical: 1 },
  boosterBar: {
    marginHorizontal: 4,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 4,
    minHeight: 100,
    backgroundColor: '#F74391',
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#FFF7FA',
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#9E2451',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  boosterBarLandscape: {
    marginHorizontal: 3,
    paddingTop: 2,
    paddingBottom: 2,
    paddingHorizontal: 2,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 2,
  },
  boardContainer: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    padding: 7,
    borderWidth: 0,
    borderColor: 'transparent',
    elevation: 0,
    shadowColor: '#00569A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0,
    shadowRadius: 6,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    overflow: 'visible',
    elevation: 0,
    shadowOpacity: 0,
  },
  tile: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: 'rgba(115, 209, 255, 0.48)',
    backgroundColor: '#087BCC',
  },
  specialCandyGlow: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    shadowOpacity: 0.95,
    shadowRadius: 10,
    elevation: 5,
  },
  stripedCandyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.9,
    shadowRadius: 7,
    elevation: 4,
  },
  stripedCandyBeam: {
    position: 'absolute',
    borderRadius: 8,
    shadowOpacity: 1,
    shadowRadius: 9,
    elevation: 6,
  },
  candyClip: { justifyContent: 'center', alignItems: 'center' },
  hiddenCandy: { opacity: 0 },
  draggedCandy: { position: 'absolute', zIndex: 100, elevation: 2 },
  swappingCandy: { zIndex: 90, elevation: 2 },
  crateTile: { width: '90%', height: '90%', backgroundColor: '#A1887F', borderRadius: 6, borderWidth: 2, borderColor: '#6D4C41' },
  crateInset: { flex: 1, margin: 2, borderWidth: 1, borderColor: '#4E342E' },
  crateHorizontal: { position: 'absolute', width: '100%', height: 2, backgroundColor: '#4E342E', top: '48%' },
  crateVertical: { position: 'absolute', height: '100%', width: 2, backgroundColor: '#4E342E', left: '48%' },

  boardHint: { marginTop: 12, fontSize: 13, fontWeight: '700', color: '#8D6E63' },
  bottomBar: { paddingVertical: 14, alignItems: 'center', backgroundColor: '#FFE0B2' },
  bottomBarText: { fontSize: 12, fontWeight: '700', color: '#6D4C41' },

  resultOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 200,
  },
  movesTopControls: {
    position: 'absolute',
    top: 18,
    left: 18,
    right: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  movesCoinBalance: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF4B3',
    borderWidth: 2,
    borderColor: '#FFE78A',
    borderBottomWidth: 4,
    borderBottomColor: '#C79528',
    elevation: 6,
  },
  movesCoinBalanceText: { color: '#76500A', fontSize: 14, fontWeight: '900' },
  movesCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E64B86',
    borderWidth: 3,
    borderColor: '#FFD8EC',
    borderBottomWidth: 5,
    borderBottomColor: '#9F2D63',
    elevation: 7,
  },
  movesCloseText: { color: '#FFF', fontSize: 28, lineHeight: 30, fontWeight: '900' },
  resultCard: { width: '80%', backgroundColor: '#FFF', borderRadius: 20, padding: 24, alignItems: 'center' },
  outOfMovesCard: {
    width: '89%',
    maxWidth: 390,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 14,
    borderRadius: 24,
    backgroundColor: '#FFF9F3',
    borderWidth: 4,
    borderColor: '#58D7DE',
    shadowColor: '#132E62',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 12,
    elevation: 18,
  },
  resultTitle: { fontSize: 24, fontWeight: '900', color: '#E91E63', marginBottom: 8 },
  resultMessage: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 20 },
  outOfMovesTitleBar: {
    width: '100%',
    minHeight: 38,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    elevation: 5,
  },
  outOfMovesTitle: { color: '#FFFFFF', fontSize: 19, letterSpacing: 0.5, marginBottom: 0 },
  outOfMovesMessage: { color: '#607078', fontSize: 11, fontWeight: '800', marginBottom: 5 },
  movesMainTray: {
    width: '100%',
    minHeight: 118,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    borderRadius: 18,
    backgroundColor: '#EFFFFC',
    borderWidth: 2,
    borderColor: '#BCEFEB',
  },
  movesMainIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
    borderWidth: 3,
    borderColor: '#55D4D0',
    shadowColor: '#258F96',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 5,
    elevation: 6,
  },
  movesMainIconText: { color: '#168D91', fontSize: 26, fontWeight: '900' },
  movesMainIconLabel: { color: '#5A7375', fontSize: 8, fontWeight: '900', marginTop: -2 },
  movesMainTrayButton: {
    position: 'absolute',
    width: '82%',
    height: 48,
    bottom: -24,
    borderRadius: 999,
    overflow: 'hidden',
  },
  movesGreenButtonGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#A9F8C4',
    borderBottomWidth: 5,
    borderBottomColor: '#08753A',
  },
  movesGreenButtonText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '900',
    textShadowColor: '#075229',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  movesAdCard: {
    width: '100%',
    minHeight: 112,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#BFA0EC',
    backgroundColor: '#F7F1FF',
    marginTop: 2,
    marginBottom: 18,
  },
  movesAdTray: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  movesPlusBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
    borderWidth: 3,
    borderColor: '#9C6CE3',
  },
  movesPlusText: { color: '#7242C2', fontSize: 21, fontWeight: '900' },
  movesAdBooster: {
    width: 48,
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF',
    borderWidth: 2,
    borderColor: '#D7C3F5',
  },
  movesAdBoosterCount: { color: '#7242C2', fontSize: 8, fontWeight: '900' },
  movesAdMovesText: { color: '#725A86', fontSize: 10, fontWeight: '900' },
  movesAdButton: {
    position: 'absolute',
    width: '78%',
    height: 46,
    bottom: -23,
    alignSelf: 'center',
    borderRadius: 999,
  },
  movesPurpleButtonGradient: {
    flex: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#D9C4FF',
    borderBottomWidth: 5,
    borderBottomColor: '#4E2BA2',
  },
  movesPurpleButtonText: { color: '#FFF', fontSize: 15, fontWeight: '900' },
  movesOfferPill: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F85A9B',
    borderWidth: 2,
    borderColor: '#FFCAE1',
    borderBottomWidth: 4,
    borderBottomColor: '#A92D6B',
  },
  movesOfferPillText: { color: '#FFF', fontSize: 11, fontWeight: '900' },
  resultBoosterRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  resultBoosterItem: { flex: 1, alignItems: 'center' },
  resultBoosterBadge: {
    width: 42,
    height: 38,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5E2950',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 3,
    elevation: 3,
  },
  resultColorBombBadge: { backgroundColor: '#7945C4' },
  resultBombBadge: { backgroundColor: '#F05A55' },
  resultHammerBadge: { backgroundColor: '#20B975' },
  resultHandBadge: { backgroundColor: '#438CE8' },
  resultMovesBadge: { backgroundColor: '#FFC943' },
  resultMovesBadgeText: { color: '#7A4300', fontSize: 13, fontWeight: '900' },
  resultBoosterLabel: {
    marginTop: 3,
    color: '#783D64',
    fontSize: 7.5,
    fontWeight: '900',
    letterSpacing: 0.1,
  },
  resultPrimary: { backgroundColor: '#4CAF50', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 25, marginBottom: 10 },
  resultPrimaryText: { fontSize: 16, fontWeight: '800', color: '#FFF' },
  resultOptionButton: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    elevation: 4,
    shadowColor: '#71325F',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 4,
  },
  resultOptionGradient: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  resultOptionIcon: {
    width: 27,
    height: 27,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  resultOptionIconText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  resultOptionCopy: { flex: 1 },
  resultOptionTitle: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900', letterSpacing: 0.2 },
  resultOptionSubtitle: { color: 'rgba(255,255,255,0.92)', fontSize: 8.5, fontWeight: '800', marginTop: 1 },
  resultCoinTitle: { color: '#704600' },
  resultCoinSubtitle: { color: '#815500' },
  resultOfferDisabled: { opacity: 0.64 },
  resultAdStatus: { color: '#A94442', fontSize: 9, textAlign: 'center', marginTop: -4, marginBottom: 6 },
  resultPurchaseButton: {
    shadowColor: '#9E4085',
  },
  resultFooterRow: {
    width: '100%',
    flexDirection: 'row',
    marginTop: 1,
  },
  resultFooterButton: {
    flex: 1,
    minHeight: 33,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginHorizontal: 3,
  },
  resultPlayAgainButton: { backgroundColor: '#FFFFFF', borderColor: '#F3B3D0' },
  resultHomeButton: { backgroundColor: '#FFF4D8', borderColor: '#FFD36A' },
  resultFooterText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.3 },
  resultPlayAgainText: { color: '#B33269' },
  resultHomeText: { color: '#805200' },
  resultSecondary: { padding: 8 },
  resultSecondaryText: { fontSize: 14, fontWeight: '700', color: '#888' },
});
  const loadingStyles = StyleSheet.create({
  fullScreen: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bottomBox: {
    width: '80%',
    marginBottom: 60,
    alignItems: 'center',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 8,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 4,
  },
  barBackground: {
    width: '100%',
    height: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  barFill: {
    height: '100%',
    backgroundColor: '#FF4081',
    borderRadius: 10,
  },
});