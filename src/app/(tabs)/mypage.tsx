//マイページ画面
import { UserAvatarIcon } from '@/components/UserAvatarIcon';
import { usePoints } from '@/context/PointContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auth, db } from '../../../firebaseConfig';

export default function MyPageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { points } = usePoints();

  const [uid, setUid] = useState<string | null>(null);
  const [userName, setUserName] = useState('ユーザー名');
  const [isEditingName, setIsEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');

  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;
  const topInset = Platform.OS === 'web' ? 0 : insets.top;

  // Firestoreから現在のユーザー名をリアルタイム取得
  useEffect(() => {
    let unsubSnap: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      setUid(user.uid);

      unsubSnap = onSnapshot(
        doc(db, 'users', user.uid),
        (snap) => {
          const savedName = snap.data()?.displayName;
          if (typeof savedName === 'string' && savedName.trim() !== '') {
            setUserName(savedName);
          }
        },
        (error) => {
          console.error('ユーザー名取得エラー:', error);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubSnap) unsubSnap();
    };
  }, []);

  // 編集開始
  const handleStartEdit = () => {
    setDraftName(userName === 'ユーザー名' ? '' : userName);
    setIsEditingName(true);
  };

  // Firestoreへユーザー名を保存
  const handleSaveName = async () => {
    const trimmed = draftName.trim();
    if (!trimmed) {
      setIsEditingName(false);
      return;
    }

    setUserName(trimmed);
    setIsEditingName(false);

    const targetUid = uid ?? auth.currentUser?.uid;
    if (!targetUid) return;

    try {
      await setDoc(
        doc(db, 'users', targetUid),
        {
          displayName: trimmed,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('ユーザー名保存エラー:', error);
    }
  };

  const menuItems = [
    { id: 'help', title: 'ヘルプ', icon: 'help-circle-outline', color: '#7ED321', bg: '#F4FCE3' },
    // { id: 'info', title: '情報を提供する', icon: 'information-circle-outline', color: '#9013FE', bg: '#F8F0FF' },
    { id: 'photo', title: '写真で検索', icon: 'image-outline', color: '#4A90E2', bg: '#EBF3FF' },
    // { id: 'favorites', title: 'お気に入り', icon: 'heart-outline', color: '#FF4D4D', bg: '#FFE5E5' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.contentContainer,
        {
          paddingTop: Math.max(topInset + 16, 24),
          paddingBottom: 96 + bottomInset,
        },
      ]}
    >
      {/* ユーザープロフィールエリア */}
      <View style={styles.profileCard}>
        <View style={styles.avatarContainer}>
          <UserAvatarIcon size={84} />
        </View>

        {/* ユーザー名表示＆インライン編集 */}
        {isEditingName ? (
          <View style={styles.editNameRow}>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="ユーザー名を入力"
              maxLength={15}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveName}
              style={styles.nameInput}
            />
            <TouchableOpacity
              style={styles.saveButton}
              onPress={handleSaveName}
              activeOpacity={0.8}
            >
              <Text style={styles.saveButtonText}>保存</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => setIsEditingName(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.cancelButtonText}>取消</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.nameDisplayRow}>
            <Text style={styles.userName}>{userName}</Text>
            <TouchableOpacity
              style={styles.editIconButton}
              onPress={handleStartEdit}
              activeOpacity={0.7}
            >
              <Ionicons name="pencil-outline" size={16} color="#666666" />
            </TouchableOpacity>
          </View>
        )}

        {/* ポイント表示 */}
        <View style={styles.pointContainer}>
          <Ionicons name="ribbon-outline" size={20} color="#FFD700" />
          <Text style={styles.pointLabel}>保有エコポイント:</Text>
          <Text key={points} style={styles.pointValue}>{points.toLocaleString()} pt</Text>
        </View>
      </View>

      {/* メニューカード一覧（2列×自動折り返し） */}
      <View style={styles.menuGrid}>
        {menuItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.menuCard, { backgroundColor: item.bg }]}
            activeOpacity={0.8}
            onPress={() => {
              router.push(`/mpage/${item.id}` as any);
              console.log(`Navigating to ${item.id}`);
            }}
          >
            <Ionicons name={item.icon as any} size={36} color={item.color} style={styles.menuIcon} />
            <Text style={styles.menuTitle}>{item.title}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9F5',
  },
  contentContainer: {
    padding: 16,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  avatarContainer: {
    marginBottom: 8,
  },
  nameDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  userName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333333',
  },
  editIconButton: {
    padding: 5,
    borderRadius: 999,
    backgroundColor: '#F2F4F0',
  },
  editNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 6,
  },
  nameInput: {
    borderWidth: 1.5,
    borderColor: '#4A8B71',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontSize: 16,
    color: '#333333',
    backgroundColor: '#FFFFFF',
    minWidth: 150,
  },
  saveButton: {
    backgroundColor: '#4A8B71',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  cancelButton: {
    backgroundColor: '#EEEEEE',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  cancelButtonText: {
    color: '#666666',
    fontSize: 13,
    fontWeight: '600',
  },
  pointContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    backgroundColor: '#FFF9F6',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
  },
  pointLabel: {
    fontSize: 14,
    color: '#666666',
  },
  pointValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#D48800',
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  menuCard: {
    width: '48%',
    aspectRatio: 4 / 3,
    borderRadius: 16,
    padding: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  menuIcon: {
    marginBottom: 8,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
});