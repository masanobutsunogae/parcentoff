import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../../firebaseConfig';

type PointContextType = {
  points: number;
  addPoints: (amount: number) => void;
  spendPoints: (amount: number) => boolean;
};

const PointContext = createContext<PointContextType | undefined>(undefined);

export function PointProvider({ children }: { children: React.ReactNode }) {
  const [uid, setUid] = useState<string | null>(null);
  const [points, setPoints] = useState(1250);

  // ① アプリ起動時に匿名認証してユーザーID（uid）を取得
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

  // ② uidが確定したらFirestoreの users/{uid} の ecoPoints とリアルタイム同期
  useEffect(() => {
    if (!uid) return;
    const userRef = doc(db, 'users', uid);

    const ensureUserDoc = async () => {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(
          userRef,
          {
            ecoPoints: 1250,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    };
    ensureUserDoc();

    const unsubscribeSnap = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (typeof data.ecoPoints === 'number') {
          setPoints(Math.max(0, data.ecoPoints));
        }
      }
    });

    return () => unsubscribeSnap();
  }, [uid]);

  // ③ ポイント加算（即画面反映 ＋ Firestoreへ加算保存）
  const addPoints = (amount: number) => {
    if (amount <= 0) return;
    setPoints((prev) => prev + amount);

    if (!uid) return;
    updateDoc(doc(db, 'users', uid), {
      ecoPoints: increment(amount),
      updatedAt: serverTimestamp(),
    }).catch((err) => console.error('ポイント加算エラー:', err));
  };

  // ④ ポイント消費（残高不足なら false を返して絶対にマイナスにしない）
  const spendPoints = (amount: number): boolean => {
    if (amount < 0 || points < amount) {
      return false;
    }

    const nextPoints = Math.max(0, points - amount);
    setPoints(nextPoints);

    if (uid) {
      setDoc(
        doc(db, 'users', uid),
        {
          ecoPoints: nextPoints,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch((err) => console.error('ポイント消費エラー:', err));
    }

    return true;
  };

  return (
    <PointContext.Provider value={{ points, addPoints, spendPoints }}>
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