import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { auth, db } from '../../firebaseConfig';

type PointContextType = {
  points: number;
  addPoints: (amount: number) => void;
  spendPoints: (amount: number) => boolean;
};

type PointNotice = {
  text: string;
  type: 'gain' | 'spend';
};

const PointContext = createContext<PointContextType | undefined>(undefined);

export function PointProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [points, setPoints] = useState<number>(1250);
  const [notice, setNotice] = useState<PointNotice | null>(null);

  const latestPointsRef = useRef<number>(1250);
  const isWritingRef = useRef<boolean>(false);

  // 通知を3秒後に自動で消す
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      setNotice(null);
    }, 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  // ① 匿名認証
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUid(user.uid);
      } else {
        try {
          const cred = await signInAnonymously(auth);
          setUid(cred.user.uid);
        } catch (error) {
          console.error('匿名認証エラー:', error);
        }
      }
    });
    return () => unsubscribeAuth();
  }, []);

  // ② Firestore リアルタイム同期
  useEffect(() => {
    if (!uid) return;
    const userRef = doc(db, 'users', uid);

    const ensureUserDoc = async () => {
      try {
        const snap = await getDoc(userRef);
        const data = snap.data();
        if (!snap.exists() || typeof data?.ecoPoints !== 'number') {
          await setDoc(
            userRef,
            {
              ecoPoints: 1250,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (err) {
        console.error('初期ポイント確認エラー:', err);
      }
    };
    ensureUserDoc();

    const unsubscribeSnap = onSnapshot(
      userRef,
      (docSnap) => {
        if (isWritingRef.current) return;

        if (docSnap.exists()) {
          const data = docSnap.data();
          if (typeof data.ecoPoints === 'number') {
            const safeVal = Math.max(0, data.ecoPoints);
            latestPointsRef.current = safeVal;
            setPoints(safeVal);
          }
        }
      },
      (err) => {
        console.error('ポイント監視エラー:', err);
      }
    );

    return () => unsubscribeSnap();
  }, [uid]);

  // ③ ポイント加算 ＋ 獲得通知（投稿 +100pt / コメント +50pt 共通）
  const addPoints = (amount: number) => {
    if (amount <= 0) return;
    const nextPoints = latestPointsRef.current + amount;
    latestPointsRef.current = nextPoints;
    setPoints(nextPoints);

    setNotice({
      type: 'gain',
      text: `🌱 +${amount.toLocaleString()} エコポイント獲得！（現在 ${nextPoints.toLocaleString()} pt）`,
    });

    if (!uid) return;
    isWritingRef.current = true;
    setDoc(
      doc(db, 'users', uid),
      {
        ecoPoints: nextPoints,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
      .catch((err) => console.error('ポイント加算エラー:', err))
      .finally(() => {
        isWritingRef.current = false;
      });
  };

  // ④ ポイント消費 ＋ 利用通知（ゲームでのアイテム交換）
  const spendPoints = (amount: number): boolean => {
    const currentPoints = latestPointsRef.current;
    const cost = Number(amount) || 0;

    if (cost < 0 || currentPoints < cost) {
      return false;
    }

    const nextPoints = Math.max(0, currentPoints - cost);
    latestPointsRef.current = nextPoints;
    setPoints(nextPoints);

    if (cost > 0) {
      setNotice({
        type: 'spend',
        text: `🎁 ${cost.toLocaleString()} pt を使いました（残り ${nextPoints.toLocaleString()} pt）`,
      });
    }

    if (uid && cost > 0) {
      isWritingRef.current = true;
      setDoc(
        doc(db, 'users', uid),
        {
          ecoPoints: nextPoints,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
        .catch((err) => console.error('ポイント消費エラー:', err))
        .finally(() => {
          isWritingRef.current = false;
        });
    }

    return true;
  };

  const value = useMemo(
    () => ({ points, addPoints, spendPoints }),
    [points, uid]
  );

  return (
    <PointContext.Provider value={value}>
      <View style={styles.wrapper}>
        {children}

        {/* 全画面共通の統一トースト通知（色付き背景＋白文字・3秒で自動消去） */}
        {notice && (
          <View
            pointerEvents="none"
            style={[
              styles.toastContainer,
              notice.type === 'gain' ? styles.toastGain : styles.toastSpend,
            ]}
          >
            <Text style={styles.toastText}>{notice.text}</Text>
          </View>
        )}
      </View>
    </PointContext.Provider>
  );
}

export function usePoints() {
  const context = useContext(PointContext);
  if (!context) {
    throw new Error('usePoints は PointProvider の中で使ってください');
  }
  return context;
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  toastContainer: {
    position: 'absolute',
    top: 74,
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 8,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
  },
  toastGain: {
    backgroundColor: '#287A3B',
  },
  toastSpend: {
    backgroundColor: '#D97706',
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});