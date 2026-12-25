// GameScreen.tsx（src/app/(tabs)/game.tsx）
import { BuddyCharacter } from '@/components/BuddyCharacter';
import {
  AVATAR_ITEMS,
  AvatarCategory,
  AvatarItem,
  useAvatar,
} from '@/context/AvatarContext';
import { usePoints } from '@/context/PointContext';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const CATEGORY_TABS: { key: AvatarCategory; label: string }[] = [
  { key: 'buddy', label: 'おともだち' },
  { key: 'accessory', label: '雑貨' },
  { key: 'snack', label: 'おやつ' },
  { key: 'bg', label: 'はいけい' },
];

type SnackOffset = {
  /** おやつの待機位置（stageBuddyWrap 左下基準） */
  left: number;
  bottom: number;
  /** もぐもぐ演出で移動する量（右上方向なら X はプラス、Y はマイナス） */
  eatToX: number;
  eatToY: number;
};

type HeadAccessoryOffset = {
  /** かぶりもの：頭の上（top を大きくすると下、left を大きくすると右） */
  top: number;
  left: number;
  rotate?: string;
};

type SideAccessoryOffset = {
  /** かご等：キャラの横・足元寄り */
  bottom: number;
  right: number;
  rotate?: string;
};

type BuddyOffset = {
  snack: SnackOffset;
  headAccessory: {
    ribbon: HeadAccessoryOffset;
    hat: HeadAccessoryOffset;
    other: HeadAccessoryOffset;
  };
  sideAccessory: SideAccessoryOffset;
};

const DEFAULT_BUDDY_OFFSET: BuddyOffset = {
  snack: { left: 6, bottom: 14, eatToX: 52, eatToY: -50 },
  headAccessory: {
    ribbon: { top: 20, left: 62, rotate: '0deg' },
    hat: { top: 14, left: 62, rotate: '0deg' },
    other: { top: 16, left: 62, rotate: '0deg' },
  },
  sideAccessory: { bottom: 6, right: -4, rotate: '0deg' },
};

// 168x168 の stageBuddyWrap 基準（リボン・帽子を全体的に下へ調整済み）
const BUDDY_OFFSETS: Record<string, BuddyOffset> = {
  ponta: {
    snack: { left: 6, bottom: 14, eatToX: 73, eatToY: -64 },
    headAccessory: {
      ribbon: { top: 15, left: 52, rotate: '-10deg' },
      hat: { top: 6, left: 52, rotate: '-10deg' },
      other: { top:-4, left: 68, rotate: '-5deg' },
    },
    sideAccessory: { bottom: 6, right: -2, rotate: '0deg' },
  },
  // たま：頭がやや左寄りなので left を少し小さく
  tama: {
    snack: { left: 6, bottom: 14, eatToX: 58, eatToY: -64 },
    headAccessory: {
      ribbon: { top: 20, left: 30, rotate: '-4deg' },
      hat: { top: 5, left: 58, rotate: '-4deg' },
      other: { top: -4, left: 58, rotate: '0deg' },
    },
    sideAccessory: { bottom: 6, right: -6, rotate: '0deg' },
  },
  // もこ：長い耳があるので、リボン・帽子とも耳の付け根付近まで下げる
  moko: {
    snack: { left: 6, bottom: 14, eatToX: 50, eatToY: -49 },
    headAccessory: {
      ribbon: { top: 34, left: 82, rotate: '20deg' },
      hat: { top: 19, left: 62, rotate: '0deg' },
      other: { top: 10, left: 62, rotate: '0deg' },
    },
    sideAccessory: { bottom: 6, right: -2, rotate: '0deg' },
  },
  // くまきち：右手を上げているので、頭はやや左
  kumakichi: {
    snack: { left: 6, bottom: 14, eatToX: 60, eatToY: -65 },
    headAccessory: {
      ribbon: { top: 8, left: 22, rotate: '-40deg' },
      hat: { top: -8, left: 52, rotate: '-10deg' },
      other: { top: -14, left: 52, rotate: '-10deg' },
    },
    sideAccessory: { bottom: 6, right: -6, rotate: '0deg' },
  },
  // ペンタ：丸い頭にしっかり乗るように下げる
  penta: {
    snack: { left: 6, bottom: 14, eatToX: 54, eatToY: -75 },
    headAccessory: {
      ribbon: { top: 8, left: 80, rotate: '0deg' },
      hat: { top: -10, left: 60, rotate: '0deg' },
      other: { top: -10, left: 62, rotate: '0deg' },
    },
    sideAccessory: { bottom: 6, right: 0, rotate: '0deg' },
  },
};

