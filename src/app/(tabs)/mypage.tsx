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

type MenuItem = {
  id: 'help' | 'photo';
  title: string;
  description: string;
  badge: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  bg: string;
  borderColor: string;
};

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

  const handleStartEdit = () => {
    setDraftName(userName === 'ユーザー名' ? '' : userName);
    setIsEditingName(true);
  };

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

  const menuItems: MenuItem[] = [
    {
      id: 'photo',
      title: '写真で検索',
      description: '野菜などの写真から、使い道に合わせた使用タイミングや熟し度合いを提案します',
      badge: 'AI提案',
      icon: 'camera-outline',
      color: '#2B6CB0',
      bg: '#EBF4FF',
      borderColor: '#CBE0FA',
    },
    {
      id: 'help',
      title: 'ヘルプ',
      description: 'アプリの基本的な使い方や、ポイントの貯め方・よくある質問を確認できます',
      badge: 'ガイド',
      icon: 'help-circle-outline',
      color: '#4F8A10',
      bg: '#F2FBE1',
      borderColor: '#D6ECAF',
    },
  ];

  const rankLabel =
    points >= 1000 ? 'エコ達人' : points >= 300 ? 'エコアシスト' : 'エコビギナー';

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
          <UserAvatarIcon size={108} />
        </View>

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
              <Ionicons name="pencil-outline" size={18} color="#555555" />
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.rankBadge}>
          <Ionicons name="leaf-outline" size={14} color="#2E7D32" />
          <Text style={styles.rankBadgeText}>{rankLabel}</Text>
        </View>

        <View style={styles.pointBox}>
          <View style={styles.pointBoxHeader}>
            <Ionicons name="ribbon-outline" size={20} color="#D48800" />
            <Text style={styles.pointLabel}>保有エコポイント</Text>
          </View>
          <Text key={points} style={styles.pointValue}>
            {points.toLocaleString()}
            <Text style={styles.pointUnit}> pt</Text>
          </Text>
        </View>
      </View>

      {/* メニューセクション */}
      <Text style={styles.sectionHeading}>サポート・便利機能</Text>
      <View style={styles.menuStack}>
        {menuItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.wideCard,
              { backgroundColor: item.bg, borderColor: item.borderColor },
            ]}
            activeOpacity={0.85}
            onPress={() => router.push(`/mpage/${item.id}` as any)}
          >
            <View style={styles.wideIconBadge}>
              <Ionicons name={item.icon} size={32} color={item.color} />
            </View>

            <View style={styles.wideTextGroup}>
              <View style={styles.wideTitleRow}>
                <Text style={styles.wideTitle}>{item.title}</Text>
                <View style={[styles.badgePill, { borderColor: item.borderColor }]}>
                  <Text style={[styles.badgePillText, { color: item.color }]}>
                    {item.badge}
                  </Text>
                </View>
              </View>
              <Text style={styles.wideDescription}>{item.description}</Text>
            </View>

            <Ionicons name="chevron-forward" size={22} color={item.color} />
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
    paddingHorizontal: 16,
  },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  avatarContainer: {
    marginBottom: 14,
  },
  nameDisplayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  userName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#222A22',
  },
  editIconButton: {
    padding: 7,
    borderRadius: 999,
    backgroundColor: '#F0F4EE',
  },
  editNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 10,
  },
  nameInput: {
    borderWidth: 1.5,
    borderColor: '#4A8B71',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    fontSize: 18,
    color: '#333333',
    backgroundColor: '#FFFFFF',
    minWidth: 160,
  },
  saveButton: {
    backgroundColor: '#4A8B71',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  cancelButton: {
    backgroundColor: '#EEEEEE',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  cancelButtonText: {
    color: '#666666',
    fontSize: 14,
    fontWeight: '600',
  },
  rankBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8F5E4',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 18,
  },
  rankBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E7D32',
  },
  pointBox: {
    width: '100%',
    backgroundColor: '#FFF9EC',
    borderWidth: 1,
    borderColor: '#F5E1B0',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
    gap: 4,
  },
  pointBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pointLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#665533',
  },
  pointValue: {
    fontSize: 38,
    fontWeight: 'bold',
    color: '#C78500',
    letterSpacing: 0.5,
  },
  pointUnit: {
    fontSize: 20,
    fontWeight: '700',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4A554A',
    marginBottom: 10,
    marginLeft: 4,
  },
  menuStack: {
    gap: 14,
  },
  wideCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  wideIconBadge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  wideTextGroup: {
    flex: 1,
    gap: 6,
  },
  wideTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wideTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#222A22',
  },
  badgePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  wideDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: '#4F5A4F',
  },
});