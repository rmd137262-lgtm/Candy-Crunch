import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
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
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

let ROWS = 9;
let COLS = 7;
const STARTING_MOVES = 20;
const HIGHEST_UNLOCKED_LEVEL_KEY = 'candy-crunch-highest-unlocked-level';
const PROFILE_PHOTO_STORAGE_KEY = 'candy-crunch-profile-photo';
const CANDY_SHATTER_DURATION_MS = 520;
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
 const fxConfettiImg = require('../assets/images/fx_confetti.png');
 

const candyImageSize = (item: string) => ({
  width: tileSize,
  height: tileSize,
});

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
let isMutedState = false;

const playEffect = async (asset: any, volume = 1.0) => {
  if (isMutedState) return;
  try {
    const { sound } = await Audio.Sound.createAsync(asset, { volume });
    await sound.playAsync();
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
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
    if (isMutedState || bgmInstance) return;
    try {
      const { sound } = await Audio.Sound.createAsync(
        require('../assets/sounds/bgm_map.mp3'),
        { isLooping: true, volume: 0.4 }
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
    isMutedState = !isMutedState;
    if (bgmInstance) {
      await bgmInstance.setIsMutedAsync(isMutedState);
    }
    return isMutedState;
  },
  getMuted: () => isMutedState,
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
};

type CandyShatterChunk = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  rot: number;
  rotationSpeed: number;
  width: number;
  height: number;
  color: string;
  edgeColor: string;
  alpha: number;
  age: number;
  skew: number;
  cornerRadii: [number, number, number, number];
};

type BoosterType = 'hand' | 'bomb' | 'hammer';
type BoosterCounts = Record<BoosterType, number>;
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
  const [board, setBoard] = useState<string[]>([]);
  const [shards, setShards] = useState<any[]>([]);
  const [candyShatterChunks, setCandyShatterChunks] = useState<CandyShatterChunk[]>([]);
  const [burstDots, setBurstDots] = useState<any[]>([]);
  const [moves, setMoves] = useState<number>(STARTING_MOVES);
  const [crateCells, setCrateCells] = useState<number[]>([]);
  const [targetCount, setTargetCount] = useState(0);
  const [score, setScore] = useState(0);
  const [profilePhotoUri, setProfilePhotoUri] = useState<string | null>(null);
  const [targetFlights, setTargetFlights] = useState<TargetFlight[]>([]);
  const [boosterCounts, setBoosterCounts] = useState<BoosterCounts>({
    hand: 3,
    bomb: 2,
    hammer: 5,
  });
  const [activeBooster, setActiveBooster] = useState<BoosterType | null>(null);
  const [handFirstIndex, setHandFirstIndex] = useState<number | null>(null);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [result, setResult] = useState<'win' | 'lose' | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [swapTargetIndex, setSwapTargetIndex] = useState<number | null>(null);
  const [colorBombFireballs, setColorBombFireballs] = useState<ColorBombFireball[]>([]);
  const [spinningBombIndex, setSpinningBombIndex] = useState<number | null>(null);
  const bombSpinAnim = useRef(new Animated.Value(0)).current;
  const [matchedIndicesState, setMatchedIndicesState] = useState<number[]>([]);
  const [shatteringIndices, setShatteringIndices] = useState<number[]>([]);

  const columnDropAnims = useRef(
    Array.from({ length: 12 }, () => new Animated.Value(0))
  ).current;
  const tileDropAnims = useRef(
    Array.from({ length: 120 }, () => new Animated.Value(0))
  ).current;

  const boardRef = useRef<string[]>([]);
  const movesRef = useRef<number>(STARTING_MOVES);
  const crateRef = useRef<number[]>([]);
  const boosterCountsRef = useRef<BoosterCounts>({ hand: 3, bomb: 2, hammer: 5 });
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
    AsyncStorage.getItem(PROFILE_PHOTO_STORAGE_KEY)
      .then((savedPhoto) => {
        if (!cancelled && savedPhoto) setProfilePhotoUri(savedPhoto);
      })
      .catch((error) => {
        console.error('Failed to restore profile photo:', error);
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
    const newShards: any[] = [];
    const newDots: any[] = [];
    const now = Date.now();

    indices.forEach((idx) => {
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

      newDots.push({
        id: `confetti_${now}_${idx}`,
        x: cx,
        y: cy,
        color: pColor,
      });

      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
        const speed = 4 + Math.random() * 5;
        newShards.push({
          id: `shard_${now}_${idx}_${i}`,
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.5,
          color: pColor,
          size: 7 + Math.random() * 4,
          alpha: 1,
        });
      }
    });

    setShards((prev) => [...prev, ...newShards]);
    setBurstDots((prev) => [...prev, ...newDots]);

    setTimeout(() => {
      setBurstDots([]);
    }, 180);
  };

  const triggerCandyShatter = (indices: number[], sourceBoard: string[]) => {
    const newChunks: CandyShatterChunk[] = [];
    const now = Date.now();

    indices.forEach((index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      const centerX = col * tileSize + tileSize / 2;
      const centerY = row * tileSize + tileSize / 2;
      const itemKey = String(sourceBoard[index] ?? '');
      const color = CANDY_PARTICLE_COLORS[itemKey] || '#FF1744';
      const count = 6 + Math.floor(Math.random() * 3);

      for (let chunkIndex = 0; chunkIndex < count; chunkIndex++) {
        const angle = (Math.PI * 2 * chunkIndex) / count + (Math.random() - 0.5) * 0.35;
        const speed = tileSize * (0.04 + Math.random() * 0.025);
        const width = tileSize * (0.25 + Math.random() * 0.1);
        const height = tileSize * (0.25 + Math.random() * 0.1);

        newChunks.push({
          id: `candy-shatter-${now}-${index}-${chunkIndex}`,
          x: centerX,
          y: centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - tileSize * 0.05,
          gravity: tileSize * 0.006,
          rot: Math.random() * 360,
          rotationSpeed: (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 12),
          width,
          height,
          color,
          edgeColor: darkenHexColor(color),
          alpha: 1,
          age: 0,
          skew: (Math.random() - 0.5) * 28,
          cornerRadii: [
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
            Math.random() * Math.min(width, height) * 0.28,
          ],
        });
      }
    });

    setCandyShatterChunks((previous) => [...previous, ...newChunks]);
  };

  useEffect(() => {
    if (shards.length === 0) return;
    const interval = setInterval(() => {
      setShards((prev) => {
        if (prev.length === 0) return [];
        return prev
          .map((s) => ({
            ...s,
            x: s.x + s.vx,
            y: s.y + s.vy,
            vy: s.vy + 0.55, // Gravity drop
            rot: s.rot + 12,
            size: Math.max(0, s.size - 0.2),
          }))
          .filter((s) => s.size > 1.5);
      });
    }, 16);
    return () => clearInterval(interval);
  }, [shards.length]);

  useEffect(() => {
    if (candyShatterChunks.length === 0) return;
    const interval = setInterval(() => {
      setCandyShatterChunks((previous) =>
        previous
          .map((chunk) => {
            const age = chunk.age + 16;
            return {
              ...chunk,
              x: chunk.x + chunk.vx,
              y: chunk.y + chunk.vy,
              vy: chunk.vy + chunk.gravity,
              rot: chunk.rot + chunk.rotationSpeed,
              age,
              alpha: Math.max(0, 1 - age / CANDY_SHATTER_DURATION_MS),
            };
          })
          .filter((chunk) => chunk.age < CANDY_SHATTER_DURATION_MS),
      );
    }, 16);
    return () => clearInterval(interval);
  }, [candyShatterChunks.length]);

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
    if (!levelProgressLoaded || (lvlNum > highestUnlockedLevel && !justUnlockedNextLevel)) return;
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
    setBoard(newBoard);
    boardRef.current = newBoard;
    setMoves(lvlCfg.moves);
    movesRef.current = lvlCfg.moves;
    setGameOver(false);
    gameOverRef.current = false;
    isAnimatingRef.current = false;
    touchStartRef.current = null;
    setResult(null);
    setMatchedIndicesState([]);
    setShatteringIndices([]);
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

  // 1. Pop & particle decay ke liye short snappy timing (220ms video timing)
  setTimeout(() => {
    setMatchedIndicesState([]);
    if (shatterMatchedCandies) setShatteringIndices([]);
    soundManager.playPop();

    const newBoard = [...currentBoard];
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
    });

    // Har slot ke liye drop distance track karne ka array
    const dropDistance = new Array(ROWS * COLS).fill(0);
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

          const candies: { item: string; sourceRow: number; priorDropDistance: number }[] = [];
          for (let row = segmentBottom; row >= segmentTop; row--) {
            const index = row * COLS + col;
            if (!isEmptyCell(newBoard[index])) {
              candies.push({
                item: newBoard[index],
                sourceRow: row,
                priorDropDistance: dropDistance[index],
              });
            }
            newBoard[index] = '';
            dropDistance[index] = 0;
          }

          candies.forEach((candy, offset) => {
            const targetRow = segmentBottom - offset;
            const targetIndex = targetRow * COLS + col;
            newBoard[targetIndex] = candy.item;
            dropDistance[targetIndex] = Math.max(
              candy.priorDropDistance,
              candy.sourceRow - targetRow,
            );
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
            newBoard[sourceIndex] = '';
            dropDistance[targetIndex] = Math.max(dropDistance[sourceIndex] + 1, 1);
            dropDistance[sourceIndex] = 0;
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
            dropDistance[index] = row - segmentTop + 1;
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

   const prevBoard = [...boardRef.current];

      const anims: Animated.CompositeAnimation[] = [];

      for (let i = 0; i < newBoard.length; i++) {
        if (newBoard[i] && (!prevBoard[i] || newBoard[i] !== prevBoard[i])) {
          if (tileDropAnims[i]) {
            const steps = (typeof dropDistance !== 'undefined' && dropDistance[i]) ? dropDistance[i] : 2;
            const startDistance = -steps * tileSize;

            tileDropAnims[i].setValue(startDistance);

            anims.push(
              Animated.spring(tileDropAnims[i], {
                toValue: 0,
                friction: 7,
                tension: 40,
                velocity: 1.5,
                useNativeDriver: false,
              })
            );
          }
        }
      }

      boardRef.current = newBoard;
      setBoard(newBoard);
    Animated.parallel(anims).start(() => {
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
    });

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
  }, 220); // 320ms ko reduce karke 220ms kiya gaya for instant feedback
};

  const deactivateBooster = () => {
    activeBoosterRef.current = null;
    setActiveBooster(null);
    setHandFirstIndex(null);
  };

  const consumeBooster = (booster: BoosterType) => {
    const nextCounts = {
      ...boosterCountsRef.current,
      [booster]: Math.max(0, boosterCountsRef.current[booster] - 1),
    };
    boosterCountsRef.current = nextCounts;
    setBoosterCounts(nextCounts);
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
    const swappedBoard = [...currentBoard];
    [swappedBoard[firstIndex], swappedBoard[secondIndex]] = [
      swappedBoard[secondIndex],
      swappedBoard[firstIndex],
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
        useNativeDriver: false,
      }),
      Animated.timing(swapPosition, {
        toValue: { x: -dx, y: -dy },
        duration: 180,
        useNativeDriver: false,
      }),
    ]).start(() => {
      clearDrag();
      boardRef.current = swappedBoard;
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

  const executeColorBumperBlast = (bombIndex: number, targetColor: string, otherIndex: number) => {
    isAnimatingRef.current = true;
    setSpinningBombIndex(bombIndex);
    bombSpinAnim.setValue(0);

    Animated.timing(bombSpinAnim, {
      toValue: 1,
      duration: 292,
      useNativeDriver: true,
    }).start();

    soundManager.playBlast();

    const blastBoard = [...boardRef.current];
    const matchedIndices: number[] = [bombIndex];
    const targetIndices: number[] = [];

    blastBoard.forEach((candy, idx) => {
      if (candy === targetColor && !crateRef.current.includes(idx)) {
        matchedIndices.push(idx);
        targetIndices.push(idx);
      }
    });

    const remainingMoves = movesRef.current - 1;
    const generation = targetFlightGeneration.current;
    const finishBlast = () => {
      if (generation !== targetFlightGeneration.current) return;
      setSpinningBombIndex(null);
      applyGravityAndFill(blastBoard, matchedIndices, remainingMoves, [], [], false, true);
    };

    if (targetIndices.length === 0 || !gameRootRef.current || !boardContainerRef.current) {
      triggerBoardBurst(matchedIndices, false);
      finishBlast();
      return;
    }

    setTimeout(() => {
      if (generation !== targetFlightGeneration.current) return;
      setMatchedIndicesState((indices) =>
        indices.includes(bombIndex) ? indices : [...indices, bombIndex],
      );
      triggerBoardBurst([bombIndex], false);
      boardRef.current[bombIndex] = '';
      setBoard((currentBoard) => {
        const nextBoard = [...currentBoard];
        nextBoard[bombIndex] = '';
        return nextBoard;
      });
    }, 292);

    gameRootRef.current.measureInWindow((rootX, rootY) => {
      boardContainerRef.current?.measureInWindow((boardX, boardY) => {
        if (generation !== targetFlightGeneration.current) return;

        const startX =
          boardX - rootX + 6 + (bombIndex % COLS) * tileSize + tileSize / 2;
        const startY =
          boardY - rootY + 6 + Math.floor(bombIndex / COLS) * tileSize + tileSize / 2;
        let landedCount = 0;

        targetIndices.forEach((index, orbIndex) => {
          setTimeout(() => {
            if (generation !== targetFlightGeneration.current) return;

            const targetX =
              boardX - rootX + 6 + (index % COLS) * tileSize + tileSize / 2;
            const targetY =
              boardY - rootY + 6 + Math.floor(index / COLS) * tileSize + tileSize / 2;
            const progress = new Animated.Value(0);
            const id = `color-bomb-orb-${generation}-${Date.now()}-${index}`;
            const color = CANDY_PARTICLE_COLORS[targetColor] || '#FFEA00';

            setColorBombFireballs((orbs) => [
              ...orbs,
              {
                id,
                progress,
                color,
                startX,
                startY,
                targetX,
                targetY,
                angle: Math.atan2(targetY - startY, targetX - startX),
              },
            ]);

            Animated.timing(progress, {
              toValue: 1,
              duration: 400,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }).start(({ finished }) => {
              if (!finished || generation !== targetFlightGeneration.current) return;

              setColorBombFireballs((orbs) => orbs.filter((orb) => orb.id !== id));
              setMatchedIndicesState((indices) =>
                indices.includes(index) ? indices : [...indices, index],
              );
              triggerBoardBurst([index], false);
              boardRef.current[index] = '';
              setBoard((currentBoard) => {
                const nextBoard = [...currentBoard];
                nextBoard[index] = '';
                return nextBoard;
              });
              landedCount += 1;

              if (landedCount === targetIndices.length) finishBlast();
            });
          }, orbIndex * 45);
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
        useNativeDriver: false,
      }),
      Animated.timing(swapPosition, {
        toValue: { x: -dx, y: -dy },
        duration: 180,
        useNativeDriver: false,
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
      swapped[startIndex] = piece2;
      swapped[targetIndex] = piece1;

      const { matched, specialCreations } = getIndicesMatchesWithSpecials(
        swapped,
        crateRef.current,
        [targetIndex, startIndex],
      );
      const isValidMatch = matched.length > 0 && matched.some((i) => i === startIndex || i === targetIndex);

      if (!isValidMatch) {
        soundManager.playInvalid();
        Animated.parallel([
          Animated.timing(dragPosition, { toValue: { x: 0, y: 0 }, duration: 160, useNativeDriver: false }),
          Animated.timing(swapPosition, { toValue: { x: 0, y: 0 }, duration: 160, useNativeDriver: false }),
        ]).start(() => {
          clearDrag();
          isAnimatingRef.current = false;
        });
      } else {
        clearDrag();
        const remainingMoves = movesRef.current - 1;
        boardRef.current = swapped;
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
  const renderBoosterIcon = (booster: BoosterType, fontSize = 26) => {
    if (booster === 'hand') return <Text style={{ fontSize }}>🖐️</Text>;
    if (booster === 'bomb') return <Text style={{ fontSize }}>💣</Text>;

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

  const handleChooseProfilePhoto = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        alert('Allow photo library access to choose a profile picture.');
        return;
      }

      const selection = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (selection.canceled) return;

      const selectedPhoto = selection.assets[0];
      if (!selectedPhoto) {
        throw new Error('The image picker returned no selected photo.');
      }
      const cropSize = Math.min(selectedPhoto.width, selectedPhoto.height);
      if (!Number.isFinite(cropSize) || cropSize <= 0) {
        throw new Error('The selected photo has invalid dimensions.');
      }

      const processedPhoto = await ImageManipulator.manipulateAsync(
        selectedPhoto.uri,
        [
          {
            crop: {
              originX: Math.floor((selectedPhoto.width - cropSize) / 2),
              originY: Math.floor((selectedPhoto.height - cropSize) / 2),
              width: cropSize,
              height: cropSize,
            },
          },
          { resize: { width: 256, height: 256 } },
        ],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      if (!processedPhoto.base64) {
        throw new Error('Could not encode the selected profile photo.');
      }

      const photoUri = `data:image/jpeg;base64,${processedPhoto.base64}`;
      setProfilePhotoUri(photoUri);
      try {
        await AsyncStorage.setItem(PROFILE_PHOTO_STORAGE_KEY, photoUri);
      } catch (error) {
        console.error('Failed to save profile photo:', error);
        alert('Photo selected, but it could not be saved for next time.');
      }
    } catch (error) {
      console.error('Failed to choose profile photo:', error);
      alert('Could not open or process that photo. Please try another one.');
    }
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
            <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 13 }}>🪙 150</Text>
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

          <TouchableOpacity style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }} onPress={() => setActiveModal('earn')}>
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
        <Modal visible={activeModal === 'earn'} transparent animationType="fade">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <View style={{ width: '100%', maxWidth: 320, backgroundColor: '#2B1A3D', borderRadius: 24, padding: 20, alignItems: 'center', borderWidth: 2, borderColor: '#FFB703' }}>
              <Text style={{ color: '#FFBE0B', fontSize: 18, fontWeight: 'bold', marginBottom: 12 }}>🎬 Rewarded Ads Unavailable</Text>
              <Text style={{ color: '#DDD', fontSize: 13, textAlign: 'center', marginBottom: 16 }}>Rewarded video ads are not available in this build.</Text>
              <TouchableOpacity style={{ backgroundColor: '#06D6A0', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 12 }} onPress={() => alert('Rewarded ads are not configured yet. No coins were added.')}>
                <Text style={{ color: '#000', fontWeight: 'bold' }}>Check Ad Availability</Text>
              </TouchableOpacity>
              <TouchableOpacity style={{ marginTop: 14 }} onPress={() => setActiveModal(null)}>
                <Text style={{ color: '#AAA' }}>Close</Text>
              </TouchableOpacity>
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
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: 18 }, (_, index) => (
            <View
              key={`hud-stripe-${index}`}
              style={{
                position: 'absolute',
                left: index * 24 - 18,
                top: -18,
                width: 12,
                height: 110,
                backgroundColor: index % 2 === 0 ? '#FFF8FB' : '#FFB7D0',
                opacity: 0.72,
                transform: [{ rotate: '24deg' }],
              }}
            />
          ))}
        </View>
        <View style={styles.topTableBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to home screen"
            onPress={() => {
              soundManager.playPop();
              activeBoosterRef.current = null;
              setActiveBooster(null);
              setHandFirstIndex(null);
              setScreen("home");
            }}
            style={styles.hudSideButton}
          >
            <View style={styles.hudRoundIcon}>
              <Text style={styles.hudSideIcon}>‹</Text>
            </View>
            <Text style={styles.hudSideLabel}>Back</Text>
          </Pressable>

          <Animated.View
            ref={targetBadgeRef}
            style={[styles.hudPill, styles.targetHudPill, { transform: [{ scale: targetPulse }] }]}
          >
            <View style={styles.hudPillContents}>
              <Text style={styles.hudPillTitle}>Target</Text>
              <View style={styles.targetHudValue}>
                <Text style={styles.targetHudCount}>{targetCount}</Text>
                <Image
                  source={TARGET_ASSETS[(lvlCfg as any).targetType || 'crate']}
                  style={styles.targetHudImage}
                  resizeMode="contain"
                />
              </View>
            </View>
          </Animated.View>

          <View style={[styles.hudPill, styles.metricHudPill]}>
            <Text style={styles.hudPillTitle}>Level</Text>
            <View style={styles.levelHudValue}>
              <Text style={styles.hudStar}>★</Text>
              <Text style={styles.levelHudNumber}>{currentLevel}</Text>
              <Text style={styles.hudStar}>★</Text>
            </View>
          </View>

          <View style={[styles.hudPill, styles.metricHudPill]}>
            <Text style={styles.hudPillTitle}>Moves</Text>
            <Text style={styles.movesHudValue}>{moves}</Text>
          </View>

          <View style={[styles.hudPill, styles.metricHudPill]}>
            <Text style={styles.hudPillTitle}>Score</Text>
            <Animated.View style={[styles.scoreHudValue, { transform: [{ scale: scorePulse }] }]}>
              <Text style={styles.scoreCoin}>🪙</Text>
              <Text style={styles.scoreHudNumber}>{score}</Text>
            </Animated.View>
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={profilePhotoUri ? 'Change profile photo' : 'Add profile photo'}
            activeOpacity={0.75}
            onPress={() => { void handleChooseProfilePhoto(); }}
            style={[styles.hudSideButton, styles.profileHudButton]}
          >
            <View style={styles.hudRoundIcon}>
              {profilePhotoUri ? (
                <Image
                  source={{ uri: profilePhotoUri }}
                  style={styles.profileHudPhoto}
                  resizeMode="cover"
                />
              ) : (
                <Text style={styles.profileHudIcon}>👩‍🦰</Text>
              )}
              <View pointerEvents="none" style={styles.profilePhotoEditBadge}>
                <Text style={styles.profilePhotoEditGlyph}>+</Text>
              </View>
            </View>
            <Text style={styles.hudSideLabel}>Profile</Text>
          </TouchableOpacity>
        </View>
        <View pointerEvents="none" style={styles.hudStripeTrim}>
          {Array.from({ length: 28 }, (_, index) => (
            <View
              key={`hud-trim-${index}`}
              style={[styles.hudTrimStripe, index % 2 === 0 && styles.hudTrimStripeLight]}
            />
          ))}
        </View>
      </View>

      <View style={styles.gameField}>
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
            {shards.map((s, idx) => (
              <View
                key={ `${s.id}_${idx}` }
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: s.x,
                  top: s.y,
                  width: s.size,
                  height: s.size * 0.7,
                  borderRadius: 2,
                  backgroundColor: s.c,
                  transform: [{ rotate: `${s.rot ?? 0}deg` }],
                  zIndex: 999999,
                  elevation: 99,
                }}
              />
            ))}

            {candyShatterChunks.map((chunk) => (
              <View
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
                  opacity: chunk.alpha,
                  shadowColor: chunk.edgeColor,
                  shadowOpacity: 0.65,
                  shadowRadius: 2,
                  elevation: 3,
                  transform: [{ rotate: `${chunk.rot}deg` }, { skewX: `${chunk.skew}deg` }],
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
              </View>
            ))}

             {/* Burst Flash Confetti */}
        {burstDots.map((d) => (
          <View
            key={d.id}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: d.x - tileSize * 0.5,
              top: d.y - tileSize * 0.5,
              width: tileSize,
              height: tileSize,
              zIndex: 999999,
            }}
          >
            <Image
              source={fxConfettiImg}
              style={{ width: tileSize, height: tileSize }}
              resizeMode="contain"
            />
          </View>
        ))}

            {board.map((item, index) => {
              const isMatchedNow = matchedIndicesState.includes(index);
              const isShatteringNow = isMatchedNow && shatteringIndices.includes(index);
              
              return (
                <View
                  key={index}
                  style={[
                    styles.tile,
                    { width: tileSize, height: tileSize },
                    Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none' } as any),
                    handFirstIndex === index && activeBooster === 'hand' && {
                      borderWidth: 2,
                      borderColor: '#FFD700',
                      backgroundColor: 'rgba(255, 215, 0, 0.22)',
                    },
                  ]}
                  {...(Platform.OS === 'web' ? {} : tilePanRespondersRef.current[index].panHandlers)}
                   // @ts-ignore
                  onPointerDown={Platform.OS === 'web' ? (e) => handlePointerDown(e, index) : undefined}
                  onPointerUp={Platform.OS === 'web' ? (e) => handleBoardPointerUp(e, index) : undefined}
                  onTouchStart={Platform.OS !== 'web' ? (e) => handlePointerDown(e, index) : undefined}
                  onTouchMove={Platform.OS === 'web' ? handlePointerMove : undefined}
                >
                  {crateSet.has(index) ? (
                    <Image
                      source={TARGET_ASSETS[(lvlCfg as any).targetType || 'crate']}
                      style={{ width: tileSize * 2.10, height: tileSize * 2.10 }}
                      resizeMode="contain"
                    />
                  ) : item && !isShatteringNow ? (
                    <Animated.View
                      style={[
                        styles.candyClip,
                        { width: tileSize, height: tileSize },
                        isMatchedNow && !isShatteringNow && {
                          transform: [{ scale: 1.28 }],
                          opacity: 0.25,
                        },
                        {
                  transform: [
                    {
                      translateY: tileDropAnims[index] || 0,
                    },
                  ],
                },
                      ]}
                     >
                      {item === 'bomb' || item === 'fish' ? (
                        <Animated.Image
                          source={item === 'fish' ? CANDY_ASSETS.fish : CANDY_ASSETS.bomb}
                          style={[
                            candyImageSize(item),
                            (draggedIndex === index || swapTargetIndex === index) && styles.hiddenCandy,
                           item === 'bomb' ? { transform: [{ rotate: spinInterpolate }] } : null,
                          ]}
                          resizeMode="stretch"
                        />
                      ) : (
                       <Animated.Image
            fadeDuration={0}
            source={CANDY_ASSETS[item as keyof typeof CANDY_ASSETS]}
            style={[
              candyImageSize(item),
              {
                opacity: 1,
              },
            ]}
            resizeMode="stretch"
          />
                      )}
                    </Animated.View>
                  ) : null}
                </View>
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
                : `Tap a cell to use ${activeBooster === 'bomb' ? 'Bomb' : 'Hammer'}`}
            </Text>
          </View>
        )}
        <View style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          flexDirection: "row",
          justifyContent: "space-around",
          alignItems: "center",
          width: "100%",
          zIndex: 15,
          paddingVertical: 10,
          paddingHorizontal: 10,
          backgroundColor: "#F74391",
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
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

      </View>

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
          const translateX = fireball.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [fireball.startX - 14, fireball.targetX - 14],
          });
          const translateY = fireball.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [fireball.startY - 14, fireball.targetY - 14],
          });
          const scale = fireball.progress.interpolate({
            inputRange: [0, 0.2, 0.8, 1],
            outputRange: [0.55, 1.15, 1, 0.7],
          });
          const opacity = fireball.progress.interpolate({
            inputRange: [0, 0.08, 0.85, 1],
            outputRange: [0, 1, 1, 0],
          });
          const trailX = Math.cos(fireball.angle);
          const trailY = Math.sin(fireball.angle);

          return (
            <Animated.View
              key={fireball.id}
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 28,
                height: 28,
                zIndex: 1100,
                elevation: 16,
                opacity,
                transform: [{ translateX }, { translateY }, { scale }],
              }}
            >
              <View
                style={[
                  styles.fireballSpark,
                  {
                    left: 14 - trailX * 13 - 3,
                    top: 14 - trailY * 13 - 3,
                    backgroundColor: fireball.color,
                    shadowColor: fireball.color,
                  },
                ]}
              />
              <View
                style={[
                  styles.fireballSpark,
                  {
                    width: 4,
                    height: 4,
                    left: 14 - trailX * 20 - 2,
                    top: 14 - trailY * 20 - 2,
                    backgroundColor: '#FFFFFF',
                    shadowColor: fireball.color,
                  },
                ]}
              />
              <View
                style={[
                  styles.fireballGlow,
                  { backgroundColor: fireball.color, shadowColor: fireball.color },
                ]}
              >
                <View style={styles.fireballCore} />
              </View>
            </Animated.View>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  cellBurst: { transform: [{ scale: 1.18 }], opacity: 0.85 },
  gameContainer: { flex: 1, backgroundColor: '#42C9F5' },
  kitchenHeader: {
    width: '100%',
    backgroundColor: '#F43C91',
    paddingTop: 8,
    paddingBottom: 8,
    borderRadius: 18,
    borderBottomWidth: 0,
    overflow: 'hidden',
    elevation: 7,
  },
  hudStripeTrim: {
    height: 7,
    width: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: '#F52D8B',
  },
  hudTrimStripe: {
    width: 14,
    height: 16,
    backgroundColor: '#F52D8B',
    borderRightWidth: 1,
    borderColor: '#FCA4C6',
    transform: [{ skewX: '-35deg' }],
  },
  hudTrimStripeLight: { backgroundColor: '#FFF3F8' },
  topTableBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 3,
  },
  hudSideButton: {
    width: 54,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileHudButton: {
    width: 60,
  },
  hudRoundIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#EC2581',
    borderWidth: 2.5,
    borderColor: '#FFE783',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  hudSideIcon: { color: '#FFF', fontSize: 32, fontWeight: '900', lineHeight: 34, marginTop: -4 },
  profileHudIcon: { color: '#FFF', fontSize: 25, fontWeight: '900' },
  profileHudPhoto: { width: 40, height: 40, borderRadius: 20 },
  profilePhotoEditBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: '#FFD447',
    borderWidth: 1.5,
    borderColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  profilePhotoEditGlyph: { color: '#573A32', fontSize: 9, fontWeight: '900', lineHeight: 10 },
  hudSideLabel: { color: '#FFF', fontSize: 9, fontWeight: '900', marginTop: 3, textShadowColor: '#A52B5A', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
  hudPill: {
    flex: 1,
    minWidth: 0,
    minHeight: 62,
    marginHorizontal: 1,
    paddingHorizontal: 3,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFF0C8',
    borderWidth: 1.5,
    borderColor: '#F7A5C3',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#9B315A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  targetHudPill: { flex: 1.15 },
  hudPillContents: { alignItems: 'center', justifyContent: 'center' },
  hudPillTitle: { color: '#8A5E50', fontSize: 9, fontWeight: '900', lineHeight: 12 },
  targetHudValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  targetHudCount: { color: '#3D2930', fontSize: 15, fontWeight: '900', marginRight: 2 },
  targetHudImage: { width: 28, height: 28 },
  metricHudPill: {},
  levelHudValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  hudStar: { color: '#E9A900', fontSize: 10, fontWeight: '900' },
  levelHudNumber: { color: '#573A32', fontSize: 16, fontWeight: '900', marginHorizontal: 2 },
  movesHudValue: { color: '#D8194B', fontSize: 18, fontWeight: '900', lineHeight: 22 },
  scoreHudValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  scoreCoin: { fontSize: 11, marginRight: 1 },
  scoreHudNumber: { color: '#7A4A16', fontSize: 11, fontWeight: '900' },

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

  fireballGlow: {
    position: 'absolute',
    left: 3,
    top: 3,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 12,
  },
  fireballCore: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  fireballSpark: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    opacity: 0.9,
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 8,
  },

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