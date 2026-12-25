// src/context/AvatarContext.tsx
// src/context/AvatarContext.tsx

import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ImageSourcePropType } from 'react-native';
import { auth, db } from '../../firebaseConfig';

export type AvatarCategory = 'buddy' | 'accessory' | 'snack' | 'bg';

export interface AvatarItem {
  id: string;
  category: AvatarCategory;
  name: string;
  description: string;
  cost: number; // 必要エコポイント（0は初期所持）
  emoji: string; // 画像未設定時のフォールバック用
  image?: ImageSourcePropType; // 画像差し替え用
  colorHex?: string; // 背景カテゴリ用カラーコード
}

export interface AvatarSelection {
  buddyId: string;
  accessoryId: string | null;
  snackId: string | null;
  bgId: string;
}

export const AVATAR_ITEMS: AvatarItem[] = [
  // ==================== おともだち（5人・画像差し込み） ====================
  {
    id: 'buddy_ponta',
    category: 'buddy',
    name: 'ぽんた',
    description: 'のんびりやの柴犬。おやつが大好き！',
    cost: 0,
    emoji: '🐕',
    image: require('../../assets/images/buddies/ponta.png'),
    colorHex: '#FFF3DC',
  },
  {
    id: 'buddy_tama',
    category: 'buddy',
    name: 'たま',
    description: '気まぐれだけど優しい三毛猫。日向ぼっこが得意。',
    cost: 100,
    emoji: '🐱',
    image: require('../../assets/images/buddies/tama.png'),
    colorHex: '#FBF0E8',
  },
  {
    id: 'buddy_moko',
    category: 'buddy',
    name: 'もこ',
    description: 'ちょこまか動く白いうさぎ。クローバー集めが趣味。',
    cost: 200,
    emoji: '🐰',
    image: require('../../assets/images/buddies/moko.png'),
    colorHex: '#FDF2F4',
  },
  {
    id: 'buddy_kumakichi',
    category: 'buddy',
    name: 'くまきち',
    description: 'くいしんぼうな子グマ。どんぐりを集めてるよ。',
    cost: 300,
    emoji: '🐻',
    image: require('../../assets/images/buddies/kumakichi.png'),
    colorHex: '#F6EDE2',
  },
  {
    id: 'buddy_penta',
    category: 'buddy',
    name: 'ペンタ',
    description: 'お散歩が大好きなペンギンの赤ちゃん。',
    cost: 500,
    emoji: '🐧',
    image: require('../../assets/images/buddies/penta.png'),
    colorHex: '#EAF3FA',
  },

  // ==================== 雑貨（身につけるもの） ====================
  { id: 'acc_ribbon', category: 'accessory', name: 'チェックのリボン', description: 'お出かけ気分が上がる赤いリボン', cost: 60, emoji: '🎀' },
  { id: 'acc_basket', category: 'accessory', name: 'お買い物かご', description: 'エコバッグいらずの編みかご', cost: 80, emoji: '🧺' },
  { id: 'acc_hat', category: 'accessory', name: '麦わら帽子', description: 'マルシェへ行く日の定番', cost: 120, emoji: '👒' },
  { id: 'acc_apron', category: 'accessory', name: '王冠ブローチ', description: '節約達人のしるし', cost: 250, emoji: '👑' },

  // ==================== おやつ・小物 ====================
  { id: 'snack_onigiri', category: 'snack', name: '塩むすび', description: 'ほっと一息つく定番おやつ', cost: 50, emoji: '🍙' },
  { id: 'snack_apple', category: 'snack', name: '旬のりんご', description: 'シャキッと甘いおつとめ品', cost: 70, emoji: '🍎' },
  { id: 'snack_pudding', category: 'snack', name: '手作りプリン', description: '家事の合間のごほうび', cost: 110, emoji: '🍮' },
  { id: 'snack_tea', category: 'snack', name: 'ほっこりお茶', description: 'お気に入りの湯呑みセット', cost: 150, emoji: '🍵' },

  // ==================== はいけい（背景色） ====================
  { id: 'bg_cream', category: 'bg', name: 'きなり', description: 'やさしいナチュラルカラー', cost: 0, emoji: '🌼', colorHex: '#FFF8E7' },
  { id: 'bg_mint', category: 'bg', name: 'わかくさ', description: 'すっきり爽やかなミント色', cost: 50, emoji: '🌿', colorHex: '#E6F5EC' },
  { id: 'bg_peach', category: 'bg', name: 'ももいろ', description: 'あたたかみのあるピンク', cost: 80, emoji: '🍑', colorHex: '#FCEBE9' },
  { id: 'bg_sky', category: 'bg', name: 'そらいろ', description: '晴れた日の朝のブルー', cost: 100, emoji: '☁️', colorHex: '#E8F3FC' },
{
    id: 'bg_living',
    category: 'bg',
    name: '陽だまりリビング',
    description: 'やさしい日差しが差し込むあたたかいお部屋',
    emoji: '🛋️',
    cost: 150,
    colorHex: '#F5EFE6',
    image: require('../../assets/images/bg/living.jpeg'),
  },
  {
    id: 'bg_beach',
    category: 'bg',
    name: 'きらきら海辺',
    description: '透き通った青い海とさわやかな砂浜',
    emoji: '🏖️',
    cost: 200,
    colorHex: '#E0F7FA',
    image: require('../../assets/images/bg/beach.jpeg'),
  },
  {
    id: 'bg_park',
    category: 'bg',
    name: 'ひだまり公園',
    description: 'お花と木陰が気持ちいい晴れた公園',
    emoji: '🌳',
    cost: 150,
    colorHex: '#E8F5E9',
    image: require('../../assets/images/bg/park.jpeg'),
  },
  {
    id: 'bg_cafe',
    category: 'bg',
    name: '街角カフェ',
    description: 'パンと木のテーブルがある落ち着いたカフェ',
    emoji: '☕',
    cost: 200,
    colorHex: '#EFEBE9',
    image: require('../../assets/images/bg/cafe.jpeg'),
  },
  {
    id: 'bg_night',
    category: 'bg',
    name: '星空バルコニー',
    description: '星空と三日月が見える静かな夜のベランダ',
    emoji: '🌙',
    cost: 250,
    colorHex: '#1A237E',
    image: require('../../assets/images/bg/night.jpeg'),
  },
  {
    id: 'bg_japanese_room',
    category: 'bg',
    name: 'お庭の和室',
    description: '畳と障子越しにお庭が見える落ち着いた空間',
    emoji: '🍵',
    cost: 200,
    colorHex: '#F1F0E8',
    image: require('../../assets/images/bg/japanese_room.jpeg'),
  },
  {
    id: 'bg_sakura',
    category: 'bg',
    name: '春の桜の丘',
    description: '満開の桜と花びらが舞う春らしい景色',
    emoji: '🌸',
    cost: 250,
    colorHex: '#FCE4EC',
    image: require('../../assets/images/bg/sakura.jpeg'),
  },
  {
    id: 'bg_autumn',
    category: 'bg',
    name: '紅葉の森',
    description: '紅葉と木漏れ日がきれいな秋の森',
    emoji: '🍁',
    cost: 250,
    colorHex: '#FFF3E0',
    image: require('../../assets/images/bg/autumn.jpeg'),
  },
  {
    id: 'bg_winter',
    category: 'bg',
    name: '冬の窓辺',
    description: '雪景色とあたたかいランタンが映える窓辺',
    emoji: '❄️',
    cost: 250,
    colorHex: '#E3F2FD',
    image: require('../../assets/images/bg/winter.jpeg'),
  },
  {
    id: 'bg_bakery',
    category: 'bg',
    name: 'パン屋さん',
    description: '焼きたてのパンが並ぶかわいいお店',
    emoji: '🥐',
    cost: 200,
    colorHex: '#FFF8E1',
    image: require('../../assets/images/bg/bakery.jpeg'),
  },
];

