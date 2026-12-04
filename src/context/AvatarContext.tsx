// context/AvatarContext.tsx
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ImageSourcePropType } from 'react-native';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
// ※ PointContext.tsx と同じ firebaseConfig のパスに合わせてください
import { auth, db } from '../../firebaseConfig';

export type AvatarCategory = 'buddy' | 'accessory' | 'snack' | 'bg';

export interface AvatarItem {
  id: string;
  category: AvatarCategory;
  name: string;
  description: string;
  cost: number; // 必要エコポイント（0は初期所持）
  emoji: string; // フェーズ1仮表示用
  image?: ImageSourcePropType; // フェーズ3画像差し替え用
  colorHex?: string; // 背景カテゴリ用カラーコード
}

export interface AvatarSelection {
  buddyId: string;
  accessoryId: string | null;
  snackId: string | null;
  bgId: string;
}

export const AVATAR_ITEMS: AvatarItem[] = [
  // おともだち（生物のゆるキャラ）
  { id: 'buddy_chick', category: 'buddy', name: 'ぴよまる', description: 'お買い物についてくる小さなひよこ', cost: 0, emoji: '🐥' },
  { id: 'buddy_cat', category: 'buddy', name: 'みけねこ', description: '夕方の半額シールを見つける名人', cost: 100, emoji: '🐱' },
  { id: 'buddy_bear', category: 'buddy', name: 'こぐま', description: '残り物アレンジが得意な食いしん坊', cost: 200, emoji: '🐻' },
  { id: 'buddy_rabbit', category: 'buddy', name: 'うさぎ', description: '特売日のチラシチェックが日課', cost: 300, emoji: '🐰' },

  // 雑貨（身につけるもの）
  { id: 'acc_ribbon', category: 'accessory', name: 'チェックのリボン', description: 'お出かけ気分が上がる赤いリボン', cost: 60, emoji: '🎀' },
  { id: 'acc_basket', category: 'accessory', name: 'お買い物かご', description: 'エコバッグいらずの編みかご', cost: 80, emoji: '🧺' },
  { id: 'acc_hat', category: 'accessory', name: '麦わら帽子', description: 'マルシェへ行く日の定番', cost: 120, emoji: '👒' },
  { id: 'acc_apron', category: 'accessory', name: '王冠ブローチ', description: '節約達人のしるし', cost: 250, emoji: '👑' },

  // おやつ・小物
  { id: 'snack_onigiri', category: 'snack', name: '塩むすび', description: 'ほっと一息つく定番おやつ', cost: 50, emoji: '🍙' },
  { id: 'snack_apple', category: 'snack', name: '旬のりんご', description: 'シャキッと甘いおつとめ品', cost: 70, emoji: '🍎' },
  { id: 'snack_pudding', category: 'snack', name: '手作りプリン', description: '家事の合間のごほうび', cost: 110, emoji: '🍮' },
  { id: 'snack_tea', category: 'snack', name: 'ほっこりお茶', description: 'お気に入りの湯呑みセット', cost: 150, emoji: '🍵' },

  // はいけい（背景色）
  { id: 'bg_cream', category: 'bg', name: 'きなり', description: 'やさしいナチュラルカラー', cost: 0, emoji: '🌼', colorHex: '#FFF8E7' },
  { id: 'bg_mint', category: 'bg', name: 'わかくさ', description: 'すっきり爽やかなミント色', cost: 50, emoji: '🌿', colorHex: '#E6F5EC' },
  { id: 'bg_peach', category: 'bg', name: 'ももいろ', description: 'あたたかみのあるピンク', cost: 80, emoji: '🍑', colorHex: '#FCEBE9' },
  { id: 'bg_sky', category: 'bg', name: 'そらいろ', description: '晴れた日の朝のブルー', cost: 100, emoji: '☁️', colorHex: '#E8F3FC' },
];

