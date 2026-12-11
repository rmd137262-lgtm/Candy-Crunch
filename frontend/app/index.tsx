import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  Pressable,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  ScrollView,
  Modal,
  SafeAreaView,
  StatusBar,
  Dimensions,
  Platform,
  ImageBackground,
  Share,
} from 'react-native';
import { Audio } from 'expo-av';
import {
  createRewardedAd,
  getRewardedAdTestUnitId,
  initializeRewardedAds,
  type RewardedAdHandle,
} from '../lib/rewardedAds';
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const ZERO_ANIMATION = new Animated.Value(0);

let ROWS = 9;
let COLS = 7;
const STARTING_MOVES = 20;
const HIGHEST_UNLOCKED_LEVEL_KEY = 'candy-crunch-highest-unlocked-level';
const PROFILE_AVATAR_STORAGE_KEY = 'candy-crunch-profile-avatar';
const PLAYER_INVENTORY_STORAGE_KEY = 'candy-crunch-player-inventory';
const CANDY_SHATTER_DURATION_MS = 520;
const MAX_EXPLOSION_PARTICLES = 28;
const tileSize = Math.floor(Math.min(70, (SCREEN_WIDTH - 108) / 7));
const boardWidth = tileSize * 7;
const boardHeight = tileSize * 9;

const MAP_W = SCREEN_WIDTH;
const MAP_H = SCREEN_HEIGHT -85;

const BASE_CANDIES = ['red', 'blue', 'egg', 'star', 'purple_gold'];

const CANDY_ASSETS: { [key: string]: any } = {
  red: require('../assets/images/candy_red.png'),
  blue: require('../assets/images/candy_blue.png'),
  egg: require('../assets/images/candy_egg.png'),
  star: require('../assets/images/candy_star.png'),
  purple_gold: require('../assets/images/candy_purple_gold.png'),
  bomb: require('../assets/images/candy_bomb.png'),
  fish: require('../assets/images/candy_fish_booster.png'),
};

const PROFILE_AVATARS = [
  { id: 'red', color: '#F94B69' },
  { id: 'blue', color: '#38B9E8' },
  { id: 'egg', color: '#59C98A' },
  { id: 'star', color: '#F4BD34' },
  { id: 'purple_gold', color: '#A64ED6' },
  { id: 'bomb', color: '#53436C' },
  { id: 'fish', color: '#35BFB2' },
] as const;

type ProfileAvatarId = (typeof PROFILE_AVATARS)[number]['id'];

const isProfileAvatarId = (value: string): value is ProfileAvatarId =>
  PROFILE_AVATARS.some((avatar) => avatar.id === value);

 const fxConfettiImg = require('../assets/images/fx_confetti.png');
 

const candyImageSize = (item: string) => ({
  width: tileSize,
  height: tileSize,
});

type TileInteractionHandlers = {
  handlePointerDown: (event: any, index: number) => void;
  handleBoardPointerUp: (event: any, index: number) => void;
};

type CandyTileProps = {
  index: number;
  item: string;
  candyId: string;
  isCrate: boolean;
  crateSource: any;
  isHandSelected: boolean;
  isMatched: boolean;
  isShattering: boolean;
  isDragged: boolean;
  isSwapTarget: boolean;
  isSpinningBomb: boolean;
  impactAnimation: Animated.Value | null;
  dropAnimation: Animated.Value;
  spinInterpolate: Animated.AnimatedInterpolation<string>;
  panResponder: ReturnType<typeof PanResponder.create>;
  interactionHandlers: React.MutableRefObject<TileInteractionHandlers>;
};

const CandyTile = React.memo(
  ({
    index,
    item,
    candyId,
    isCrate,
    crateSource,
    isHandSelected,
    isMatched,
    isShattering,
    isDragged,
    isSwapTarget,
    isSpinningBomb,
    impactAnimation,
    dropAnimation,
    spinInterpolate,
    panResponder,
    interactionHandlers,
  }: CandyTileProps) => (
    <View
      style={[
        styles.tile,
        { width: tileSize, height: tileSize },
        Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none' } as any),
        isHandSelected && {
          borderWidth: 2,
          borderColor: '#FFD700',
          backgroundColor: 'rgba(255, 215, 0, 0.22)',
        },
      ]}
      {...(Platform.OS === 'web' ? {} : panResponder.panHandlers)}
      // @ts-ignore
      onPointerDown={
        Platform.OS === 'web'
          ? (event) => interactionHandlers.current.handlePointerDown(event, index)
          : undefined
      }
      onPointerUp={
        Platform.OS === 'web'
          ? (event) => interactionHandlers.current.handleBoardPointerUp(event, index)
          : undefined
      }
      onTouchStart={
        Platform.OS !== 'web'
          ? (event) => interactionHandlers.current.handlePointerDown(event, index)
          : undefined
      }
    >
      {isCrate ? (
        <Image
          source={crateSource}
          style={{ width: tileSize * 2.1, height: tileSize * 2.1 }}
          resizeMode="contain"
        />
      ) : item && !isShattering ? (
        <Animated.View
          style={[
            styles.candyClip,
            { width: tileSize, height: tileSize },
            {
              transform: [
                { translateY: dropAnimation },
                ...(impactAnimation
                  ? [
                      {
                        translateX: impactAnimation.interpolate({
                          inputRange: [0, 0.78, 0.84, 0.9, 0.96, 1],
                          outputRange: [0, 0, -6, 6, -4, 0],
                        }),
                      },
                    ]
                  : []),
                ...(isMatched ? [{ scale: 1.28 }] : []),
              ],
              opacity: isMatched
                ? 0.25
                : impactAnimation
                  ? impactAnimation.interpolate({
                      inputRange: [0, 0.78, 0.88, 1],
                      outputRange: [1, 1, 0.82, 0.4],
                    })
                  : 1,
            },
          ]}
        >
          {item === 'bomb' || item === 'fish' ? (
            <Animated.Image
              source={item === 'fish' ? CANDY_ASSETS.fish : CANDY_ASSETS.bomb}
              style={[
                candyImageSize(item),
                (isDragged || isSwapTarget || isSpinningBomb) && styles.hiddenCandy,
                item === 'bomb' ? { transform: [{ rotate: spinInterpolate }] } : null,
              ]}
              resizeMode="stretch"
            />
          ) : (
            <Image
              fadeDuration={0}
              source={CANDY_ASSETS[item as keyof typeof CANDY_ASSETS]}
              style={candyImageSize(item)}
              resizeMode="stretch"
            />
          )}
          {impactAnimation ? (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
                borderRadius: tileSize / 2,
                backgroundColor: '#FF8A28',
                opacity: impactAnimation.interpolate({
                  inputRange: [0, 0.78, 0.9, 1],
                  outputRange: [0, 0, 0.72, 0.9],
                }),
              }}
            />
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  ),
  (previous, next) =>
    previous.index === next.index &&
    previous.item === next.item &&
    previous.candyId === next.candyId &&
    previous.isCrate === next.isCrate &&
    previous.crateSource === next.crateSource &&
    previous.isHandSelected === next.isHandSelected &&
    previous.isMatched === next.isMatched &&
    previous.isShattering === next.isShattering &&
    previous.isDragged === next.isDragged &&
    previous.isSwapTarget === next.isSwapTarget &&
    previous.isSpinningBomb === next.isSpinningBomb &&
    previous.impactAnimation === next.impactAnimation &&
    previous.dropAnimation === next.dropAnimation &&
    previous.spinInterpolate === next.spinInterpolate &&
    previous.panResponder === next.panResponder &&
    previous.interactionHandlers === next.interactionHandlers,
);
CandyTile.displayName = 'CandyTile';

const CANDY_PARTICLE_COLORS: { [key: string]: string } = {
  red: '#FF1744',
  blue: '#00E5FF',
  egg: '#00E676',
  star: '#FFEA00',
  purple_gold: '#D500F9',
  bomb: '#FFFFFF',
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

const MAP_CONFIGS = [
  {
    name: 'Candy Land',
    bg: require('../assets/images/map_bg_1.png'),
    points: [
      { x: 0.28, y: 0.92 },
      { x: 0.42, y: 0.85 },
      { x: 0.62, y: 0.78 },
      { x: 0.45, y: 0.71 },
      { x: 0.26, y: 0.64 },
      { x: 0.24, y: 0.55 },
      { x: 0.46, y: 0.48 },
      { x: 0.65, y: 0.41 },
      { x: 0.72, y: 0.32 },
      { x: 0.52, y: 0.24 },
      { x: 0.32, y: 0.16 },
    ],
  },
];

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

let bgmInstance: Audio.Sound | null = null;
let isMusicMutedState = false;
let musicVolumeState = 1;
let soundEffectsVolumeState = 1;
const activeEffectSounds = new Map<Audio.Sound, number>();

const playEffect = async (asset: any, volume = 1.0) => {
  const effectVolume = volume * soundEffectsVolumeState;
  if (effectVolume <= 0) return;
  try {
    const { sound } = await Audio.Sound.createAsync(asset, { volume: effectVolume });
    activeEffectSounds.set(sound, volume);
    await sound.playAsync();
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        activeEffectSounds.delete(sound);
        sound.unloadAsync();
      }
    });
  } catch (e) {
    console.log('Audio play error:', e);
  }
};

