import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { usePoints } from '@/context/PointContext';
import { onAuthStateChanged } from 'firebase/auth';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '../../../firebaseConfig';

import 'leaflet/dist/leaflet.css';

const JAPAN_BOUNDS: [[number, number], [number, number]] = [
  [20.2, 122.9],
  [45.6, 154.2],
];

type Store = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  imageUrl?: string;
  phone?: string;
  openingHours?: string;
  websiteUrl?: string;
  closedDays?: string;
};

type MapClusterPoint = {
  id: string;
  kind: 'store' | 'unregisteredPost';
  latitude: number;
  longitude: number;
  hasPosts: boolean;
  postCount: number;
};

type PostComment = {
  id: string;
  text: string;
  createdAt: string;
  authorId?: string;
};

type MapCluster = {
  id: string;
  latitude: number;
  longitude: number;
  storeCount: number;
  postCount: number;
  color: string;
  pointIds: string[];
};

type Post = {
  id: string;
  storeId: string | null;
  productName: string;
  originalPrice: number;
  discountPrice: number;
  discountRate: number;
  postedAt: string;
  description?: string;
  imageUrl?: string;
  latitude?: number;
  longitude?: number;
  comments?: PostComment[];
  expiresAt?: Timestamp | null;
};

type FocusTarget = {
  storeId?: string;
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
  imageUrl?: string;
};

const formatDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTimeInput = (date: Date) =>
  `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

const getDefaultExpiry = () => new Date(Date.now() + 168 * 60 * 60 * 1000);

const formatRemainingTime = (milliseconds: number) => {
  if (milliseconds <= 0) return '期限切れ';
  if (milliseconds < 60 * 60 * 1000) {
    return `残り約${Math.max(1, Math.ceil(milliseconds / 60000))}分`;
  }
  return `残り約${Math.floor(milliseconds / (60 * 60 * 1000))}時間`;
};

const getPostRemainingTime = (post: Post) => {
  if (!post.expiresAt) return '削除予定なし';
  return formatRemainingTime(post.expiresAt.toDate().getTime() - Date.now());
};

function parseCoord(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

export default function SearchScreen() {
  const params = useLocalSearchParams<{
    storeId?: string;
    lat?: string;
    lng?: string;
    storeName?: string;
    storeAddress?: string;
    storeImageUrl?: string;
  }>();

  const { addPoints, spendPoints } = usePoints();
  const [MapComponent, setMapComponent] = useState<any>(null);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  const [selectedMapStore, setSelectedMapStore] = useState<Store | null>(null);
  const [selectedMapPost, setSelectedMapPost] = useState<Post | null>(null);
  const detailSheetTranslateY = useRef(new Animated.Value(520)).current;
  const detailSheetHeight = useRef(0);
  const detailSheetCollapsed = useRef(false);
  const detailSheetDragStart = useRef(0);
  const detailSheetPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 3,
      onPanResponderGrant: () => {
        detailSheetDragStart.current = detailSheetCollapsed.current
          ? Math.max(0, detailSheetHeight.current - 182)
          : 0;
      },
      onPanResponderMove: (_, gestureState) => {
        const collapsedY = Math.max(0, detailSheetHeight.current - 182);
        const nextY = Math.max(0, Math.min(collapsedY, detailSheetDragStart.current + gestureState.dy));
        detailSheetTranslateY.setValue(nextY);
      },
      onPanResponderRelease: (_, gestureState) => {
        const collapsedY = Math.max(0, detailSheetHeight.current - 182);
        const shouldCollapse =
          gestureState.dy > 55 ||
          (Math.abs(gestureState.dy) <= 55 && detailSheetDragStart.current > collapsedY / 2);
        detailSheetCollapsed.current = shouldCollapse;
        Animated.spring(detailSheetTranslateY, {
          toValue: shouldCollapse ? collapsedY : 0,
          useNativeDriver: true,
          damping: 24,
          stiffness: 220,
          mass: 0.85,
        }).start();
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  const [screen, setScreen] = useState<'map' | 'form'>('map');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [commentTargetPostId, setCommentTargetPostId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [isSendingComment, setIsSendingComment] = useState(false);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [unregisteredLocation, setUnregisteredLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [draftPinLocation, setDraftPinLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [searchMode, setSearchMode] = useState<'posts' | 'stores'>('posts');
  const [searchQuery, setSearchQuery] = useState('');
  const [mapFocus, setMapFocus] = useState<{ latitude: number; longitude: number } | null>(null);
  const [isSearchPanelOpen, setIsSearchPanelOpen] = useState(false);
  const searchPanelProgress = useRef(new Animated.Value(0)).current;

  const [stores, setStores] = useState<Store[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const lastFocusedKeyRef = useRef<string>('');

  const focusTarget = useMemo<FocusTarget | null>(() => {
    const paramStoreId =
      typeof params.storeId === 'string' ? params.storeId : undefined;
    const matchedStore = paramStoreId
      ? stores.find((s) => s.id === paramStoreId)
      : undefined;

    const lat =
      typeof matchedStore?.latitude === 'number'
        ? matchedStore.latitude
        : parseCoord(params.lat);
    const lng =
      typeof matchedStore?.longitude === 'number'
        ? matchedStore.longitude
        : parseCoord(params.lng);

    if (lat === null || lng === null) return null;

    return {
      storeId: matchedStore?.id ?? paramStoreId,
      latitude: lat,
      longitude: lng,
      name: matchedStore?.name ?? params.storeName,
      address: matchedStore?.address ?? params.storeAddress,
      imageUrl: matchedStore?.imageUrl ?? params.storeImageUrl,
    };
  }, [
    params.storeId,
    params.lat,
    params.lng,
    params.storeName,
    params.storeAddress,
    params.storeImageUrl,
    stores,
  ]);

  useEffect(() => {
    if (!focusTarget) return;

    const key = `${focusTarget.storeId ?? ''}:${focusTarget.latitude}:${focusTarget.longitude}`;
    if (lastFocusedKeyRef.current === key) return;
    lastFocusedKeyRef.current = key;

    const matchedStore = focusTarget.storeId
      ? stores.find((s) => s.id === focusTarget.storeId) ?? null
      : null;

    setScreen('map');
    if (matchedStore) {
      setSelectedMapPost(null);
      setSelectedMapStore(matchedStore);
    }
    setMapFocus({ latitude: focusTarget.latitude, longitude: focusTarget.longitude });
  }, [focusTarget, stores]);

  useEffect(() => {
    if (selectedMapStore || selectedMapPost) {
      detailSheetCollapsed.current = false;
      Animated.spring(detailSheetTranslateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 24,
        stiffness: 220,
        mass: 0.85,
      }).start();
    }
  }, [selectedMapStore?.id, selectedMapPost?.id, detailSheetTranslateY]);

  const closeMapDetail = () => {
    Animated.timing(detailSheetTranslateY, {
      toValue: 520,
      duration: 220,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setSelectedMapStore(null);
        setSelectedMapPost(null);
      }
    });
  };

  useEffect(() => {
    Animated.timing(searchPanelProgress, {
      toValue: isSearchPanelOpen ? 1 : 0,
      duration: 240,
      useNativeDriver: true,
    }).start();
  }, [isSearchPanelOpen, searchPanelProgress]);

  const activeCommentPost = useMemo(
    () => posts.find((post) => post.id === commentTargetPostId) ?? null,
    [posts, commentTargetPostId]
  );
  const [mapClusters, setMapClusters] = useState<MapCluster[]>([]);
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [favoriteStoreIds, setFavoriteStoreIds] = useState<string[]>([]);
  const [storeImageUrls, setStoreImageUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setUid(user?.uid ?? null);
      if (!user) setFavoriteStoreIds([]);
    });
    return unsubscribeAuth;
  }, []);

  useEffect(() => {
    if (!uid) {
      setFavoriteStoreIds([]);
      return;
    }

    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        const data = snapshot.data();
        setFavoriteStoreIds(
          Array.isArray(data?.favoriteStoreIds) ? data.favoriteStoreIds : []
        );
      },
      (error) => console.error('お気に入り店舗の取得エラー:', error)
    );

    return unsubscribe;
  }, [uid]);

  const isFavoriteStore = (storeId: string) => favoriteStoreIds.includes(storeId);

  const toggleFavoriteStore = async (storeId: string) => {
    if (!uid) {
      window.alert('お気に入り機能を使うにはログインしてください。');
      return;
    }

    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          favoriteStoreIds: isFavoriteStore(storeId)
            ? arrayRemove(storeId)
            : arrayUnion(storeId),
        },
        { merge: true }
      );
    } catch (error) {
      console.error('お気に入り店舗の更新エラー:', error);
      window.alert('お気に入りを更新できませんでした。');
    }
  };

  const handleAddComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed || !activeCommentPost) return;

    const currentUid = uid ?? auth.currentUser?.uid;
    if (!currentUid) {
      window.alert('コメントを投稿するにはログインしてください。');
      return;
    }

    setIsSendingComment(true);
    try {
      const newComment: PostComment = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        text: trimmed,
        createdAt: new Date().toISOString(),
        authorId: currentUid,
      };

      await updateDoc(doc(db, 'posts', activeCommentPost.id), {
        comments: arrayUnion(newComment),
      });

      setCommentText('');
      addPoints(50);
      window.alert('コメントを投稿しました！（+50 エコポイント獲得）');
    } catch (error) {
      console.error('コメントの送信に失敗しました:', error);
      window.alert('コメントを送信できませんでした。通信状態をご確認ください。');
    } finally {
      setIsSendingComment(false);
    }
  };

  const handleDeleteComment = async (comment: PostComment) => {
    const currentUid = uid ?? auth.currentUser?.uid;
    if (!activeCommentPost || !currentUid || comment.authorId !== currentUid) return;

    const confirmed = window.confirm('このコメントを削除しますか？');
    if (!confirmed) return;

    try {
      await updateDoc(doc(db, 'posts', activeCommentPost.id), {
        comments: arrayRemove(comment),
      });
      spendPoints(50);
    } catch (error) {
      console.error('コメントの削除に失敗しました:', error);
      window.alert('コメントを削除できませんでした。通信状態をご確認ください。');
    }
  };

  const formatCommentTime = (isoString: string) => {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${month}/${day} ${hours}:${minutes}`;
  };

  useEffect(() => {
    let active = true;

    const resolveStoreImages = async () => {
      const entries = await Promise.all(
        stores
          .filter((store) => !!store.imageUrl)
          .map(async (store) => {
            const imageUrl = store.imageUrl!;
            try {
              const resolvedUrl = imageUrl.startsWith('gs://')
                ? await getDownloadURL(ref(storage, imageUrl))
                : imageUrl;
              return [store.id, resolvedUrl] as const;
            } catch (error) {
              console.error(`店舗画像の取得に失敗しました (${store.id}):`, error);
              return [store.id, ''] as const;
            }
          })
      );

      if (active) {
        setStoreImageUrls(
          Object.fromEntries(entries.filter(([, url]) => Boolean(url)))
        );
      }
    };

    void resolveStoreImages();
    return () => {
      active = false;
    };
  }, [stores]);
  // ※これ以降の投稿フォーム・コメントModal・StyleSheet部分は元のファイルのまま残すか、
  //   末尾の閉じ括弧まで揃えてください。

  const [productName, setProductName] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [description, setDescription] = useState('');
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [selectedImageMimeType, setSelectedImageMimeType] = useState<string>('image/jpeg');
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [showPreviewMessage, setShowPreviewMessage] = useState(false);
  // 新規投稿の削除予定日時。初期値はフォームを開いた時点から7日後です。
  const [expiryDate, setExpiryDate] = useState(() => formatDateInput(getDefaultExpiry()));
  const [expiryTime, setExpiryTime] = useState(() => formatTimeInput(getDefaultExpiry()));
  const [previewRemainingText, setPreviewRemainingText] = useState('');

  useEffect(() => {
    let active = true;

    async function loadMap() {
      const [leaflet, leafletCore] = await Promise.all([
        import('react-leaflet'),
        import('leaflet'),
      ]);
      if (active) {
        setMapComponent(() => ({ ...leaflet, Marker: leaflet.Marker, divIcon: leafletCore.divIcon }));
      }
    }

    loadMap();
    return () => {
      active = false;
    };
  }, []);

  // Firestoreの店舗・商品データをリアルタイムで監視
  useEffect(() => {
    const unsubscribeStores = onSnapshot(
      collection(db, 'stores'),
      (snapshot) => {
        const storeList = snapshot.docs.map((document) => ({
          ...document.data(),
          id: document.id,
        })) as Store[];

        setStores(storeList);
      },
      (error) => {
        console.error('店舗情報の取得エラー:', error);
      }
    );

    const unsubscribePosts = onSnapshot(
      collection(db, 'posts'),
      (snapshot) => {
        const now = Date.now();
        const postList = snapshot.docs
          .map((document) => ({
            ...document.data(),
            id: document.id,
          }))
          // TTLによるFirestore削除が反映されるまでの間も、期限切れ投稿は画面に出しません。
          .filter((post: any) => !post.expiresAt?.toDate || post.expiresAt.toDate().getTime() > now) as Post[];

        setPosts(postList);
      },
      (error) => {
        console.error('商品情報の取得エラー:', error);
      }
    );

    return () => {
      unsubscribeStores();
      unsubscribePosts();
    };
  }, []);

  const discountRate = useMemo(() => {
    const original = Number(originalPrice);
    const discounted = Number(discountPrice);
    if (!originalPrice || !discountPrice || original <= 0 || discounted < 0 || discounted > original) {
      return null;
    }
    return Math.round(((original - discounted) / original) * 100);
  }, [originalPrice, discountPrice]);

  // 投稿の位置を取得（店舗投稿は店舗の座標、店舗未登録投稿は投稿自体の座標）
  const getPostLocation = (post: Post) => {
    if (post.storeId) {
      const store = stores.find((item) => item.id === post.storeId);
      return store ? { latitude: store.latitude, longitude: store.longitude } : null;
    }
    if (typeof post.latitude === 'number' && typeof post.longitude === 'number') {
      return { latitude: post.latitude, longitude: post.longitude };
    }
    return null;
  };

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredPosts = useMemo(
    () => posts.filter((post) => {
      const store = stores.find((item) => item.id === post.storeId);
      const searchableText = `${post.productName} ${post.description ?? ''} ${store?.name ?? ''} ${store?.address ?? ''}`.toLocaleLowerCase();
      return normalizedQuery.length === 0 || searchableText.includes(normalizedQuery);
    }),
    [posts, stores, normalizedQuery]
  );
  const filteredStores = useMemo(
    () => stores.filter((store) =>
      `${store.name} ${store.address}`.toLocaleLowerCase().includes(normalizedQuery)
    ),
    [stores, normalizedQuery]
  );
  const nearbyPosts = useMemo(() => {
    if (!currentLocation) return [];
    const distanceKm = (latitude: number, longitude: number) => {
      const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
      const earthRadiusKm = 6371;
      const dLat = toRadians(latitude - currentLocation.latitude);
      const dLon = toRadians(longitude - currentLocation.longitude);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(currentLocation.latitude)) *
          Math.cos(toRadians(latitude)) *
          Math.sin(dLon / 2) ** 2;
      return 2 * earthRadiusKm * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    return posts
      .map((post) => {
        const location = getPostLocation(post);
        return location ? { post, location, distance: distanceKm(location.latitude, location.longitude) } : null;
      })
      .filter((item): item is { post: Post; location: { latitude: number; longitude: number }; distance: number } =>
        item !== null && item.distance <= 5
      )
      .sort((a, b) => a.distance - b.distance);
  }, [posts, stores, currentLocation]);

  // 縮小時にまとめる対象。店舗に紐づく投稿数も投稿件数として集計します。
  const mapClusterPoints = useMemo<MapClusterPoint[]>(() => {
    const storePoints: MapClusterPoint[] = stores.map((store) => {
      const storePostCount = posts.filter((post) => post.storeId === store.id).length;
      return {
        id: `store:${store.id}`,
        kind: 'store',
        latitude: store.latitude,
        longitude: store.longitude,
        hasPosts: storePostCount > 0,
        postCount: storePostCount,
      };
    });
    const unregisteredPostPoints: MapClusterPoint[] = posts
      .filter((post) => post.storeId === null && post.latitude !== undefined && post.longitude !== undefined)
      .map((post) => ({
        id: `post:${post.id}`,
        kind: 'unregisteredPost',
        latitude: post.latitude!,
        longitude: post.longitude!,
        hasPosts: false,
        postCount: 1,
      }));
    return [...storePoints, ...unregisteredPostPoints];
  }, [stores, posts]);

  const moveToLocation = (location: { latitude: number; longitude: number }) => {
    setMapFocus(location);
    setIsSearchPanelOpen(false);
  };

  const openPostForm = (store: Store) => {
    setEditingPostId(null);
    const defaultExpiry = getDefaultExpiry();
    setExpiryDate(formatDateInput(defaultExpiry));
    setExpiryTime(formatTimeInput(defaultExpiry));
    setPreviewRemainingText('');
    setSelectedImageUri(null);
    setExistingImageUrl(null);
    setSelectedImageMimeType('image/jpeg');
    setSelectedStore(store);
    setUnregisteredLocation(null);
    setShowPreviewMessage(false);
    setSaveMessage('');
    setScreen('form');
  };

  const startUnregisteredPost = () => {
    setDraftPinLocation(null);
    setIsPickingLocation(true);
    setSaveMessage('');
  };

  const selectUnregisteredPostLocation = (latitude: number, longitude: number) => {
    setDraftPinLocation({ latitude, longitude });
    setIsPickingLocation(false);
  };

  const openUnregisteredPostForm = (latitude: number, longitude: number) => {
    setEditingPostId(null);
    const defaultExpiry = getDefaultExpiry();
    setExpiryDate(formatDateInput(defaultExpiry));
    setExpiryTime(formatTimeInput(defaultExpiry));
    setPreviewRemainingText('');
    setSelectedImageUri(null);
    setExistingImageUrl(null);
    setSelectedImageMimeType('image/jpeg');
    setSelectedStore(null);
    setUnregisteredLocation({ latitude, longitude });
    setDraftPinLocation(null);
    setIsPickingLocation(false);
    setShowPreviewMessage(false);
    setSaveMessage('');
    setScreen('form');
  };

  const openEditPostForm = (post: Post) => {
    setEditingPostId(post.id);
    setSelectedImageUri(null);
    setExistingImageUrl(post.imageUrl ?? null);
    setSelectedImageMimeType('image/jpeg');
    setSelectedStore(post.storeId ? stores.find((store) => store.id === post.storeId) ?? null : null);
    setUnregisteredLocation(
      post.storeId === null && post.latitude !== undefined && post.longitude !== undefined
        ? { latitude: post.latitude, longitude: post.longitude }
        : null
    );
    setProductName(post.productName ?? '');
    setOriginalPrice(String(post.originalPrice ?? ''));
    setDiscountPrice(String(post.discountPrice ?? ''));
    setDescription(post.description ?? '');
    setSaveMessage('');
    setShowPreviewMessage(false);
    setPreviewRemainingText('');
    setScreen('form');
  };

  const pickPostImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setSaveMessage('写真へのアクセスを許可してください。');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]) return;
      setSelectedImageUri(result.assets[0].uri);
      setSelectedImageMimeType(result.assets[0].mimeType || 'image/jpeg');
      setSaveMessage('');
    } catch (error) {
      console.error('写真の選択に失敗しました:', error);
      setSaveMessage('写真を選択できませんでした。もう一度お試しください。');
    }
  };

  const deletePost = async (post: Post) => {
    const confirmed = window.confirm(`「${post.productName}」の投稿を削除しますか？この操作は取り消せません。`);
    if (!confirmed) return;

    setIsDeleting(true);
    setSaveMessage('');
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      setSaveMessage('投稿を削除しました。');
    } catch (error) {
      console.error('投稿の削除に失敗しました:', error);
      setSaveMessage('投稿を削除できませんでした。Firestoreの設定や通信状態をご確認ください。');
    } finally {
      setIsDeleting(false);
    }
  };

  const showPostPreview = () => {
    if (!productName.trim() || !originalPrice || !discountPrice || discountRate === null) {
      setSaveMessage('商品名・通常価格・値引き価格を正しく入力してください。');
      return;
    }
    if (!selectedStore && !unregisteredLocation) {
      setSaveMessage('投稿する場所を地図上で選択してください。');
      return;
    }

    if (!editingPostId) {
      const expiresAtDate = new Date(`${expiryDate}T${expiryTime}:00`);
      const remainingMilliseconds = expiresAtDate.getTime() - Date.now();
      if (
        !Number.isFinite(expiresAtDate.getTime()) ||
        remainingMilliseconds <= 0 ||
        remainingMilliseconds > 168 * 60 * 60 * 1000
      ) {
        setSaveMessage('削除予定日時は現在より後、7日以内に設定してください。');
        setShowPreviewMessage(false);
        return;
      }
      setPreviewRemainingText(formatRemainingTime(remainingMilliseconds));
    } else {
      setPreviewRemainingText('編集では削除予定日時を変更しません');
    }

    setSaveMessage('');
    setShowPreviewMessage(true);
  };

  const savePost = async () => {
    if (!productName.trim() || !originalPrice || !discountPrice || discountRate === null) {
      setSaveMessage('商品名・通常価格・値引き価格を正しく入力してください。');
      return;
    }
    if (!selectedStore && !unregisteredLocation) {
      setSaveMessage('投稿する場所を地図上で選択してください。');
      return;
    }
    const expiresAtDate = new Date(`${expiryDate}T${expiryTime}:00`);
    const remainingMilliseconds = expiresAtDate.getTime() - Date.now();
    const maxExpiryMilliseconds = 168 * 60 * 60 * 1000;
    if (
      !editingPostId &&
      (!Number.isFinite(expiresAtDate.getTime()) ||
        remainingMilliseconds <= 0 ||
        remainingMilliseconds > maxExpiryMilliseconds)
    ) {
      setShowPreviewMessage(false);
      setSaveMessage('削除予定日時は現在より後、7日以内に設定してください。');
      return;
    }

    setIsSaving(true);
    setSaveMessage('');
    try {
      let imageUrl = existingImageUrl ?? undefined;
      let imagePath: string | undefined;
      if (selectedImageUri) {
        const currentUid = uid ?? auth.currentUser?.uid;
        if (!currentUid) {
          throw new Error('ユーザー情報を取得できませんでした。');
        }
        const imageBlob = await (await fetch(selectedImageUri)).blob();
        const extension = selectedImageMimeType.split('/')[1]?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
        imagePath = `posts/${currentUid}/${Date.now()}.${extension}`;
        const imageRef = ref(storage, imagePath);
        await uploadBytes(imageRef, imageBlob, { contentType: selectedImageMimeType });
        imageUrl = await getDownloadURL(imageRef);
      }

      const postData = {
        storeId: selectedStore ? selectedStore.id : null,
        productName: productName.trim(),
        originalPrice: Number(originalPrice),
        discountPrice: Number(discountPrice),
        discountRate,
        description: description.trim(),
        ...(imageUrl ? { imageUrl } : {}),
        ...(imagePath ? { imagePath } : {}),
        ...(selectedStore ? {} : {
          latitude: unregisteredLocation!.latitude,
          longitude: unregisteredLocation!.longitude,
        }),
      };

      if (editingPostId) {
        await updateDoc(doc(db, 'posts', editingPostId), {
          ...postData,
          updatedAt: new Date().toISOString(),
        });
      } else {
        const postedAt = new Date();
        // 指定した削除予定日時をFirestore TTL用Timestampとして保存します。
        const expiresAt = new Date(`${expiryDate}T${expiryTime}:00`);
        await addDoc(collection(db, 'posts'), {
          ...postData,
          postedAt: postedAt.toISOString(),
          // Firestore TTLの対象フィールド（Timestamp型）
          expiresAt: Timestamp.fromDate(expiresAt),
        });
      }
      setProductName('');
      setOriginalPrice('');
      setDiscountPrice('');
      setDescription('');
      setSelectedImageUri(null);
      setExistingImageUrl(null);
      setSelectedImageMimeType('image/jpeg');
      setSelectedStore(null);
      setUnregisteredLocation(null);
      setEditingPostId(null);
      setShowPreviewMessage(false);
      setPreviewRemainingText('');
      setScreen('map');
      setSaveMessage(editingPostId ? '投稿を更新しました。' : '投稿を保存しました。');
    } catch (error) {
      console.error('投稿の保存に失敗しました:', error);
      setSaveMessage('投稿を保存できませんでした。Firestoreの設定や通信状態をご確認ください。');
    } finally {
      setIsSaving(false);
    }
  };

  const getCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMessage('このブラウザでは位置情報を利用できません。');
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
        setMapFocus(location);
        setLocationMessage('現在地を地図に表示しました。');
        setIsGettingLocation(false);
      },
      (error) => {
        console.error('現在地の取得に失敗しました:', error);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage('位置情報の利用が許可されていません。ブラウザの設定をご確認ください。');
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage('現在地の取得がタイムアウトしました。もう一度お試しください。');
        } else {
          setLocationMessage('現在地を取得できませんでした。位置情報の設定や通信状態をご確認ください。');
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


  const closePostForm = () => {
    // 地図コンポーネントはアンマウントせず非表示にするため、戻った際も地図の位置を保ちます。
    setScreen('map');
    setEditingPostId(null);
    const defaultExpiry = getDefaultExpiry();
    setExpiryDate(formatDateInput(defaultExpiry));
    setExpiryTime(formatTimeInput(defaultExpiry));
    setPreviewRemainingText('');
    setProductName('');
    setOriginalPrice('');
    setDiscountPrice('');
    setDescription('');
    setSelectedImageUri(null);
    setExistingImageUrl(null);
    setSelectedImageMimeType('image/jpeg');
    setShowPreviewMessage(false);
    setSelectedStore(null);
    setUnregisteredLocation(null);
  };

  // 地図用の子コンポーネントは一度だけ生成し、親画面の再描画で作り直されないようにします。
  // これにより検索パネルやFirestoreの更新で地図が再初期化されるのを防ぎます。
  const mapHelpers = useMemo(() => {
    if (!MapComponent) return null;

    const { useMapEvents, useMap } = MapComponent;

    const MapClusterController = ({
      points,
      onClusters,
    }: {
      points: MapClusterPoint[];
      onClusters: (clusters: MapCluster[]) => void;
    }) => {
      const map = useMap();
      useEffect(() => {
        const updateClusters = () => {
          // 十分に拡大している場合は、従来どおり個別マーカーを表示します。
          if (map.getZoom() >= 13) {
            onClusters([]);
            return;
          }

          const pixelPoints = points
            .filter((point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude))
            .map((point) => ({
              point,
              pixel: map.latLngToLayerPoint([point.latitude, point.longitude]),
            }));
          const remaining = new Set(pixelPoints.map((_, index) => index));
          const clusters: MapCluster[] = [];
          const clusterDistance = 58;

          while (remaining.size > 0) {
            const firstIndex = remaining.values().next().value as number;
            remaining.delete(firstIndex);
            const members = [pixelPoints[firstIndex]];
            let expanded = true;

            // 近接点を連結してまとめ、密集したエリアを一つのクラスターにします。
            while (expanded) {
              expanded = false;
              for (const candidateIndex of Array.from(remaining)) {
                const candidate = pixelPoints[candidateIndex];
                const isNear = members.some(({ pixel }) => pixel.distanceTo(candidate.pixel) <= clusterDistance);
                if (isNear) {
                  members.push(candidate);
                  remaining.delete(candidateIndex);
                  expanded = true;
                }
              }
            }

            if (members.length < 2) continue;
            const memberPoints = members.map(({ point }) => point);
            const storeCount = memberPoints.filter((point) => point.kind === 'store').length;
            const unregisteredPostCount = memberPoints.filter((point) => point.kind === 'unregisteredPost').length;
            const postCount = memberPoints.reduce((total, point) => total + point.postCount, 0);
            // 色の優先順位：緑（投稿あり店舗）＞オレンジ（店舗なし投稿）＞灰色（店舗のみ）。
            const color = memberPoints.some((point) => point.kind === 'store' && point.hasPosts)
              ? '#35A853'
              : unregisteredPostCount > 0
                ? '#F39C35'
                : '#999999';

            clusters.push({
              id: memberPoints.map((point) => point.id).sort().join('|'),
              latitude: memberPoints.reduce((sum, point) => sum + point.latitude, 0) / memberPoints.length,
              longitude: memberPoints.reduce((sum, point) => sum + point.longitude, 0) / memberPoints.length,
              storeCount,
              postCount,
              color,
              pointIds: memberPoints.map((point) => point.id),
            });
          }

          onClusters(clusters);
        };

        updateClusters();
        map.on('zoomend moveend resize', updateClusters);
        return () => {
          map.off('zoomend moveend resize', updateClusters);
        };
      }, [map, points, onClusters]);
      return null;
    };

    const ZoomButtons = () => {
      const map = useMap();
      const buttonStyle = {
        width: 38,
        height: 38,
        backgroundColor: '#FFFFFF',
        alignItems: 'center' as const,
        justifyContent: 'center' as const,
        borderWidth: 1,
        borderColor: '#C8D0C8',
      };

      return (
        <View
          onClick={(event: any) => event.stopPropagation()}
          style={{
            position: 'absolute',
            left: 22,
            bottom: 114,
            zIndex: 1000,
            elevation: 6,
            borderRadius: 8,
            overflow: 'hidden',
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 4,
          }}
        >
          <Pressable
            onPress={() => map.zoomIn()}
            accessibilityRole="button"
            accessibilityLabel="地図を拡大"
            style={buttonStyle}
          >
            <Text style={{ fontSize: 25, lineHeight: 29, color: '#263326', fontWeight: 'bold' }}>+</Text>
          </Pressable>
          <Pressable
            onPress={() => map.zoomOut()}
            accessibilityRole="button"
            accessibilityLabel="地図を縮小"
            style={{ ...buttonStyle, borderTopWidth: 0 }}
          >
            <Text style={{ fontSize: 25, lineHeight: 29, color: '#263326', fontWeight: 'bold' }}>−</Text>
          </Pressable>
        </View>
      );
    };

    const MapClickHandler = ({ onSelect }: { onSelect: (latitude: number, longitude: number) => void }) => {
      useMapEvents({
        click(event: any) {
          onSelect(event.latlng.lat, event.latlng.lng);
        },
      });
      return null;
    };

    const MapCenterUpdater = ({ location }: { location: { latitude: number; longitude: number } | null }) => {
      const map = useMap();
      useEffect(() => {
        if (location) {
          map.setView([location.latitude, location.longitude], 15);
        }
      }, [map, location]);
      return null;
    };

    // 画面サイズに合わせて日本全体が収まる縮小限界を計算し、範囲外への移動も防ぎます。
    const MapBoundsController = () => {
      const map = useMap();
      useEffect(() => {
        map.setMaxBounds(JAPAN_BOUNDS);
        const updateZoomLimit = () => {
          map.invalidateSize();
          const japanMinZoom = map.getBoundsZoom(JAPAN_BOUNDS);
          map.setMinZoom(japanMinZoom);
          if (map.getZoom() < japanMinZoom) {
            map.fitBounds(JAPAN_BOUNDS);
          } else {
            map.panInsideBounds(JAPAN_BOUNDS, { animate: false });
          }
        };

        updateZoomLimit();
        map.on('resize', updateZoomLimit);
        return () => {
          map.off('resize', updateZoomLimit);
        };
      }, [map]);
      return null;
    };

    return { MapBoundsController, MapClickHandler, MapCenterUpdater, MapClusterController, ZoomButtons };
  }, [MapComponent]);

  if (!MapComponent) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator />
        <Text>地図を読み込んでいます...</Text>
      </View>
    );
  }

  const { MapContainer, TileLayer, CircleMarker, Popup, Marker, divIcon } = MapComponent;
  const { MapBoundsController, MapClickHandler, MapCenterUpdater, MapClusterController, ZoomButtons } = mapHelpers!;

  const center: [number, number] = [35.1709, 136.8815];

  const inputStyle = {
    borderWidth: 1,
    borderColor: '#D7DDD5',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
    fontSize: 16,
    color: '#243024',
  } as const;

  function parseCoord(value: string | string[] | undefined): number | null {
    const raw = Array.isArray(value) ? value[0] : value;
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#F7F9F5' }}>
      {/* 地図画面はフォーム表示中も保持し、閉じたときに同じ位置へ戻します。 */}
      <View
        style={{
          flex: 1,
          padding: 0,
          display: screen === 'map' ? 'flex' : 'none',
        }}
      >
        {locationMessage ? (
          <View style={{ position: 'absolute', top: 74, left: 16, right: 16, zIndex: 1200, backgroundColor: '#FFFFFF', borderRadius: 9, padding: 9, elevation: 3 }}>
            <Text style={{ color: locationMessage.includes('表示しました') ? '#287A3B' : '#805A16', fontSize: 12 }}>{locationMessage}</Text>
          </View>
        ) : null}

        {isPickingLocation ? (
          <View style={{ position: 'absolute', top: 74, left: 16, right: 16, zIndex: 1200, backgroundColor: '#FFF6E5', borderRadius: 9, padding: 10 }}>
            <Text style={{ color: '#805A16', fontWeight: 'bold', textAlign: 'center' }}>投稿したい場所を地図上でタップしてください</Text>
          </View>
        ) : null}
        {draftPinLocation && !isPickingLocation ? (
          <View style={{ position: 'absolute', top: 74, left: 16, right: 16, zIndex: 1200, backgroundColor: '#FFF6E5', borderRadius: 9, padding: 10 }}>
            <Text style={{ color: '#805A16', fontWeight: 'bold', textAlign: 'center' }}>オレンジのマーカーをタップすると「投稿する」ボタンが表示されます</Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => setIsSearchPanelOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityLabel={isSearchPanelOpen ? '検索パネルを閉じる' : '検索パネルを開く'}
          style={{ position: 'absolute', top: 14, left: 16, right: 16, zIndex: 1300, backgroundColor: '#FFFFFF', borderRadius: 24, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', borderWidth: 1, borderColor: '#E1E7DF', elevation: 5, shadowColor: '#000000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.16, shadowRadius: 4 }}
        >
          <Text style={{ color: '#243024', fontWeight: 'bold', fontSize: 15 }}>
            {isSearchPanelOpen ? '⌃  検索・近くの投稿を閉じる' : '⌕  商品・店舗を検索 ／ 近くの投稿'}
          </Text>
        </Pressable>

        <Animated.View
          pointerEvents={isSearchPanelOpen ? 'auto' : 'none'}
          style={{
            position: 'absolute', top: 62, left: 12, right: 12, zIndex: 1250,
            maxHeight: '68%', backgroundColor: '#FFFFFF', borderRadius: 14,
            borderWidth: 1, borderColor: '#E3E8E1', padding: 12, elevation: 8,
            shadowColor: '#000000', shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.2, shadowRadius: 6, opacity: searchPanelProgress,
            transform: [{ translateY: searchPanelProgress.interpolate({ inputRange: [0, 1], outputRange: [-520, 0] }) }],
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={searchMode === 'posts' ? '商品名・説明文から検索' : '店舗名・住所から検索'}
              placeholderTextColor="#899389"
              style={{ borderWidth: 1, borderColor: '#D7DDD5', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: '#243024', marginBottom: 9 }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => setSearchMode('posts')} style={{ flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', backgroundColor: searchMode === 'posts' ? '#287A3B' : '#EEF2EC' }}>
                <Text style={{ color: searchMode === 'posts' ? '#FFFFFF' : '#526052', fontWeight: 'bold' }}>投稿を探す</Text>
              </Pressable>
              <Pressable onPress={() => setSearchMode('stores')} style={{ flex: 1, paddingVertical: 9, borderRadius: 8, alignItems: 'center', backgroundColor: searchMode === 'stores' ? '#287A3B' : '#EEF2EC' }}>
                <Text style={{ color: searchMode === 'stores' ? '#FFFFFF' : '#526052', fontWeight: 'bold' }}>店舗を探す</Text>
              </Pressable>
            </View>
            <View style={{ marginTop: 8 }}>
              {searchMode === 'posts' ? (
                filteredPosts.length > 0 ? filteredPosts.slice(0, 8).map((post) => {
                  const store = stores.find((item) => item.id === post.storeId);
                  const location = getPostLocation(post);
                  return (
                    <Pressable key={post.id} disabled={!location} onPress={() => location && moveToLocation(location)} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#EEF1EC', opacity: location ? 1 : 0.5 }}>
                      {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={{ width: 88, height: 64, borderRadius: 7, marginBottom: 5 }} resizeMode="cover" /> : null}
                      <Text style={{ color: '#243024', fontWeight: 'bold' }}>{post.productName}</Text>
                      <Text style={{ color: '#687468', fontSize: 12 }}>{store?.name ?? '店舗未登録'} ・ {post.discountPrice.toLocaleString()}円（{post.discountRate}% OFF）</Text>
                      <Text style={{ color: '#B8751F', fontSize: 12, fontWeight: '600' }}>削除まで：{getPostRemainingTime(post)}</Text>
                      {!location ? <Text style={{ color: '#A16A22', fontSize: 11 }}>位置情報がないため地図に移動できません</Text> : null}
                    </Pressable>
                  );
                }) : <Text style={{ color: '#687468', paddingVertical: 8 }}>該当する投稿はありません。</Text>
              ) : (
                filteredStores.length > 0 ? filteredStores.slice(0, 8).map((store) => (
                  <View key={store.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#EEF1EC' }}>
                    <Pressable
                      onPress={() => moveToLocation({ latitude: store.latitude, longitude: store.longitude })}
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 8 }}
                    >
                      {storeImageUrls[store.id] ? (
                        <Image source={{ uri: storeImageUrls[store.id] }} style={{ width: 64, height: 52, borderRadius: 7 }} resizeMode="cover" />
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#243024', fontWeight: 'bold' }}>{store.name}</Text>
                        <Text style={{ color: '#687468', fontSize: 12 }}>{store.address}</Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => toggleFavoriteStore(store.id)}
                      accessibilityRole="button"
                      accessibilityLabel={isFavoriteStore(store.id) ? `${store.name}のお気に入りを解除` : `${store.name}をお気に入りに追加`}
                      hitSlop={8}
                      style={{ paddingHorizontal: 12, paddingVertical: 8 }}
                    >
                      <Text style={{ fontSize: 24, color: isFavoriteStore(store.id) ? '#E05252' : '#AAB3AA' }}>
                        {isFavoriteStore(store.id) ? '♥' : '♡'}
                      </Text>
                    </Pressable>
                  </View>
                )) : <Text style={{ color: '#687468', paddingVertical: 8 }}>該当する店舗はありません。</Text>
              )}
            </View>
            <View style={{ height: 1, backgroundColor: '#E8EDE6', marginVertical: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
              <Text style={{ color: '#243024', fontWeight: 'bold', fontSize: 15 }}>近くの投稿（5km以内）</Text>
              <Pressable onPress={getCurrentLocation} disabled={isGettingLocation}>
                <Text style={{ color: '#2878E5', fontWeight: 'bold', fontSize: 12 }}>{isGettingLocation ? '取得中…' : '現在地を更新'}</Text>
              </Pressable>
            </View>
            {!currentLocation ? (
              <Text style={{ color: '#687468', fontSize: 12 }}>現在地を取得すると、近くの商品投稿を距離の近い順に表示します。</Text>
            ) : nearbyPosts.length > 0 ? (
              nearbyPosts.slice(0, 6).map(({ post, location, distance }) => (
                <Pressable key={post.id} onPress={() => moveToLocation(location)} style={{ paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#EEF1EC' }}>
                  <Text style={{ color: '#243024', fontWeight: 'bold' }}>{post.productName}</Text>
                  <Text style={{ color: '#687468', fontSize: 12 }}>{post.discountPrice.toLocaleString()}円 ・ 現在地から約{distance < 1 ? `${Math.round(distance * 1000)}m` : `${distance.toFixed(1)}km`}</Text>
                  <Text style={{ color: '#B8751F', fontSize: 12, fontWeight: '600' }}>削除まで：{getPostRemainingTime(post)}</Text>
                </Pressable>
              ))
            ) : <Text style={{ color: '#687468', fontSize: 12 }}>現在地から5km以内に投稿はありません。</Text>}
          </ScrollView>
        </Animated.View>

        {saveMessage ? (
          <View style={{ position: 'absolute', top: 74, left: 16, right: 16, zIndex: 1200, backgroundColor: '#FFFFFF', borderRadius: 9, padding: 9 }}>
            <Text style={{ color: saveMessage.includes('しました') ? '#287A3B' : '#B34B42' }}>{saveMessage}</Text>
          </View>
        ) : null}

        <View style={{ flex: 1, minHeight: 280 }}>
          <MapContainer
            center={center}
            zoom={13}
            zoomControl={false}
            minZoom={0}
            maxZoom={19}
            maxBounds={JAPAN_BOUNDS}
            maxBoundsViscosity={1}
            style={{ height: '100%', width: '100%' }}
          >
            <MapBoundsController />
            <MapCenterUpdater location={mapFocus} />
            <ZoomButtons />
            {isPickingLocation ? (
              <MapClickHandler onSelect={selectUnregisteredPostLocation} />
            ) : null}
            <TileLayer
              attribution="&copy; OpenStreetMap contributors"
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              noWrap={true}
            />

            <MapClusterController points={mapClusterPoints} onClusters={setMapClusters} />
            {(() => {
              return mapClusters.map((cluster) => (
                <Marker
                  key={cluster.id}
                  position={[cluster.latitude, cluster.longitude]}
                  icon={divIcon({
                    className: 'foodloss-map-cluster',
                    html: `<div style="width:82px;height:48px;border-radius:24px;background:${cluster.color};border:3px solid #FFFFFF;box-shadow:0 2px 7px rgba(0,0,0,.28);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#FFFFFF;font-weight:700;font-size:12px;line-height:15px;"><span>${cluster.storeCount}店舗</span><span>${cluster.postCount}投稿</span></div>`,
                    iconSize: [82, 48],
                    iconAnchor: [41, 24],
                  })}
                >
                  <Popup>
                    <View style={{ minWidth: 150, gap: 5 }}>
                      <Text style={{ fontWeight: 'bold', fontSize: 15 }}>この範囲の件数</Text>
                      <Text>店舗：{cluster.storeCount}件</Text>
                      <Text>投稿：{cluster.postCount}件</Text>
                      <Text style={{ color: '#687468', fontSize: 12 }}>地図を拡大すると、店舗や投稿を個別に確認できます。</Text>
                    </View>
                  </Popup>
                </Marker>
              ));
            })()}

            {currentLocation ? (
              <CircleMarker
                center={[currentLocation.latitude, currentLocation.longitude]}
                radius={9}
                pathOptions={{ color: '#FFFFFF', weight: 3, fillColor: '#2878E5', fillOpacity: 1 }}
              >
                <Popup>
                  <View style={{ minWidth: 170, gap: 8 }}>
                    <Text style={{ fontWeight: 'bold', fontSize: 15 }}>現在地</Text>
                    <Text style={{ fontSize: 12, color: '#596659' }}>
                      この場所に店舗を指定せず商品を投稿できます。
                    </Text>
                    <Pressable
                      onPress={() => openUnregisteredPostForm(currentLocation.latitude, currentLocation.longitude)}
                      style={{
                        backgroundColor: '#F39C35',
                        paddingVertical: 9,
                        paddingHorizontal: 12,
                        borderRadius: 8,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>
                        この場所に商品を投稿
                      </Text>
                    </Pressable>
                  </View>
                </Popup>
              </CircleMarker>
            ) : null}

            {draftPinLocation ? (
              <CircleMarker
                center={[draftPinLocation.latitude, draftPinLocation.longitude]}
                radius={11}
                pathOptions={{ color: '#FFFFFF', weight: 3, fillColor: '#F39C35', fillOpacity: 1 }}
              >
                <Popup>
                  <View style={{ minWidth: 170, gap: 8 }}>
                    <Text style={{ fontWeight: 'bold', fontSize: 15 }}>投稿する場所</Text>
                    <Text style={{ fontSize: 12, color: '#596659' }}>
                      この位置に店舗を登録せず商品を投稿できます。
                    </Text>
                    <Pressable
                      onPress={() => openUnregisteredPostForm(draftPinLocation.latitude, draftPinLocation.longitude)}
                      style={{ backgroundColor: '#F39C35', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 8, alignItems: 'center' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>この場所に商品を投稿</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setDraftPinLocation(null)}
                      style={{ paddingVertical: 5, alignItems: 'center' }}
                    >
                      <Text style={{ color: '#687468', fontSize: 12 }}>このピンを取り消す</Text>
                    </Pressable>
                  </View>
                </Popup>
              </CircleMarker>
            ) : null}

            {/* 登録済み店舗：商品投稿の有無でピンの色を変更 */}
            {stores.filter((store) => !mapClusters.some((cluster) => cluster.pointIds.includes(`store:${store.id}`))).map((store) => {
              const storePosts = posts.filter((post) => post.storeId === store.id);

              return (
                <CircleMarker
                  key={store.id}
                  center={[store.latitude, store.longitude]}
                  radius={10}
                  pathOptions={{
                    color: '#FFFFFF',
                    fillColor: storePosts.length > 0 ? '#35A853' : '#999999',
                    fillOpacity: 1,
                  }}
                  eventHandlers={{
                    click: () => {
                      setSelectedMapPost(null);
                      setSelectedMapStore(store);
                    },
                  }}
                />
              );
            })}

            {/* 店舗未登録の商品投稿 */}
            {posts
              .filter(
                (post) =>
                  !mapClusters.some((cluster) => cluster.pointIds.includes(`post:${post.id}`)) &&
                  post.storeId === null &&
                  post.latitude !== undefined &&
                  post.longitude !== undefined
              )
              .map((post) => (
                <CircleMarker
                  key={post.id}
                  center={[post.latitude!, post.longitude!]}
                  radius={10}
                  pathOptions={{ color: '#FFFFFF', fillColor: '#F39C35', fillOpacity: 1 }}
                  eventHandlers={{
                    click: () => {
                      setSelectedMapStore(null);
                      setSelectedMapPost(post);
                    },
                  }}
                />
              ))}
          </MapContainer>

          {(selectedMapStore || selectedMapPost) ? (
            <Animated.View
              onLayout={(event) => {
                detailSheetHeight.current = event.nativeEvent.layout.height;
                if (detailSheetCollapsed.current) {
                  detailSheetTranslateY.setValue(Math.max(0, detailSheetHeight.current - 182));
                }
              }}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                zIndex: 1500,
                elevation: 12,
                maxHeight: '76%',
                minHeight: 190,
                backgroundColor: '#FFFFFF',
                borderTopLeftRadius: 20,
                borderTopRightRadius: 20,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: -3 },
                shadowOpacity: 0.18,
                shadowRadius: 10,
                transform: [{ translateY: detailSheetTranslateY }],
              }}
            >
              <View {...detailSheetPanResponder.panHandlers} style={{ alignItems: 'center', paddingTop: 9, paddingBottom: 5 }}>
                <Pressable
                  onPress={() => {
                    const shouldCollapse = !detailSheetCollapsed.current;
                    detailSheetCollapsed.current = shouldCollapse;
                    Animated.spring(detailSheetTranslateY, {
                      toValue: shouldCollapse ? Math.max(0, detailSheetHeight.current - 182) : 0,
                      useNativeDriver: true,
                      damping: 24,
                      stiffness: 220,
                      mass: 0.85,
                    }).start();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="店舗情報を収納または展開"
                  hitSlop={12}
                >
                  <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: '#C8CEC8' }} />
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 10 }}>
                <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#243024', flex: 1 }}>
                  {selectedMapStore ? '店舗情報' : '投稿情報'}
                </Text>
                <Pressable onPress={closeMapDetail} accessibilityRole="button" accessibilityLabel="情報パネルを閉じる" hitSlop={10} style={{ padding: 5 }}>
                  <Text style={{ fontSize: 25, lineHeight: 28, color: '#687468' }}>×</Text>
                </Pressable>
              </View>
              <ScrollView
                style={{ flexShrink: 1 }}
                contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 104, gap: 12 }}
                showsVerticalScrollIndicator
                nestedScrollEnabled
              >
                {selectedMapStore ? (() => {
                  const store = selectedMapStore;
                  const storePosts = posts.filter((post) => post.storeId === store.id);
                  return (
                    <View style={{ gap: 12 }}>
                      <Pressable onPress={() => { setSelectedMapStore(null); openPostForm(store); }} style={{ backgroundColor: '#35A853', paddingVertical: 12, borderRadius: 9, alignItems: 'center' }}>
                        <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>この店舗に商品を投稿</Text>
                      </Pressable>

                      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                        {storeImageUrls[store.id] ? (
                          <Image source={{ uri: storeImageUrls[store.id] }} style={{ width: 104, height: 88, borderRadius: 9, backgroundColor: '#EEF2EC' }} resizeMode="cover" />
                        ) : null}
                        <View style={{ flex: 1, gap: 5 }}>
                          <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#243024' }}>{store.name}</Text>
                          <Text style={{ color: '#596659', fontSize: 13 }}>{store.address}</Text>
                          <Pressable
                            onPress={() => toggleFavoriteStore(store.id)}
                            accessibilityRole="button"
                            accessibilityLabel={isFavoriteStore(store.id) ? 'お気に入りを解除' : 'お気に入りに追加'}
                            style={{ alignSelf: 'flex-start', paddingVertical: 3 }}
                          >
                            <Text style={{ color: isFavoriteStore(store.id) ? '#E05252' : '#7B887B', fontWeight: 'bold' }}>
                              {isFavoriteStore(store.id) ? '♥ お気に入り登録済み' : '♡ お気に入りに追加'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>

                      <View style={{ backgroundColor: '#F6F8F4', borderRadius: 10, padding: 12, gap: 10 }}>
                        <Text style={{ fontWeight: 'bold', color: '#243024' }}>店舗の詳細</Text>
                        <View style={{ flexDirection: 'row', gap: 9 }}>
                          <Text style={{ width: 92, color: '#687468' }}>電話番号</Text>
                          <Text style={{ flex: 1, color: '#243024' }}>{store.phone || '未登録'}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 9 }}>
                          <Text style={{ width: 92, color: '#687468' }}>営業時間</Text>
                          <Text style={{ flex: 1, color: '#243024' }}>{store.openingHours || '未登録'}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 9 }}>
                          <Text style={{ width: 92, color: '#687468' }}>定休日</Text>
                          <Text style={{ flex: 1, color: '#243024' }}>{store.closedDays || '未登録'}</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 9 }}>
                          <Text style={{ width: 92, color: '#687468' }}>公式URL</Text>
                          <Text style={{ flex: 1, color: store.websiteUrl ? '#2878C8' : '#243024' }}>{store.websiteUrl || '未登録'}</Text>
                        </View>
                      </View>

                      <View style={{ height: 1, backgroundColor: '#E5EAE3' }} />
                      <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#243024' }}>商品投稿（{storePosts.length}件）</Text>
                      {storePosts.length === 0 ? (
                        <Text style={{ color: '#687468' }}>現在、投稿はありません。</Text>
                      ) : storePosts.map((post) => (
                        <View key={post.id} style={{ padding: 11, borderRadius: 10, borderWidth: 1, borderColor: '#E5EAE3', gap: 5 }}>
                          {post.imageUrl ? <Image source={{ uri: post.imageUrl }} style={{ width: 130, height: 78, borderRadius: 7 }} resizeMode="cover" /> : null}
                          <Text style={{ fontWeight: 'bold', color: '#243024' }}>{post.productName}</Text>
                          <Text style={{ color: '#596659' }}>通常価格：{post.originalPrice.toLocaleString()}円</Text>
                          <Text style={{ color: '#596659' }}>値引き価格：{post.discountPrice.toLocaleString()}円</Text>
                          <Text style={{ color: '#E05252', fontWeight: 'bold' }}>{post.discountRate}% OFF</Text>
                          <Text style={{ color: '#B8751F', fontWeight: '600', fontSize: 13 }}>削除まで：{getPostRemainingTime(post)}</Text>
                          {post.description ? <Text style={{ color: '#596659' }}>{post.description}</Text> : null}
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 3 }}>
                            <Pressable
                              onPress={() => { setCommentText(''); setCommentTargetPostId(post.id); }}
                              style={{ backgroundColor: '#EEF5FF', paddingVertical: 8, paddingHorizontal: 11, borderRadius: 7 }}
                            >
                              <Text style={{ color: '#2878E5', fontWeight: 'bold' }}>💬 コメント ({post.comments?.length ?? 0})</Text>
                            </Pressable>
                            <Pressable onPress={() => { setSelectedMapStore(null); openEditPostForm(post); }} style={{ backgroundColor: '#EAF4E9', paddingVertical: 9, paddingHorizontal: 16, minWidth: 68, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 7 }}>
                              <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>編集</Text>
                            </Pressable>
                            <Pressable onPress={() => { setSelectedMapStore(null); deletePost(post); }} disabled={isDeleting} style={{ backgroundColor: '#FCE9E7', paddingVertical: 9, paddingHorizontal: 16, minWidth: 68, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 7, opacity: isDeleting ? 0.5 : 1 }}>
                              <Text style={{ color: '#B34B42', fontWeight: 'bold' }}>削除</Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                      <View style={{ height: 28 }} />
                    </View>
                  );
                })() : null}

                {selectedMapPost ? (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: '#B8751F', fontWeight: 'bold', fontSize: 12 }}>店舗未登録の投稿</Text>
                    {selectedMapPost.imageUrl ? <Image source={{ uri: selectedMapPost.imageUrl }} style={{ width: 150, height: 96, borderRadius: 8 }} resizeMode="cover" /> : null}
                    <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#243024' }}>{selectedMapPost.productName}</Text>
                    <Text style={{ color: '#596659' }}>通常価格：{selectedMapPost.originalPrice.toLocaleString()}円</Text>
                    <Text style={{ color: '#596659' }}>値引き価格：{selectedMapPost.discountPrice.toLocaleString()}円</Text>
                    <Text style={{ color: '#E05252', fontWeight: 'bold' }}>{selectedMapPost.discountRate}% OFF</Text>
                    <Text style={{ color: '#B8751F', fontWeight: '600', fontSize: 13 }}>削除まで：{getPostRemainingTime(selectedMapPost)}</Text>
                    {selectedMapPost.description ? <Text style={{ color: '#596659' }}>{selectedMapPost.description}</Text> : null}
                    <Pressable
                      onPress={() => { setCommentText(''); setCommentTargetPostId(selectedMapPost.id); }}
                      style={{ alignSelf: 'flex-start', backgroundColor: '#EEF5FF', paddingVertical: 8, paddingHorizontal: 11, borderRadius: 7, marginTop: 3 }}
                    >
                      <Text style={{ color: '#2878E5', fontWeight: 'bold' }}>💬 コメント ({selectedMapPost.comments?.length ?? 0})</Text>
                    </Pressable>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                      <Pressable onPress={() => { const post = selectedMapPost; setSelectedMapPost(null); openEditPostForm(post); }} style={{ backgroundColor: '#EAF4E9', paddingVertical: 9, paddingHorizontal: 16, minWidth: 68, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 7 }}>
                        <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>編集</Text>
                      </Pressable>
                      <Pressable onPress={() => { const post = selectedMapPost; setSelectedMapPost(null); deletePost(post); }} disabled={isDeleting} style={{ backgroundColor: '#FCE9E7', paddingVertical: 9, paddingHorizontal: 16, minWidth: 68, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 7, opacity: isDeleting ? 0.5 : 1 }}>
                        <Text style={{ color: '#B34B42', fontWeight: 'bold' }}>削除</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </ScrollView>
            </Animated.View>
          ) : null}
        </View>

        <Pressable
          onPress={() => {
            setIsSearchPanelOpen(false);
            if (isPickingLocation) {
              setIsPickingLocation(false);
            } else {
              startUnregisteredPost();
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="投稿場所のマーカーを地図に置く"
          style={{
            position: 'absolute', right: 22, bottom: 156, width: 54, height: 54,
            borderRadius: 27, backgroundColor: isPickingLocation ? '#F39C35' : '#FFFFFF',
            borderWidth: 1, borderColor: '#DCE4DC', alignItems: 'center',
            justifyContent: 'center', zIndex: 1000, elevation: 6,
            shadowColor: '#000000', shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2, shadowRadius: 4,
          }}
        >
          <Text style={{ fontSize: 25, color: isPickingLocation ? '#FFFFFF' : '#F39C35' }}>📍</Text>
        </Pressable>

        {/* 現在地取得ボタン：ピン投稿ボタンの下に配置 */}
        <Pressable
          onPress={getCurrentLocation}
          disabled={isGettingLocation}
          accessibilityRole="button"
          accessibilityLabel={isGettingLocation ? '現在地を取得中' : '現在地を取得'}
          style={{
            position: 'absolute',
            right: 22,
            bottom: 90,
            width: 54,
            height: 54,
            borderRadius: 27,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: '#DCE4DC',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            elevation: 6,
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 4,
            opacity: isGettingLocation ? 0.65 : 1,
          }}
        >
          <Text style={{ color: '#2878E5', fontSize: 29, lineHeight: 34, fontWeight: 'bold' }}>
            {isGettingLocation ? '…' : '◎'}
          </Text>
        </Pressable>
      </View>

      {/* 投稿フォーム画面 */}
      <View
        style={{
          flex: 1,
          display: screen === 'form' ? 'flex' : 'none',
          backgroundColor: '#F7F9F5',
        }}
      >
        <View
          style={{
            minHeight: 58,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottomWidth: 1,
            borderBottomColor: '#E3E8E1',
            backgroundColor: '#FFFFFF',
          }}
        >
          <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#243024' }}>
            {editingPostId ? '投稿を編集' : '商品を投稿'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="投稿フォームを閉じて地図に戻る"
            onPress={closePostForm}
            hitSlop={10}
            style={{ padding: 8 }}
          >
            <Text style={{ fontSize: 27, lineHeight: 30, color: '#526052' }}>×</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120, gap: 15 }}>
          <View style={{ backgroundColor: '#EAF4E9', borderRadius: 10, padding: 13, gap: 5 }}>
            <Text style={{ color: '#287A3B', fontSize: 12, fontWeight: 'bold' }}>投稿先の店舗</Text>
            <Text style={{ color: '#243024', fontSize: 16, fontWeight: 'bold' }}>
              {selectedStore?.name ?? '店舗が選択されていません'}
            </Text>
            <Text style={{ color: '#596659', fontSize: 13 }}>
              {selectedStore?.address ?? (unregisteredLocation ? `地図上の位置：${unregisteredLocation.latitude.toFixed(5)}, ${unregisteredLocation.longitude.toFixed(5)}` : '')}
            </Text>
          </View>

          <View style={{ gap: 7 }}>
            <Text style={{ fontWeight: 'bold', color: '#243024' }}>商品名 *</Text>
            <TextInput
              value={productName}
              onChangeText={(value) => { setProductName(value); setShowPreviewMessage(false); }}
              placeholder="例：お弁当"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 7 }}>
            <Text style={{ fontWeight: 'bold', color: '#243024' }}>通常価格（円） *</Text>
            <TextInput
              value={originalPrice}
              onChangeText={(value) => { setOriginalPrice(value.replace(/[^0-9]/g, '')); setShowPreviewMessage(false); }}
              placeholder="例：600"
              keyboardType="number-pad"
              style={inputStyle}
            />
          </View>

          <View style={{ gap: 7 }}>
            <Text style={{ fontWeight: 'bold', color: '#243024' }}>値引き価格（円） *</Text>
            <TextInput
              value={discountPrice}
              onChangeText={(value) => { setDiscountPrice(value.replace(/[^0-9]/g, '')); setShowPreviewMessage(false); }}
              placeholder="例：300"
              keyboardType="number-pad"
              style={inputStyle}
            />
          </View>

          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 10, padding: 13, borderWidth: 1, borderColor: '#E1E7DF' }}>
            <Text style={{ color: '#596659', fontSize: 13 }}>割引率（自動計算）</Text>
            <Text style={{ color: '#D94B43', fontSize: 24, fontWeight: 'bold', marginTop: 3 }}>
              {discountRate === null ? '-- % OFF' : `${discountRate}% OFF`}
            </Text>
            {discountRate === null && originalPrice && discountPrice ? (
              <Text style={{ color: '#B34B42', fontSize: 12, marginTop: 3 }}>
                値引き価格は通常価格以下の金額を入力してください。
              </Text>
            ) : null}
          </View>

          <View style={{ gap: 7 }}>
            <Text style={{ fontWeight: 'bold', color: '#243024' }}>商品説明（任意）</Text>
            <TextInput
              value={description}
              onChangeText={(value) => { setDescription(value); setShowPreviewMessage(false); }}
              placeholder="商品の状態や消費期限など"
              multiline
              textAlignVertical="top"
              style={{ ...inputStyle, minHeight: 105 }}
            />
          </View>

          {!editingPostId ? (
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 10, padding: 13, gap: 8, borderWidth: 1, borderColor: '#E1E7DF' }}>
              <Text style={{ fontWeight: 'bold', color: '#243024' }}>投稿の自動削除</Text>
              <Text style={{ color: '#596659', fontSize: 13 }}>削除する日付と時刻を指定してください。投稿時点から7日以内で設定できます。初期設定は7日後です。</Text>
              <Text style={{ color: '#596659', fontSize: 12 }}>削除する日付</Text>
              <TextInput
                value={expiryDate}
                onChangeText={(value) => { setExpiryDate(value); setShowPreviewMessage(false); }}
                {...({ type: 'date' } as any)}
                placeholder="YYYY-MM-DD"
                style={inputStyle}
              />
              <Text style={{ color: '#596659', fontSize: 12 }}>削除する時刻</Text>
              <TextInput
                value={expiryTime}
                onChangeText={(value) => { setExpiryTime(value); setShowPreviewMessage(false); }}
                {...({ type: 'time' } as any)}
                placeholder="HH:MM"
                style={inputStyle}
              />
              <Text style={{ color: '#287A3B', fontSize: 13 }}>
                削除予定：{expiryDate && expiryTime ? `${expiryDate} ${expiryTime}` : '未設定'}
              </Text>
              <Text style={{ color: '#687368', fontSize: 12 }}>残り時間は「投稿内容を確認する」を押した時点で計算します。</Text>
            </View>
          ) : (
            <View style={{ backgroundColor: '#F2F5F0', borderRadius: 10, padding: 12 }}>
              <Text style={{ color: '#596659', fontSize: 13 }}>投稿を編集しても、設定済みの削除予定日時は変更されません。</Text>
            </View>
          )}

          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 10, padding: 13, gap: 9, borderWidth: 1, borderColor: '#E1E7DF' }}>
            <Text style={{ fontWeight: 'bold', color: '#243024' }}>商品写真（任意）</Text>
            {(selectedImageUri || existingImageUrl) ? (
              <Image
                source={{ uri: selectedImageUri ?? existingImageUrl! }}
                style={{ width: '100%', maxWidth: 300, height: 130, alignSelf: 'center', borderRadius: 8, backgroundColor: '#EEF2EC' }}
                resizeMode="cover"
              />
            ) : (
              <View style={{ height: 110, borderRadius: 8, backgroundColor: '#F2F5F0', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#899389' }}>写真はまだ選択されていません</Text>
              </View>
            )}
            <Pressable
              onPress={pickPostImage}
              disabled={isSaving}
              style={{ backgroundColor: '#EAF4E9', borderRadius: 8, paddingVertical: 11, alignItems: 'center' }}
            >
              <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>写真を選択する</Text>
            </Pressable>
            {selectedImageUri ? (
              <Pressable onPress={() => setSelectedImageUri(null)} disabled={isSaving} style={{ alignItems: 'center', paddingVertical: 4 }}>
                <Text style={{ color: '#B34B42', fontSize: 13 }}>選び直す</Text>
              </Pressable>
            ) : null}
            <Text style={{ color: '#687368', fontSize: 12 }}>選択した写真はFirebase Storageに保存され、投稿に表示されます。</Text>
          </View>

          {showPreviewMessage ? (
            <View style={{ backgroundColor: '#FFF6E5', borderRadius: 9, padding: 12, gap: 7 }}>
              <Text style={{ color: '#805A16', fontWeight: 'bold' }}>投稿内容の確認</Text>
              <Text style={{ color: '#5F512F' }}>
                {`${productName}：${originalPrice}円 → ${discountPrice}円（${discountRate}% OFF）`}
              </Text>
              {!editingPostId ? (
                <>
                  <Text style={{ color: '#5F512F' }}>削除予定：{expiryDate} {expiryTime}</Text>
                  <Text style={{ color: '#805A16', fontWeight: 'bold', fontSize: 16 }}>{previewRemainingText}</Text>
                </>
              ) : (
                <Text style={{ color: '#5F512F' }}>{previewRemainingText}</Text>
              )}
              <Pressable onPress={() => setShowPreviewMessage(false)} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <Text style={{ color: '#2878A5', fontWeight: 'bold' }}>入力内容を修正する</Text>
              </Pressable>
            </View>
          ) : null}

          <Pressable
            onPress={() => { if (showPreviewMessage) { void savePost(); } else { showPostPreview(); } }}
            disabled={isSaving}
            style={{
              backgroundColor: '#35A853',
              borderRadius: 10,
              paddingVertical: 14,
              alignItems: 'center',
              opacity: productName.trim() && originalPrice && discountPrice && discountRate !== null && !isSaving ? 1 : 0.55,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 }}>
              {isSaving ? (editingPostId ? '更新中...' : '投稿中...') : (showPreviewMessage ? (editingPostId ? 'この内容で更新する' : 'この内容で投稿する') : '投稿内容を確認する')}
            </Text>
          </Pressable>
          {saveMessage ? (
            <Text style={{ color: saveMessage.includes('しました') ? '#287A3B' : '#B34B42' }}>{saveMessage}</Text>
          ) : null}
        </ScrollView>
      </View>

      <Modal
        visible={activeCommentPost !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setCommentTargetPostId(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 420, maxHeight: '80%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, color: '#287A3B', fontWeight: 'bold' }}>店舗に行った人の声・在庫状況</Text>
                <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#243024' }} numberOfLines={1}>
                  {activeCommentPost?.productName}
                </Text>
              </View>
              <Pressable onPress={() => setCommentTargetPostId(null)} hitSlop={10} style={{ padding: 6 }}>
                <Text style={{ fontSize: 24, color: '#526052' }}>×</Text>
              </Pressable>
            </View>

            <ScrollView style={{ maxHeight: 240, backgroundColor: '#F7F9F5', borderRadius: 10, padding: 10 }} contentContainerStyle={{ gap: 8 }}>
              {activeCommentPost?.comments && activeCommentPost.comments.length > 0 ? (
                activeCommentPost.comments.map((comment) => {
                  const isMyComment = Boolean(comment.authorId) && comment.authorId === (uid ?? auth.currentUser?.uid);
                  return (
                    <View key={comment.id} style={{ backgroundColor: '#FFFFFF', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#E3E8E1', gap: 4 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#526052' }}>{isMyComment ? '匿名ユーザー（自分）' : '匿名ユーザー'}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={{ fontSize: 11, color: '#899389' }}>{formatCommentTime(comment.createdAt)}</Text>
                          {isMyComment ? (
                            <Pressable onPress={() => handleDeleteComment(comment)} hitSlop={6} style={{ backgroundColor: '#FCE9E7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 }}>
                              <Text style={{ fontSize: 11, fontWeight: 'bold', color: '#B34B42' }}>削除</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                      <Text style={{ fontSize: 14, color: '#243024', lineHeight: 20 }}>{comment.text}</Text>
                    </View>
                  );
                })
              ) : (
                <Text style={{ color: '#687468', fontSize: 13, textAlign: 'center', paddingVertical: 20 }}>
                  まだコメントはありません。{'\n'}お店に行った状況をシェアしてみましょう！
                </Text>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {['まだ残ってました！', '売り切れでした💦', 'さらに値下げされてました！'].map((preset) => (
                <Pressable key={preset} onPress={() => setCommentText(preset)} style={{ backgroundColor: '#EAF4E9', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
                  <Text style={{ fontSize: 12, color: '#287A3B', fontWeight: '600' }}>{preset}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="在庫状況や感想を入力..."
                maxLength={120}
                style={{ flex: 1, borderWidth: 1, borderColor: '#D7DDD5', borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, color: '#243024' }}
              />
              <Pressable onPress={handleAddComment} disabled={!commentText.trim() || isSendingComment} style={{ backgroundColor: '#2878E5', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 9, opacity: !commentText.trim() || isSendingComment ? 0.5 : 1 }}>
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 14 }}>{isSendingComment ? '送信中' : '送信'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
