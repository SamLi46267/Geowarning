// Official JMA warning map (R8) and municipality directory.
// https://www.jma.go.jp/bosai/warning/ and /bosai/common/const/area.json
// Municipal codes start with the two-digit prefecture code. A prefecture
// can have several JMA offices (Hokkaido, Kagoshima, Okinawa).
import jma from '../js/jma.js';

export const prefectures = [
  { code: '01', name: 'Hokkaido', ja: '北海道' },
  { code: '02', name: 'Aomori', ja: '青森県' },
  { code: '03', name: 'Iwate', ja: '岩手県' },
  { code: '04', name: 'Miyagi', ja: '宮城県' },
  { code: '05', name: 'Akita', ja: '秋田県' },
  { code: '06', name: 'Yamagata', ja: '山形県' },
  { code: '07', name: 'Fukushima', ja: '福島県' },
  { code: '08', name: 'Ibaraki', ja: '茨城県' },
  { code: '09', name: 'Tochigi', ja: '栃木県' },
  { code: '10', name: 'Gunma', ja: '群馬県' },
  { code: '11', name: 'Saitama', ja: '埼玉県' },
  { code: '12', name: 'Chiba', ja: '千葉県' },
  { code: '13', name: 'Tokyo', ja: '東京都' },
  { code: '14', name: 'Kanagawa', ja: '神奈川県' },
  { code: '15', name: 'Niigata', ja: '新潟県' },
  { code: '16', name: 'Toyama', ja: '富山県' },
  { code: '17', name: 'Ishikawa', ja: '石川県' },
  { code: '18', name: 'Fukui', ja: '福井県' },
  { code: '19', name: 'Yamanashi', ja: '山梨県' },
  { code: '20', name: 'Nagano', ja: '長野県' },
  { code: '21', name: 'Gifu', ja: '岐阜県' },
  { code: '22', name: 'Shizuoka', ja: '静岡県' },
  { code: '23', name: 'Aichi', ja: '愛知県' },
  { code: '24', name: 'Mie', ja: '三重県' },
  { code: '25', name: 'Shiga', ja: '滋賀県' },
  { code: '26', name: 'Kyoto', ja: '京都府' },
  { code: '27', name: 'Osaka', ja: '大阪府' },
  { code: '28', name: 'Hyogo', ja: '兵庫県' },
  { code: '29', name: 'Nara', ja: '奈良県' },
  { code: '30', name: 'Wakayama', ja: '和歌山県' },
  { code: '31', name: 'Tottori', ja: '鳥取県' },
  { code: '32', name: 'Shimane', ja: '島根県' },
  { code: '33', name: 'Okayama', ja: '岡山県' },
  { code: '34', name: 'Hiroshima', ja: '広島県' },
  { code: '35', name: 'Yamaguchi', ja: '山口県' },
  { code: '36', name: 'Tokushima', ja: '徳島県' },
  { code: '37', name: 'Kagawa', ja: '香川県' },
  { code: '38', name: 'Ehime', ja: '愛媛県' },
  { code: '39', name: 'Kochi', ja: '高知県' },
  { code: '40', name: 'Fukuoka', ja: '福岡県' },
  { code: '41', name: 'Saga', ja: '佐賀県' },
  { code: '42', name: 'Nagasaki', ja: '長崎県' },
  { code: '43', name: 'Kumamoto', ja: '熊本県' },
  { code: '44', name: 'Oita', ja: '大分県' },
  { code: '45', name: 'Miyazaki', ja: '宮崎県' },
  { code: '46', name: 'Kagoshima', ja: '鹿児島県' },
  { code: '47', name: 'Okinawa', ja: '沖縄県' },
];

// The same numeric codes in the separate river-flood product have different
// meanings. Accept only these warning products and their documented codes.
const products = {
  VPWW55: [['Heavy Rain', '大雨', '10', '03', '43', '33']],
  VPWW56: [['Landslide', '土砂災害', '29', '09', '49', '39']],
  VPWW57: [['Storm Surge', '高潮', '19', '08', '48', '38']],
  VPWW58: [['Strong Winds', '強風', '15'], ['Storm', '暴風', null, '05', null, '35'],
    ['Wind and Snow', '風雪', '13'], ['Snowstorm', '暴風雪', null, '02', null, '32']],
  VPWW59: [['High Waves', '波浪', '16', '07', null, '37']],
  VPWW60: [['Heavy Snow', '大雪', '12', '06', null, '36']],
  VPWW61: [['Thunderstorm', '雷', '14'], ['Snowmelt', '融雪', '17'], ['Dense Fog', '濃霧', '20'],
    ['Dry Air', '乾燥', '21'], ['Avalanche', 'なだれ', '22'], ['Low Temperature', '低温', '23'],
    ['Frost', '霜', '24'], ['Ice Accretion', '着氷', '25'], ['Snow Accretion', '着雪', '26']]
};
const grades = ['Advisory', 'Warning', 'Urgent Warning', 'Emergency Warning'];
const transitions = ['注意報', '警報', '危険警報', '特別警報'];
const prefectureByCode = new Map(prefectures.map(p => [p.code,p.name]));

