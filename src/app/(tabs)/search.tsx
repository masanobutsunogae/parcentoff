import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { Circle, Marker, type Region } from 'react-native-maps';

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

type PostComment = {
  id: string;
  text: string;
  createdAt: string;
  authorId?: string;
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

const EXPIRY_HOURS_OPTIONS = [
  { label: '24時間', hours: 24 },
  { label: '72時間', hours: 72 },
  { label: '7日間', hours: 168 },
] as const;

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
  const mapRef = useRef<MapView | null>(null);
  const lastFocusedKeyRef = useRef<string>('');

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
        const nextY = Math.max(
          0,
          Math.min(collapsedY, detailSheetDragStart.current + gestureState.dy)
        );
        detailSheetTranslateY.setValue(nextY);
      },
      onPanResponderRelease: (_, gestureState) => {
        const collapsedY = Math.max(0, detailSheetHeight.current - 182);
        const shouldCollapse =
          gestureState.dy > 55 ||
          (Math.abs(gestureState.dy) <= 55 &&
            detailSheetDragStart.current > collapsedY / 2);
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
  const [unregisteredLocation, setUnregisteredLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [draftPinLocation, setDraftPinLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [currentLocation, setCurrentLocation] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [searchMode, setSearchMode] = useState<'posts' | 'stores'>('posts');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchPanelOpen, setIsSearchPanelOpen] = useState(false);
  const searchPanelProgress = useRef(new Animated.Value(0)).current;

  const [stores, setStores] = useState<Store[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  const [favoriteStoreIds, setFavoriteStoreIds] = useState<string[]>([]);
  const [storeImageUrls, setStoreImageUrls] = useState<Record<string, string>>({});

  const [productName, setProductName] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [description, setDescription] = useState('');
  const [selectedImageUri, setSelectedImageUri] = useState<string | null>(null);
  const [selectedImageMimeType, setSelectedImageMimeType] = useState('image/jpeg');
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [showPreviewMessage, setShowPreviewMessage] = useState(false);
  const [expiryHours, setExpiryHours] = useState<number>(168);

  const activeCommentPost = useMemo(
    () => posts.find((post) => post.id === commentTargetPostId) ?? null,
    [posts, commentTargetPostId]
  );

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

  const animateMapTo = (latitude: number, longitude: number) => {
    const region: Region = {
      latitude,
      longitude,
      latitudeDelta: 0.015,
      longitudeDelta: 0.015,
    };
    mapRef.current?.animateToRegion(region, 450);
  };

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
    animateMapTo(focusTarget.latitude, focusTarget.longitude);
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
    return onSnapshot(
      doc(db, 'users', uid),
      (snapshot) => {
        const data = snapshot.data();
        setFavoriteStoreIds(
          Array.isArray(data?.favoriteStoreIds) ? data.favoriteStoreIds : []
        );
      },
      (error) => console.error('お気に入り店舗の取得エラー:', error)
    );
  }, [uid]);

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
      (error) => console.error('店舗情報の取得エラー:', error)
    );

    const unsubscribePosts = onSnapshot(
      collection(db, 'posts'),
      (snapshot) => {
        const now = Date.now();
        const postList = snapshot.docs
          .map((document) => ({ ...document.data(), id: document.id }))
          .filter(
            (post: any) =>
              !post.expiresAt?.toDate || post.expiresAt.toDate().getTime() > now
          ) as Post[];
        setPosts(postList);
      },
      (error) => console.error('商品情報の取得エラー:', error)
    );

    return () => {
      unsubscribeStores();
      unsubscribePosts();
    };
  }, []);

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
            } catch {
              return [store.id, ''] as const;
            }
          })
      );
      if (active) {
        setStoreImageUrls(Object.fromEntries(entries.filter(([, url]) => Boolean(url))));
      }
    };
    void resolveStoreImages();
    return () => {
      active = false;
    };
  }, [stores]);

  const isFavoriteStore = (storeId: string) => favoriteStoreIds.includes(storeId);

  const toggleFavoriteStore = async (storeId: string) => {
    if (!uid) {
      Alert.alert('ログインが必要', 'お気に入り機能を使うにはログインしてください。');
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
    } catch {
      Alert.alert('エラー', 'お気に入りを更新できませんでした。');
    }
  };

  const discountRate = useMemo(() => {
    const original = Number(originalPrice);
    const discounted = Number(discountPrice);
    if (
      !originalPrice ||
      !discountPrice ||
      original <= 0 ||
      discounted < 0 ||
      discounted > original
    ) {
      return null;
    }
    return Math.round(((original - discounted) / original) * 100);
  }, [originalPrice, discountPrice]);

  const getPostLocation = (post: Post) => {
    if (post.storeId) {
      const store = stores.find((item) => item.id === post.storeId);
      return store
        ? { latitude: store.latitude, longitude: store.longitude }
        : null;
    }
    if (typeof post.latitude === 'number' && typeof post.longitude === 'number') {
      return { latitude: post.latitude, longitude: post.longitude };
    }
    return null;
  };

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase();
  const filteredPosts = useMemo(
    () =>
      posts.filter((post) => {
        const store = stores.find((item) => item.id === post.storeId);
        const text = `${post.productName} ${post.description ?? ''} ${store?.name ?? ''} ${store?.address ?? ''}`.toLocaleLowerCase();
        return normalizedQuery.length === 0 || text.includes(normalizedQuery);
      }),
    [posts, stores, normalizedQuery]
  );

  const filteredStores = useMemo(
    () =>
      stores.filter((store) =>
        `${store.name} ${store.address}`.toLocaleLowerCase().includes(normalizedQuery)
      ),
    [stores, normalizedQuery]
  );

  const nearbyPosts = useMemo(() => {
    if (!currentLocation) return [];
    const distanceKm = (lat: number, lng: number) => {
      const toRad = (deg: number) => (deg * Math.PI) / 180;
      const r = 6371;
      const dLat = toRad(lat - currentLocation.latitude);
      const dLon = toRad(lng - currentLocation.longitude);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(currentLocation.latitude)) *
          Math.cos(toRad(lat)) *
          Math.sin(dLon / 2) ** 2;
      return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    };
    return posts
      .map((post) => {
        const location = getPostLocation(post);
        return location
          ? { post, location, distance: distanceKm(location.latitude, location.longitude) }
          : null;
      })
      .filter(
        (
          item
        ): item is {
          post: Post;
          location: { latitude: number; longitude: number };
          distance: number;
        } => item !== null && item.distance <= 5
      )
      .sort((a, b) => a.distance - b.distance);
  }, [posts, stores, currentLocation]);

  const moveToLocation = (location: { latitude: number; longitude: number }) => {
    animateMapTo(location.latitude, location.longitude);
    setIsSearchPanelOpen(false);
  };

  const getCurrentLocation = async () => {
    setIsGettingLocation(true);
    setLocationMessage('現在地を取得しています...');
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        setLocationMessage('位置情報の利用が許可されていません。');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const loc = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCurrentLocation(loc);
      animateMapTo(loc.latitude, loc.longitude);
      setLocationMessage('現在地を地図に表示しました。');
    } catch {
      setLocationMessage('現在地を取得できませんでした。');
    } finally {
      setIsGettingLocation(false);
    }
  };

  const openPostForm = (store: Store) => {
    setEditingPostId(null);
    setExpiryHours(168);
    setSelectedImageUri(null);
    setExistingImageUrl(null);
    setSelectedStore(store);
    setUnregisteredLocation(null);
    setShowPreviewMessage(false);
    setSaveMessage('');
    setScreen('form');
  };

  const openUnregisteredPostForm = (latitude: number, longitude: number) => {
    setEditingPostId(null);
    setExpiryHours(168);
    setSelectedImageUri(null);
    setExistingImageUrl(null);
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
    setSelectedStore(
      post.storeId ? stores.find((s) => s.id === post.storeId) ?? null : null
    );
    setUnregisteredLocation(
      post.storeId === null &&
        post.latitude !== undefined &&
        post.longitude !== undefined
        ? { latitude: post.latitude, longitude: post.longitude }
        : null
    );
    setProductName(post.productName ?? '');
    setOriginalPrice(String(post.originalPrice ?? ''));
    setDiscountPrice(String(post.discountPrice ?? ''));
    setDescription(post.description ?? '');
    setShowPreviewMessage(false);
    setSaveMessage('');
    setScreen('form');
  };

  const closePostForm = () => {
    setScreen('map');
    setEditingPostId(null);
    setProductName('');
    setOriginalPrice('');
    setDiscountPrice('');
    setDescription('');
    setSelectedImageUri(null);
    setExistingImageUrl(null);
    setShowPreviewMessage(false);
    setSelectedStore(null);
    setUnregisteredLocation(null);
  };

  const pickPostImage = async () => {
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
    if (!result.canceled && result.assets?.[0]) {
      setSelectedImageUri(result.assets[0].uri);
      setSelectedImageMimeType(result.assets[0].mimeType || 'image/jpeg');
    }
  };

  const deletePost = (post: Post) => {
    Alert.alert(
      '投稿を削除',
      `「${post.productName}」の投稿を削除しますか？`,
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '削除',
          style: 'destructive',
          onPress: async () => {
            setIsDeleting(true);
            try {
              await deleteDoc(doc(db, 'posts', post.id));
              setSaveMessage('投稿を削除しました。');
            } catch {
              setSaveMessage('投稿を削除できませんでした。');
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const savePost = async () => {
    if (!productName.trim() || discountRate === null) {
      setSaveMessage('商品名・通常価格・値引き価格を正しく入力してください。');
      return;
    }
    if (!selectedStore && !unregisteredLocation) {
      setSaveMessage('投稿する場所を選択してください。');
      return;
    }

    setIsSaving(true);
    setSaveMessage('');
    try {
      let imageUrl = existingImageUrl ?? undefined;
      let imagePath: string | undefined;

      if (selectedImageUri) {
        const currentUid = uid ?? auth.currentUser?.uid;
        if (!currentUid) throw new Error('ユーザー情報を取得できませんでした。');
        const blob = await (await fetch(selectedImageUri)).blob();
        const ext =
          selectedImageMimeType.split('/')[1]?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
        imagePath = `posts/${currentUid}/${Date.now()}.${ext}`;
        const storageRef = ref(storage, imagePath);
        await uploadBytes(storageRef, blob, { contentType: selectedImageMimeType });
        imageUrl = await getDownloadURL(storageRef);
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
        ...(selectedStore
          ? {}
          : {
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
        const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);
        await addDoc(collection(db, 'posts'), {
          ...postData,
          postedAt: new Date().toISOString(),
          expiresAt: Timestamp.fromDate(expiresAt),
        });
      }

      closePostForm();
      setSaveMessage(editingPostId ? '投稿を更新しました。' : '投稿を保存しました。');
    } catch {
      setSaveMessage('投稿を保存できませんでした。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddComment = async () => {
    const trimmed = commentText.trim();
    if (!trimmed || !activeCommentPost) return;
    const currentUid = uid ?? auth.currentUser?.uid;
    if (!currentUid) {
      Alert.alert('ログインが必要', 'コメントを投稿するにはログインしてください。');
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
      Alert.alert('完了', 'コメントを投稿しました！（+50 エコポイント獲得）');
    } catch {
      Alert.alert('エラー', 'コメントを送信できませんでした。');
    } finally {
      setIsSendingComment(false);
    }
  };

  const handleDeleteComment = (comment: PostComment) => {
    const currentUid = uid ?? auth.currentUser?.uid;
    if (!activeCommentPost || !currentUid || comment.authorId !== currentUid) return;

    Alert.alert('コメント削除', 'このコメントを削除しますか？', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '削除',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateDoc(doc(db, 'posts', activeCommentPost.id), {
              comments: arrayRemove(comment),
            });
            spendPoints(50);
          } catch {
            Alert.alert('エラー', 'コメントを削除できませんでした。');
          }
        },
      },
    ]);
  };

  const formatCommentTime = (isoString: string) => {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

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

  return (
    <View style={{ flex: 1, backgroundColor: '#F7F9F5' }}>
      <View style={{ flex: 1, display: screen === 'map' ? 'flex' : 'none' }}>
        <Pressable
          onPress={() => setIsSearchPanelOpen((open) => !open)}
          style={{
            position: 'absolute',
            top: Platform.OS === 'ios' ? 54 : 16,
            left: 16,
            right: 16,
            zIndex: 30,
            backgroundColor: '#FFFFFF',
            borderRadius: 24,
            paddingVertical: 13,
            paddingHorizontal: 16,
            alignItems: 'center',
            borderWidth: 1,
            borderColor: '#E1E7DF',
            elevation: 5,
          }}
        >
          <Text style={{ color: '#243024', fontWeight: 'bold', fontSize: 15 }}>
            {isSearchPanelOpen
              ? '⌃  検索・近くの投稿を閉じる'
              : '⌕  商品・店舗を検索 ／ 近くの投稿'}
          </Text>
        </Pressable>

        {locationMessage || saveMessage ? (
          <View
            style={{
              position: 'absolute',
              top: Platform.OS === 'ios' ? 108 : 72,
              left: 16,
              right: 16,
              zIndex: 25,
              backgroundColor: '#FFFFFF',
              borderRadius: 9,
              padding: 9,
            }}
          >
            <Text style={{ color: '#287A3B', fontSize: 12 }}>
              {saveMessage || locationMessage}
            </Text>
          </View>
        ) : null}

        <Animated.View
          pointerEvents={isSearchPanelOpen ? 'auto' : 'none'}
          style={{
            position: 'absolute',
            top: Platform.OS === 'ios' ? 108 : 70,
            left: 12,
            right: 12,
            zIndex: 28,
            maxHeight: '62%',
            backgroundColor: '#FFFFFF',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: '#E3E8E1',
            padding: 12,
            elevation: 8,
            opacity: searchPanelProgress,
            transform: [
              {
                translateY: searchPanelProgress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-300, 0],
                }),
              },
            ],
          }}
        >
          <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                searchMode === 'posts'
                  ? '商品名・説明文から検索'
                  : '店舗名・住所から検索'
              }
              placeholderTextColor="#899389"
              style={{ ...inputStyle, marginBottom: 9 }}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <Pressable
                onPress={() => setSearchMode('posts')}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: searchMode === 'posts' ? '#287A3B' : '#EEF2EC',
                }}
              >
                <Text
                  style={{
                    color: searchMode === 'posts' ? '#FFFFFF' : '#526052',
                    fontWeight: 'bold',
                  }}
                >
                  投稿を探す
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setSearchMode('stores')}
                style={{
                  flex: 1,
                  paddingVertical: 9,
                  borderRadius: 8,
                  alignItems: 'center',
                  backgroundColor: searchMode === 'stores' ? '#287A3B' : '#EEF2EC',
                }}
              >
                <Text
                  style={{
                    color: searchMode === 'stores' ? '#FFFFFF' : '#526052',
                    fontWeight: 'bold',
                  }}
                >
                  店舗を探す
                </Text>
              </Pressable>
            </View>

            {searchMode === 'posts'
              ? filteredPosts.slice(0, 8).map((post) => {
                  const store = stores.find((s) => s.id === post.storeId);
                  const loc = getPostLocation(post);
                  return (
                    <Pressable
                      key={post.id}
                      disabled={!loc}
                      onPress={() => loc && moveToLocation(loc)}
                      style={{
                        paddingVertical: 8,
                        borderBottomWidth: 1,
                        borderBottomColor: '#EEF1EC',
                        opacity: loc ? 1 : 0.5,
                      }}
                    >
                      <Text style={{ fontWeight: 'bold', color: '#243024' }}>
                        {post.productName}
                      </Text>
                      <Text style={{ color: '#687468', fontSize: 12 }}>
                        {store?.name ?? '店舗未登録'} ・{' '}
                        {post.discountPrice.toLocaleString()}円（{post.discountRate}% OFF）
                      </Text>
                      <Text style={{ color: '#B8751F', fontSize: 12 }}>
                        削除まで：{getPostRemainingTime(post)}
                      </Text>
                    </Pressable>
                  );
                })
              : filteredStores.slice(0, 8).map((store) => (
                  <View
                    key={store.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      borderBottomWidth: 1,
                      borderBottomColor: '#EEF1EC',
                    }}
                  >
                    <Pressable
                      onPress={() =>
                        moveToLocation({
                          latitude: store.latitude,
                          longitude: store.longitude,
                        })
                      }
                      style={{ flex: 1, paddingVertical: 8 }}
                    >
                      <Text style={{ fontWeight: 'bold', color: '#243024' }}>
                        {store.name}
                      </Text>
                      <Text style={{ color: '#687468', fontSize: 12 }}>
                        {store.address}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => toggleFavoriteStore(store.id)}
                      style={{ paddingHorizontal: 10 }}
                    >
                      <Text
                        style={{
                          fontSize: 22,
                          color: isFavoriteStore(store.id) ? '#E05252' : '#AAB3AA',
                        }}
                      >
                        {isFavoriteStore(store.id) ? '♥' : '♡'}
                      </Text>
                    </Pressable>
                  </View>
                ))}

            <View style={{ marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: 'bold', color: '#243024' }}>
                近くの投稿（5km以内）
              </Text>
              <Pressable onPress={getCurrentLocation} disabled={isGettingLocation}>
                <Text style={{ color: '#2878E5', fontWeight: 'bold', fontSize: 12 }}>
                  {isGettingLocation ? '取得中…' : '現在地を更新'}
                </Text>
              </Pressable>
            </View>
            {nearbyPosts.slice(0, 6).map(({ post, location, distance }) => (
              <Pressable
                key={post.id}
                onPress={() => moveToLocation(location)}
                style={{ paddingVertical: 6 }}
              >
                <Text style={{ fontWeight: 'bold', color: '#243024' }}>
                  {post.productName}
                </Text>
                <Text style={{ color: '#687468', fontSize: 12 }}>
                  {post.discountPrice.toLocaleString()}円 ・ 約
                  {distance < 1
                    ? `${Math.round(distance * 1000)}m`
                    : `${distance.toFixed(1)}km`}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>

        <MapView
          ref={mapRef}
          style={{ flex: 1 }}
          initialRegion={{
            latitude: 35.1709,
            longitude: 136.8815,
            latitudeDelta: 0.08,
            longitudeDelta: 0.08,
          }}
          showsUserLocation
          onPress={(e) => {
            if (!isPickingLocation) return;
            setDraftPinLocation(e.nativeEvent.coordinate);
            setIsPickingLocation(false);
          }}
        >
          {currentLocation ? (
            <Circle
              center={currentLocation}
              radius={120}
              strokeColor="#2878E5"
              fillColor="rgba(40,120,229,0.2)"
            />
          ) : null}

          {draftPinLocation ? (
            <Marker
              coordinate={draftPinLocation}
              pinColor="#F39C35"
              onPress={() =>
                openUnregisteredPostForm(
                  draftPinLocation.latitude,
                  draftPinLocation.longitude
                )
              }
            />
          ) : null}

          {stores.map((store) => {
            const hasPosts = posts.some((p) => p.storeId === store.id);
            return (
              <Marker
                key={store.id}
                coordinate={{ latitude: store.latitude, longitude: store.longitude }}
                pinColor={hasPosts ? '#35A853' : '#999999'}
                onPress={() => {
                  setSelectedMapPost(null);
                  setSelectedMapStore(store);
                }}
              />
            );
          })}

          {posts
            .filter(
              (post) =>
                post.storeId === null &&
                post.latitude !== undefined &&
                post.longitude !== undefined
            )
            .map((post) => (
              <Marker
                key={post.id}
                coordinate={{ latitude: post.latitude!, longitude: post.longitude! }}
                pinColor="#F39C35"
                onPress={() => {
                  setSelectedMapStore(null);
                  setSelectedMapPost(post);
                }}
              />
            ))}
        </MapView>

        {(selectedMapStore || selectedMapPost) ? (
          <Animated.View
            onLayout={(event) => {
              detailSheetHeight.current = event.nativeEvent.layout.height;
            }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 40,
              maxHeight: '72%',
              backgroundColor: '#FFFFFF',
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              elevation: 12,
              transform: [{ translateY: detailSheetTranslateY }],
            }}
          >
            <View
              {...detailSheetPanResponder.panHandlers}
              style={{ alignItems: 'center', paddingVertical: 8 }}
            >
              <View
                style={{
                  width: 42,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: '#C8CEC8',
                }}
              />
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 18,
                paddingBottom: 8,
              }}
            >
              <Text style={{ fontSize: 17, fontWeight: 'bold', color: '#243024' }}>
                {selectedMapStore ? '店舗情報' : '投稿情報'}
              </Text>
              <Pressable onPress={closeMapDetail}>
                <Text style={{ fontSize: 24, color: '#687468' }}>×</Text>
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 100, gap: 10 }}
            >
              {selectedMapStore ? (
                <>
                  <Pressable
                    onPress={() => {
                      const s = selectedMapStore;
                      setSelectedMapStore(null);
                      openPostForm(s);
                    }}
                    style={{
                      backgroundColor: '#35A853',
                      paddingVertical: 11,
                      borderRadius: 9,
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>
                      この店舗に商品を投稿
                    </Text>
                  </Pressable>
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#243024' }}>
                    {selectedMapStore.name}
                  </Text>
                  <Text style={{ color: '#596659' }}>{selectedMapStore.address}</Text>
                  <Pressable onPress={() => toggleFavoriteStore(selectedMapStore.id)}>
                    <Text
                      style={{
                        color: isFavoriteStore(selectedMapStore.id) ? '#E05252' : '#7B887B',
                        fontWeight: 'bold',
                      }}
                    >
                      {isFavoriteStore(selectedMapStore.id)
                        ? '♥ お気に入り登録済み'
                        : '♡ お気に入りに追加'}
                    </Text>
                  </Pressable>
                  {posts
                    .filter((p) => p.storeId === selectedMapStore.id)
                    .map((post) => (
                      <View
                        key={post.id}
                        style={{
                          padding: 10,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: '#E5EAE3',
                          gap: 4,
                        }}
                      >
                        <Text style={{ fontWeight: 'bold', color: '#243024' }}>
                          {post.productName}
                        </Text>
                        <Text style={{ color: '#E05252', fontWeight: 'bold' }}>
                          {post.discountPrice.toLocaleString()}円（{post.discountRate}% OFF）
                        </Text>
                        <Text style={{ color: '#B8751F', fontSize: 12 }}>
                          削除まで：{getPostRemainingTime(post)}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                          <Pressable
                            onPress={() => {
                              setCommentText('');
                              setCommentTargetPostId(post.id);
                            }}
                            style={{
                              backgroundColor: '#EEF5FF',
                              paddingHorizontal: 10,
                              paddingVertical: 7,
                              borderRadius: 7,
                            }}
                          >
                            <Text style={{ color: '#2878E5', fontWeight: 'bold' }}>
                              💬 ({post.comments?.length ?? 0})
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setSelectedMapStore(null);
                              openEditPostForm(post);
                            }}
                            style={{
                              backgroundColor: '#EAF4E9',
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 7,
                            }}
                          >
                            <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>編集</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => deletePost(post)}
                            disabled={isDeleting}
                            style={{
                              backgroundColor: '#FCE9E7',
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderRadius: 7,
                            }}
                          >
                            <Text style={{ color: '#B34B42', fontWeight: 'bold' }}>削除</Text>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                </>
              ) : null}

              {selectedMapPost ? (
                <>
                  <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#243024' }}>
                    {selectedMapPost.productName}
                  </Text>
                  <Text style={{ color: '#E05252', fontWeight: 'bold' }}>
                    {selectedMapPost.discountPrice.toLocaleString()}円（{selectedMapPost.discountRate}% OFF）
                  </Text>
                  <Text style={{ color: '#B8751F', fontSize: 12 }}>
                    削除まで：{getPostRemainingTime(selectedMapPost)}
                  </Text>
                  {selectedMapPost.description ? (
                    <Text style={{ color: '#596659' }}>{selectedMapPost.description}</Text>
                  ) : null}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <Pressable
                      onPress={() => {
                        setCommentText('');
                        setCommentTargetPostId(selectedMapPost.id);
                      }}
                      style={{
                        backgroundColor: '#EEF5FF',
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 7,
                      }}
                    >
                      <Text style={{ color: '#2878E5', fontWeight: 'bold' }}>
                        💬 ({selectedMapPost.comments?.length ?? 0})
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        const p = selectedMapPost;
                        setSelectedMapPost(null);
                        openEditPostForm(p);
                      }}
                      style={{
                        backgroundColor: '#EAF4E9',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 7,
                      }}
                    >
                      <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>編集</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => deletePost(selectedMapPost)}
                      style={{
                        backgroundColor: '#FCE9E7',
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 7,
                      }}
                    >
                      <Text style={{ color: '#B34B42', fontWeight: 'bold' }}>削除</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}
            </ScrollView>
          </Animated.View>
        ) : null}

        <Pressable
          onPress={() => setIsPickingLocation((v) => !v)}
          style={{
            position: 'absolute',
            right: 20,
            bottom: 152,
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: isPickingLocation ? '#F39C35' : '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 6,
            zIndex: 20,
          }}
        >
          <Text style={{ fontSize: 24 }}>📍</Text>
        </Pressable>

        <Pressable
          onPress={getCurrentLocation}
          disabled={isGettingLocation}
          style={{
            position: 'absolute',
            right: 20,
            bottom: 90,
            width: 52,
            height: 52,
            borderRadius: 26,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 6,
            zIndex: 20,
          }}
        >
          <Text style={{ fontSize: 26, color: '#2878E5', fontWeight: 'bold' }}>
            {isGettingLocation ? '…' : '◎'}
          </Text>
        </Pressable>
      </View>

      {/* 投稿フォーム */}
      <View style={{ flex: 1, display: screen === 'form' ? 'flex' : 'none' }}>
        <View
          style={{
            minHeight: 58,
            paddingTop: Platform.OS === 'ios' ? 44 : 0,
            paddingHorizontal: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#FFFFFF',
            borderBottomWidth: 1,
            borderBottomColor: '#E3E8E1',
          }}
        >
          <Text style={{ fontSize: 19, fontWeight: 'bold', color: '#243024' }}>
            {editingPostId ? '投稿を編集' : '商品を投稿'}
          </Text>
          <Pressable onPress={closePostForm}>
            <Text style={{ fontSize: 26, color: '#526052' }}>×</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120, gap: 14 }}>
          <Text style={{ fontWeight: 'bold', color: '#243024' }}>
            投稿先：{selectedStore?.name ?? '地図上の指定位置'}
          </Text>
          <TextInput
            value={productName}
            onChangeText={setProductName}
            placeholder="商品名 *"
            style={inputStyle}
          />
          <TextInput
            value={originalPrice}
            onChangeText={(v) => setOriginalPrice(v.replace(/[^0-9]/g, ''))}
            placeholder="通常価格（円） *"
            keyboardType="number-pad"
            style={inputStyle}
          />
          <TextInput
            value={discountPrice}
            onChangeText={(v) => setDiscountPrice(v.replace(/[^0-9]/g, ''))}
            placeholder="値引き価格（円） *"
            keyboardType="number-pad"
            style={inputStyle}
          />
          <Text style={{ color: '#D94B43', fontSize: 20, fontWeight: 'bold' }}>
            {discountRate === null ? '-- % OFF' : `${discountRate}% OFF`}
          </Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="商品説明（任意）"
            multiline
            style={{ ...inputStyle, minHeight: 90 }}
          />
          {!editingPostId ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {EXPIRY_HOURS_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.hours}
                  onPress={() => setExpiryHours(opt.hours)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 8,
                    alignItems: 'center',
                    backgroundColor: expiryHours === opt.hours ? '#287A3B' : '#EEF2EC',
                  }}
                >
                  <Text
                    style={{
                      color: expiryHours === opt.hours ? '#FFFFFF' : '#526052',
                      fontWeight: 'bold',
                    }}
                  >
                    {opt.label}後削除
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Pressable
            onPress={pickPostImage}
            style={{
              backgroundColor: '#EAF4E9',
              paddingVertical: 11,
              borderRadius: 8,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#287A3B', fontWeight: 'bold' }}>
              {selectedImageUri ? '写真を変更する' : '写真を選択する（任意）'}
            </Text>
          </Pressable>
          {selectedImageUri || existingImageUrl ? (
            <Image
              source={{ uri: selectedImageUri ?? existingImageUrl! }}
              style={{ width: '100%', height: 150, borderRadius: 8 }}
              resizeMode="cover"
            />
          ) : null}
          {showPreviewMessage ? (
            <Pressable
              onPress={() => void savePost()}
              disabled={isSaving}
              style={{
                backgroundColor: '#35A853',
                paddingVertical: 14,
                borderRadius: 10,
                alignItems: 'center',
              }}
            >
              {isSaving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 }}>
                  {editingPostId ? 'この内容で更新する' : 'この内容で投稿する'}
                </Text>
              )}
            </Pressable>
          ) : (
            <Pressable
              onPress={() => setShowPreviewMessage(true)}
              style={{
                backgroundColor: '#243024',
                paddingVertical: 14,
                borderRadius: 10,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 }}>
                投稿内容を確認する
              </Text>
            </Pressable>
          )}
          {saveMessage ? (
            <Text style={{ color: '#B34B42', fontSize: 13 }}>{saveMessage}</Text>
          ) : null}
        </ScrollView>
      </View>

      {/* コメントモーダル */}
      <Modal
        visible={activeCommentPost !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setCommentTargetPostId(null)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.45)',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 16,
              padding: 16,
              gap: 10,
              maxHeight: '80%',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: 'bold', fontSize: 16, color: '#243024' }}>
                {activeCommentPost?.productName}
              </Text>
              <Pressable onPress={() => setCommentTargetPostId(null)}>
                <Text style={{ fontSize: 22, color: '#526052' }}>×</Text>
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 220 }}>
              {activeCommentPost?.comments?.map((c) => {
                const isMine = Boolean(c.authorId) && c.authorId === uid;
                return (
                  <View
                    key={c.id}
                    style={{
                      backgroundColor: '#F7F9F5',
                      borderRadius: 8,
                      padding: 9,
                      marginBottom: 6,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 11, color: '#526052' }}>
                        {isMine ? '自分' : '匿名'} ・ {formatCommentTime(c.createdAt)}
                      </Text>
                      {isMine ? (
                        <Pressable onPress={() => handleDeleteComment(c)}>
                          <Text style={{ fontSize: 11, color: '#B34B42' }}>削除</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <Text style={{ color: '#243024', marginTop: 2 }}>{c.text}</Text>
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="在庫状況や感想を入力..."
                style={{ ...inputStyle, flex: 1, paddingVertical: 8 }}
              />
              <Pressable
                onPress={handleAddComment}
                disabled={!commentText.trim() || isSendingComment}
                style={{
                  backgroundColor: '#2878E5',
                  paddingHorizontal: 14,
                  justifyContent: 'center',
                  borderRadius: 9,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>送信</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}