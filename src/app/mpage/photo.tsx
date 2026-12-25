import { getVegetableGuide, type TouchFeel, type UsageTiming } from '@/photoservices/ripenessPredictor';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const USAGE_OPTIONS: { id: UsageTiming; label: string; hint: string }[] = [
  { id: 'today', label: '今日すぐ使う', hint: '食べごろ・完熟向き' },
  { id: 'tomorrow', label: '明日〜2日後', hint: '少し熟度が進む頃がベスト' },
  { id: 'later', label: '数日〜1週間後', hint: 'まだ青い・硬めが安心' },
];

const TOUCH_OPTIONS: { id: TouchFeel; label: string }[] = [
  { id: 'unknown', label: '未確認' },
  { id: 'firm_or_light', label: '硬め・軽め' },
  { id: 'balanced', label: '適度・普通' },
  { id: 'soft_or_heavy', label: '柔らかめ・重め' },
];

const SUGGESTED_VEGGIES = [
  'アボカド',
  'トマト',
  'バナナ',
  'りんご',
  'ピーマン',
  'ナス',
  'みかん',
  'ほうれん草',
  '大根',
];

function getTimingAdvice(
  usageTiming: UsageTiming,
  touchFeel: TouchFeel,
  cookingNote: string
): { headline: string; body: string } {
  const noteSuffix = cookingNote.trim() ? `（「${cookingNote.trim()}」向け）` : '';

  if (usageTiming === 'today') {
    if (touchFeel === 'firm_or_light') {
      return {
        headline: `今日使うなら、加熱調理や下ごしらえが安心です${noteSuffix}`,
        body: '硬め・軽めの状態なので、生食よりも炒め物・煮込み・スープなどに回す方が食感よく使い切れます。',
      };
    }
    return {
      headline: `今日すぐ使うタイミングに合っています${noteSuffix}`,
      body: '確認ポイント表で色ムラや傷みがないかだけさっと見て、早めに使い切りましょう。',
    };
  }

  if (usageTiming === 'tomorrow') {
    if (touchFeel === 'soft_or_heavy') {
      return {
        headline: `少し柔らかめなので、明日まで待たず今日中の消費も検討を${noteSuffix}`,
        body: '熟度が進んでいる可能性があるため、冷蔵庫の奥に置かず優先的に使うのが安全です。',
      };
    }
    return {
      headline: `明日〜2日後を見据えた調整がしやすい状態です${noteSuffix}`,
      body: '保存温度（冷蔵・野菜室・常温）を確認しつつ、使う直前に色と硬さを再チェックしてください。',
    };
  }

  if (touchFeel === 'soft_or_heavy') {
    return {
      headline: `数日後まで持つか注意が必要です${noteSuffix}`,
      body: '柔らかめ・重めの食材は日持ちしにくいため、下茹でや冷凍保存を視野に入れると無駄を防げます。',
    };
  }
  return {
    headline: `数日〜1週間後を想定した保存向きの目安です${noteSuffix}`,
    body: '乾燥や温度変化を避けて保存し、調理前に表の「避けたい目安」が出ていないか確認してください。',
  };
}