const soundManager = {
  playPop: () => playEffect(require('../assets/sounds/candy_pop.wav')),
  playBlast: () => playEffect(require('../assets/sounds/blast.mp3')),
  playSwap: () => playEffect(require('../assets/sounds/match_pop.mp3')),
  playCombo: () => playEffect(require('../assets/sounds/combo.wav')),
  playInvalid: () => playEffect(require('../assets/sounds/invalid_move.wav')),
  playWin: () => playEffect(require('../assets/sounds/win.mp3')),
  playOver: () => playEffect(require('../assets/sounds/over.wav')),
  playBGM: async () => {
    if (isMusicMutedState || bgmInstance) return;
    try {
      const { sound } = await Audio.Sound.createAsync(
        require('../assets/sounds/bgm_map.mp3'),
        { isLooping: true, volume: 0.4 * musicVolumeState }
      );
      bgmInstance = sound;
      await sound.playAsync();
    } catch (e) {
      console.log('BGM error:', e);
    }
  },
  stopBGM: async () => {
    if (bgmInstance) {
      await bgmInstance.stopAsync();
      await bgmInstance.unloadAsync();
      bgmInstance = null;
    }
  },
  toggleMute: async () => {
    isMusicMutedState = !isMusicMutedState;
    if (bgmInstance) {
      await bgmInstance.setIsMutedAsync(isMusicMutedState);
    }
    return isMusicMutedState;
  },
  setMusicMuted: async (muted: boolean) => {
    isMusicMutedState = muted;
    if (bgmInstance) {
      await bgmInstance.setIsMutedAsync(muted);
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

type ColorBombFireball = {
  id: string;
  progress: Animated.Value;
  color: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  angle: number;
  showSpark: boolean;
};

type ColorBombCrack = {
  id: string;
  index: number;
  x: number;
  y: number;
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
};

type BoosterType = 'hand' | 'bomb' | 'hammer' | 'colorBomb';
type BoosterCounts = Record<BoosterType, number>;
type PlayerInventory = {
  coins: number;
  boosters: BoosterCounts;
  adsWatchedCount: number;
};
const DEFAULT_PLAYER_INVENTORY: PlayerInventory = {
  coins: 150,
  boosters: { hand: 3, bomb: 2, hammer: 5, colorBomb: 0 },
  adsWatchedCount: 0,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const storedCount = (value: unknown, fallback: number, maximum = 1_000_000) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? Math.min(value, maximum)
    : fallback;

const parsePlayerInventory = (serialized: string | null): PlayerInventory => {
  if (!serialized) {
    return {
      ...DEFAULT_PLAYER_INVENTORY,
      boosters: { ...DEFAULT_PLAYER_INVENTORY.boosters },
    };
  }
  const parsed: unknown = JSON.parse(serialized);
  if (!isRecord(parsed)) throw new Error('Stored player inventory must be an object.');
  const storedBoosters = isRecord(parsed.boosters) ? parsed.boosters : {};
  return {
    coins: storedCount(parsed.coins, DEFAULT_PLAYER_INVENTORY.coins),
    boosters: {
      hand: storedCount(storedBoosters.hand, DEFAULT_PLAYER_INVENTORY.boosters.hand),
      bomb: storedCount(storedBoosters.bomb, DEFAULT_PLAYER_INVENTORY.boosters.bomb),
      hammer: storedCount(storedBoosters.hammer, DEFAULT_PLAYER_INVENTORY.boosters.hammer),
      colorBomb: storedCount(storedBoosters.colorBomb, DEFAULT_PLAYER_INVENTORY.boosters.colorBomb),
    },
    adsWatchedCount: storedCount(parsed.adsWatchedCount, 0, 11),
  };
};
type TargetFlight = {
  id: string;
  progress: Animated.Value;
  generation: number;
  source: any;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
};

export default function GameScreen() {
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
    soundManager.stopBGM();
  }
}, [screen]);
  const [currentLevel, setCurrentLevel] = useState<number>(1);
  const [highestUnlockedLevel, setHighestUnlockedLevel] = useState<number>(1);
  const [levelProgressLoaded, setLevelProgressLoaded] = useState(false);
  const lvlCfg = GAME_LEVELS.find((level) => level.id === currentLevel) || GAME_LEVELS[0];
  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [musicMuted, setMusicMuted] = useState(soundManager.getMuted());
  const [musicVolume, setMusicVolume] = useState(soundManager.getMusicVolume());
  const [sfxVolume, setSfxVolume] = useState(soundManager.getSfxVolume());
  const lastSfxVolume = useRef(sfxVolume || 1);
  const [board, setBoard] = useState<string[]>([]);
  const [shards, setShards] = useState<ExplosionParticle[]>([]);
  const [candyShatterChunks, setCandyShatterChunks] = useState<CandyShatterChunk[]>([]);
  const [burstDots, setBurstDots] = useState<ExplosionParticle[]>([]);
  const burstGenerationRef = useRef(0);
  const shatterGenerationRef = useRef(0);
  const [moves, setMoves] = useState<number>(STARTING_MOVES);
  const [crateCells, setCrateCells] = useState<number[]>([]);
  const [targetCount, setTargetCount] = useState(0);
  const [score, setScore] = useState(0);
  const [profileAvatar, setProfileAvatar] = useState<ProfileAvatarId>('purple_gold');
  const [targetFlights, setTargetFlights] = useState<TargetFlight[]>([]);
  const [boosterCounts, setBoosterCounts] = useState<BoosterCounts>(
    DEFAULT_PLAYER_INVENTORY.boosters,
  );
  const [coins, setCoins] = useState(DEFAULT_PLAYER_INVENTORY.coins);
  const [adsWatchedCount, setAdsWatchedCount] = useState(
    DEFAULT_PLAYER_INVENTORY.adsWatchedCount,
  );
  const [inventoryLoaded, setInventoryLoaded] = useState(false);
  const [rewardedAdLoaded, setRewardedAdLoaded] = useState(false);
  const [rewardedAdLoading, setRewardedAdLoading] = useState(false);
  const [rewardedAdShowing, setRewardedAdShowing] = useState(false);
  const [rewardedAdError, setRewardedAdError] = useState<string | null>(null);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [activeBooster, setActiveBooster] = useState<BoosterType | null>(null);
  const [handFirstIndex, setHandFirstIndex] = useState<number | null>(null);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [result, setResult] = useState<'win' | 'lose' | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [colorBombFireballs, setColorBombFireballs] = useState<ColorBombFireball[]>([]);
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
  const bombLiftAnim = useRef(new Animated.Value(0)).current;
  const bombHaloAnim = useRef(new Animated.Value(0)).current;
  const bombBlastAnim = useRef(new Animated.Value(0)).current;
  const supernovaAnim = useRef(new Animated.Value(0)).current;
  const screenShakeAnim = useRef(new Animated.Value(0)).current;
  const bombSpinLoop = useRef<Animated.CompositeAnimation | null>(null);
  const bombHaloLoop = useRef<Animated.CompositeAnimation | null>(null);
  const [matchedIndicesState, setMatchedIndicesState] = useState<number[]>([]);
  const [shatteringIndices, setShatteringIndices] = useState<number[]>([]);

  const boardRef = useRef<string[]>([]);
  const candyIdsRef = useRef<string[]>([]);
  const nextCandyIdRef = useRef(0);
  const tileDropAnimsRef = useRef(new Map<string, Animated.Value>());
  const tileInteractionHandlersRef = useRef<TileInteractionHandlers>({
    handlePointerDown: () => {},
    handleBoardPointerUp: () => {},
  });
  const movesRef = useRef<number>(STARTING_MOVES);
  const crateRef = useRef<number[]>([]);
  const boosterCountsRef = useRef<BoosterCounts>(DEFAULT_PLAYER_INVENTORY.boosters);
  const coinsRef = useRef(DEFAULT_PLAYER_INVENTORY.coins);
  const adsWatchedCountRef = useRef(DEFAULT_PLAYER_INVENTORY.adsWatchedCount);
  const inventoryWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const rewardedAdRef = useRef<RewardedAdHandle | null>(null);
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
  const targetPulse = useRef(new Animated.Value(1)).current;
  const scorePulse = useRef(new Animated.Value(1)).current;
  const targetFlightGeneration = useRef(0);
  const gameRootRef = useRef<View>(null);
  const boardContainerRef = useRef<View>(null);
  const targetBadgeRef = useRef<View>(null);

  const createCandyId = () => `candy-${++nextCandyIdRef.current}`;
  const getCandyDropAnimation = (candyId: string) => {
    let animation = tileDropAnimsRef.current.get(candyId);
    if (!animation) {
      animation = new Animated.Value(0);
      tileDropAnimsRef.current.set(candyId, animation);
    }
    return animation;
  };
  const persistPlayerInventory = (inventory: PlayerInventory) => {
    const write = inventoryWriteQueueRef.current.then(() =>
      AsyncStorage.setItem(PLAYER_INVENTORY_STORAGE_KEY, JSON.stringify(inventory)),
    );
    inventoryWriteQueueRef.current = write.catch((error) => {
      console.error('Failed to persist player inventory:', error);
    });
    return write;
  };
  const updatePlayerInventory = (inventory: PlayerInventory) => {
    boosterCountsRef.current = inventory.boosters;
    coinsRef.current = inventory.coins;
    adsWatchedCountRef.current = inventory.adsWatchedCount;
    setBoosterCounts(inventory.boosters);
    setCoins(inventory.coins);
    setAdsWatchedCount(inventory.adsWatchedCount);
    return persistPlayerInventory(inventory);
  };

  const handleEarnedReward = async () => {
    if (rewardProcessingRef.current) return;
    rewardProcessingRef.current = true;
    const nextInventory: PlayerInventory = {
      coins: coinsRef.current,
      boosters: { ...boosterCountsRef.current },
      adsWatchedCount: adsWatchedCountRef.current + 1,
    };
    let rewardMessage = `Ad progress saved: ${nextInventory.adsWatchedCount} / 12`;

    if (nextInventory.adsWatchedCount === 4) {
      nextInventory.boosters.bomb += 1;
      rewardMessage = 'Milestone reward: +1 Bomb Booster!';
    } else if (nextInventory.adsWatchedCount === 8) {
      nextInventory.boosters.hammer += 1;
      rewardMessage = 'Milestone reward: +1 Hammer Booster!';
    } else if (nextInventory.adsWatchedCount === 12) {
      nextInventory.boosters.colorBomb += 1;
      nextInventory.adsWatchedCount = 0;
      rewardMessage = 'Milestone reward: +1 Color Bomb! Your ad cycle restarted.';
    }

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

  const showRewardedAd = async () => {
    const ad = rewardedAdRef.current;
    if (!ad || !rewardedAdLoaded || rewardedAdShowing) return;
    rewardEarnedInCurrentAdRef.current = false;
    setRewardToast(null);
    setRewardedAdLoaded(false);
    setRewardedAdShowing(true);
    setRewardedAdError(null);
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
  };
  const retryRewardedAdLoad = () => {
    const ad = rewardedAdRef.current;
    if (!ad) return;
    setRewardedAdError(null);
    setRewardedAdLoading(true);
    try {
      ad.load();
    } catch (error) {
      console.error('Failed to retry rewarded ad load:', error);
      setRewardedAdLoading(false);
      setRewardedAdError('Could not load a rewarded ad. Please try again later.');
    }
  };

  useEffect(() => {
    let cancelled = false;
    const restorePlayerInventory = async () => {
      try {
        const inventory = parsePlayerInventory(
          await AsyncStorage.getItem(PLAYER_INVENTORY_STORAGE_KEY),
        );
        if (cancelled) return;
        boosterCountsRef.current = inventory.boosters;
        coinsRef.current = inventory.coins;
        adsWatchedCountRef.current = inventory.adsWatchedCount;
        setBoosterCounts(inventory.boosters);
        setCoins(inventory.coins);
        setAdsWatchedCount(inventory.adsWatchedCount);
      } catch (error) {
        console.error('Failed to restore player inventory:', error);
      } finally {
        if (!cancelled) setInventoryLoaded(true);
      }
    };

    void restorePlayerInventory();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsubscribers: (() => void)[] = [];

    if (Platform.OS === 'web') {
      setRewardedAdError('Rewarded ads are available in the Android and iOS app.');
      return () => {};
    }

    const adUnitId = __DEV__
      ? getRewardedAdTestUnitId()
      : process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID;
    if (!adUnitId) {
      setRewardedAdError('Rewarded ads are not configured for this release.');
      return () => {};
    }

    setRewardedAdLoading(true);
    setRewardedAdError(null);
    let ad: RewardedAdHandle | null = null;
    void initializeRewardedAds()
      .then(() => {
        if (cancelled) return;
        ad = createRewardedAd(adUnitId);
        if (!ad) {
          setRewardedAdLoading(false);
          setRewardedAdError('Rewarded ads are unavailable on this platform.');
          return;
        }
        rewardedAdRef.current = ad;
        unsubscribers.push(
          ad.addLoadedListener(() => {
            setRewardedAdLoaded(true);
            setRewardedAdLoading(false);
            setRewardedAdError(null);
          }),
          ad.addEarnedRewardListener(() => {
            rewardEarnedInCurrentAdRef.current = true;
            void handleEarnedRewardRef.current();
          }),
          ad.addClosedListener(() => {
            setRewardedAdShowing(false);
            setRewardedAdLoaded(false);
            if (!rewardEarnedInCurrentAdRef.current) {
              setRewardToast('No reward this time. Complete the next ad to earn progress.');
            }
            rewardEarnedInCurrentAdRef.current = false;
            setRewardedAdLoading(true);
            try {
              ad?.load();
            } catch (error) {
              console.error('Failed to reload rewarded ad:', error);
              setRewardedAdLoading(false);
              setRewardedAdError('Could not reload an ad. Tap Try Again to retry.');
            }
          }),
          ad.addErrorListener((error) => {
            console.error('Rewarded ad error:', error);
            setRewardedAdLoaded(false);
            setRewardedAdLoading(false);
            setRewardedAdShowing(false);
            setRewardedAdError('Rewarded ad unavailable. Please try again later.');
          }),
        );
        ad.load();
      })
      .catch((error) => {
        if (cancelled) return;
        console.error('Failed to initialize Google Mobile Ads:', error);
        setRewardedAdLoading(false);
        setRewardedAdError('Could not initialize rewarded ads.');
      });

    return () => {
      cancelled = true;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      rewardedAdRef.current = null;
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
        const savedLevel = await AsyncStorage.getItem(HIGHEST_UNLOCKED_LEVEL_KEY);
        const parsedLevel = savedLevel === null ? 1 : Number(savedLevel);
        const restoredLevel = Number.isInteger(parsedLevel)
          ? Math.min(GAME_LEVELS.length, Math.max(1, parsedLevel))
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
    let cancelled = false;
    AsyncStorage.getItem(PROFILE_AVATAR_STORAGE_KEY)
      .then((savedAvatar) => {
        if (!cancelled && savedAvatar && isProfileAvatarId(savedAvatar)) {
          setProfileAvatar(savedAvatar);
        }
      })
      .catch((error) => {
        console.error('Failed to restore profile avatar:', error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (result !== 'win') return;

    const nextUnlockedLevel = Math.min(
      GAME_LEVELS.length,
      Math.max(highestUnlockedLevel, currentLevel + 1),
    );
    if (nextUnlockedLevel === highestUnlockedLevel) return;

    setHighestUnlockedLevel(nextUnlockedLevel);
    void AsyncStorage.setItem(HIGHEST_UNLOCKED_LEVEL_KEY, String(nextUnlockedLevel)).catch((error) => {
      console.error('Failed to save unlocked level progress:', error);
    });
  }, [currentLevel, highestUnlockedLevel, result]);

  const triggerBoardBurst = (indices: number[], isCrateBreak = false) => {
    soundManager.playPop();
    const generation = ++burstGenerationRef.current;
    shatterGenerationRef.current += 1;
    setCandyShatterChunks([]);
    const now = Date.now();
    const remainingParticles = MAX_EXPLOSION_PARTICLES;
    const shardLimit = Math.min(18, remainingParticles);
    const dotLimit = Math.min(10, remainingParticles - shardLimit);
    const sampleIndices = (source: number[], limit: number) => {
      const count = Math.min(source.length, limit);
      return Array.from({ length: count }, (_, index) =>
        source[Math.floor((index * source.length) / count)],
      );
    };

    const newShards: ExplosionParticle[] = sampleIndices(indices, shardLimit).map((idx, particleIndex) => {
      const col = idx % COLS;
      const row = Math.floor(idx / COLS);
      const cx = col * tileSize + tileSize / 2;
      const cy = row * tileSize + tileSize / 2;

      const rawItem = board[idx] ?? boardRef.current?.[idx];
      const itemKey = String(
        typeof rawItem === 'object' && rawItem !== null
          ? ((rawItem as any).type ?? (rawItem as any).name ?? (rawItem as any).id ?? '')
          : rawItem
      );

      let pColor = isCrateBreak ? '#8D6E63' : CANDY_PARTICLE_COLORS[itemKey];

      if (!pColor && !isCrateBreak) {
        if (itemKey.includes('blue')) pColor = '#00E5FF';
        else if (itemKey.includes('egg')) pColor = '#00E676';
        else if (itemKey.includes('star')) pColor = '#FFEA00';
        else if (itemKey.includes('purple')) pColor = '#D500F9';
        else pColor = '#FF1744';
      }

      const angle = (Math.PI * 2 * particleIndex) / 18 + Math.random() * 0.55;
      const speed = tileSize * (0.32 + Math.random() * 0.38);
      return {
        id: `shard_${now}_${idx}_${particleIndex}`,
        x: cx,
        y: cy,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed - tileSize * 0.16,
        rotation: (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 240),
        progress: new Animated.Value(0),
        color: pColor,
        size: tileSize * (0.1 + Math.random() * 0.06),
      };
    });

    const newDots: ExplosionParticle[] = sampleIndices(indices, dotLimit).map((idx, dotIndex) => ({
      id: `confetti_${now}_${idx}_${dotIndex}`,
      x: (idx % COLS) * tileSize + tileSize / 2,
      y: Math.floor(idx / COLS) * tileSize + tileSize / 2,
      dx: (Math.random() - 0.5) * tileSize * 0.8,
      dy: (Math.random() - 0.7) * tileSize * 0.8,
      rotation: (Math.random() - 0.5) * 90,
      progress: new Animated.Value(0),
      color: '#FFFFFF',
      size: tileSize * 0.72,
    }));

    setShards(newShards);
    setBurstDots(newDots);
    const animations = [
      ...newShards.map((particle) =>
        Animated.timing(particle.progress, {
          toValue: 1,
          duration: 440,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
      ...newDots.map((particle) =>
        Animated.timing(particle.progress, {
          toValue: 1,
          duration: 330,
          easing: Easing.out(Easing.quad),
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
      const color = CANDY_PARTICLE_COLORS[itemKey] || '#FF1744';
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

  const triggerFlyToTarget = (indices: number[]) => {
    const root = gameRootRef.current;
    const boardView = boardContainerRef.current;
    const targetView = targetBadgeRef.current;
    const generation = targetFlightGeneration.current;
    const targetAsset = TARGET_ASSETS[(lvlCfg as any).targetType || 'crate'];
    const fallbackToCountOnly = () => {
      setTimeout(() => {
        if (generation === targetFlightGeneration.current) {
          setTargetCount((count) => Math.max(0, count - indices.length));
        }
      }, 850);
    };

    if (!root || !boardView || !targetView) {
      fallbackToCountOnly();
      return;
    }

    root.measureInWindow((rootX, rootY) => {
      boardView.measureInWindow((boardX, boardY) => {
        targetView.measureInWindow((targetX, targetY, targetWidth, targetHeight) => {
          const targetCenterX = targetX - rootX + targetWidth / 2;
          const targetCenterY = targetY - rootY + targetHeight / 2;

          indices.forEach((index, flightIndex) => {
            const startX = boardX - rootX + 6 + (index % COLS) * tileSize + tileSize / 2;
            const startY =
              boardY - rootY + 6 + Math.floor(index / COLS) * tileSize + tileSize / 2;
            const progress = new Animated.Value(0);
            const id = `target-flight-${generation}-${Date.now()}-${index}-${flightIndex}`;

            setTargetFlights((flights) => [
              ...flights,
              {
                id,
                progress,
                generation,
                source: targetAsset,
                startX,
                startY,
                targetX: targetCenterX,
                targetY: targetCenterY,
              },
            ]);
            Animated.timing(progress, {
              toValue: 1,
              duration: 850,
              easing: Easing.inOut(Easing.cubic),
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (!finished || generation !== targetFlightGeneration.current) return;
              setTargetFlights((flights) => flights.filter((flight) => flight.id !== id));
              setTargetCount((count) => Math.max(0, count - 1));
              Animated.sequence([
                Animated.spring(targetPulse, {
                  toValue: 1.15,
                  speed: 30,
                  bounciness: 8,
                  useNativeDriver: true,
                }),
                Animated.spring(targetPulse, {
                  toValue: 1,
                  speed: 24,
                  bounciness: 5,
                  useNativeDriver: true,
                }),
              ]).start();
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

  const makeCrates = (lvlCfg: any) => {
    return [...lvlCfg.crates];
  };

  const nextLevel = () => {
    const nextLvl = Math.min(currentLevel + 1, GAME_LEVELS.length);
    if (nextLvl === currentLevel) {
      setScreen('home');
      return;
    }

    if (nextLvl > highestUnlockedLevel) {
      setHighestUnlockedLevel(nextLvl);
      void AsyncStorage.setItem(HIGHEST_UNLOCKED_LEVEL_KEY, String(nextLvl)).catch((error) => {
        console.error('Failed to save unlocked level progress:', error);
      });
    }
    resetGame(nextLvl, true);
    setScreen('game');
  };

  const resetGame = (targetLvl?: number, allowNewlyUnlockedLevel = false) => {
    const lvlNum = typeof targetLvl === "number" ? targetLvl : currentLevel;
    const justUnlockedNextLevel =
      allowNewlyUnlockedLevel && result === 'win' && lvlNum === currentLevel + 1;
    if (
      !levelProgressLoaded ||
      !inventoryLoaded ||
      (lvlNum > highestUnlockedLevel && !justUnlockedNextLevel)
    ) return;
    setCurrentLevel(lvlNum);
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
    const lvlCfg = GAME_LEVELS.find((l) => l.id === lvlNum) || GAME_LEVELS[0];
    COLS = lvlCfg.cols;
    ROWS = lvlCfg.rows;
    setMoves(lvlCfg.moves);
    setResult(null);
    const startingCrates = makeCrates(lvlCfg);
    targetFlightGeneration.current += 1;
    setTargetFlights([]);
    setColorBombFireballs([]);
    setColorBombCracks([]);
    setSpinningBombIndex(null);
    setBombOverlayPosition(null);
    setSupernovaCenter(null);
    setShowSupernova(false);
    bombSpinLoop.current?.stop();
    bombSpinLoop.current = null;
    bombHaloLoop.current?.stop();
    bombHaloLoop.current = null;
    bombLiftAnim.stopAnimation();
    bombHaloAnim.stopAnimation();
    bombBlastAnim.stopAnimation();
    supernovaAnim.stopAnimation();
    screenShakeAnim.stopAnimation();
    setTargetCount(startingCrates.length);
    setScore(0);
    targetPulse.setValue(1);
    scorePulse.setValue(1);
    const crateSet = new Set(startingCrates);
    const newBoard: string[] = [];

    for (let index = 0; index < ROWS * COLS; index++) {
      const r = Math.floor(index / COLS);
      const c = index % COLS;
      let candy = BASE_CANDIES[Math.floor(Math.random() * BASE_CANDIES.length)];
      if (!crateSet.has(index)) {
        for (let attempt = 0; attempt < 16; attempt++) {
          candy = BASE_CANDIES[Math.floor(Math.random() * BASE_CANDIES.length)];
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

    crateRef.current = startingCrates;
    setCrateCells(startingCrates);
    candyIdsRef.current = newBoard.map(() => createCandyId());
    tileDropAnimsRef.current.clear();
    boardRef.current = newBoard;
    setBoard(newBoard);
    setMoves(lvlCfg.moves);
    movesRef.current = lvlCfg.moves;
    setGameOver(false);
    gameOverRef.current = false;
    isAnimatingRef.current = false;
    touchStartRef.current = null;
    setResult(null);
    setMatchedIndicesState([]);
    setShatteringIndices([]);
    burstGenerationRef.current += 1;
    shatterGenerationRef.current += 1;
    setShards([]);
    setCandyShatterChunks([]);
    setBurstDots([]);
  };
  const getIndicesMatchesWithSpecials = (
    currentBoard: string[],
    blockedCells = crateRef.current,
    preferredSpecialIndices: number[] = [],
  ) => {
    let matched = new Set<number>();
    const blocked = new Set(blockedCells);
    let specialCreations: { index: number; type: string }[] = [];

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; ) {
        const start = r * COLS + c;
        const color = currentBoard[start];
        if (!color || color === 'bomb' || color === 'fish' || blocked.has(start)) {
          c++;
          continue;
        }
        let len = 1;
        while (c + len < COLS) {
          const idx = r * COLS + (c + len);
          if (currentBoard[idx] === color && !blocked.has(idx)) {
            len++;
          } else {
            break;
          }
        }
        if (len >= 3) {
          for (let k = 0; k < len; k++) matched.add(r * COLS + (c + k));
          if (len >= 5) {
            specialCreations.push({ index: r * COLS + (c + Math.floor(len / 2)), type: 'bomb' });
          }else if (len === 4) {
            const runStart = r * COLS + c;
            const specialIndex =
              preferredSpecialIndices.find((index) => index >= runStart && index < runStart + len) ??
              runStart + Math.floor(len / 2);
            specialCreations.push({ index: specialIndex, type: 'fish' });
          }
        }
        c += len;
      }
    }

    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; ) {
        const start = r * COLS + c;
        const color = currentBoard[start];
        if (!color || color === 'bomb' || color === 'fish' || blocked.has(start)) {
          r++;
          continue;
        }
        let len = 1;
        while (r + len < ROWS) {
          const idx = (r + len) * COLS + c;
          if (currentBoard[idx] === color && !blocked.has(idx)) {
            len++;
          } else {
            break;
          }
        }
        if (len >= 3) {
          for (let k = 0; k < len; k++) matched.add((r + k) * COLS + c);
          if (len >= 5) {
            specialCreations.push({ index: (r + Math.floor(len / 2)) * COLS + c, type: 'bomb' });
          } else if (len === 4) {
            const runStart = r * COLS + c;
            const specialIndex =
              preferredSpecialIndices.find(
                (index) =>
                  index >= runStart &&
                  index < runStart + len * COLS &&
                  (index - runStart) % COLS === 0,
              ) ?? runStart + Math.floor(len / 2) * COLS;
            specialCreations.push({ index: specialIndex, type: 'fish' });
          }
        }
        r += len;
      }
    }

    return { matched: Array.from(matched), specialCreations };
  };

    const applyGravityAndFill = (
  currentBoard: string[],
  matchedIndices: number[],
  remainingMoves: number,
  specialCreations: { index: number; type: string }[] = [],
  directCrateHits: number[] = [],
  suppressAdjacentCrateHits = false,
  skipMatchedBurst = false,
  shatterMatchedCandies = false,
) => {
  isAnimatingRef.current = true;
  soundManager.playPop();
  setMatchedIndicesState(matchedIndices);

  if (matchedIndices.length > 0) {
    if (shatterMatchedCandies) {
      setShatteringIndices(matchedIndices);
      triggerCandyShatter(matchedIndices, currentBoard);
    } else {
      setShatteringIndices([]);
      if (!skipMatchedBurst) triggerBoardBurst(matchedIndices, false);
    }
    addScore(matchedIndices.length * 60);
  }

  Animated.delay(220).start(() => {
    setMatchedIndicesState([]);
    if (shatterMatchedCandies) setShatteringIndices([]);
    soundManager.playPop();

    const newBoard = [...currentBoard];
    const newCandyIds = [...candyIdsRef.current];
    const sourceRows: (number | undefined)[] = newBoard.map((_, index) =>
      newCandyIds[index] ? Math.floor(index / COLS) : undefined,
    );
    const remainingCrates = new Set(crateRef.current);
    const brokenCrateList: number[] = [];

    directCrateHits.forEach((index) => {
      if (remainingCrates.delete(index)) {
        brokenCrateList.push(index);
      }
    });

    // Match hui candies ko hatana & neighbor crates check
    matchedIndices.forEach((idx) => {
      newBoard[idx] = '';
      newCandyIds[idx] = '';
      sourceRows[idx] = undefined;

      if (!suppressAdjacentCrateHits) {
        const r = Math.floor(idx / COLS);
        const c = idx % COLS;

        [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([nr, nc]) => {
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
          const neighbor = nr * COLS + nc;

          if (remainingCrates.has(neighbor)) {
            brokenCrateList.push(neighbor);
            remainingCrates.delete(neighbor);
          }
        });
      }
    });

    // Target collection trigger (Agar aapne target flight function banaya hai)
    if (brokenCrateList.length > 0) {
      triggerBoardBurst(brokenCrateList, true);
      triggerFlyToTarget(brokenCrateList);
      addScore(brokenCrateList.length * 60);
    }

    specialCreations.forEach((special) => {
      newBoard[special.index] = special.type;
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
          if (remainingCrates.has(segmentTop * COLS + col)) {
            segmentTop++;
            continue;
          }

          let segmentBottom = segmentTop;
          while (
            segmentBottom + 1 < ROWS &&
            !remainingCrates.has((segmentBottom + 1) * COLS + col)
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
            remainingCrates.has(targetIndex) ||
            !isEmptyCell(newBoard[targetIndex]) ||
            !remainingCrates.has(blockerAbove)
          ) {
            continue;
          }

          const sourceColumns = col > 0 ? [col - 1, col + 1] : [col + 1];
          for (const sourceCol of sourceColumns) {
            if (sourceCol < 0 || sourceCol >= COLS) continue;
            const sourceIndex = (row - 1) * COLS + sourceCol;
            if (remainingCrates.has(sourceIndex) || isEmptyCell(newBoard[sourceIndex])) continue;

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
          if (remainingCrates.has(segmentTop * COLS + col)) {
            segmentTop++;
            continue;
          }

          let segmentBottom = segmentTop;
          while (
            segmentBottom + 1 < ROWS &&
            !remainingCrates.has((segmentBottom + 1) * COLS + col)
          ) {
            segmentBottom++;
          }

          for (let row = segmentTop; row <= segmentBottom; row++) {
            const index = row * COLS + col;
            if (!isEmptyCell(newBoard[index])) break;
            newBoard[index] = BASE_CANDIES[Math.floor(Math.random() * BASE_CANDIES.length)];
            newCandyIds[index] = createCandyId();
            sourceRows[index] = segmentTop - (row - segmentTop) - 1;
          }

          segmentTop = segmentBottom + 1;
        }
      }

      const hasEmptyNonCrateCells = newBoard.some(
        (item, index) => !remainingCrates.has(index) && isEmptyCell(item),
      );
      if (!hasEmptyNonCrateCells) break;
    }

    const updatedCrates = Array.from(remainingCrates);
    crateRef.current = updatedCrates;
    setCrateCells(updatedCrates);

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
      dropAnimation.stopAnimation();
      dropAnimation.setValue((fromRow - toRow) * tileSize);
      anims.push(
        Animated.timing(dropAnimation, {
          toValue: 0,
          duration: Math.min(240, 180 + Math.abs(fromRow - toRow) * 8),
          delay: (index % COLS) * 12,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      );
    }

    candyIdsRef.current = newCandyIds;
    for (const [candyId] of tileDropAnimsRef.current) {
      if (!newCandyIds.includes(candyId)) tileDropAnimsRef.current.delete(candyId);
    }
    boardRef.current = newBoard;
    setBoard(newBoard);

    const continueCascade = () => {
      const nextCheck = getIndicesMatchesWithSpecials(newBoard);
      if (nextCheck.matched.length > 0) {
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
        isAnimatingRef.current = false;
      }
    };

    if (anims.length > 0) {
      Animated.parallel(anims).start(continueCascade);
    } else {
      continueCascade();
    }

    if (updatedCrates.length === 0) {
      setGameOver(true);
      gameOverRef.current = true;
      setResult('win');
      soundManager.playWin();
    } else if (remainingMoves <= 0) {
      setGameOver(true);
      gameOverRef.current = true;
      setResult('lose');
      soundManager.playOver();
    }
  });
};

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
    if (boosterCountsRef.current[booster] <= 0) return;

    activeBoosterRef.current = booster;
    setActiveBooster(booster);
    setHandFirstIndex(null);
    soundManager.playPop();
  };

  const completeHandSwap = (firstIndex: number, secondIndex: number) => {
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
    isAnimatingRef.current = true;
    setDraggedIndex(firstIndex);
    setSwapTargetIndex(secondIndex);
    dragPosition.setValue({ x: 0, y: 0 });
    swapPosition.setValue({ x: 0, y: 0 });

    Animated.parallel([
      Animated.timing(dragPosition, {
        toValue: { x: dx, y: dy },
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(swapPosition, {
        toValue: { x: -dx, y: -dy },
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      clearDrag();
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
      } else {
        isAnimatingRef.current = false;
      }
    });
  };

  const handleBoosterBoardTap = (index: number) => {
    const booster = activeBoosterRef.current;
    if (!booster || gameOverRef.current || isAnimatingRef.current) return;

    const currentBoard = boardRef.current;
    const isCrate = crateRef.current.includes(index);
    if (index < 0 || index >= currentBoard.length) return;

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
    isAnimatingRef.current = true;
    setSpinningBombIndex(bombIndex);
    setBombOverlayPosition(null);
    setShowSupernova(false);
    bombLiftAnim.setValue(0);
    bombHaloAnim.setValue(0);
    bombBlastAnim.setValue(0);
    supernovaAnim.setValue(0);
    screenShakeAnim.setValue(0);
    bombSpinAnim.setValue(0);

    bombSpinLoop.current?.stop();
    bombSpinLoop.current = Animated.loop(Animated.timing(bombSpinAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.linear,
      useNativeDriver: true,
    }));
    bombSpinLoop.current.start();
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
    const matchedIndices: number[] = [bombIndex];
    const targetIndices: number[] = [];

    blastBoard.forEach((candy, idx) => {
      if (candy === targetColor && idx !== bombIndex && !crateRef.current.includes(idx)) {
        matchedIndices.push(idx);
        targetIndices.push(idx);
      }
    });

    const remainingMoves = Math.max(0, movesRef.current - (consumesMove ? 1 : 0));
    const generation = targetFlightGeneration.current;
    const activationStartedAt = Date.now();
    let detonationStarted = false;
    const detonateBlast = (centerX: number, centerY: number) => {
      if (generation !== targetFlightGeneration.current || detonationStarted) return;
      detonationStarted = true;
      setSupernovaCenter({ x: centerX, y: centerY });
      setShowSupernova(true);
      triggerBoardBurst([bombIndex, ...targetIndices], false);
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
        if (!finished || generation !== targetFlightGeneration.current) return;
        setShowSupernova(false);
        setSupernovaCenter(null);
        setColorBombFireballs([]);
        setColorBombCracks([]);
        setShatteringIndices([]);
        setSpinningBombIndex(null);
        setBombOverlayPosition(null);
        bombSpinLoop.current?.stop();
        bombSpinLoop.current = null;
        bombHaloLoop.current?.stop();
        bombHaloLoop.current = null;
        applyGravityAndFill(blastBoard, matchedIndices, remainingMoves, [], [], false, true);
      });
    };
    if (!gameRootRef.current || !boardContainerRef.current) {
      triggerBoardBurst(matchedIndices, false);
      setSpinningBombIndex(null);
      setBombOverlayPosition(null);
      bombSpinLoop.current?.stop();
      bombSpinLoop.current = null;
      bombHaloLoop.current?.stop();
      bombHaloLoop.current = null;
      applyGravityAndFill(blastBoard, matchedIndices, remainingMoves, [], [], false, true);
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
        const hoverY = boardY - rootY + 6 + tileSize * 0.9;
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
          if (!finished || generation !== targetFlightGeneration.current) return;

          setMatchedIndicesState([bombIndex]);
          if (targetIndices.length === 0) {
            Animated.delay(Math.max(0, 1800 - (Date.now() - activationStartedAt))).start(() => {
              detonateBlast(hoverX, hoverY);
            });
            return;
          }

          const targetStagger = Math.min(32, 900 / Math.max(1, targetIndices.length - 1));
          const beamColor = CANDY_PARTICLE_COLORS[targetColor] || '#FFEA00';
          const fireballs: ColorBombFireball[] = [];
          const cracks: ColorBombCrack[] = [];
          const beamAnimations: Animated.CompositeAnimation[] = [];

          targetIndices.forEach((index, beamIndex) => {
            const targetX =
              boardX - rootX + 6 + (index % COLS) * tileSize + tileSize / 2;
            const targetY =
              boardY - rootY + 6 + Math.floor(index / COLS) * tileSize + tileSize / 2;
            const progress = new Animated.Value(0);
            const id = `color-bomb-beam-${generation}-${index}`;

            fireballs.push({
              id,
              progress,
              color: beamColor,
              startX: hoverX,
              startY: hoverY,
              targetX,
              targetY,
              angle: Math.atan2(targetY - hoverY, targetX - hoverX),
              showSpark: beamIndex < MAX_EXPLOSION_PARTICLES,
            });
            cracks.push({
              id: `color-bomb-crack-${generation}-${index}`,
              index,
              x: targetX,
              y: targetY,
              color: beamColor,
              progress,
            });
            beamAnimations.push(
              Animated.timing(progress, {
                toValue: 1,
                duration: 230,
                delay: beamIndex * targetStagger,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
            );
          });

          setColorBombFireballs(fireballs);
          setColorBombCracks(cracks);
          Animated.parallel(beamAnimations).start(({ finished: beamsFinished }) => {
            if (!beamsFinished || generation !== targetFlightGeneration.current) return;
            setMatchedIndicesState(matchedIndices);
            setShatteringIndices(matchedIndices);
            triggerCandyShatter(targetIndices, blastBoard);
            Animated.delay(Math.max(0, 1800 - (Date.now() - activationStartedAt))).start(() => {
              if (generation === targetFlightGeneration.current) {
                detonateBlast(hoverX, hoverY);
              }
            });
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
    const blocked = new Set(crateRef.current);
    if (blocked.has(startIndex) || blocked.has(targetIndex)) return -1;

    return targetIndex;
  };

  const handleSwipeMove = (startIndex: number, direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    const targetIndex = getSwapTarget(startIndex, direction);
    if (targetIndex === -1) return;

    const currentBoard = [...boardRef.current];
    const currentCandyIds = [...candyIdsRef.current];
    const piece1 = currentBoard[startIndex];
    const piece2 = currentBoard[targetIndex];

    const dx = ((targetIndex % COLS) - (startIndex % COLS)) * tileSize;
    const dy = (Math.floor(targetIndex / COLS) - Math.floor(startIndex / COLS)) * tileSize;

    soundManager.playSwap();
    isAnimatingRef.current = true;
    setDraggedIndex(startIndex);
    setSwapTargetIndex(targetIndex);

    dragPosition.setValue({ x: 0, y: 0 });
    swapPosition.setValue({ x: 0, y: 0 });

    Animated.parallel([
      Animated.timing(dragPosition, {
        toValue: { x: dx, y: dy },
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(swapPosition, {
        toValue: { x: -dx, y: -dy },
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (piece1 === 'fish' || piece2 === 'fish') {
        const fishIndex = piece1 === 'fish' ? startIndex : targetIndex;
        const swapOtherIndex = piece1 === 'fish' ? targetIndex : startIndex;
        clearDrag();

        const clearsRow = direction === 'LEFT' || direction === 'RIGHT';
        const blastIndices = new Set<number>();
        const directCrateHits = new Set<number>();
        const pendingSpecials: number[] = [];
        const queuedSpecials = new Set<number>();
        const triggeredSpecials = new Set<number>();

        const addBlastIndex = (index: number) => {
          if (index < 0 || index >= currentBoard.length) return;
          blastIndices.add(index);

          if (crateRef.current.includes(index)) {
            directCrateHits.add(index);
            return;
          }

          const item = currentBoard[index];
          if ((item === 'fish' || item === 'bomb') && !queuedSpecials.has(index)) {
            queuedSpecials.add(index);
            pendingSpecials.push(index);
          }
        };

        addBlastIndex(fishIndex);
        addBlastIndex(swapOtherIndex);

        while (pendingSpecials.length > 0) {
          const specialIndex = pendingSpecials.shift()!;
          if (triggeredSpecials.has(specialIndex)) continue;
          triggeredSpecials.add(specialIndex);

          if (currentBoard[specialIndex] === 'fish') {
            if (clearsRow) {
              const row = Math.floor(specialIndex / COLS);
              for (let col = 0; col < COLS; col++) {
                addBlastIndex(row * COLS + col);
              }
            } else {
              const col = specialIndex % COLS;
              for (let row = 0; row < ROWS; row++) {
                addBlastIndex(row * COLS + col);
              }
            }
          } else if (currentBoard[specialIndex] === 'bomb') {
            const targetColor = Array.from(blastIndices)
              .filter((index) => !crateRef.current.includes(index))
              .map((index) => currentBoard[index])
              .find((item) => item && item !== 'bomb' && item !== 'fish');

            if (targetColor) {
              currentBoard.forEach((item, index) => {
                if (item === targetColor && !crateRef.current.includes(index)) {
                  addBlastIndex(index);
                }
              });
            }
          }
        }

        const nextMoves = Math.max(0, movesRef.current - 1);
        setMoves(nextMoves);
        applyGravityAndFill(
          currentBoard,
          Array.from(blastIndices),
          nextMoves,
          [],
          Array.from(directCrateHits),
        );
        return;
      }
      if (piece1 === 'bomb' || piece2 === 'bomb') {
        const bombIndex = piece1 === 'bomb' ? startIndex : targetIndex;
        const otherPiece = piece1 === 'bomb' ? piece2 : piece1;
        const otherIndex = piece1 === 'bomb' ? targetIndex : startIndex;
        clearDrag();
        executeColorBumperBlast(bombIndex, otherPiece, otherIndex);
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
        [targetIndex, startIndex],
      );
      const isValidMatch = matched.length > 0 && matched.some((i) => i === startIndex || i === targetIndex);

      if (!isValidMatch) {
        soundManager.playInvalid();
        Animated.parallel([
          Animated.timing(dragPosition, { toValue: { x: 0, y: 0 }, duration: 160, useNativeDriver: true }),
          Animated.timing(swapPosition, { toValue: { x: 0, y: 0 }, duration: 160, useNativeDriver: true }),
        ]).start(() => {
          clearDrag();
          isAnimatingRef.current = false;
        });
      } else {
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
      }
    });
  };

  const getPointerPosition = (event: any) => {
    const native = event?.nativeEvent ?? event;
    const point = native.changedTouches?.[0] ?? native.touches?.[0] ?? native;
    return {
      x: point.pageX ?? point.clientX ?? 0,
      y: point.pageY ?? point.clientY ?? 0,
    };
  };

  const handlePointerDown = (event: any, index: number) => {
    const boosterActive = activeBoosterRef.current !== null;
    if (gameOverRef.current || (!boosterActive && movesRef.current <= 0)) return;
    if (!boosterActive && crateRef.current.includes(index)) return;
    const { x, y } = getPointerPosition(event);
    touchStartRef.current = { x, y, index };
  };

  const handlePointerMove = (event: any) => {
    if (!touchStartRef.current || isAnimatingRef.current) return;
    const { x, y } = getPointerPosition(event);
    const dx = x - touchStartRef.current.x;
    const dy = y - touchStartRef.current.y;
    const threshold = 18;

    if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
      if (activeBoosterRef.current) {
        touchStartRef.current = null;
        return;
      }

      const startIndex = touchStartRef.current.index;
      touchStartRef.current = null;

      const direction =
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0 ? 'RIGHT' : 'LEFT'
          : dy > 0 ? 'DOWN' : 'UP';

      handleSwipeMove(startIndex, direction);
    }
  };

  const handleBoardPointerUp = (event: any, index: number) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.index !== index || !activeBoosterRef.current) return;

    const { x, y } = getPointerPosition(event);
    if (Math.abs(x - start.x) > 18 || Math.abs(y - start.y) > 18) return;
    handleBoosterBoardTap(index);
  };

  tileInteractionHandlersRef.current = { handlePointerDown, handleBoardPointerUp };

  const handlePointerUp = () => {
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

      return PanResponder.create({
        onStartShouldSetPanResponder: () =>
          !gameOverRef.current &&
          !isAnimatingRef.current &&
          (activeBoosterRef.current !== null ||
            (movesRef.current > 0 && !crateRef.current.includes(index))),
        onPanResponderGrant: () => {
          swipeHandled = false;
        },
        onPanResponderMove: (_, gestureState) => {
          if (swipeHandled) return;
          if (isAnimatingRef.current) {
            swipeHandled = true;
            return;
          }

          const { dx, dy } = gestureState;
          const threshold = 18;
          if (Math.abs(dx) <= threshold && Math.abs(dy) <= threshold) return;

          swipeHandled = true;
          if (activeBoosterRef.current) return;

          const direction =
            Math.abs(dx) > Math.abs(dy)
              ? dx > 0 ? 'RIGHT' : 'LEFT'
              : dy > 0 ? 'DOWN' : 'UP';
          handleSwipeMoveRef.current(index, direction);
        },
        onPanResponderRelease: (_, gestureState) => {
          touchStartRef.current = null;
          if (
            !swipeHandled &&
            activeBoosterRef.current &&
            Math.abs(gestureState.dx) <= 18 &&
            Math.abs(gestureState.dy) <= 18
          ) {
            handleBoosterBoardTapRef.current(index);
          }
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
  const adRewardMilestones = [
    { count: 4, name: 'Bomb', icon: '💣', reward: 'Bomb Booster' },
    { count: 8, name: 'Hammer', icon: '🔨', reward: 'Hammer Booster' },
    { count: 12, name: 'Color Bomb', icon: '', reward: 'Color Bomb' },
  ];
  const renderBoosterIcon = (booster: BoosterType, fontSize = 26) => {
    if (booster === 'hand') return <Text style={{ fontSize }}>🖐️</Text>;
    if (booster === 'bomb') return <Text style={{ fontSize }}>💣</Text>;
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
      'Play Candy Crunch with me! Get the game on Google Play: https://play.google.com/store/apps/details?id=com.rashiddigitalstudio.candycrunch';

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

  const handleSelectProfileAvatar = async (avatarId: ProfileAvatarId) => {
    setProfileAvatar(avatarId);
    setActiveModal(null);
    try {
      await AsyncStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, avatarId);
    } catch (error) {
      console.error('Failed to save profile avatar:', error);
      alert('Avatar changed, but it could not be saved for next time.');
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
    const currentMap = MAP_CONFIGS[0];
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

        {/* Top Header */}
        <View style={{ position: 'absolute', top: 25, left: 14, right: 14, zIndex: 9999, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Refer Candy Crunch to a friend"
            onPress={() => { void handleReferApp(); }}
            style={{ backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5, borderColor: '#FF85A1' }}
          >
            <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>📤 Refer</Text>
          </TouchableOpacity>
          <View style={{ flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.75)', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1.5, borderColor: '#FFBE0B', gap: 12 }}>
            <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>❤️ 5</Text>
            <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>🪙 {coins}</Text>
          </View>
        </View>

        {/* Map Body */}
        <ScrollView contentContainerStyle={{ height: MAP_H }} showsVerticalScrollIndicator={false} bounces={false}>
          <View style={{ width: MAP_W, height: MAP_H, position: 'relative' }}>
            <Image fadeDuration={0} source={currentMap.bg} style={{ width: MAP_W, height: MAP_H, position: 'absolute', top: 0, left: 0 }} resizeMode="stretch" />
            {currentMap.points.slice(0, 11).map((pt, idx) => {
              const spotSize = 42;
              const levelId = idx + 1;
              const origLeft = pt.x * MAP_W - spotSize / 2;
              const origTop = pt.y * MAP_H - spotSize / 2;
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
                  disabled={!isUnlocked}
                  activeOpacity={isUnlocked ? 0.8 : 1}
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
                    if (!isUnlocked) return;
                    resetGame(levelId);
                    setTimeout(() => {
                      soundManager.stopBGM();
                    }, 500);
                    setScreen('game');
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

        {/* Bottom Nav */}
        <View style={{ position: 'absolute', bottom: 12, left: 18, right: 18, height: 64, backgroundColor: 'rgba(25, 15, 35, 0.95)', borderRadius: 30, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.2)', zIndex: 9999 }}>
          <TouchableOpacity style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }} onPress={() => setActiveModal('shop')}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#FF85A1', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' }}>
              <Text style={{ fontSize: 20 }}>🛍️</Text>
            </View>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: 'bold', marginTop: 2 }}>Shop</Text>
          </TouchableOpacity>

          <TouchableOpacity style={{ alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: -18 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#06D6A0', justifyContent: 'center', alignItems: 'center', borderWidth: 2.5, borderColor: '#FFF' }}>
              <Text style={{ fontSize: 25 }}>🏠</Text>
            </View>
            <Text style={{ color: '#06D6A0', fontSize: 11, fontWeight: 'bold', marginTop: 2 }}>Home</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Earn boosters by watching rewarded ads"
            disabled={!inventoryLoaded}
            style={{ alignItems: 'center', justifyContent: 'center', flex: 1, opacity: inventoryLoaded ? 1 : 0.55 }}
            onPress={() => {
              setRewardToast(null);
              setActiveModal('earn');
            }}
          >
            <View style={{ position: 'relative' }}>
              <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#FFB703', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' }}>
                <Text style={{ fontSize: 20 }}>🎬</Text>
              </View>
              <View style={{ position: 'absolute', top: -6, right: -10, backgroundColor: '#FF3366', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 6, borderWidth: 1, borderColor: '#FFF' }}>
                <Text style={{ color: '#FFF', fontSize: 8, fontWeight: '900' }}>FREE</Text>
              </View>
            </View>
            <Text style={{ color: '#FFF', fontSize: 10, fontWeight: 'bold', marginTop: 2 }}>Earn</Text>
          </TouchableOpacity>
        </View>

        {/* Shop Modal */}
        <Modal visible={activeModal === 'shop'} transparent animationType="slide">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <View style={{ width: '100%', maxWidth: 340, backgroundColor: '#2B1A3D', borderRadius: 24, padding: 20, borderWidth: 2, borderColor: '#FF85A1' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <Text style={{ color: '#FFBE0B', fontSize: 18, fontWeight: 'bold' }}>🛍️ Candy Store</Text>
                <TouchableOpacity onPress={() => setActiveModal(null)}>
                  <Text style={{ color: '#FFF', fontSize: 22, fontWeight: 'bold' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 12, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Pouch of Coins (+100)</Text>
                <TouchableOpacity style={{ backgroundColor: '#FF3366', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }} onPress={() => alert('🔒 Locked')}>
                  <Text style={{ color: '#FFF', fontWeight: 'bold' }}>₹49</Text>
                </TouchableOpacity>
              </View>
              <View style={{ backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: '#FFF', fontWeight: 'bold' }}>Sack of Coins (+500)</Text>
                <TouchableOpacity style={{ backgroundColor: '#06D6A0', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 }} onPress={() => alert('🔒 Locked')}>
                  <Text style={{ color: '#000', fontWeight: 'bold' }}>₹199</Text>
                </TouchableOpacity>
              </View>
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
            <View style={styles.rewardCard}>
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
                  <Text style={styles.rewardCloseText}>×</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.rewardSubtitle}>Watch Ads & Earn Boosters</Text>
              <View style={styles.rewardProgressCount}>
                <Text style={styles.rewardProgressText}>
                  Ads Watched: {adsWatchedCount} / 12
                </Text>
              </View>

              <View style={styles.rewardMilestones}>
                <View style={styles.rewardProgressTrack}>
                  <View
                    style={[
                      styles.rewardProgressFill,
                      { width: `${(adsWatchedCount / 12) * 100}%` },
                    ]}
                  />
                  <View pointerEvents="none" style={styles.rewardStripeLayer}>
                    {Array.from({ length: 14 }, (_, index) => (
                      <View
                        key={`reward-stripe-${index}`}
                        style={[
                          styles.rewardStripe,
                          { left: index * 24 - 10 },
                        ]}
                      />
                    ))}
                  </View>
                </View>
                {adRewardMilestones.map((milestone) => {
                  const claimed = adsWatchedCount >= milestone.count;
                  return (
                    <View
                      key={`ad-milestone-${milestone.count}`}
                      style={[
                        styles.rewardMilestoneMarker,
                        { left: `${(milestone.count / 12) * 100}%` },
                      ]}
                    >
                      <View
                        style={[
                          styles.rewardMilestoneIcon,
                          claimed && styles.rewardMilestoneIconClaimed,
                        ]}
                      >
                        {milestone.count === 12 ? (
                          <Image
                            source={CANDY_ASSETS.bomb}
                            style={styles.rewardColorBombIcon}
                            resizeMode="contain"
                          />
                        ) : (
                          <Text style={styles.rewardMilestoneEmoji}>{milestone.icon}</Text>
                        )}
                        {claimed ? <Text style={styles.rewardMilestoneCheck}>✓</Text> : null}
                      </View>
                      <Text style={styles.rewardMilestoneLabel}>{milestone.count} Ads</Text>
                    </View>
                  );
                })}
              </View>

              <View style={styles.rewardList}>
                {adRewardMilestones.map((milestone) => (
                  <View key={`reward-row-${milestone.count}`} style={styles.rewardRow}>
                    <View style={styles.rewardRowIcon}>
                      {milestone.count === 12 ? (
                        <Image
                          source={CANDY_ASSETS.bomb}
                          style={styles.rewardRowColorBomb}
                          resizeMode="contain"
                        />
                      ) : (
                        <Text style={styles.rewardRowEmoji}>{milestone.icon}</Text>
                      )}
                    </View>
                    <Text style={styles.rewardRowText}>
                      {milestone.count} Ads  ·  +1 {milestone.reward}
                    </Text>
                    {adsWatchedCount >= milestone.count ? (
                      <Text style={styles.rewardRowCheck}>✓</Text>
                    ) : null}
                  </View>
                ))}
              </View>

              {rewardToast ? (
                <View style={styles.rewardToast}>
                  <Text style={styles.rewardToastText}>{rewardToast}</Text>
                </View>
              ) : null}
              {rewardedAdError ? (
                <Text accessibilityRole="alert" style={styles.rewardAdError}>
                  {rewardedAdError}
                </Text>
              ) : null}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Watch rewarded ad for one progress"
                disabled={!inventoryLoaded || !rewardedAdLoaded || rewardedAdShowing}
                activeOpacity={0.82}
                onPress={() => { void showRewardedAd(); }}
                style={[
                  styles.rewardWatchButton,
                  (!inventoryLoaded || !rewardedAdLoaded || rewardedAdShowing) &&
                    styles.rewardWatchButtonDisabled,
                ]}
              >
                <View pointerEvents="none" style={styles.rewardWatchGloss} />
                <Text style={styles.rewardWatchIcon}>▶</Text>
                <Text style={styles.rewardWatchText}>
                  {rewardedAdShowing
                    ? 'Ad in progress...'
                    : rewardedAdLoaded
                      ? 'Watch Ad (+1 Progress)'
                      : rewardedAdLoading || !inventoryLoaded
                        ? 'Loading rewarded ad...'
                        : 'Ad unavailable'}
                </Text>
              </TouchableOpacity>
              {rewardedAdError && rewardedAdRef.current ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={retryRewardedAdLoad}
                  style={styles.rewardRetryButton}
                >
                  <Text style={styles.rewardRetryText}>Try Again</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }
    return (
    <SafeAreaView
      ref={gameRootRef}
      style={[
        styles.gameContainer,
        { paddingTop: (Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0) + 10 },
      ]}
    >
      <StatusBar
        barStyle="light-content"
        translucent={Platform.OS === 'android'}
        backgroundColor={Platform.OS === 'android' ? 'transparent' : '#E96F9C'}
      />
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <ImageBackground
          source={require('../assets/images/map_bg_3.png')}
          resizeMode="stretch"
          style={StyleSheet.absoluteFillObject}
        />
      </View>
      <View style={styles.kitchenHeader}>
        <View pointerEvents="none" style={styles.headerTopGlint} />
        <View style={styles.topTableBar}>
          <View style={styles.movesMedallion}>
            <View pointerEvents="none" style={styles.medallionTopGlint} />
            <Text style={styles.movesCaption}>MOVES</Text>
            <View style={styles.movesNumberWrap}>
              <Text style={[styles.movesNumber, styles.movesNumberOutline]}>{moves}</Text>
              <Text style={styles.movesNumber}>{moves}</Text>
            </View>
          </View>

          <View style={styles.headerCenter}>
            <Text style={styles.levelOverline}>LEVEL {currentLevel}</Text>
            <View style={styles.starProgressTrack}>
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
            <View style={styles.centerHudBottom}>
              <Animated.View
                ref={targetBadgeRef}
                style={[
                  styles.targetPocket,
                  { transform: [{ scale: targetPulse }] },
                ]}
              >
                <View pointerEvents="none" style={styles.pocketGloss} />
                <Text style={styles.pocketLabel}>TARGET</Text>
                <Image
                  source={TARGET_ASSETS[(lvlCfg as any).targetType || 'crate']}
                  style={styles.targetHudImage}
                  resizeMode="contain"
                />
                <View style={styles.targetCountBadge}>
                  <Text style={[styles.targetHudCount, styles.targetCountOutline]}>{targetCount}</Text>
                  <Text style={styles.targetHudCount}>{targetCount}</Text>
                </View>
              </Animated.View>

              <Animated.View
                style={[styles.scoreMedallion, { transform: [{ scale: scorePulse }] }]}
              >
                <View pointerEvents="none" style={styles.medallionTopGlint} />
                <Text style={styles.scoreCaption}>SCORE</Text>
                <View style={styles.scoreNumberWrap}>
                  <Text style={[styles.scoreHudNumber, styles.scoreNumberOutline]}>{score}</Text>
                  <Text style={styles.scoreHudNumber}>{score}</Text>
                </View>
              </Animated.View>
            </View>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Choose mascot avatar"
            activeOpacity={0.78}
            onPress={() => setActiveModal('avatars')}
            style={styles.mascotRing}
          >
            <View style={styles.mascotInner}>
              <Image
                source={CANDY_ASSETS[profileAvatar]}
                style={styles.mascotAvatar}
                resizeMode="contain"
              />
            </View>
            <View pointerEvents="none" style={styles.mascotGlint} />
          </TouchableOpacity>
        </View>
      </View>

      <Animated.View
        style={[
          styles.gameField,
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
          style={[styles.boardContainer, { width: boardWidth + 10, height: boardHeight + 10 }]}
        >
          <View
            style={[styles.board, { width: boardWidth, height: boardHeight }]}
            // @ts-ignore
            onPointerMove={Platform.OS === 'web' ? handlePointerMove : undefined}
            onTouchMove={Platform.OS === 'web' ? handlePointerMove : undefined}
            onPointerUp={Platform.OS === 'web' ? handlePointerUp : undefined}
            onTouchEnd={Platform.OS === 'web' ? handlePointerUp : undefined}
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

             {/* Burst Flash Confetti */}
        {burstDots.map((particle) => (
          <Animated.View
            key={particle.id}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: particle.x - particle.size * 0.5,
              top: particle.y - particle.size * 0.5,
              width: particle.size,
              height: particle.size,
              zIndex: 999999,
              opacity: particle.progress.interpolate({
                inputRange: [0, 0.7, 1],
                outputRange: [1, 0.9, 0],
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
            }}
          >
            <Image
              source={fxConfettiImg}
              style={{ width: particle.size, height: particle.size }}
              resizeMode="contain"
            />
          </Animated.View>
        ))}

            {board.map((item, index) => {
              const candyId = candyIdsRef.current[index] || '';
              const isMatched = matchedIndicesSet.has(index);
              const isShattering = isMatched && shatteringIndicesSet.has(index);
              return (
                <CandyTile
                  key={candyId || `slot-${index}`}
                  index={index}
                  item={item}
                  candyId={candyId}
                  isCrate={crateSet.has(index)}
                  crateSource={TARGET_ASSETS[(lvlCfg as any).targetType || 'crate']}
                  isHandSelected={handFirstIndex === index && activeBooster === 'hand'}
                  isMatched={isMatched}
                  isShattering={isShattering}
                  isDragged={draggedIndex === index}
                  isSwapTarget={swapTargetIndex === index}
                  isSpinningBomb={spinningBombIndex === index}
                  impactAnimation={impactAnimationsByIndex.get(index) ?? null}
                  dropAnimation={candyId ? getCandyDropAnimation(candyId) : ZERO_ANIMATION}
                  spinInterpolate={spinInterpolate}
                  panResponder={tilePanRespondersRef.current[index]}
                  interactionHandlers={tileInteractionHandlersRef}
                />
              );
            })}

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
                  {board[draggedIndex] === 'bomb' ? (
                    <Animated.Image
                      source={CANDY_ASSETS.bomb}
                      style={[candyImageSize(board[draggedIndex]), { transform: [{ rotate: spinInterpolate }] }]}
                      resizeMode="stretch"
                    />
                  ) : (
                    <Image
                      fadeDuration={0}
                      source={CANDY_ASSETS[board[draggedIndex] as keyof typeof CANDY_ASSETS]}
                      style={{ width: tileSize * 0.92, height: tileSize * 0.92 }} resizeMode="stretch"
                    />
                  )}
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
                  {board[swapTargetIndex] === 'bomb' ? (
                    <Animated.Image
                      source={CANDY_ASSETS.bomb}
                      style={[candyImageSize(board[swapTargetIndex]), { transform: [{ rotate: spinInterpolate }] }]}
                      resizeMode="stretch"
                    />
                  ) : (
                    <Image
                      fadeDuration={0}
                      source={CANDY_ASSETS[board[swapTargetIndex] as keyof typeof CANDY_ASSETS]}
                      style={{ width: tileSize * 0.92, height: tileSize * 0.92 }} resizeMode="stretch"
                    />
                  )}
                </View>
              </Animated.View>
            ) : null}
          </View>
        </View>

        {/* Bottom Booster / Power-up Bar */}
        {activeBooster && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 112,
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
                        : 'Hammer'
                  }`}
            </Text>
          </View>
        )}
        <View style={{
          position: "absolute",
          bottom: 0,
          left: 68,
          right: 0,
          flexDirection: "row",
          justifyContent: "space-around",
          alignItems: "center",
          zIndex: 15,
          paddingVertical: 10,
          paddingHorizontal: 10,
          backgroundColor: "#F74391",
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          borderBottomLeftRadius: 20,
          borderWidth: 3,
          borderColor: "#FFF7FA",
          borderBottomWidth: 0,
          overflow: "hidden",
          elevation: 8,
          shadowColor: "#9E2451",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.3,
          shadowRadius: 5,
        }}>
          {Array.from({ length: Math.ceil(SCREEN_WIDTH / 30) + 2 }, (_, index) => (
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
            backgroundColor: "#FFE9B8",
            borderWidth: 2,
            borderColor: "#FFF5D8",
          }} />
          {/* Booster 1: Hand */}
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => selectBooster('hand')}
            style={{ alignItems: "center", justifyContent: "center", opacity: boosterCounts.hand > 0 ? 1 : 0.45 }}
          >
            <View style={{
              width: 62,
              height: 62,
              borderRadius: 17,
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
            style={{ alignItems: "center", justifyContent: "center", opacity: boosterCounts.bomb > 0 ? 1 : 0.45 }}
          >
            <View style={{
              width: 66,
              height: 66,
              borderRadius: 17,
              backgroundColor: "#FFC629",
              justifyContent: "center",
              alignItems: "center",
              borderWidth: activeBooster === 'bomb' ? 4 : 2.5,
              borderColor: activeBooster === 'bomb' ? '#FFF' : '#FFF0A6',
              elevation: 7,
            }}>
              {renderBoosterIcon('bomb', 28)}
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
            style={{ alignItems: "center", justifyContent: "center", opacity: boosterCounts.hammer > 0 ? 1 : 0.45 }}
          >
            <View style={{
              width: 62,
              height: 62,
              borderRadius: 17,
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
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          activeOpacity={0.78}
          onPress={() => setActiveModal('settings')}
          style={styles.settingsGearButton}
        >
          <View pointerEvents="none" style={styles.settingsGearGlint} />
          <Text style={styles.settingsGearGlyph}>⚙️</Text>
        </TouchableOpacity>

      </Animated.View>

      {result ? (
        <View style={styles.resultOverlay}>
          <View style={styles.resultCard}>
            <Text style={styles.resultTitle}>{result === 'win' ? 'LEVEL COMPLETE!' : 'OUT OF MOVES'}</Text>
            <Text style={styles.resultMessage}>
              {result === 'win' ? 'You cleared every crate!' : `${crateCells.length} crates left. Try again!`}
            </Text>
            <Pressable onPress={result === 'win' ? nextLevel : () => resetGame(currentLevel)} style={styles.resultPrimary}>
              <Text style={styles.resultPrimaryText}>
                {result === 'win'
                  ? currentLevel < GAME_LEVELS.length
                    ? 'NEXT LEVEL'
                    : 'LEVEL MAP'
                  : 'PLAY AGAIN'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (result === 'win') {
                  const nextLvl = Math.min(
                    GAME_LEVELS.length,
                    Math.max(highestUnlockedLevel, currentLevel + 1),
                  );
                  setCurrentLevel(nextLvl);
                }
                activeBoosterRef.current = null;
                setActiveBooster(null);
                setHandFirstIndex(null);
                setResult(null);
                setScreen('home');
              }}
              style={styles.resultSecondary}
            >
              <Text style={styles.resultSecondaryText}>HOME</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Modal
        visible={activeModal === 'avatars'}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.avatarPickerBackdrop}>
          <View style={styles.avatarPickerCard}>
            <View style={styles.avatarPickerHeader}>
              <Text style={styles.avatarPickerTitle}>Choose your candy avatar</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Close avatar selector"
                onPress={() => setActiveModal(null)}
                style={styles.avatarPickerClose}
              >
                <Text style={styles.avatarPickerCloseText}>×</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.avatarPickerGrid}>
              {PROFILE_AVATARS.map((avatar) => (
                <TouchableOpacity
                  key={avatar.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${avatar.id.replace('_', ' ')} candy avatar`}
                  accessibilityState={{ selected: profileAvatar === avatar.id }}
                  activeOpacity={0.75}
                  onPress={() => { void handleSelectProfileAvatar(avatar.id); }}
                  style={[
                    styles.avatarPickerOption,
                    profileAvatar === avatar.id && styles.avatarPickerOptionSelected,
                  ]}
                >
                  <View style={[styles.avatarPickerIcon, { backgroundColor: avatar.color }]}>
                    <Image
                      source={CANDY_ASSETS[avatar.id]}
                      style={styles.avatarPickerCandy}
                      resizeMode="contain"
                    />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>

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
                  <View style={styles.pauseSpeakerIcon}>
                    <View style={styles.pauseSpeakerBody} />
                    <View style={styles.pauseSpeakerCone} />
                    <View style={styles.pauseSpeakerWave} />
                  </View>
                </TouchableOpacity>

                {/* Booster 4: Color Bomb */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => selectBooster('colorBomb')}
                  style={{
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: boosterCounts.colorBomb > 0 ? 1 : 0.45,
                  }}
                >
                  <View
                    style={{
                      width: 58,
                      height: 62,
                      borderRadius: 16,
                      backgroundColor: '#673AB7',
                      justifyContent: 'center',
                      alignItems: 'center',
                      borderWidth: activeBooster === 'colorBomb' ? 4 : 2.5,
                      borderColor: activeBooster === 'colorBomb' ? '#FFE76A' : '#E5D7FF',
                      elevation: 7,
                    }}
                  >
                    {renderBoosterIcon('colorBomb', 22)}
                    <View
                      style={{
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
                      }}
                    >
                      <Text style={{ color: '#FFF', fontSize: 10, fontWeight: '900' }}>
                        {boosterCounts.colorBomb}
                      </Text>
                    </View>
                  </View>
                  <Text
                    style={{
                      color: '#FFF',
                      fontSize: 10,
                      fontWeight: '900',
                      marginTop: 4,
                      textShadowColor: '#582087',
                      textShadowOffset: { width: 0, height: 1 },
                      textShadowRadius: 2,
                    }}
                  >
                    Color Bomb
                  </Text>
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
                  <Text style={styles.pauseIconGlyph}>♫</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Exit level to level map"
                  onPress={handleExitLevel}
                  style={[styles.pauseIconButton, styles.pauseExitButton]}
                >
                  <Text style={styles.pauseIconGlyph}>↩</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Restart level"
                  onPress={() => {
                    setActiveModal(null);
                    resetGame(currentLevel);
                  }}
                  style={[styles.pauseIconButton, styles.pauseRestartButton]}
                >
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
          const middleX = (flight.startX + flight.targetX) / 2;
          const middleY = Math.min(flight.startY, flight.targetY) - 50;
          const translateX = flight.progress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [flight.startX - 15, middleX - 15, flight.targetX - 15],
          });
          const translateY = flight.progress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [flight.startY - 15, middleY - 15, flight.targetY - 15],
          });
          const scale = flight.progress.interpolate({
            inputRange: [0, 0.65, 1],
            outputRange: [0.82, 1.08, 0.55],
          });

          return (
            <Animated.Image
              key={flight.id}
              source={flight.source}
              resizeMode="contain"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 30,
                height: 30,
                zIndex: 600,
                transform: [{ translateX }, { translateY }, { scale }],
              }}
            />
          );
        })}
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {colorBombFireballs.map((fireball) => {
          const opacity = fireball.progress.interpolate({
            inputRange: [0, 0.08, 0.72, 1],
            outputRange: [0, 1, 0.9, 0],
          });
          const midpointX = (fireball.startX + fireball.targetX) / 2;
          const midpointY = (fireball.startY + fireball.targetY) / 2;
          const beamLength = Math.hypot(
            fireball.targetX - fireball.startX,
            fireball.targetY - fireball.startY,
          );
          const sparkX = fireball.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [fireball.startX - 5, fireball.targetX - 5],
          });
          const sparkY = fireball.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [fireball.startY - 5, fireball.targetY - 5],
          });
          return (
            <React.Fragment key={fireball.id}>
            <Animated.View
              style={{
                position: 'absolute',
                left: midpointX - beamLength / 2,
                top: midpointY - 8,
                width: beamLength,
                height: 16,
                zIndex: 999,
                elevation: 18,
                opacity,
                transform: [{ rotate: `${fireball.angle}rad` }],
              }}
            >
              <View
                style={{
                  position: 'absolute',
                  top: 2,
                  left: 0,
                  right: 0,
                  height: 12,
                  borderRadius: 8,
                  backgroundColor: '#FF4500',
                  opacity: 0.78,
                  shadowColor: '#FF4500',
                  shadowOpacity: 1,
                  shadowRadius: 12,
                  elevation: 16,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 4,
                  left: 0,
                  right: 0,
                  height: 8,
                  borderRadius: 6,
                  backgroundColor: '#FFA500',
                  opacity: 0.95,
                  shadowColor: '#FFA500',
                  shadowOpacity: 1,
                  shadowRadius: 8,
                  elevation: 14,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 6,
                  left: 0,
                  right: 0,
                  height: 4,
                  borderRadius: 4,
                  backgroundColor: fireball.color,
                  shadowColor: fireball.color,
                  shadowOpacity: 1,
                  shadowRadius: 9,
                }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: 7,
                  left: 0,
                  right: 0,
                  height: 2,
                  borderRadius: 2,
                  backgroundColor: '#FFFFFF',
                  shadowColor: '#FFFFFF',
                  shadowOpacity: 1,
                  shadowRadius: 6,
                }}
              />
            </Animated.View>
            {fireball.showSpark ? <Animated.View
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: '#FFF8C6',
                opacity,
                shadowColor: fireball.color,
                shadowOpacity: 1,
                shadowRadius: 10,
                elevation: 20,
                transform: [{ translateX: sparkX }, { translateY: sparkY }, { scale: 1.3 }],
              }}
            /> : null}
            </React.Fragment>
          );
        })}
      </View>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {colorBombCracks.map((crack) => {
          const opacity = crack.progress.interpolate({
            inputRange: [0, 0.78, 1],
            outputRange: [0, 0, 1],
          });
          const scale = crack.progress.interpolate({
            inputRange: [0, 0.78, 1],
            outputRange: [0.65, 0.9, 1.25],
          });
          return (
            <Animated.View
              key={crack.id}
              style={{
                position: 'absolute',
                left: crack.x - tileSize / 2,
                top: crack.y - tileSize / 2,
                width: tileSize,
                height: tileSize,
                zIndex: 1000,
                opacity,
                transform: [
                  {
                    translateX: crack.progress.interpolate({
                      inputRange: [0, 0.25, 0.5, 0.75, 1],
                      outputRange: [0, -6, 6, -4, 0],
                    }),
                  },
                  { scale },
                ],
                backgroundColor: 'rgba(255, 248, 210, 0.35)',
                borderRadius: tileSize / 2,
                borderWidth: 2,
                borderColor: crack.color,
                shadowColor: '#FF4500',
                shadowOpacity: 1,
                shadowRadius: 14,
                elevation: 18,
              }}
            >
              <View style={{ position: 'absolute', left: '44%', top: '8%', width: 3, height: '45%', backgroundColor: '#FFF', transform: [{ rotate: '24deg' }], shadowColor: '#FFA500', shadowOpacity: 1, shadowRadius: 5 }} />
              <View style={{ position: 'absolute', left: '56%', top: '38%', width: 3, height: '50%', backgroundColor: '#FFF', transform: [{ rotate: '-32deg' }], shadowColor: '#FF4500', shadowOpacity: 1, shadowRadius: 5 }} />
              <View style={{ position: 'absolute', left: '18%', top: '56%', width: '35%', height: 3, backgroundColor: '#FFF8C6', transform: [{ rotate: '-18deg' }], shadowColor: '#FFA500', shadowOpacity: 1, shadowRadius: 5 }} />
            </Animated.View>
          );
        })}
      </View>
      {bombOverlayPosition ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: bombOverlayPosition.x,
            top: bombOverlayPosition.y,
            width: tileSize,
            height: tileSize,
            zIndex: 999,
            elevation: 30,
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
                    outputRange: [1, 1.55],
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
          <Animated.View
            style={{
              position: 'absolute',
              left: -tileSize * 0.23,
              top: -tileSize * 0.23,
              width: tileSize * 1.46,
              height: tileSize * 1.46,
              borderRadius: tileSize,
              borderWidth: 2,
              borderColor: '#FFA500',
              borderStyle: 'dashed',
              opacity: 0.95,
              transform: [
                {
                  rotate: bombSpinAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['360deg', '0deg'],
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
      ) : null}
      {showSupernova && supernovaCenter ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 1200, elevation: 40 }]}>
          <Animated.View
            style={{
              position: 'absolute',
              left: supernovaCenter.x - SCREEN_WIDTH * 0.72,
              top: supernovaCenter.y - SCREEN_WIDTH * 0.72,
              width: SCREEN_WIDTH * 1.44,
              height: SCREEN_WIDTH * 1.44,
              borderRadius: SCREEN_WIDTH,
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
                top: supernovaCenter.y - SCREEN_HEIGHT * 0.58,
                width: 6,
                height: SCREEN_HEIGHT * 1.16,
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cellBurst: { transform: [{ scale: 1.18 }], opacity: 0.85 },
  gameContainer: { flex: 1, backgroundColor: '#42C9F5' },
  rewardBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(25, 10, 32, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  rewardCard: {
    width: '100%',
    maxWidth: 360,
    padding: 18,
    borderRadius: 28,
    borderWidth: 4,
    borderColor: '#FFF0AE',
    backgroundColor: '#F68CB7',
    shadowColor: '#391642',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.48,
    shadowRadius: 18,
    elevation: 22,
    overflow: 'hidden',
  },
  rewardCardShine: {
    position: 'absolute',
    top: 0,
    left: 10,
    right: 10,
    height: 84,
    borderBottomLeftRadius: 54,
    borderBottomRightRadius: 54,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  rewardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  rewardTitleBadge: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFF5D1',
    backgroundColor: '#BE3679',
    shadowColor: '#7A164B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
  rewardTitle: {
    color: '#FFF9DE',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowColor: '#8E2454',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  rewardCloseButton: {
    position: 'absolute',
    right: 0,
    top: -3,
    width: 34,
    height: 34,
    borderRadius: 18,
    backgroundColor: '#E95C75',
    borderWidth: 2,
    borderColor: '#FFF4D1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8C2548',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.55,
    shadowRadius: 3,
    elevation: 5,
  },
  rewardCloseText: { color: '#FFFFFF', fontSize: 24, lineHeight: 26, fontWeight: '900', marginTop: -2 },
  rewardSubtitle: {
    marginTop: 10,
    marginBottom: 8,
    color: '#FFF9E6',
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#A83368',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  rewardProgressCount: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginBottom: 5,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FFF5D1',
    backgroundColor: '#7D245D',
  },
  rewardProgressText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
  rewardMilestones: { height: 76, position: 'relative', marginBottom: 6 },
  rewardProgressTrack: {
    position: 'absolute',
    top: 13,
    left: 0,
    right: 0,
    height: 17,
    overflow: 'hidden',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFF4BF',
    backgroundColor: '#7F2858',
    shadowColor: '#7B204C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 3,
  },
  rewardProgressFill: {
    height: '100%',
    borderRadius: 8,
    backgroundColor: '#FFE260',
  },
  rewardStripeLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  rewardStripe: {
    position: 'absolute',
    top: -12,
    width: 8,
    height: 42,
    backgroundColor: 'rgba(255,255,255,0.64)',
    transform: [{ rotate: '24deg' }],
  },
  rewardMilestoneMarker: {
    position: 'absolute',
    top: -2,
    width: 64,
    alignItems: 'center',
    transform: [{ translateX: -32 }],
  },
  rewardMilestoneIcon: {
    width: 35,
    height: 35,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFF4D1',
    backgroundColor: '#B74380',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#632149',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 4,
  },
  rewardMilestoneIconClaimed: { backgroundColor: '#48B95C', borderColor: '#E9FFD3' },
  rewardMilestoneEmoji: { fontSize: 18 },
  rewardColorBombIcon: { width: 26, height: 26 },
  rewardMilestoneCheck: {
    position: 'absolute',
    right: -5,
    top: -5,
    width: 17,
    height: 17,
    borderRadius: 9,
    overflow: 'hidden',
    textAlign: 'center',
    color: '#FFFFFF',
    backgroundColor: '#2D9B4A',
    fontSize: 12,
    fontWeight: '900',
  },
  rewardMilestoneLabel: {
    marginTop: 2,
    color: '#FFFBE9',
    fontSize: 10,
    fontWeight: '900',
    textShadowColor: '#7A1E4D',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  rewardList: { gap: 6, marginBottom: 8 },
  rewardRow: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.75)',
    backgroundColor: 'rgba(255,249,230,0.88)',
  },
  rewardRowIcon: { width: 30, alignItems: 'center' },
  rewardRowEmoji: { fontSize: 19 },
  rewardRowColorBomb: { width: 25, height: 25 },
  rewardRowText: { flex: 1, color: '#733057', fontSize: 12, fontWeight: '900' },
  rewardRowCheck: { color: '#258F43', fontSize: 20, fontWeight: '900' },
  rewardToast: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#D8FFBB',
    backgroundColor: '#378E49',
  },
  rewardToastText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', textAlign: 'center' },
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
  rewardWatchIcon: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  rewardWatchText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textShadowColor: '#13713C',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  rewardRetryButton: { marginTop: 9, paddingHorizontal: 12, paddingVertical: 3 },
  rewardRetryText: { color: '#7C2450', fontSize: 12, fontWeight: '900', textDecorationLine: 'underline' },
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
  movesNumberWrap: { position: 'relative', alignItems: 'center', justifyContent: 'center', minWidth: 48, height: 45 },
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
  targetPocket: {
    flex: 1,
    minWidth: 0,
    height: 66,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: '#FFF4D9',
    backgroundColor: '#F9D8D4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#9E4A5E',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 7,
  },
  pocketGloss: {
    position: 'absolute',
    top: 2,
    left: 9,
    right: 9,
    height: 9,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  pocketLabel: {
    position: 'absolute',
    top: 5,
    color: '#9E4B59',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },
  targetHudImage: { width: 38, height: 38, marginTop: 11 },
  targetCountBadge: {
    position: 'absolute',
    right: 2,
    bottom: 1,
    minWidth: 25,
    height: 25,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#FFF4D4',
    backgroundColor: '#E91F70',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8C1647',
    shadowOpacity: 0.5,
    shadowRadius: 2,
    elevation: 4,
  },
  targetHudCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#8F1648',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  targetCountOutline: {
    position: 'absolute',
    color: '#8F1648',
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
  scoreCaption: {
    color: '#8A4B27',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 4,
  },
  scoreNumberWrap: {
    position: 'relative',
    minWidth: 48,
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreHudNumber: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
    textShadowColor: '#A34935',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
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
  mascotAvatar: { width: 43, height: 43 },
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
  avatarPickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(18,12,24,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  avatarPickerCard: {
    width: '86%',
    maxWidth: 350,
    borderRadius: 24,
    borderWidth: 4,
    borderColor: '#FFE7A3',
    backgroundColor: '#FFF0D7',
    padding: 16,
    shadowColor: '#16091A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 13,
    elevation: 22,
  },
  avatarPickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  avatarPickerTitle: {
    color: '#A92C63',
    fontSize: 17,
    fontWeight: '900',
    textShadowColor: '#FFFFFF',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  avatarPickerClose: {
    width: 32,
    height: 32,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: '#FFF0D4',
    backgroundColor: '#E83979',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPickerCloseText: { color: '#FFFFFF', fontSize: 23, lineHeight: 25, fontWeight: '900', marginTop: -2 },
  avatarPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  avatarPickerOption: {
    width: 58,
    height: 58,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: '#E7B7B7',
    backgroundColor: '#F6D6D1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#9E4859',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 4,
  },
  avatarPickerOptionSelected: {
    borderColor: '#F7BE35',
    backgroundColor: '#FFF5CB',
    shadowColor: '#B36C22',
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 8,
  },
  avatarPickerIcon: {
    width: 43,
    height: 43,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPickerCandy: { width: 36, height: 36 },
  settingsGearButton: {
    position: 'absolute',
    left: 7,
    bottom: 17,
    width: 54,
    height: 54,
    borderRadius: 28,
    borderWidth: 4,
    borderColor: '#FFF8E9',
    backgroundColor: '#F04B91',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#8E2251',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.55,
    shadowRadius: 5,
    elevation: 16,
  },
  settingsGearGlint: {
    position: 'absolute',
    top: 3,
    left: 8,
    right: 8,
    height: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.68)',
  },
  settingsGearGlyph: {
    color: '#FFF',
    fontSize: 28,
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
    shadowColor: '#140D13',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.55,
    shadowRadius: 15,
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
    backgroundColor: '#BD6B2C',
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
    borderColor: '#FFF0A3',
    backgroundColor: '#F3A92E',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#763915',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 10,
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
    borderColor: '#FFE88A',
    backgroundColor: '#F18424',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#783D17',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 3,
    elevation: 11,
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
    borderColor: '#FFF2C8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#633018',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.48,
    shadowRadius: 4,
    elevation: 9,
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
    height: 5,
    width: '100%',
    borderRadius: 3,
    backgroundColor: 'rgba(91,44,24,0.65)',
    shadowColor: '#73391C',
    shadowOpacity: 0.5,
    shadowRadius: 2,
  },
  volumeSliderFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 3,
    backgroundColor: '#FFF2C7',
  },
  volumeSliderThumb: {
    position: 'absolute',
    top: -7,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: '#FFE78B',
    backgroundColor: '#FFFFFF',
    transform: [{ translateX: -9.5 }],
    shadowColor: '#572C19',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.55,
    shadowRadius: 3,
    elevation: 6,
  },
  gameField: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  boardContainer: {
    backgroundColor: '#087BCC',
    borderRadius: 18,
    padding: 3,
    borderWidth: 4,
    borderColor: '#49D2FF',
    elevation: 10,
    shadowColor: '#00569A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  board: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: '#07518B',
    borderRadius: 12,
    overflow: 'hidden',
  },
  tile: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0.5,
    borderColor: 'rgba(115, 209, 255, 0.48)',
    backgroundColor: 'rgba(4, 67, 124, 0.32)',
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
  resultCard: { width: '80%', backgroundColor: '#FFF', borderRadius: 20, padding: 24, alignItems: 'center' },
  resultTitle: { fontSize: 24, fontWeight: '900', color: '#E91E63', marginBottom: 8 },
  resultMessage: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 20 },
  resultPrimary: { backgroundColor: '#4CAF50', paddingHorizontal: 30, paddingVertical: 12, borderRadius: 25, marginBottom: 10 },
  resultPrimaryText: { fontSize: 16, fontWeight: '800', color: '#FFF' },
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