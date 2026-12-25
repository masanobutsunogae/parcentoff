// GameScreen.tsx（src/app/(tabs)/game.tsx）
import { BuddyCharacter } from '@/components/BuddyCharacter';
import {
  AVATAR_ITEMS,
  AvatarCategory,
  AvatarItem,
  useAvatar,
} from '@/context/AvatarContext';
import { usePoints } from '@/context/PointContext';
import { useEffect, useMemo, useState } from 'react';
import {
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

export default function GameScreen() {
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;

  const { points, spendPoints } = usePoints();
  const { selection, ownedIds, unlockAndSelectItem, selectItem } = useAvatar();

  const [activeTab, setActiveTab] = useState<AvatarCategory>('buddy');
  const [confirmItem, setConfirmItem] = useState<AvatarItem | null>(null);
  const [eatTrigger, setEatTrigger] = useState(0);
  const [isPurchasing, setIsPurchasing] = useState(false);

  // Firestore の onSnapshot が一瞬古い配列を返しても「購入済み」表示を落とさないためのローカル保持
  const [localOwnedIds, setLocalOwnedIds] = useState<string[]>(ownedIds);

  useEffect(() => {
    setLocalOwnedIds((prev) => Array.from(new Set([...prev, ...ownedIds])));
  }, [ownedIds]);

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
            if (selection.snackId) {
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
                <Image
                  source={currentBuddy.image}
                  style={styles.stageBuddyImage}
                  resizeMode="contain"
                />
                {currentAccessory &&
                  (currentAccessory.image ? (
                    <Image
                      source={currentAccessory.image}
                      style={styles.stageAccessoryImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text style={styles.stageAccessoryEmoji}>
                      {currentAccessory.emoji}
                    </Text>
                  ))}
                {currentSnack &&
                  (currentSnack.image ? (
                    <Image
                      source={currentSnack.image}
                      style={styles.stageSnackImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <Text style={styles.stageSnackEmoji}>
                      {currentSnack.emoji}
                    </Text>
                  ))}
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
  stageBuddyImage: {
    width: 168,
    height: 168,
  },
  stageAccessoryImage: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 48,
    height: 48,
  },
  stageAccessoryEmoji: {
    position: 'absolute',
    top: 4,
    right: 8,
    fontSize: 32,
  },
  stageSnackImage: {
    position: 'absolute',
    bottom: 8,
    left: 4,
    width: 44,
    height: 44,
  },
  stageSnackEmoji: {
    position: 'absolute',
    bottom: 8,
    left: 8,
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