export default function PhotoScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = Platform.OS === 'web' ? 0 : insets.top;
  const bottomInset = Platform.OS === 'web' ? 0 : insets.bottom;

  const [usageTiming, setUsageTiming] = useState<UsageTiming>('today');
  const [vegetableName, setVegetableName] = useState('');
  const [cookingNote, setCookingNote] = useState('');
  const [touchFeel, setTouchFeel] = useState<TouchFeel>('unknown');
  const [showSummary, setShowSummary] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(true);

  const trimmedVegetable = vegetableName.trim();
  const activeGuide = trimmedVegetable ? getVegetableGuide(trimmedVegetable) : null;

  useEffect(() => {
    if (activeGuide) {
      setIsGuideOpen(true);
    }
  }, [activeGuide?.displayName]);

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/mypage' as any);
    }
  };

  const timingAdvice = getTimingAdvice(usageTiming, touchFeel, cookingNote);

  return (
    <View style={styles.container}>
      {/* 右上に×を表示するヘッダー */}
      <View style={[styles.header, { paddingTop: topInset }]}>
        <Text style={styles.headerTitle}>食材の使いどき・熟し度ガイド</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ガイド画面を閉じてマイページに戻る"
          onPress={handleClose}
          hitSlop={10}
          style={styles.closeButton}
        >
          <Text style={styles.closeText}>×</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: 40 + bottomInset },
        ]}
      >
        {/* 概要カード */}
        <View style={styles.introCard}>
          <Ionicons name="search-outline" size={30} color="#4A90E2" />
          <View style={styles.introTextWrap}>
            <Text style={styles.title}>使い道に合わせた使用タイミングと目安</Text>
            <Text style={styles.description}>
              写真を使わず、食材・予定日・手触りから確認ポイントと使いどきの目安を確認できます。
            </Text>
          </View>
        </View>

        {/* 1. 野菜の種類入力欄 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>何の食材ですか？</Text>
          <TextInput
            value={vegetableName}
            onChangeText={(text) => {
              setVegetableName(text);
              setShowSummary(false);
            }}
            placeholder="例：アボカド、トマト、バナナ"
            placeholderTextColor="#99A399"
            style={styles.veggieInput}
            maxLength={30}
          />
          <View style={styles.chipRow}>
            {SUGGESTED_VEGGIES.map((veggie) => {
              const selected = trimmedVegetable === veggie;
              return (
                <Pressable
                  key={veggie}
                  onPress={() => {
                    setVegetableName(veggie);
                    setShowSummary(false);
                  }}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {veggie}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 2. 確認ポイント表（折りたたみ対応） */}
        {activeGuide ? (
          <View style={styles.guideCard}>
            <Pressable
              onPress={() => setIsGuideOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={isGuideOpen ? '確認ポイント表を閉じる' : '確認ポイント表を開く'}
              style={styles.guideHeader}
            >
              <Text style={styles.guideTitle}>{activeGuide.displayName} の確認ポイント表</Text>
              <Ionicons
                name={isGuideOpen ? 'chevron-up' : 'chevron-down'}
                size={20}
                color="#4A554A"
              />
            </Pressable>

            {isGuideOpen ? (
              <>
                <Text style={styles.guideSummary}>{activeGuide.summary}</Text>
                <View style={styles.tableWrap}>
                  {activeGuide.checklist.map((row) => (
                    <View key={row.point} style={styles.tableRow}>
                      <Text style={styles.tablePoint}>{row.point}</Text>
                      <Text style={styles.tableGood}>よい目安：{row.goodSign}</Text>
                      <Text style={styles.tableCaution}>避けたい目安：{row.cautionSign}</Text>
                      <Text style={styles.tablePhotoNote}>見るべき補足：{row.photoNote}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
          </View>
        ) : null}

        {/* 3. 使うタイミング選択 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>いつ使う予定ですか？</Text>
          <View style={styles.optionList}>
            {USAGE_OPTIONS.map((opt) => {
              const active = usageTiming === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setUsageTiming(opt.id);
                    setShowSummary(false);
                  }}
                  style={[styles.optionCard, active && styles.optionCardActive]}
                >
                  <Text style={[styles.optionLabel, active && styles.optionLabelActive]}>
                    {opt.label}
                  </Text>
                  <Text style={[styles.optionHint, active && styles.optionHintActive]}>
                    {opt.hint}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 4. 料理・用途メモと手触り（任意） */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>どんな料理・用途で使いますか？（任意）</Text>
          <TextInput
            value={cookingNote}
            onChangeText={(text) => {
              setCookingNote(text);
              setShowSummary(false);
            }}
            placeholder="例：サラダ、ポキ丼、ディップ、トマトソース"
            placeholderTextColor="#99A399"
            style={styles.veggieInput}
            maxLength={40}
          />

          <Text style={styles.subLabel}>手触り・重さの感覚（任意）</Text>
          <View style={styles.touchRow}>
            {TOUCH_OPTIONS.map((opt) => {
              const active = touchFeel === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setTouchFeel(opt.id);
                    setShowSummary(false);
                  }}
                  style={[styles.touchChip, active && styles.touchChipActive]}
                >
                  <Text style={[styles.touchChipText, active && styles.touchChipTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 目安表示ボタン */}
        <Pressable onPress={() => setShowSummary(true)} style={styles.analyzeBtn}>
          <Text style={styles.analyzeBtnText}>使いどきの目安を表示する</Text>
        </Pressable>

        {showSummary ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>
              {trimmedVegetable || '選択した食材'}：{timingAdvice.headline}
            </Text>
            <Text style={styles.resultText}>{timingAdvice.body}</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F9F5',
  },
  header: {
    minHeight: 58,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E3E8E1',
    backgroundColor: '#FFFFFF',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#243024',
  },
  closeButton: {
    padding: 8,
  },
  closeText: {
    fontSize: 27,
    lineHeight: 30,
    color: '#526052',
  },
  contentContainer: {
    padding: 18,
    gap: 16,
  },
  introCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EBF3FF',
    borderRadius: 14,
    padding: 14,
  },
  introTextWrap: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#243024',
  },
  description: {
    fontSize: 13,
    color: '#4A5868',
    lineHeight: 19,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#243024',
  },
  subLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#3A473A',
    marginTop: 4,
  },
  optionList: {
    flexDirection: 'row',
    gap: 8,
  },
  optionCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDD5',
    borderRadius: 10,
    padding: 10,
    gap: 2,
  },
  optionCardActive: {
    backgroundColor: '#4A90E2',
    borderColor: '#4A90E2',
  },
  optionLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#243024',
  },
  optionLabelActive: {
    color: '#FFFFFF',
  },
  optionHint: {
    fontSize: 11,
    color: '#687368',
  },
  optionHintActive: {
    color: '#EBF3FF',
  },
  veggieInput: {
    borderWidth: 1,
    borderColor: '#D7DDD5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
    fontSize: 15,
    color: '#243024',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDD5',
  },
  chipSelected: {
    backgroundColor: '#4A90E2',
    borderColor: '#4A90E2',
  },
  chipText: {
    fontSize: 13,
    color: '#4A554A',
    fontWeight: '600',
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  guideCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D7DDD5',
    padding: 14,
    gap: 10,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  guideTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#243024',
    flex: 1,
  },
  guideSummary: {
    fontSize: 12,
    color: '#526052',
    lineHeight: 18,
  },
  tableWrap: {
    gap: 8,
  },
  tableRow: {
    backgroundColor: '#F7F9F5',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E3E8E1',
    padding: 10,
    gap: 3,
  },
  tablePoint: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#243024',
  },
  tableGood: {
    fontSize: 12,
    color: '#1E5E2B',
    lineHeight: 17,
  },
  tableCaution: {
    fontSize: 12,
    color: '#8A3B12',
    lineHeight: 17,
  },
  tablePhotoNote: {
    fontSize: 11,
    color: '#5C695C',
    lineHeight: 16,
  },
  touchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  touchChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D7DDD5',
  },
  touchChipActive: {
    backgroundColor: '#35A853',
    borderColor: '#35A853',
  },
  touchChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4A554A',
  },
  touchChipTextActive: {
    color: '#FFFFFF',
  },
  analyzeBtn: {
    backgroundColor: '#243024',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  analyzeBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 15,
  },
  resultBox: {
    backgroundColor: '#EAF6EC',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#B7DFC0',
    gap: 6,
  },
  resultTitle: {
    color: '#1E5E2B',
    fontSize: 15,
    fontWeight: 'bold',
  },
  resultText: {
    color: '#243024',
    fontSize: 14,
    lineHeight: 20,
  },
});