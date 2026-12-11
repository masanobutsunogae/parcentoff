// data/vegetableGuides.ts

export type NormalizedVegetable =
  | 'tomato'
  | 'avocado'
  | 'banana'
  | 'apple'
  | 'greenpepper'
  | 'eggplant'
  | 'mandarin'
  | 'spinach'
  | 'daikon'
  | 'generic';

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
  banana: {
    key: 'banana',
    keywords: ['バナナ', 'banana'],
    displayName: 'バナナ',
    summary:
      'シュガースポットの広がり具合、形や色合い、房の位置、茎の状態を確認し、用途や予定日に合う熟度を見極めます。',
    checklist: [
      {
        point: '1. シュガースポット',
        goodSign: '皮に茶褐色の斑点が現れていると完熟の証。',
        cautionSign: '全体に広がって黒ずんでいる(過熟・傷み)。斑点が全くない(未熟)',
        photoNote: '全体にどの程度斑点が散らばっているかを基準にします。',
      },
      {
        point: '2. 形や太さ',
        goodSign: '付け根から先端までずんぐりと太く、丸みがある',
        cautionSign: '細長くて角張っている。',
        photoNote: '撮影角度や向きによって見え方が変わります。',
      },
      {
        point: '3. 茎の状態',
        goodSign: '茎が太くて短く、しっかりしている。',
        cautionSign: '茎が細くて長い、または周囲が黒く変色している。',
        photoNote: '撮影している距離によって見え方が変わります。',
      },
      {
        point: '4. 房の位置',
        goodSign: '両端が切り離された跡がある。(房の真ん中だった)',
        cautionSign: '片方だけ切り離された跡がある。(端のバナナ)',
        photoNote: 'この項目はあくまで参考で、絶対ではありません。',
      },
    ],
  },
  apple: {
    key: 'apple',
    keywords: ['リンゴ', 'apple', 'りんご'],
    displayName: 'リンゴ',
    summary:
      '全体の色やおしりの色、表面の状態、軸の太さや重さを確認し、用途や予定日に合う熟度を見極めます。なお、青リンゴは正しく判定ができません。',
    checklist: [
      {
        point: '1. 全体の色',
        goodSign: '全体にむらなく赤く染まり、つやがある',
        cautionSign: '着色にむらがある、くすんでいる。',
        photoNote: '照明によって色の見え方が変化します。なるべく明るいところで撮影してください。',
      },
      {
        point: '2. おしりの色',
        goodSign: '黄色〜オレンジ色（完熟のサイン）',
        cautionSign: '緑色（未熟）または茶色（過熟・傷み）',
        photoNote: '全体の色同様、照明によって色の見え方が変化します。なるべく明るいところで撮影してください。',
      },
      {
        point: '3. 表面の状態',
        goodSign: 'ハリがあり、触るとしっかりとした弾力。表面に凸凹がある（蜜入りの可能性が高い）',
        cautionSign: '押すとブヨブヨする、柔らかすぎる。滑らかすぎる。',
        photoNote: '触感はわからないので、ハリや表面の形のみで判断します。',
      },
      {
        point: '4. 軸の太さ',
        goodSign: '太くてしっかりしている',
        cautionSign: '細くて乾燥している、取れかけている',
        photoNote: 'おしりと反対なので、写真による判定は行いません。',
      },
      {
        point: '5. 重さ',
        goodSign: 'サイズの割にずっしりと重い',
        cautionSign: '見た目より軽い（水分が抜けている）',
        photoNote: '重さは写真では判断できないため、軸の太さと併せて確認します。',
      },
    ],
  },
  greenpepper: {
    key: 'greenpepper',
    keywords: ['ピーマン', 'greenpepper', 'green pepper'],
    displayName: 'ピーマン',
    summary: '色・ツヤやハリ、形、ヘタの状態を確認し、用途や予定に合う熟度を見極めます。',
    checklist: [
      {
        point: '1. 色',
        goodSign: '濃くて鮮やかな緑色',
        cautionSign: '色が薄い、黄色く変色している。',
        photoNote: '照明によって色の見え方が変化します。なるべく明るいところで撮影してください。',
      },
      {
        point: '2. ヘタの状態',
        goodSign: '切り口がみずみずしく緑色',
        cautionSign: '茶色く乾燥している。',
        photoNote: '撮影角度やヘタの有無によって見え方が変わります。',
      },
      {
        point: '3. ツヤやハリ',
        goodSign: 'ハリがありつやつやしている。',
        cautionSign: 'シワや凹みがある、くすんでいる。',
        photoNote: '照明や撮影角度によってシワや凹みの見え方が異なります。',
      },
      {
        point: '4. 形',
        goodSign: '丸みがあり均一で肉厚、底面の突起数が4つ',
        cautionSign: 'いびつで凸凹が多い。底面の突起数が3つ以下',
        photoNote: '撮影角度によって見え方が異なります。',
      },
    ],
  },
  eggplant: {
    key: 'eggplant',
    keywords: ['ナス', 'なす', '茄子', 'eggplant'],
    displayName: 'ナス',
    summary:
      '皮の色や、ヘタ・ガクのトゲ、実の硬さや皮のハリ、重さを確認し、用途や予定に合った鮮度・熟度を見極めます。なお、白ナスは正しく判定ができません。',
    checklist: [
      {
        point: '1. 皮の色・ツヤ',
        goodSign: '濃い黒紫色で色ムラがなく、表面に光沢とツヤがある',
        cautionSign: '色が薄い・茶色っぽい、ツヤが消えてくすんでいる',
        photoNote: '照明の反射や暗さによって色味が変わりやすいため、明るい場所で確認してください。',
      },
      {
        point: '2. ヘタ・ガクのトゲ',
        goodSign: 'ヘタの切り口がみずみずしく、ガクの下の白い部分やトゲがピンと尖っている',
        cautionSign: 'ヘタが茶色く乾燥・変色している、トゲが萎れて丸くなっている',
        photoNote: 'ピントや距離によってはトゲの鋭さや切り口の乾燥具合が写りにくい場合があります。',
      },
      {
        point: '3. 実の硬さと皮のハリ',
        goodSign: '皮がピンと張っており、軽く触れると程よい弾力と硬さがある',
        cautionSign: '表面にシワが寄っている、押すとブヨブヨして柔らかい',
        photoNote: '弾力は写真単体では測れないため、手触り入力とあわせて判断します。',
      },
      {
        point: '4. 重さ・ふっくら感',
        goodSign: '全体がふっくらと均一に太く、手に持つとずっしり重みがある',
        cautionSign: '細くしなびている、見た目に対して軽い（水分が抜けている）',
        photoNote: '重さは写真では測れないため、形のふっくら感や手触りと組み合わせて確認します。',
      },
    ],
  },
  mandarin: {
    key: 'mandarin',
    keywords: ['みかん', 'ミカン', '蜜柑', 'mandarin', 'orange'],
    displayName: 'みかん',
    summary:
      '皮の濃いオレンジ色とツヤ、キメの細かさ、ヘタの色、全体の扁平な形を確認し、甘みや鮮度の目安を見極めます。',
    checklist: [
      {
        point: '1. 皮の色とツヤ',
        goodSign: '濃く鮮やかなオレンジ色が全体に行き渡り、ツヤがある',
        cautionSign: '緑色や薄い黄色が多く残っている、または傷み・変色がある',
        photoNote: '照明の色味によってオレンジの濃さが変わって見えるため、明るさに注意します。',
      },
      {
        point: '2. 皮のキメ（油胞）',
        goodSign: '皮の表面のツブツブ（油胞）が小さく細かく、なめらか',
        cautionSign: 'ツブツブが粗く皮がゴツゴツ厚い（大味・酸味が強い傾向）',
        photoNote: '近距離でピントが合っていると表面のキメの細かさを確認しやすくなります。',
      },
      {
        point: '3. ヘタの色と軸',
        goodSign: 'ヘタが黄色〜黄緑寄りで、軸（枝の切り口）が細い',
        cautionSign: 'ヘタが濃い緑すぎる、または茶色く枯れて取れかけている',
        photoNote: '撮影角度によってはヘタが隠れるため、ヘタ側が写るようにすると判定しやすいです。',
      },
      {
        point: '4. 形と皮の張り',
        goodSign: '横に少し平たい扁平な形で、皮と実の間に隙間が少なく張りがある',
        cautionSign: '縦長でいびつ、または皮がブカブカに浮いて乾燥している',
        photoNote: '皮の浮き具合は見た目だけでは分かりにくいため、手触りもあわせて確認します。',
      },
    ],
  },
  spinach: {
    key: 'spinach',
    keywords: ['ほうれんそう', 'ほうれん草', 'ホウレンソウ', 'spinach'],
    displayName: 'ほうれんそう',
    summary:
      '葉の濃い緑色と張り、葉の厚み、茎の太さとみずみずしさ、根元の状態を確認し、鮮度と甘みの目安を見極めます。',
    checklist: [
      {
        point: '1. 葉の色と張り',
        goodSign: '葉先まで濃い緑色でピンと張りがあり、みずみずしい',
        cautionSign: '葉が黄色く変色している、しなびて垂れ下がっている',
        photoNote: '袋に入った状態だと反射で色や張りが分かりにくくなる場合があります。',
      },
      {
        point: '2. 葉の厚み・軸元の色',
        goodSign: '葉に厚みと丸みがあり、軸の付け根が鮮やかな赤〜ピンク色',
        cautionSign: '葉が薄くペラペラしている、虫食いや傷みが多い',
        photoNote: '撮影距離や向きによって軸元の赤みが写りにくいことがあります。',
      },
      {
        point: '3. 茎の太さと張り',
        goodSign: '茎が太すぎず適度な太さで、折れや潰れがなくしっかりしている',
        cautionSign: '茎が極端に細く弱々しい、または黒ずみやぬめりがある',
        photoNote: '全体のシルエットや束のまとまり具合から鮮度の目安を確認します。',
      },
      {
        point: '4. 根元の状態',
        goodSign: '根元がふっくら太く、切り口が乾燥しすぎていない',
        cautionSign: '根元が細く乾燥して茶色くなっている、変色や傷みがある',
        photoNote: '根元が画面に収まっていない場合は、葉と茎の状態を優先して確認します。',
      },
    ],
  },
  daikon: {
    key: 'daikon',
    keywords: ['だいこん', 'ダイコン', '大根', 'daikon', 'radish'],
    displayName: 'だいこん',
    summary:
      '皮の白さとツヤ、ヒゲ根の跡の並び、葉や切り口の鮮度、ずっしりとした重さを確認し、みずみずしさを見極めます。',
    checklist: [
      {
        point: '1. 皮の色・ツヤと張り',
        goodSign: '全体が白く透き通るようなツヤがあり、表面にハリがある',
        cautionSign: '黄色っぽく変色している、シワやひび割れ・黒ずみがある',
        photoNote: '照明や背景の白さによって明暗が変わりやすいため、全体のツヤを補助目安にします。',
      },
      {
        point: '2. ヒゲ根の跡（毛穴）',
        goodSign: 'ヒゲ根の小さな穴が少なく、縦にまっすぐ等間隔に並んでいる',
        cautionSign: '穴が多く深くボコボコしている、らせん状にねじれて並んでいる',
        photoNote: '近距離で撮影すると毛穴の並び方や表面の滑らかさが確認しやすくなります。',
      },
      {
        point: '3. 葉・切り口の状態',
        goodSign: '葉付きなら葉が青々としており、カット品なら切り口が白くみずみずしい',
        cautionSign: '葉が黄色く萎れている、切り口にス（空洞・変色）や乾燥がある',
        photoNote: 'カット大根の場合は断面が写るようにすると鮮度やスの有無を確認しやすくなります。',
      },
      {
        point: '4. 重さと太さ',
        goodSign: '太さが均一でまっすぐ伸びており、持つとずっしり重みがある',
        cautionSign: '先端が極端に細い・曲がっている、見た目に対して軽い',
        photoNote: '重さは写真単体では測れないため、手触りや持った感覚とあわせて確認します。',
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