// data/vegetableGuides.ts

export type NormalizedVegetable = 'tomato' | 'avocado' | 'banana' | 'apple' | 'greenpepper' | 'eggplant' | 'generic';

export type RipenessChecklistRow = {
  point: string;
  goodSign: string;
  cautionSign: string;
  photoNote: string;
};

export type VegetableGuide = {
  vegetableKey: NormalizedVegetable;
  displayName: string;
  summary: string;
  checklist: RipenessChecklistRow[];
};

export type VegetableGuideConfig = {
  key: NormalizedVegetable;
  keywords: string[];
  displayName: string;
  summary: string;
  checklist: RipenessChecklistRow[];
};

export const VEGETABLE_GUIDES: Record<NormalizedVegetable, VegetableGuideConfig> = {
  avocado: {
    key: 'avocado',
    keywords: ['アボカド', 'avocado'],
    displayName: 'アボカド',
    summary:
      '深緑〜黒褐色の皮色、ヘタの密着感、表面の張り、軽い弾力を確認し、使う予定日や料理に合わせて選びやすくします。',
    checklist: [
      {
        point: '1. 皮の色',
        goodSign: '深緑〜黒褐色の食べごろ寄り（追熟狙いなら緑〜深緑）',
        cautionSign: '緑が明るすぎて未熟、または真っ黒で熟度が進みすぎ',
        photoNote: '照明の色温度で黒っぽく見えることがあるため、明るさや色味を補助目安にします。',
      },
      {
        point: '2. ヘタの状態',
        goodSign: 'ヘタが浮き気味〜密着しており、隙間や変色が少ない',
        cautionSign: 'ヘタが取れて隙間がある、黒ずみ・変色やカビがある',
        photoNote: '写り方や角度によっては隙間や内部変色が隠れる場合があります。',
      },
      {
        point: '3. 表面の張り',
        goodSign: 'ツルツルして張りがあり、極端な凹凸や傷がない',
        cautionSign: '強いシワやへこみ、乾燥・傷みが目立つ',
        photoNote: '影やピントの具合によって表面の質感が変わりやすいです。',
      },
      {
        point: '4. 弾力（手触り）',
        goodSign: '軽く押してわずかな弾力がある（食べごろ）',
        cautionSign: 'カチカチに硬い（未熟）、ブヨブヨに柔らかい（過熟）',
        photoNote: '写真だけでは測れないため、手触り入力や使う予定日と合わせて判断します。',
      },
    ],
  },
  tomato: {
    key: 'tomato',
    keywords: ['トマト', 'tomato'],
    displayName: 'トマト',
    summary:
      '赤みの回り具合、ヘタの鮮度、形の丸み、重さ・白い筋を確認し、用途や予定日に合う熟度を見極めます。',
    checklist: [
      {
        point: '1. 色（熟度・甘み）',
        goodSign: '皮まで赤みが回り、鮮やかな赤〜オレンジ赤になっている',
        cautionSign: '緑・黄緑が大部分を占める、または傷み色や変色がある',
        photoNote: '赤みと緑みの比率から熟度スコアを推定します。照明の色温度に注意してください。',
      },
      {
        point: '2. ヘタ（鮮度）',
        goodSign: '緑色が濃く、ピンとしてハリがある',
        cautionSign: '乾燥して茶色くなっている、または萎れている',
        photoNote: '撮影角度やヘタの有無によって見え方が変わります。',
      },
      {
        point: '3. 形（身の詰まり）',
        goodSign: '丸みがあり均整が取れている',
        cautionSign: '極端にいびつ・変形している（内部に空洞がある場合も）',
        photoNote: '輪郭や縦横比の目安として扱います。',
      },
      {
        point: '4. 重さ・白い筋',
        goodSign: '見た目より重みがあり、底面に放射状の白い筋が見える',
        cautionSign: '見た目に対して軽い、または底面が傷んでいる',
        photoNote: '重さは写真単体では測れないため、手触りや補足情報と組み合わせて確認します。',
      },
    ],
  },
  banana:{
    key: 'banana',
    keywords: ['バナナ','banana'],
    displayName: 'バナナ',
    summary:
        'シュガースポットの広がり具合、形や色合い、房の位置、茎の状態を確認し、用途や予定日に合う熟度を見極めます。',
    checklist: [
      {
        point: '1.シュガースポット',
        goodSign: '皮に茶褐色の斑点が現れていると完熟の証。',
        cautionSign: '全体に広がって黒ずんでいる(過熟・痛み)。斑点が全くない(未熟)',
        photoNote: '全体にどの程度斑点がちらばっているかを基準にします。'
      },
      {
        point: '2.形や太さ',
        goodSign:'付け根から先端までずんぐりと太く、丸みがある',
        cautionSign: '細長くて角張っている。',
        photoNote: '撮影角度や向きによって見え方が変わります。'
      },
      {
        point: '3.茎の状態',
        goodSign: '茎が太くて短く、しっかりしている。',
        cautionSign: '茎が細くて長い、または周囲が黒く変色している。',
        photoNote: '撮影している距離によって見え方が変わります。'
      },
      {
        point: '4.房の位置',
        goodSign: '両端が切り離された跡がある。(房の真ん中だった)',
        cautionSign: '片方だけ切り離された跡がある。(端のバナナ)',
        photoNote: 'この項目はあくまで参考で、絶対ではありません。'
      },
    ],
  },
  apple:{
    key: 'apple',
    keywords: ['リンゴ','apple','りんご'],
    displayName: 'リンゴ',
    summary:
        '全体の色やおしりの色、表面の状態、軸の太さや重さを確認し、用途や予定日に合う熟度を見極めます。',
    checklist: [
      {
        point: '1.全体の色',
        goodSign: '全体にむらなく赤く染まり、つやがある',
        cautionSign: '着色にむらがある、くすんでいる。',
        photoNote: '照明によって色の見え方が変化します。なるべく明るいところで撮影してください。'
      },
      {
        point: '2.おしりの色',
        goodSign: '黄色～オレンジ色（完熟のサイン）',
        cautionSign: '緑色（未熟）または茶色（過熟・痛み）',
        photoNote: '全体の色同様、照明によって色の見え方が変化します。なるべく明るいところで撮影してください。'
      },
      {
        point: '3.表面の状態',
        goodSign: 'ハリがあり、触るとしっかりとした弾力。表面に凸凹がある（蜜入りの可能性が高い）',
        cautionSign: '押すとブヨブヨする、柔らかすぎる。滑らかすぎる。',
        photoNote: '触感はわからないので、ハリや表面の形のみで判断します。'
      },
      {
        point: '4.軸の太さ',
        goodSign: '太くてしっかりしている',
        cautionSign: '細くて乾燥している、取れかけている',
        photoNote: 'おしりと反対なので、写真による判定は行いません。'
      },
      {
        point: '5.重さ',
        goodSign: 'サイズの割にずっしりと重い',
        cautionSign: '見た目より軽い（水分が抜けている）',
        photoNote: '重さは写真では判断できないため、軸の太さと併せて確認します。'
      },
    ],
  },
  greenpepper:{
    key: 'greenpepper',
    keywords: ['ピーマン','greenpepper','Greenpepper'],
    displayName: 'ピーマン',
    summary: '色・ツヤやハリ、形、ヘタの状態を確認し、用途や予定に合う熟度を見極めます。',
    checklist:[
      {
        point: '1.色',
        goodSign: '濃くて鮮やかな緑色',
        cautionSign: '色が薄い、黄色く変色している。',
        photoNote: '照明によって色の見え方が変化します。なるべく明るいところで撮影してください。'
      },
      {
        point: '2.ヘタの状態',
        goodSign: '切り口がみずみずしく緑色',
        cautionSign: '茶色く乾燥している。',
        photoNote: '撮影角度やヘタの有無によって見え方が変わります。'
      },
      {
        point: '3.ツヤやハリ',
        goodSign: 'ハリがありつやつやしている。',
        cautionSign: 'シワや凹みがある、くすんでいる。',
        photoNote: '照明や撮影角度によってシワや凹みの見え方が異なります。'
      },
      {
        point: '4.形',
        goodSign: '丸みがあり均一で肉厚、底面の突起数が4つ',
        cautionSign: 'いびつで凸凹が多い。底面の突起数が3つ以下',
        photoNote: '撮影角度によって見え方が異なります。'
      },
    ],
  },
  eggplant:{
    key: 'eggplant',
    keywords: ['ナス','なす','茄子','eggplant','Eggplant','EggPlant'],
    displayName: 'ナス',
    summary: '皮の色や、ヘタ・ガク、実の硬さや皮のハリ、重さを確認し、用途や予定に合った熟度を見極めます。なお、白ナスは正しく判定ができません。',
    checklist:[
        {
        point: '1.皮の色',
        goodSign: '濃い紫色でムラがなくツヤがある。',
        cautionSign: '色がくすんでいる、ツヤがない、茶色っぽい',
        photoNote: '照明によって見え方が異なります。'
        },
    ],
  },
  generic: {
    key: 'generic',
    keywords: [],
    displayName: '野菜',
    summary: '色・表面の状態・使う予定日を組み合わせて目安を確認します。',
    checklist: [
      {
        point: '色・ツヤ',
        goodSign: '食材本来の熟度に合った色づきとツヤがある',
        cautionSign: '変色・くすみ・褐変が強い',
        photoNote: 'まずは参考目安として色味と明るさから状態を推定します。',
      },
      {
        point: '表面・形',
        goodSign: '傷やシワが少なく、形が整っている',
        cautionSign: 'へこみ・潰れ・乾燥が目立つ',
        photoNote: '撮影角度や照明条件によって見え方が変わります。',
      },
    ],
  },
};