interface AvatarContextValue {
  ownedIds: string[];
  selection: AvatarSelection;
  rescuedCount: number;
  savedYen: number;
  isOwned: (itemId: string) => boolean;
  unlockItem: (itemId: string) => void;
  selectItem: (item: AvatarItem) => void;
  unlockAndSelectItem: (item: AvatarItem) => void; // ← 追加
  clearCategory: (category: 'accessory' | 'snack') => void;
  addRescueRecord: (count: number, yen: number) => void;
}

const DEFAULT_OWNED_IDS = ['buddy_ponta', 'bg_cream'];
const DEFAULT_SELECTION: AvatarSelection = {
  buddyId: 'buddy_ponta',
  accessoryId: null,
  snackId: null,
  bgId: 'bg_cream',
};

const AvatarContext = createContext<AvatarContextValue | undefined>(undefined);

export const AvatarProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [uid, setUid] = useState<string | null>(null);
  const [ownedIds, setOwnedIds] = useState<string[]>(DEFAULT_OWNED_IDS);
  const [selection, setSelection] = useState<AvatarSelection>(DEFAULT_SELECTION);
  const [rescuedCount, setRescuedCount] = useState<number>(0);
  const [savedYen, setSavedYen] = useState<number>(0);

  const latestStateRef = useRef({
    ownedIds: DEFAULT_OWNED_IDS,
    selection: DEFAULT_SELECTION,
    rescuedCount: 0,
    savedYen: 0,
  });

  // 書き込み中フラグ（onSnapshotによる巻き戻りを防止）
  const isWritingRef = useRef<boolean>(false);

  // Firestore へ保存する共通関数
  const persistAvatarData = async (
    targetUid: string,
    nextData: {
      ownedIds: string[];
      selection: AvatarSelection;
      rescuedCount: number;
      savedYen: number;
    }
  ) => {
    isWritingRef.current = true;
    try {
      const mergedOwnedIds = Array.from(new Set([...DEFAULT_OWNED_IDS, ...nextData.ownedIds]));

      await setDoc(
        doc(db, 'users', targetUid),
        {
          avatar: {
            ownedIds: mergedOwnedIds,
            selection: {
              buddyId: nextData.selection.buddyId ?? 'buddy_ponta',
              accessoryId: nextData.selection.accessoryId ?? null,
              snackId: nextData.selection.snackId ?? null,
              bgId: nextData.selection.bgId ?? 'bg_cream',
            },
            rescuedCount: nextData.rescuedCount,
            savedYen: nextData.savedYen,
          },
        },
        { merge: true }
      );
    } catch (error) {
      console.error('Failed to save avatar data:', error);
    } finally {
      isWritingRef.current = false;
    }
  };

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        try {
          await signInAnonymously(auth);
        } catch (error) {
          console.error('Anonymous sign-in error in AvatarContext:', error);
        }
        return;
      }

      setUid(user.uid);
      const userDocRef = doc(db, 'users', user.uid);

      unsubscribeSnapshot = onSnapshot(
        userDocRef,
        (snapshot) => {
          // 書き込み中は古いデータで上書きしない
          if (isWritingRef.current) return;

          const data = snapshot.data();
          if (data?.avatar) {
            const rawOwned = Array.isArray(data.avatar.ownedIds) ? data.avatar.ownedIds : [];
            const rawBuddyId = data.avatar.selection?.buddyId;
            const validBuddyId = AVATAR_ITEMS.some((i) => i.id === rawBuddyId)
              ? rawBuddyId
              : 'buddy_ponta';

            const loadedSelection: AvatarSelection = {
              buddyId: validBuddyId,
              accessoryId: data.avatar.selection?.accessoryId ?? null,
              snackId: data.avatar.selection?.snackId ?? null,
              bgId: data.avatar.selection?.bgId ?? 'bg_cream',
            };

            const currentlyEquipped = [
              loadedSelection.buddyId,
              loadedSelection.accessoryId,
              loadedSelection.snackId,
              loadedSelection.bgId,
            ].filter((id): id is string => Boolean(id));

            const loadedOwned = Array.from(
              new Set([
                ...DEFAULT_OWNED_IDS,
                ...rawOwned,
                ...currentlyEquipped,
                ...latestStateRef.current.ownedIds,
              ])
            );

            const loadedRescued = typeof data.avatar.rescuedCount === 'number' ? data.avatar.rescuedCount : 0;
            const loadedSavedYen = typeof data.avatar.savedYen === 'number' ? data.avatar.savedYen : 0;

            latestStateRef.current = {
              ownedIds: loadedOwned,
              selection: loadedSelection,
              rescuedCount: loadedRescued,
              savedYen: loadedSavedYen,
            };
            
            setOwnedIds(loadedOwned);
            setSelection(loadedSelection);
            setRescuedCount(loadedRescued);
            setSavedYen(loadedSavedYen);

            if (loadedOwned.length !== rawOwned.length || validBuddyId !== rawBuddyId) {
              persistAvatarData(user.uid, latestStateRef.current);
            }
          } else {
            persistAvatarData(user.uid, latestStateRef.current);
          }
        },
        (error) => {
          console.error('Error listening to avatar data:', error);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const isOwned = (itemId: string) => ownedIds.includes(itemId);

  const unlockItem = (itemId: string) => {
    if (latestStateRef.current.ownedIds.includes(itemId)) return;
    const nextOwned = Array.from(
      new Set([...DEFAULT_OWNED_IDS, ...latestStateRef.current.ownedIds, itemId])
    );
    latestStateRef.current = { ...latestStateRef.current, ownedIds: nextOwned };
    setOwnedIds(nextOwned);
    if (uid) {
      persistAvatarData(uid, latestStateRef.current);
    }
  };

  const selectItem = (item: AvatarItem) => {
    const prev = latestStateRef.current.selection;
    let nextSelection: AvatarSelection;
    switch (item.category) {
      case 'buddy':
        nextSelection = { ...prev, buddyId: item.id };
        break;
      case 'accessory':
        nextSelection = { ...prev, accessoryId: prev.accessoryId === item.id ? null : item.id };
        break;
      case 'snack':
        nextSelection = { ...prev, snackId: prev.snackId === item.id ? null : item.id };
        break;
      case 'bg':
        nextSelection = { ...prev, bgId: item.id };
        break;
    }
    latestStateRef.current = { ...latestStateRef.current, selection: nextSelection };
    setSelection(nextSelection);
    if (uid) {
      persistAvatarData(uid, latestStateRef.current);
    }
  };

  // 購入（所持リスト追加）と装備を1回でまとめて行う関数
  const unlockAndSelectItem = (item: AvatarItem) => {
    const nextOwned = Array.from(
      new Set([...DEFAULT_OWNED_IDS, ...latestStateRef.current.ownedIds, item.id])
    );

    const prev = latestStateRef.current.selection;
    let nextSelection: AvatarSelection;
    switch (item.category) {
      case 'buddy':
        nextSelection = { ...prev, buddyId: item.id };
        break;
      case 'accessory':
        nextSelection = { ...prev, accessoryId: item.id };
        break;
      case 'snack':
        nextSelection = { ...prev, snackId: item.id };
        break;
      case 'bg':
        nextSelection = { ...prev, bgId: item.id };
        break;
    }

    latestStateRef.current = {
      ...latestStateRef.current,
      ownedIds: nextOwned,
      selection: nextSelection,
    };
    setOwnedIds(nextOwned);
    setSelection(nextSelection);

    if (uid) {
      persistAvatarData(uid, latestStateRef.current);
    }
  };

  const clearCategory = (category: 'accessory' | 'snack') => {
    const prev = latestStateRef.current.selection;
    const nextSelection: AvatarSelection = {
      ...prev,
      ...(category === 'accessory' ? { accessoryId: null } : { snackId: null }),
    };
    latestStateRef.current = { ...latestStateRef.current, selection: nextSelection };
    setSelection(nextSelection);
    if (uid) {
      persistAvatarData(uid, latestStateRef.current);
    }
  };

  const addRescueRecord = (count: number, yen: number) => {
    const nextRescued = latestStateRef.current.rescuedCount + Math.max(0, count);
    const nextSavedYen = latestStateRef.current.savedYen + Math.max(0, yen);
    latestStateRef.current = {
      ...latestStateRef.current,
      rescuedCount: nextRescued,
      savedYen: nextSavedYen,
    };
    setRescuedCount(nextRescued);
    setSavedYen(nextSavedYen);
    if (uid) {
      persistAvatarData(uid, latestStateRef.current);
    }
  };

  const value = useMemo(
    () => ({
      ownedIds,
      selection,
      rescuedCount,
      savedYen,
      isOwned,
      unlockItem,
      selectItem,
      unlockAndSelectItem,
      clearCategory,
      addRescueRecord,
    }),
    [ownedIds, selection, rescuedCount, savedYen]
  );

  return <AvatarContext.Provider value={value}>{children}</AvatarContext.Provider>;
};

export const useAvatar = () => {
  const ctx = useContext(AvatarContext);
  if (!ctx) {
    throw new Error('useAvatar must be used within an AvatarProvider');
  }
  return ctx;
};