import { useEffect, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../../firebaseConfig';

type Store = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
}

type Post = {
  id: string;
  storeId: string | null;
  productName: string;
  originalPrice: number;
  discountPrice: number;
  discountRate: number;
  postedAt: string;
  description: string;
  image: string;
  latitude: number;
  longitude: number;
};

const MAX_DISTANCE_KM = 5;

const DEFALT_FOOD_IMAGE = 
'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600';

function getDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = 
    Math.sin(dLat /2)**2 +
    Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

function formatDistance(km: number): string {
  if (km < 1) {
    return `約${Math.max(10, Math.round(km * 1000))}m`;
  }
  return `約${km.toFixed(1)}km`;
}
// 仮の商品データ
// const posts = [
//   {
//     id: '1',
//     name: 'お弁当',
//     price: '298円',
//     originalPrice: '498円',
//     store: 'スーパーA',
//     discount: '40% OFF',
//     image: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
//   },
//   {
//     id: '2',
//     name: '焼きたてパンセット',
//     price: '150円',
//     originalPrice: '300円',
//     store: 'パン屋B',
//     discount: '50% OFF',
//     image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600',
//   },
//   {
//     id: '3',
//     name: '新鮮野菜セット',
//     price: '200円',
//     originalPrice: '350円',
//     store: 'スーパーC',
//     discount: '43% OFF',
//     image: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600',
//   },
// ];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? 0 : insets.top;
  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;

  const [stores, setStores] = useState<Store[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [favoriteStoreIds, setFavoriteStoresIds]  = useState<string[]>([]);
  const [selectedFavoriteStoreId, setSelectedFavoriteStoreId] = useState<string | null>(null);

  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');

  useEffect(() => {
    let loadedStores = false;
    let loadedPosts = false;

    const markLoadedIfReady = () => {
      if (loadedStores && loadedPosts) {
        setIsLoading(false);
      }
    };

    const unsubscribeStores = onSnapshot(
      collection(db, 'stores'),
      (snapshot) => {
        const storeList = snapshot.docs.map((document) => ({
          ...(document.data() as Omit<Store, 'id'>),
          id: document.id,
        }));
        setStores(storeList);
        loadedStores = true;
        markLoadedIfReady();
      },
      (error) => {
        console.error('店舗情報の取得エラー:', error);
        loadedStores = true;
        markLoadedIfReady();
      }
    );

    const unsubscribePosts = onSnapshot(
      collection(db, 'posts'),
      (snapshot) => {
        const postList = snapshot.docs.map((document) => ({
          ...(document.data() as Omit<Post, 'id'>),
          id: document.id,
        }));
        setPosts(postList);
        loadedPosts = true;
        markLoadedIfReady();
      },
      (error) => {
        console.error('商品情報の取得エラー:', error);
        loadedPosts = true;
        markLoadedIfReady();
      }
    );

    return () => {
      unsubscribeStores();
      unsubscribePosts();
    };
  }, []);

  const GetCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMessage('この環境では位置情報を取得できません。');
      return;
    }

    setIsGettingLocation(true);
    setLocationMessage('現在地を取得しています...');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setCurrentLocation(location);
        setLocationMessage('現在地をもとに5km圏内のお店の割引情報を表示しています');
        setIsGettingLocation(false);
      },
      (error) => {
        console.error('現在地の取得に失敗:', error);
        if(error.code === error.PERMISSION_DENIED){
          setLocationMessage('位置情報の利用が許可されていません。ブラウザの設定をご確認ください')
        } else if(error.code === error.TIMEOUT){
          setLocationMessage('現在地の取得がタイムアウトしました。もう一度お試しください。')
        }else{
          setLocationMessage('現在地を取得できませんでした。位置情報の設定や通信状態をご確認ください。')
        }
        setIsGettingLocation(false);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  useEffect(() => {
    GetCurrentLocation();
  }, []);

  const toggleFavoriteStore = (storeId: string) => {
    setFavoriteStoresIds((prev) => {
      const exists = prev.includes(storeId);
      const next = exists ? prev.filter((id) => id !==storeId) : [...prev,storeId];
      if(exists && selectedFavoriteStoreId === storeId){
        setSelectedFavoriteStoreId(null);
      }
      return next;
    });
  };

  const nearbyDeals = useMemo(() => {
    const enriched = posts
      .map((post) => {
        const store = post.storeId
          ? stores.find((s) => s.id === post.storeId) ?? null
          : null;

        const lat =
          typeof store?.latitude === 'number'
            ? store.latitude
            : typeof post.latitude === 'number'
            ? post.latitude
            : null;
        const lng =
          typeof store?.longitude === 'number'
            ? store.longitude
            : typeof post.longitude === 'number'
            ? post.longitude
            : null;

        const distanceKm =
          currentLocation && lat !== null && lng !== null
            ? getDistanceKm(
                currentLocation.latitude,
                currentLocation.longitude,
                lat,
                lng
              )
            : null;

        return {
          post,
          storeName: store?.name ?? '近くのお店・投稿',
          distanceKm,
        };
      })
      .filter(({ post, distanceKm }) => {
        if (selectedFavoriteStoreId && post.storeId !== selectedFavoriteStoreId) {
          return false;
        }

        if(currentLocation){
          if(distanceKm === null || distanceKm > MAX_DISTANCE_KM){
            return false;
          }
        }
        return true;
      });

    if (currentLocation) {
      return enriched.sort(
        (a,b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      );
    }

    return enriched.sort((a, b) =>
      (b.post.postedAt ?? '').localeCompare(a.post.postedAt ?? '')
    );
  }, [posts, stores, currentLocation, selectedFavoriteStoreId]);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingBottom: 96 + bottomInset,
      }}>

        {/* ヘッダー */}
        <View style={[styles.header, {paddingTop: Math.max(topInset + 20, 36) }]}>
          <Text style={styles.appName}>食品ロス削減アプリ</Text>
          <Text style={styles.subtitle}>
            お得に買って、食品ロスを減らそう！
          </Text>
        </View>

        {/* 検索欄
        <View style={styles.searchBox}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="商品やお店を検索"
            placeholderTextColor="#999"
          />
        </View> */}

        {/* メインメッセージ */}
        <View style={styles.banner}>
          <View style = {styles.bannerTopRow}>
            <Text style={styles.bannerTitle}>
              近くのお得を見つけよう！
            </Text>
            <Pressable
              onPress={GetCurrentLocation}
              disabled={isGettingLocation}
              style={styles.locationBtn}
              >
                <Text style={styles.locationBtnText}>
                  {isGettingLocation ? '取得中...' : '📍現在地更新'}
                </Text>
            </Pressable>
          </View>
          <Text style={styles.bannerText}>
            近くのお店の割引情報をチェック
          </Text>
        </View>

        {/* お気に入り店舗 */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>お気に入り店舗</Text>
            {selectedFavoriteStoreId ? (
              <Pressable onPress={() => setSelectedFavoriteStoreId(null)}>
                <Text style={styles.clearFilterText}>絞り込み解除</Text>
              </Pressable>
            ) : null}
          </View>

          {favoriteStoreIds.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.favoriteList}
            >
              {favoriteStoreIds.map((store: any) => {
                const isFiltering = selectedFavoriteStoreId === store.id;
                return (
                  <Pressable
                    key={store.id}
                    onPress={() =>
                      setSelectedFavoriteStoreId(isFiltering ? null : store.id)
                    }
                    style={[
                      styles.favoriteChip,
                      isFiltering && styles.favoriteChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.favoriteChipText,
                        isFiltering && styles.favoriteChipTextActive,
                      ]}
                    >
                      ★ {store.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                まだお気に入り店舗がありません。下のお店一覧の「☆」から追加できます。
              </Text>
            </View>
          )}

          {stores.length > 0 ? (
            <View style={styles.storeToggleWrap}>
              {stores.map((store) => {
                const isFav = favoriteStoreIds.includes(store.id);
                return (
                  <Pressable
                    key={store.id}
                    onPress={() => toggleFavoriteStore(store.id)}
                    style={[styles.storeToggleCard, isFav && styles.storeToggleCardActive]}
                  >
                    <View style={styles.storeToggleInfo}>
                      <Text style={styles.storeToggleName}>{store.name}</Text>
                      {store.address ? (
                        <Text style={styles.storeToggleAddress} numberOfLines={1}>
                          {store.address}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.starIcon}>{isFav ? '★' : '☆'}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>        
        {/* 近くのお店の割引情報一覧 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>近くのお店の割引情報</Text>

          {isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color="#2E7D32" />
              <Text style={styles.emptyText}>割引情報を読み込んでいます...</Text>
            </View>
          ) : nearbyDeals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                表示できる割引情報がまだありません。
              </Text>
            </View>
          ) : (
            nearbyDeals.map(({ post, storeName, distanceKm }) => (
              <TouchableOpacity
                key={post.id}
                style={styles.postCard}
                activeOpacity={0.8}
              >
                <Image
                  source={{ uri: post.image || DEFALT_FOOD_IMAGE }}
                  style={styles.postImage}
                />

                <View style={styles.postInfo}>
                  <Text style={styles.discount}>
                    {post.discountRate ? `${post.discountRate}% OFF` : '割引中'}
                  </Text>

                  <Text style={styles.productName}>{post.productName}</Text>

                  <Text style={styles.storeName}>
                    📍 {storeName}
                    {distanceKm !== null ? `（${formatDistance(distanceKm)}）` : ''}
                  </Text>

                  <View style={styles.priceRow}>
                    <Text style={styles.price}>
                      {Number(post.discountPrice ?? 0).toLocaleString()}円
                    </Text>
                    {post.originalPrice ? (
                      <Text style={styles.originalPrice}>
                        {Number(post.originalPrice).toLocaleString()}円
                      </Text>
                    ) : null}
                  </View>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
        
        <Text style={styles.footer}>
          みんなで食品ロスを減らしましょう！
        </Text>
      </ScrollView>
    </View>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9F5',
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  appName: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    marginTop: 6,
  },
  banner: {
    backgroundColor: '#E5F3DF',
    margin: 20,
    padding: 20,
    borderRadius: 16,
  },
  bannerTopRow:{
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2E7D32',
    flex: 1,
  },
  bannerText: {
    fontSize: 13,
    color: '#527052',
    marginTop: 8,
  },
  locationBtn:{
    backgroundColor:'#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C5E1B9',
  },
  locationBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E7D32',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom:20,
  },
  sectionHeaderRow:{
    flexDirection:'row',
    alignItems:'center',
    justifyContent:'space-between',
    marginBottom:12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
  },
  clearFilterText:{
    fontSize:13,
    fontWeight:700,
    color:'#2E7D32',
    marginBottom:12,
  },
  favoriteList:{
    gap:8,
    paddingBottom:10,
  },
  favoriteChip:{
    backgroundColor:'#FFFFFF',
    borderWidth:1,
    borderColor:'#D7DDD5',
    paddingHorizontal:14,
    paddingVertical:8,
    borderRadius:999,
  },
  favoriteChipActive: {
    backgroundColor: '#2E7D32',
    borderColor: '#2E7D32',
  },
  favoriteChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2E7D32',
  },
  favoriteChipTextActive: {
    color: '#FFFFFF',
  },
  storeToggleWrap: {
    gap: 8,
    marginTop: 6,
  },
  storeToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E5EAE2',
  },
  storeToggleCardActive: {
    borderColor: '#2E7D32',
    backgroundColor: '#F3F9F1',
  },
  storeToggleInfo: {
    flex: 1,
    marginRight: 10,
  },
  storeToggleName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#243024',
  },
  storeToggleAddress: {
    fontSize: 12,
    color: '#687468',
    marginTop: 2,
  },
  starIcon: {
    fontSize: 20,
    color: '#E59A1C',
  },
  emptyCard:{
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding:20,
    alignItems: 'center',
    gap:8,
  },
  emptyText:{
    fontSize:13,
    color: '#666',
    textAlign: 'center',
  },
  postCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 14,
    marginBottom: 15,
    overflow: 'hidden',
    elevation: 2,
  },
  postImage: {
    width: 120,
    height: 140,
    backgroundColor: '#eee',
  },
  postInfo: {
    flex: 1,
    padding: 12,
    justifyContent: 'center',
  },
  discount: {
    color: '#E53935',
    fontWeight: 'bold',
    fontSize: 13,
  },
  productName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 5,
  },
  storeName: {
    fontSize: 12,
    color: '#777',
    marginTop: 6,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  price: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#E53935',
    marginRight: 8,
  },
  originalPrice: {
    fontSize: 12,
    color: '#999',
    textDecorationLine: 'line-through',
  },
  footer: {
    textAlign: 'center',
    color: '#888',
    marginVertical: 25,
    fontSize: 13,
  },
});