export function weatherFeed(rows, clock, directory, now, previous) {
  const unavailable = {complete:false, alerts:[], asOf:null};
  const asOf = clock?.latestControlDatetime;
  const cutoff = jma.time(asOf);
  const areas = directory?.class20s;
  if (!Array.isArray(rows) || !rows.length || !areas || !(cutoff <= now) ||
      now - cutoff > 7200000 || cutoff < jma.time(previous?.weatherAsOf)) return unavailable;

  // Each bulletin supersedes its entire product for each listed municipality.
  // Resolve revisions before discarding cancellations or interpreting grades.
  const latest = new Map();
  let max = -Infinity;
  for (const row of rows) {
    const at = jma.time(row?.controlDatetime);
    const type = row?.dataTypeCode;
    const items = row?.warning?.class20Items;
    if (typeof type !== 'string' || !Object.hasOwn(products,type) || !(at <= cutoff) || !(jma.time(row.reportDatetime) <= now) ||
        !['発表','訂正','取消'].includes(row.infoType) || !Array.isArray(items) || !items.length ||
        typeof row.publishingOffice !== 'string' || !row.publishingOffice) return unavailable;
    max = Math.max(max,at);
    for (const item of items) {
      const {areaCode, kinds} = item || {};
      if (typeof areaCode !== 'string' || !/^\d{7}$/.test(areaCode) || !areas[areaCode]?.enName || !areas[areaCode].name ||
          !prefectureByCode.has(areaCode.slice(0,2))) return unavailable;
      const key = type + ':' + areaCode;
      const old = latest.get(key);
      const next = {row,areaCode,kinds,at};
      if (!old || at > old.at || (at === old.at && row.infoType === '取消')) latest.set(key,next);
      else if (at === old.at && old.row.infoType !== '取消' &&
          JSON.stringify(kinds) !== JSON.stringify(old.kinds)) return unavailable;
    }
  }
  // Wind and miscellaneous warnings cover all municipalities. Other products
  // (e.g. coastal warnings) have smaller footprints. Fail closed on truncation.
  if (max !== cutoff || !Object.keys(areas).length ||
      Object.keys(areas).some(code => !latest.has('VPWW58:' + code) || !latest.has('VPWW61:' + code)) ||
      Object.keys(products).some(type => !rows.some(r => r.dataTypeCode === type))) return unavailable;

  // Omission is not a cancellation. A previous active area must have
  // a corresponding current inventory entry, even for coastal products.
  for (const prior of previous?.alerts || []) {
    if (prior?.kind !== 'weather' || !prior.product || !areas[prior.areaCode]) continue;
    const update = latest.get(prior.product + ':' + prior.areaCode);
    if (!update || update.at < jma.time(prior.controlDatetime)) return unavailable;
  }

  const alerts = new Map();
  for (const {row,areaCode,kinds} of latest.values()) {
    if (row.infoType === '取消') continue;
    if (!Array.isArray(kinds) || !kinds.length) return unavailable;
    const withdrawn = new Set(kinds.filter(k => k?.status === '解除').map(k => k.code));
    if (kinds.some(k => k?.status === '発表警報・注意報はなし') && kinds.length > 1) return unavailable;
    for (const kind of kinds) {
      if (['解除','発表警報・注意報はなし'].includes(kind?.status)) continue;
      if (withdrawn.has(kind?.code)) return unavailable;
      const entry = products[row.dataTypeCode].find(parts => typeof kind?.code === 'string' && parts.slice(2).includes(kind.code));
      if (!entry) return unavailable;
      const [event,eventJa,...codes] = entry;
      const grade = codes.indexOf(kind.code);
      const downgrade = transitions.slice(grade + 1).some(from => kind.status === from + 'から' + transitions[grade]);
      if (!downgrade && !['発表','継続'].includes(kind.status)) return unavailable;
      const area = areas[areaCode].enName;
      const id = 'wx:' + areaCode + ':' + kind.code + ':' + jma.time(row.reportDatetime);
      alerts.set(id, {
        product:row.dataTypeCode, areaCode, controlDatetime:row.controlDatetime,
        id, kind:'weather', area, areaJa:areas[areaCode].name, prefecture:prefectureByCode.get(areaCode.slice(0,2)),
        event, eventJa, headline:event + ' ' + grades[grade] + ' · ' + area,
        issued:row.reportDatetime, office:row.publishingOffice, url:jma.links.weather,
        level:['advisory','warning','major','major'][grade], grade:grade + 2, confirmed:true, category:'active'
      });
    }
  }
  return {complete:true, asOf, alerts:[...alerts.values()].sort((a,b) => b.grade-a.grade || jma.time(b.issued)-jma.time(a.issued))};
}
