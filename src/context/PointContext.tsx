import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth, db } from '../../firebaseConfig';

type PointContextType = {
  points: number;
  addPoints: (amount: number) => void;
  spendPoints: (amount: number) => boolean;
};

const PointContext = createContext<PointContextType | undefined>(undefined);

export function PointProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [points, setPoints] = useState<number>(1250);
  const latestPointsRef = useRef<number>(1250);
  const isWritingRef = useRef<boolean>(false);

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
        // 書き込み処理の途中は古いスナップショットでの上書きをスキップ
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

  // ③ ポイント加算
  const addPoints = (amount: number) => {
    if (amount <= 0) return;
    const nextPoints = latestPointsRef.current + amount;
    latestPointsRef.current = nextPoints;
    setPoints(nextPoints);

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

  // ④ ポイント消費
  const spendPoints = (amount: number): boolean => {
    const currentPoints = latestPointsRef.current;
    const cost = Number(amount) || 0;

    if (cost < 0 || currentPoints < cost) {
      return false;
    }

    const nextPoints = Math.max(0, currentPoints - cost);
    latestPointsRef.current = nextPoints;
    setPoints(nextPoints);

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
      {children}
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