interface AvatarContextValue {
  ownedIds: string[];
  selection: AvatarSelection;
  rescuedCount: number; // 救った食材数
  savedYen: number; // 節約お手伝い額（円）
  isOwned: (itemId: string) => boolean;
  unlockItem: (itemId: string) => void;
  selectItem: (item: AvatarItem) => void;
  clearCategory: (category: 'accessory' | 'snack') => void;
  addRescueRecord: (count: number, yen: number) => void;
}

const DEFAULT_OWNED_IDS = ['buddy_chick', 'bg_cream'];
const DEFAULT_SELECTION: AvatarSelection = {
  buddyId: 'buddy_chick',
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

  // 最新の状態を保持して部分更新時にズレないようにする
  const latestStateRef = useRef({
    ownedIds: DEFAULT_OWNED_IDS,
    selection: DEFAULT_SELECTION,
    rescuedCount: 0,
    savedYen: 0,
  });

  useEffect(() => {
    latestStateRef.current = { ownedIds, selection, rescuedCount, savedYen };
  }, [ownedIds, selection, rescuedCount, savedYen]);

  // Firestore へ保存する共通関数（{ merge: true } で ecoPoints を消さずに保存）
  const persistAvatarData = async (
    targetUid: string,
    nextData: {
      ownedIds: string[];
      selection: AvatarSelection;
      rescuedCount: number;
      savedYen: number;
    }
  ) => {
    try {
      await setDoc(
        doc(db, 'users', targetUid),
        {
          avatar: {
            ownedIds: nextData.ownedIds,
            selection: {
              buddyId: nextData.selection.buddyId ?? 'buddy_chick',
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
    }
  };

  // ログイン状態と Firestore の avatar データを同期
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
          const data = snapshot.data();
          if (data?.avatar) {
            const loadedOwned = Array.isArray(data.avatar.ownedIds)
              ? data.avatar.ownedIds
              : DEFAULT_OWNED_IDS;
            const loadedSelection: AvatarSelection = {
              buddyId: data.avatar.selection?.buddyId ?? 'buddy_chick',
              accessoryId: data.avatar.selection?.accessoryId ?? null,
              snackId: data.avatar.selection?.snackId ?? null,
              bgId: data.avatar.selection?.bgId ?? 'bg_cream',
            };
            const loadedRescued = typeof data.avatar.rescuedCount === 'number' ? data.avatar.rescuedCount : 0;
            const loadedSavedYen = typeof data.avatar.savedYen === 'number' ? data.avatar.savedYen : 0;

            setOwnedIds(loadedOwned);
            setSelection(loadedSelection);
            setRescuedCount(loadedRescued);
            setSavedYen(loadedSavedYen);
          } else {
            // 初回アクセス時は初期アバターデータを Firestore に作成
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
    setOwnedIds((prev) => {
      if (prev.includes(itemId)) return prev;
      const nextOwned = [...prev, itemId];
      if (uid) {
        persistAvatarData(uid, { ...latestStateRef.current, ownedIds: nextOwned });
      }
      return nextOwned;
    });
  };

  const selectItem = (item: AvatarItem) => {
    setSelection((prev) => {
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
      if (uid) {
        persistAvatarData(uid, { ...latestStateRef.current, selection: nextSelection });
      }
      return nextSelection;
    });
  };

  const clearCategory = (category: 'accessory' | 'snack') => {
    setSelection((prev) => {
      const nextSelection: AvatarSelection = {
        ...prev,
        ...(category === 'accessory' ? { accessoryId: null } : { snackId: null }),
      };
      if (uid) {
        persistAvatarData(uid, { ...latestStateRef.current, selection: nextSelection });
      }
      return nextSelection;
    });
  };

  const addRescueRecord = (count: number, yen: number) => {
    const nextRescued = latestStateRef.current.rescuedCount + Math.max(0, count);
    const nextSavedYen = latestStateRef.current.savedYen + Math.max(0, yen);
    setRescuedCount(nextRescued);
    setSavedYen(nextSavedYen);
    if (uid) {
      persistAvatarData(uid, {
        ...latestStateRef.current,
        rescuedCount: nextRescued,
        savedYen: nextSavedYen,
      });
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