import { onAuthStateChanged } from 'firebase/auth';
import { collection, doc, onSnapshot, setDoc } from 'firebase/firestore';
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
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { auth, db } from '../../../firebaseConfig';

type Store = {
  id: string;
  name: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  image?: string;
  imageUrl?: string;
};

type Post = {
  id: string;
  storeId: string | null;
  productName: string;
  originalPrice?: number;
  discountPrice?: number;
  discountRate?: number;
  postedAt?: string;
  description?: string;
  image?: string;
  imageUrl?: string;
  photoUrl?: string;
  category?: string;
  latitude?: number;
  longitude?: number;
};

const DISTANCE_OPTIONS = [1, 3, 5, 10, null] as const;
type DistanceOption = (typeof DISTANCE_OPTIONS)[number];

const DEFAULT_FOOD_IMAGE =
  'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600';

const CATEGORY_IMAGES: Record<string, string> = {
  bento: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600',
  bread: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600',
  vegetable: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600',
  deli: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600',
};

function normalizeImageUri(value?: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolvePostImage(post: Post, store: Store | null): string {
  const postImage =
    normalizeImageUri(post.image) ??
    normalizeImageUri(post.imageUrl) ??
    normalizeImageUri(post.photoUrl);
  if (postImage) return postImage;

  const storeImage =
    normalizeImageUri(store?.imageUrl) ?? normalizeImageUri(store?.image);
  if (storeImage) return storeImage;

  const text = `${post.category ?? ''} ${post.productName ?? ''} ${post.description ?? ''}`.toLowerCase();
  if (text.includes('弁当') || text.includes('丼') || text.includes('bento')) {
    return CATEGORY_IMAGES.bento;
  }
  if (text.includes('パン') || text.includes('ベーカリー') || text.includes('bread')) {
    return CATEGORY_IMAGES.bread;
  }
  if (text.includes('野菜') || text.includes('サラダ') || text.includes('vegetable')) {
    return CATEGORY_IMAGES.vegetable;
  }
  if (text.includes('惣菜') || text.includes('揚げ物') || text.includes('deli')) {
    return CATEGORY_IMAGES.deli;
  }

  return DEFAULT_FOOD_IMAGE;
}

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
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(km: number): string {
  if (km < 1) {
    return `約${Math.max(10, Math.round(km * 1000))}m`;
  }
  return `約${km.toFixed(1)}km`;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? 0 : insets.top;
  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;

  const [userId, setUserId] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [stores, setStores] = useState<Store[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [favoriteStoreIds, setFavoriteStoreIds] = useState<string[]>([]);
  const [favoriteNotice, setFavoriteNotice] = useState('');
  const [showStoreManager, setShowStoreManager] = useState(false);

  const [maxDistanceKm, setMaxDistanceKm] = useState<DistanceOption>(5);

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

  const getCurrentLocation = (targetDistance: DistanceOption = maxDistanceKm) => {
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
        setLocationMessage(
          targetDistance === null
            ? '近い順に表示中'
            : `${targetDistance}km圏内を近い順に表示中`
        );
        setIsGettingLocation(false);
      },
      (error) => {
        console.error('現在地の取得に失敗:', error);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage('位置情報の利用が許可されていません。');
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage('位置情報の取得がタイムアウトしました。');
        } else {
          setLocationMessage('現在地を取得できませんでした。');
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
    getCurrentLocation(5);
  }, []);

  useEffect(() => {
    if (!currentLocation) return;
    setLocationMessage(
      maxDistanceKm === null
        ? '近い順に表示中'
        : `${maxDistanceKm}km圏内を近い順に表示中`
    );
  }, [maxDistanceKm, currentLocation]);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setUserId(user ? user.uid : null);
      setAuthChecked(true);
      if (!user) {
        setFavoriteStoreIds([]);
      }
    });
    return () => unsubscribeAuth();
  }, []);

  useEffect(() => {
    if (!userId) return;

    const userRef = doc(db, 'users', userId);
    const unsubscribeUser = onSnapshot(
      userRef,
      (snapshot) => {
        const data = snapshot.data();
        const ids = Array.isArray(data?.favoriteStoreIds)
          ? data.favoriteStoreIds.filter((id): id is string => typeof id === 'string')
          : [];
        setFavoriteStoreIds(ids);
      },
      (error) => {
        console.error('お気に入り店舗の取得エラー:', error);
        setFavoriteNotice('お気に入り店舗の読み込みに失敗しました。');
      }
    );

    return () => unsubscribeUser();
  }, [userId]);

  const toggleFavoriteStore = async (storeId: string) => {
    if (!userId) {
      setFavoriteNotice('お気に入りを保存するにはログインしてください。');
      return;
    }

    const exists = favoriteStoreIds.includes(storeId);
    const nextIds = exists
      ? favoriteStoreIds.filter((id) => id !== storeId)
      : [...favoriteStoreIds, storeId];

    setFavoriteStoreIds(nextIds);
    setFavoriteNotice('');

    try {
      await setDoc(
        doc(db, 'users', userId),
        { favoriteStoreIds: nextIds },
        { merge: true }
      );
    } catch (error) {
      console.error('お気に入り店舗の保存エラー:', error);
      setFavoriteNotice('お気に入り店舗の保存に失敗しました。');
    }
  };

  const enrichedPosts = useMemo(() => {
    const favoriteSet = new Set(favoriteStoreIds);

    return posts.map((post) => {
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

      const isFavorite =
        (post.storeId ? favoriteSet.has(post.storeId) : false) ||
        (store ? favoriteSet.has(store.id) : false);

      return {
        post,
        store,
        storeName: store?.name ?? '近くのお店・投稿',
        imageUri: resolvePostImage(post, store),
        distanceKm,
        isFavorite,
      };
    });
  }, [posts, stores, currentLocation, favoriteStoreIds]);

  const sortByProximityOrDate = (items: typeof enrichedPosts) => {
    if (currentLocation) {
      return [...items].sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity)
      );
    }
    return [...items].sort((a, b) =>
      (b.post.postedAt ?? '').localeCompare(a.post.postedAt ?? '')
    );
  };

  const favoriteDeals = useMemo(() => {
    if (!userId || favoriteStoreIds.length === 0) return [];
    return sortByProximityOrDate(enrichedPosts.filter((item) => item.isFavorite));
  }, [enrichedPosts, userId, favoriteStoreIds, currentLocation]);

  const nearbyDeals = useMemo(() => {
    const filtered = enrichedPosts.filter(({ distanceKm }) => {
      if (!currentLocation || maxDistanceKm === null) return true;
      return distanceKm !== null && distanceKm <= maxDistanceKm;
    });
    return sortByProximityOrDate(filtered);
  }, [enrichedPosts, currentLocation, maxDistanceKm]);

  const renderDealCard = (item: (typeof enrichedPosts)[number]) => {
    const { post, storeName, imageUri, distanceKm } = item;
    return (
      <TouchableOpacity key={post.id} style={styles.postCard} activeOpacity={0.8}>
        <Image source={{ uri: imageUri }} style={styles.postImage} />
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
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 96 + bottomInset }}
      >
        <View style={[styles.headerRow, { paddingTop: Math.max(topInset + 16, 28) }]}>
          <View style={styles.headerLeft}>
            <Text style={styles.appName} numberOfLines={1}>
              No discount No Life
            </Text>
            <Text style={styles.subtitle}>お得に買って、食品ロスを減らそう！</Text>
          </View>

          <View style={styles.headerRight}>
            <Text style={styles.headerBadgeTitle} numberOfLines={1}>
              近隣情報🔍
            </Text>
            <Pressable
              onPress={() => getCurrentLocation(maxDistanceKm)}
              disabled={isGettingLocation}
              style={styles.locationBtn}
            >
              <Text style={styles.locationBtnText} numberOfLines={1}>
                {isGettingLocation ? '取得中...' : '📍 現在地更新'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>お気に入り店舗の割引情報</Text>
            <Pressable onPress={() => setShowStoreManager((prev) => !prev)}>
              <Text style={styles.manageToggleText}>
                {showStoreManager ? '店舗を閉じる' : '店舗を設定'}
              </Text>
            </Pressable>
          </View>

          {favoriteNotice ? <Text style={styles.noticeText}>{favoriteNotice}</Text> : null}

          {showStoreManager && stores.length > 0 ? (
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

          {!authChecked || isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color="#2E7D32" />
              <Text style={styles.emptyText}>読み込み中...</Text>
            </View>
          ) : !userId || favoriteStoreIds.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>お気に入り店舗はありません</Text>
            </View>
          ) : favoriteDeals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                お気に入り店舗の割引情報は現在ありません。
              </Text>
            </View>
          ) : (
            favoriteDeals.map(renderDealCard)
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              近くのお店の割引情報
              {maxDistanceKm !== null ? `（${maxDistanceKm}km以内）` : ''}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {DISTANCE_OPTIONS.map((option) => {
              const isActive = maxDistanceKm === option;
              const label = option === null ? 'すべて' : `${option}km以内`;
              return (
                <Pressable
                  key={option === null ? 'all' : `${option}km`}
                  onPress={() => setMaxDistanceKm(option)}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      isActive && styles.filterChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {locationMessage ? (
            <Text style={styles.locationStatusText}>{locationMessage}</Text>
          ) : null}

          {isLoading ? (
            <View style={styles.emptyCard}>
              <ActivityIndicator color="#2E7D32" />
              <Text style={styles.emptyText}>割引情報を読み込んでいます...</Text>
            </View>
          ) : nearbyDeals.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {currentLocation && maxDistanceKm !== null
                  ? `現在地から${maxDistanceKm}km以内の割引情報は見つかりませんでした。`
                  : '表示できる割引情報がまだありません。'}
              </Text>
            </View>
          ) : (
            nearbyDeals.map(renderDealCard)
          )}
        </View>

        <Text style={styles.footer}>みんなで食品ロスを減らしましょう！</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9F5',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 10,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
  },
  appName: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#2E7D32',
  },
  subtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
  headerRight: {
    flexShrink: 0,
    alignItems: 'center',
    backgroundColor: '#E5F3DF',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    gap: 6,
  },
  headerBadgeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#2E7D32',
  },
  locationBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#C5E1B9',
  },
  locationBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#2E7D32',
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 18,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  manageToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E7D32',
  },
  filterRow: {
    gap: 8,
    paddingBottom: 10,
  },
  filterChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDD5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  filterChipActive: {
    backgroundColor: '#2E7D32',
    borderColor: '#2E7D32',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2E7D32',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  locationStatusText: {
    fontSize: 12,
    color: '#527052',
    marginBottom: 10,
  },
  storeToggleWrap: {
    gap: 8,
    marginBottom: 12,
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
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: '#666',
    textAlign: 'center',
  },
  postCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    elevation: 2,
  },
  postImage: {
    width: 112,
    height: 124,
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
    fontSize: 12,
  },
  productName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 4,
  },
  storeName: {
    fontSize: 12,
    color: '#777',
    marginTop: 5,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
  },
  price: {
    fontSize: 18,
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
    marginVertical: 20,
    fontSize: 13,
  },
  noticeText: {
    fontSize: 12,
    color: '#C62828',
    marginBottom: 8,
  },
});