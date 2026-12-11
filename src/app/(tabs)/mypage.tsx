//マイページ画面
import { UserAvatarIcon } from '@/components/UserAvatarIcon';
import { useAvatar } from '@/context/AvatarContext';
import { usePoints } from '@/context/PointContext';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function MyPageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { points } = usePoints();
  const { rescuedCount, savedYen } = useAvatar();

  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;
  const topInset = Platform.OS === 'web' ? 0 : insets.top;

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
        <Text style={styles.userName}>ユーザー名</Text>

        {/* ポイント表示 */}
        <View style={styles.pointContainer}>
          <Ionicons name="ribbon-outline" size={20} color="#FFD700" />
          <Text style={styles.pointLabel}>保有エコポイント:</Text>
          <Text style={styles.pointValue}>{points.toLocaleString()} pt</Text>
        </View>

        {/* 救済・節約実績 */}
        <View style={styles.contributionRow}>
          <View style={styles.contributionBox}>
            <Text style={styles.contributionTitle}>救った食材</Text>
            <Text style={styles.contributionNumber}>{rescuedCount} 個</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.contributionBox}>
            <Text style={styles.contributionTitle}>節約お手伝い額</Text>
            <Text style={styles.contributionNumber}>{savedYen.toLocaleString()} 円</Text>
          </View>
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
  userName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333333',
    marginBottom: 4,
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
  contributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 14,
    backgroundColor: '#F6FAF7',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  contributionBox: {
    flex: 1,
    alignItems: 'center',
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: '#DCE8DF',
  },
  contributionTitle: {
    fontSize: 12,
    color: '#52796F',
  },
  contributionNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2F5D50',
    marginTop: 2,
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