/** id が 'buddy_penta' のように違っていても、名前でも確実に拾う */
function resolveBuddyOffset(buddy: AvatarItem): BuddyOffset {
  // 1) id 完全一致
  if (BUDDY_OFFSETS[buddy.id]) {
    return BUDDY_OFFSETS[buddy.id];
  }

  // 2) id 部分一致 または 名前一致
  const key = `${buddy.id} ${buddy.name}`.toLowerCase();
  if (key.includes('penta') || key.includes('ペンタ')) return BUDDY_OFFSETS.penta;
  if (key.includes('tama') || key.includes('たま')) return BUDDY_OFFSETS.tama;
  if (key.includes('moko') || key.includes('もこ')) return BUDDY_OFFSETS.moko;
  if (key.includes('kuma') || key.includes('くま')) return BUDDY_OFFSETS.kumakichi;
  if (key.includes('ponta') || key.includes('ぽんた')) return BUDDY_OFFSETS.ponta;

  return DEFAULT_BUDDY_OFFSET;
}

export default function GameScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;

  const { points, spendPoints } = usePoints();
  const { selection, ownedIds, unlockAndSelectItem, selectItem } = useAvatar();

  const [activeTab, setActiveTab] = useState<AvatarCategory>('buddy');
  const [confirmItem, setConfirmItem] = useState<AvatarItem | null>(null);
  const [eatTrigger, setEatTrigger] = useState(0);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isEating, setIsEating] = useState(false);
  const [eatText, setEatText] = useState('もぐもぐ…♡');

  const buddyBounce = useRef(new Animated.Value(0)).current;
  const buddySquashX = useRef(new Animated.Value(1)).current;
  const buddySquashY = useRef(new Animated.Value(1)).current;
  const buddyTilt = useRef(new Animated.Value(0)).current;
  const snackEatAnim = useRef(new Animated.Value(0)).current;
  const snackBiteScale = useRef(new Animated.Value(1)).current;

  // Firestore の onSnapshot が一瞬古い配列を返しても「購入済み」表示を落とさないためのローカル保持
  const [localOwnedIds, setLocalOwnedIds] = useState<string[]>(ownedIds);

  useEffect(() => {
    setLocalOwnedIds((prev) => Array.from(new Set([...prev, ...ownedIds])));
  }, [ownedIds]);

  useEffect(() => {
    if (eatTrigger === 0) return;

    setIsEating(true);
    setEatText('もぐもぐ…♡');
    buddyBounce.setValue(0);
    buddySquashX.setValue(1);
    buddySquashY.setValue(1);
    buddyTilt.setValue(0);
    snackEatAnim.setValue(0);
    snackBiteScale.setValue(1);

    Animated.sequence([
      // ① おやつが口元へ飛んでくる（キャラはちょっと嬉しそうに跳ねる）
      Animated.parallel([
        Animated.timing(snackEatAnim, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(buddyBounce, {
            toValue: -8,
            duration: 140,
            useNativeDriver: true,
          }),
          Animated.timing(buddyBounce, {
            toValue: 0,
            duration: 140,
            useNativeDriver: true,
          }),
        ]),
      ]),
      // ② 口元で3回もぐもぐ（噛むたびにキャラがぷにゅっと揺れ、おやつが小さくなる）
      Animated.parallel([
        Animated.sequence([
          // 1噛み目
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 0.92,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 1.07,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddyTilt, {
              toValue: -1,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 1.03,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 0.98,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddyTilt, {
              toValue: 1,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
          // 2噛み目
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 0.92,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 1.07,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddyTilt, {
              toValue: -1,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 1.03,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 0.98,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddyTilt, {
              toValue: 1,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
          // 3噛み目
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 0.94,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 1.05,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddyTilt, {
              toValue: 0,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(buddySquashY, {
              toValue: 1,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.timing(buddySquashX, {
              toValue: 1,
              duration: 110,
              useNativeDriver: true,
            }),
          ]),
        ]),
        // おやつがかじられて段階的に小さくなる
        Animated.sequence([
          Animated.timing(snackBiteScale, {
            toValue: 0.72,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.delay(40),
          Animated.timing(snackBiteScale, {
            toValue: 0.42,
            duration: 180,
            useNativeDriver: true,
          }),
          Animated.delay(40),
          Animated.timing(snackBiteScale, {
            toValue: 0.0,
            duration: 220,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start(() => {
      // ③ 完食！「おいしい！」でピョンと跳ねる
      setEatText('おいしい！✨');
      Animated.sequence([
        Animated.timing(buddyBounce, {
          toValue: -12,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(buddyBounce, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.delay(350),
      ]).start(() => {
        snackEatAnim.setValue(0);
        snackBiteScale.setValue(1);
        setIsEating(false);
      });
    });
  }, [
    eatTrigger,
    buddyBounce,
    buddySquashX,
    buddySquashY,
    buddyTilt,
    snackEatAnim,
    snackBiteScale,
  ]);

  const ownedSet = useMemo(
    () => new Set([...ownedIds, ...localOwnedIds]),
    [ownedIds, localOwnedIds]
  );

  const currentBuddy =
    AVATAR_ITEMS.find((i) => i.id === selection.buddyId) ?? AVATAR_ITEMS[0];
  const currentBg = AVATAR_ITEMS.find((i) => i.id === selection.bgId);
  const currentAccessory = selection.accessoryId
    ? AVATAR_ITEMS.find((i) => i.id === selection.accessoryId)
    : undefined;
  const currentSnack = selection.snackId
    ? AVATAR_ITEMS.find((i) => i.id === selection.snackId)
    : undefined;

  const buddyOffset = resolveBuddyOffset(currentBuddy);
  const snackOffset = buddyOffset.snack;

  const accessoryKey = currentAccessory
    ? `${currentAccessory.id} ${currentAccessory.name}`
    : '';

  // 「かご」「カゴ」「バスケット」「バッグ」など横・足元に置く雑貨
  const isSideAccessory = currentAccessory
    ? /かご|カゴ|バスケット|バッグ|basket|bag/i.test(accessoryKey)
    : false;

  // かぶりものの中で「リボン」か「帽子」か「その他」を判定
  const headAccessoryType: 'ribbon' | 'hat' | 'other' =
    /リボン|りぼん|ribbon|bow/i.test(accessoryKey)
      ? 'ribbon'
      : /帽子|ぼうし|キャップ|ハット|ベレー|hat|cap|beret/i.test(accessoryKey)
        ? 'hat'
        : 'other';

  const headOffset = buddyOffset.headAccessory[headAccessoryType];

  // どのキャラ・雑貨・座標が使われているか確認用（調整が終わったら削除OK）
  console.log('[AvatarOffset]', {
    buddyId: currentBuddy.id,
    buddyName: currentBuddy.name,
    accId: currentAccessory?.id,
    accName: currentAccessory?.name,
    isSideAccessory,
    headAccessoryType,
    snackOffset,
  });

  const accessoryStyle = isSideAccessory
    ? {
        top: undefined,
        left: undefined,
        bottom: buddyOffset.sideAccessory.bottom,
        right: buddyOffset.sideAccessory.right,
        transform: [{ rotate: buddyOffset.sideAccessory.rotate ?? '0deg' }],
        zIndex: 3,
      }
    : {
        bottom: undefined,
        right: undefined,
        top: headOffset.top,
        left: headOffset.left,
        transform: [{ rotate: headOffset.rotate ?? '0deg' }],
        zIndex: 3,
      };

  const isSelected = (item: AvatarItem) => {
    switch (item.category) {
      case 'buddy':
        return selection.buddyId === item.id;
      case 'accessory':
        return selection.accessoryId === item.id;
      case 'snack':
        return selection.snackId === item.id;
      case 'bg':
        return selection.bgId === item.id;
    }
  };

  const handlePressItem = (item: AvatarItem) => {
    if (ownedSet.has(item.id)) {
      selectItem(item);
      return;
    }
    setConfirmItem(item);
  };

  const handleConfirmPurchase = () => {
    if (!confirmItem || isPurchasing) return;

    if (ownedSet.has(confirmItem.id)) {
      selectItem(confirmItem);
      setConfirmItem(null);
      return;
    }

    if (points < confirmItem.cost) {
      return;
    }

    setIsPurchasing(true);
    try {
      const success = spendPoints(confirmItem.cost);
      if (success) {
        setLocalOwnedIds((prev) => Array.from(new Set([...prev, confirmItem.id])));
        unlockAndSelectItem(confirmItem);
      }
    } finally {
      setConfirmItem(null);
      setIsPurchasing(false);
    }
  };

  const filteredItems = AVATAR_ITEMS.filter((item) => item.category === activeTab);
  const canAfford = confirmItem ? points >= confirmItem.cost : false;
  const actionWord = confirmItem?.category === 'buddy' ? 'お迎え' : '交換';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingBottom: 96 + bottomInset },
        ]}
      >
        {/* ① 左右いっぱいの「おへやステージ」（タップでおやつをもぐもぐ） */}
        <TouchableOpacity
          activeOpacity={0.95}
          onPress={() => {
            if (selection.snackId && !isEating) {
              setEatTrigger((prev) => prev + 1);
            }
          }}
          style={[
            styles.stageCard,
            { backgroundColor: currentBg?.colorHex ?? '#FFF8E7' },
          ]}
        >
          {/* 背景に画像が設定されていれば表示 */}
          {currentBg?.image && (
            <Image
              source={currentBg.image}
              style={styles.stageBgImage}
              resizeMode="cover"
            />
          )}

          {/* 左上：おともだち名タグ */}
          <View style={styles.nameTag}>
            <Text style={styles.nameTagText}>{currentBuddy.name}</Text>
          </View>

          {/* 右上：おやつ装備中のタップヒント */}
          {currentSnack && (
            <View style={styles.snackTag}>
              {currentSnack.image ? (
                <Image
                  source={currentSnack.image}
                  style={styles.snackTagIcon}
                  resizeMode="contain"
                />
              ) : (
                <Text style={styles.snackTagEmoji}>{currentSnack.emoji}</Text>
              )}
              <Text style={styles.snackTagText}>タップでもぐもぐ</Text>
            </View>
          )}

          {/* 床（地面）エリア */}
          {!currentBg?.image && <View style={styles.stageFloor} />}

          {/* 全身キャラクター＋雑貨・おやつ */}
          <View style={styles.stageCharacterRow}>
            {currentBuddy.image ? (
              <View style={styles.stageBuddyWrap}>
                {isEating && (
                  <View style={styles.eatBubble}>
                    <Text style={styles.eatBubbleText}>{eatText}</Text>
                  </View>
                )}

                {/* キャラ＋かぶりもの雑貨（跳ねたり傾いたりする動きを追従） */}
                <Animated.View
                  style={{
                    width: 168,
                    height: 168,
                    zIndex: 1,
                    transform: [
                      { translateY: buddyBounce },
                      { scaleX: buddySquashX },
                      { scaleY: buddySquashY },
                      {
                        rotate: buddyTilt.interpolate({
                          inputRange: [-1, 1],
                          outputRange: ['-4deg', '4deg'],
                        }),
                      },
                    ],
                  }}
                >
                  <Image
                    source={currentBuddy.image}
                    style={styles.stageBuddyImage}
                    resizeMode="contain"
                  />

                  {/* かぶりものはキャラに追従 */}
                  {currentAccessory && !isSideAccessory &&
                    (currentAccessory.image ? (
                      <Image
                        source={currentAccessory.image}
                        style={[styles.stageAccessoryImage, accessoryStyle]}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text style={[styles.stageAccessoryEmoji, accessoryStyle]}>
                        {currentAccessory.emoji || '🎀'}
                      </Text>
                    ))}
                </Animated.View>

                {/* かご・バッグ系は床付近（キャラの横）に固定表示 */}
                {currentAccessory && isSideAccessory &&
                  (currentAccessory.image ? (
                    <Image
                      source={currentAccessory.image}
                      style={[styles.stageAccessoryImage, accessoryStyle]}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text style={[styles.stageAccessoryEmoji, accessoryStyle]}>
                      {currentAccessory.emoji || '🧺'}
                    </Text>
                  ))}

                {/* おやつレイヤー */}
                {currentSnack && (
                  <Animated.View
                    style={[
                      styles.stageSnackWrap,
                      {
                        left: snackOffset.left,
                        bottom: snackOffset.bottom,
                        zIndex: 4,
                        opacity: snackBiteScale.interpolate({
                          inputRange: [0, 0.15, 1],
                          outputRange: [0, 1, 1],
                        }),
                        transform: [
                          {
                            translateX: snackEatAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, snackOffset.eatToX],
                            }),
                          },
                          {
                            translateY: snackEatAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, snackOffset.eatToY],
                            }),
                          },
                          { scale: snackBiteScale },
                        ],
                      },
                    ]}
                  >
                    {currentSnack.image ? (
                      <Image
                        source={currentSnack.image}
                        style={styles.stageSnackImage}
                        resizeMode="contain"
                      />
                    ) : (
                      <Text style={styles.stageSnackEmoji}>
                        {currentSnack.emoji || '🍪'}
                      </Text>
                    )}
                  </Animated.View>
                )}
              </View>
            ) : (
              <BuddyCharacter
                buddyId={selection.buddyId}
                accessoryId={selection.accessoryId}
                snackId={selection.snackId}
                size={168}
                animated
                eatTrigger={eatTrigger}
              />
            )}
          </View>
        </TouchableOpacity>

        {/* ② ステージの下：保有エコポイントのみ */}
        <View style={styles.statsCard}>
          <View style={styles.pointRow}>
            <Text style={styles.pointLabel}>保有エコポイント</Text>
            <Text key={points} style={styles.pointValue}>
              {points.toLocaleString()} pt
            </Text>
          </View>
        </View>

        <Text style={styles.hintText}>
          おともだち・雑貨・おやつ・はいけいを組み合わせて、マイページや投稿アイコンをおめかしできます。
        </Text>

        {/* ③ カテゴリ切り替えタブ */}
        <View style={styles.tabRow}>
          {CATEGORY_TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabButton, active && styles.tabButtonActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ④ アイテム一覧グリッド */}
        <View style={styles.grid}>
          {filteredItems.map((item) => {
            const owned = ownedSet.has(item.id);
            const selected = isSelected(item);
            const badgeLabel = selected
              ? 'おめかし中'
              : owned
                ? '購入済み'
                : `${item.cost} pt`;

            return (
              <TouchableOpacity
                key={`${activeTab}-${item.id}-${owned ? '1' : '0'}-${selected ? '1' : '0'}`}
                style={[
                  styles.itemCard,
                  selected && styles.itemCardSelected,
                ]}
                onPress={() => handlePressItem(item)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.previewCircle,
                    item.colorHex ? { backgroundColor: item.colorHex } : null,
                  ]}
                >
                  {item.image ? (
                    <Image
                      source={item.image}
                      style={
                        item.category === 'bg'
                          ? styles.itemBgImage
                          : styles.itemImage
                      }
                      resizeMode={item.category === 'bg' ? 'cover' : 'contain'}
                    />
                  ) : (
                    <Text style={styles.itemEmoji}>{item.emoji}</Text>
                  )}
                </View>

                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemDesc} numberOfLines={2}>
                  {item.description}
                </Text>

                <View
                  style={[
                    styles.statusBadge,
                    selected
                      ? styles.statusSelected
                      : owned
                        ? styles.statusOwned
                        : styles.statusLocked,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      selected && styles.statusTextSelected,
                      owned && !selected && styles.statusTextOwned,
                    ]}
                  >
                    {badgeLabel}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* 購入・交換確認モーダル */}
      <Modal
        visible={confirmItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmItem(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {confirmItem && (
              <>
                <View
                  style={[
                    styles.modalPreview,
                    confirmItem.colorHex
                      ? { backgroundColor: confirmItem.colorHex }
                      : null,
                  ]}
                >
                  {confirmItem.image ? (
                    <Image
                      source={confirmItem.image}
                      style={
                        confirmItem.category === 'bg'
                          ? styles.modalBgImage
                          : styles.modalImage
                      }
                      resizeMode={
                        confirmItem.category === 'bg' ? 'cover' : 'contain'
                      }
                    />
                  ) : (
                    <Text style={styles.modalEmoji}>{confirmItem.emoji}</Text>
                  )}
                </View>

                <Text style={styles.modalTitle}>
                  {canAfford
                    ? `${confirmItem.name}を${actionWord}しますか？`
                    : 'エコポイントがもう少しです'}
                </Text>

                <Text style={styles.modalMessage}>
                  {canAfford
                    ? `${confirmItem.cost} エコポイントを使ってアイコンに設定します。\n（残り：${(points - confirmItem.cost).toLocaleString()} pt）`
                    : `「${confirmItem.name}」には ${confirmItem.cost} pt 必要です。\n見切り品情報の投稿や活用でエコポイントを貯めましょう！`}
                </Text>

                <View style={styles.modalButtonRow}>
                  <TouchableOpacity
                    style={styles.modalCancelButton}
                    onPress={() => setConfirmItem(null)}
                  >
                    <Text style={styles.modalCancelText}>
                      {canAfford ? 'やめる' : '閉じる'}
                    </Text>
                  </TouchableOpacity>

                  {canAfford && (
                    <TouchableOpacity
                      style={styles.modalConfirmButton}
                      onPress={handleConfirmPurchase}
                      disabled={isPurchasing}
                    >
                      <Text style={styles.modalConfirmText}>
                        {actionWord}する
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  container: {
    padding: 16,
  },
  stageCard: {
    width: '100%',
    height: 230,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#EADBC8',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 18,
    position: 'relative',
  },
  stageBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    zIndex: 0,
  },
  nameTag: {
    position: 'absolute',
    top: 12,
    left: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EADBC8',
    zIndex: 2,
  },
  nameTagText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4A3B2C',
  },
  snackTag: {
    position: 'absolute',
    top: 12,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EADBC8',
    zIndex: 2,
  },
  snackTagIcon: {
    width: 16,
    height: 16,
  },
  snackTagEmoji: {
    fontSize: 13,
  },
  snackTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#7A5C38',
  },
  stageFloor: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 54,
    backgroundColor: 'rgba(255, 255, 255, 0.48)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(210, 190, 165, 0.35)',
  },
  stageCharacterRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    zIndex: 1,
  },
  stageBuddyWrap: {
    width: 168,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  eatBubble: {
    position: 'absolute',
    top: -18,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EADBC8',
    zIndex: 10,
  },
  eatBubbleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7A5C38',
  },
  stageBuddyImage: {
    width: 168,
    height: 168,
  },
  stageAccessoryImage: {
    position: 'absolute',
    width: 44,
    height: 44,
  },
  stageAccessoryEmoji: {
    position: 'absolute',
    fontSize: 30,
  },
  stageSnackWrap: {
    position: 'absolute',
    bottom: 14,
    left: 6,
  },
  stageSnackImage: {
    width: 44,
    height: 44,
  },
  stageSnackEmoji: {
    fontSize: 28,
  },
  statsCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EFE6D8',
  },
  pointRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FFF5E4',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  pointLabel: {
    fontSize: 13,
    color: '#7A5C38',
    fontWeight: '600',
  },
  pointValue: {
    fontSize: 19,
    color: '#D97706',
    fontWeight: '700',
  },
  hintText: {
    fontSize: 12,
    color: '#6B6257',
    marginTop: 12,
    marginBottom: 14,
    lineHeight: 18,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#EFEAE1',
    borderRadius: 12,
    padding: 4,
    marginBottom: 14,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 9,
  },
  tabButtonActive: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#786E62',
  },
  tabTextActive: {
    color: '#2F5D50',
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  itemCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#EFE6D8',
  },
  itemCardSelected: {
    borderColor: '#4A8B71',
    backgroundColor: '#F4FBF7',
  },
  previewCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FAF5EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  itemImage: {
    width: 58,
    height: 58,
  },
  itemBgImage: {
    width: '100%',
    height: '100%',
  },
  itemEmoji: {
    fontSize: 32,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#3A3228',
    marginBottom: 4,
  },
  itemDesc: {
    fontSize: 11,
    color: '#7A7065',
    textAlign: 'center',
    lineHeight: 15,
    minHeight: 30,
    marginBottom: 10,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  statusSelected: {
    backgroundColor: '#4A8B71',
  },
  statusOwned: {
    backgroundColor: '#EFE6D8',
  },
  statusLocked: {
    backgroundColor: '#FFF3DC',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#5C4D3C',
  },
  statusTextSelected: {
    color: '#FFFFFF',
  },
  statusTextOwned: {
    color: '#3A3228',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
  },
  modalPreview: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#FAF5EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    overflow: 'hidden',
  },
  modalImage: {
    width: 72,
    height: 72,
  },
  modalBgImage: {
    width: '100%',
    height: '100%',
  },
  modalEmoji: {
    fontSize: 38,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#3A3228',
    textAlign: 'center',
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 13,
    color: '#6B6257',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  modalButtonRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalCancelButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#EFEAE1',
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#5C4D3C',
  },
  modalConfirmButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#4A8B71',
    alignItems: 'center',
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});