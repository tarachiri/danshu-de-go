#!/usr/bin/env node
// 公開済みvenues.jsonだけから情報源一覧を生成する。
// national_sourcesには電話番号や内部確認用データが含まれるため、公開ページへ直接出力しない。

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const VENUES_PATH = path.join(ROOT, 'venues.json');
const OUTPUT_DIR = path.join(ROOT, 'sources');
const OUTPUT_PATH = path.join(OUTPUT_DIR, 'index.html');
const OFFICIAL_SITES_PATH = path.join(__dirname, 'official_danshu_sites.json');
const SOURCE_SITE_NAMES_PATH = path.join(__dirname, 'source_site_names.json');

// 2026-12-28に全件確認し、404・410・DNS解決不可・接続タイムアウトで
// リンク切れと確定した参照元。403・401・503・証明書エラー等の判定保留は含めない。
const BROKEN_SOURCE_URLS = new Set([
  'http://danshukai.com',
  'http://oosakafudann.sunnyday.jp/%E4%BE%8B%E4%BC%9A%E5%A0%B4%E6%A1%88%E5%86%85',
  'http://oosakafudann.sunnyday.jp/%E5%A4%A7%E9%98%AA%E3%82%A2%E3%83%A1%E3%82%B7%E3%82%B9%E3%83%88',
  'http://suitashi-danshukai.net',
  'http://www.kcb-net.ne.jp/dansyu',
  'http://www.voluntary.jp/weblog/RedirectServlet?npoURL=dansyukai',
  'http://www13.plala.or.jp/wakayama-dansyu/index.html',
  'https://miyazaki-dansyu.online',
  'https://www.city.ota.gunma.jp/uploaded/attachment/31121.pdf',
  'https://www.city.yonago.lg.jp/secure/48511/siyousho.pdf',
  'https://www.osakacommunity.jp/hirano-center',
  'https://www.pref.kagoshima.jp/ae14/documents/26855_20251202152522-1.pdf',
  'https://www.pref.nagano.lg.jp/seishin/tosho/documents/hb2025full.pdf',
  'https://www.town.misasa.tottori.jp/315/319/1387/35574.html',
  'https://addiction-peer.net/meeting.html?mtg_id=1464',
  'https://addiction-peer.net/meeting.html?mtg_id=1465',
  'https://addiction-peer.net/meeting.html?mtg_id=1467',
  'https://addiction-peer.net/meeting.html?mtg_id=1602',
  'https://addiction-peer.net/meeting.html?mtg_id=2002',
]);

const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県',
  '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県',
  '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県',
  '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];

const PREFECTURE_SLUGS = {
  '北海道':'hokkaido','青森県':'aomori','岩手県':'iwate','宮城県':'miyagi','秋田県':'akita','山形県':'yamagata','福島県':'fukushima',
  '茨城県':'ibaraki','栃木県':'tochigi','群馬県':'gunma','埼玉県':'saitama','千葉県':'chiba','東京都':'tokyo','神奈川県':'kanagawa',
  '新潟県':'niigata','富山県':'toyama','石川県':'ishikawa','福井県':'fukui','山梨県':'yamanashi','長野県':'nagano','岐阜県':'gifu',
  '静岡県':'shizuoka','愛知県':'aichi','三重県':'mie','滋賀県':'shiga','京都府':'kyoto','大阪府':'osaka','兵庫県':'hyogo',
  '奈良県':'nara','和歌山県':'wakayama','鳥取県':'tottori','島根県':'shimane','岡山県':'okayama','広島県':'hiroshima','山口県':'yamaguchi',
  '徳島県':'tokushima','香川県':'kagawa','愛媛県':'ehime','高知県':'kochi','福岡県':'fukuoka','佐賀県':'saga','長崎県':'nagasaki',
  '熊本県':'kumamoto','大分県':'oita','宮崎県':'miyazaki','鹿児島県':'kagoshima','沖縄県':'okinawa',
};

// 参照元欄は出典の記録なので、「公式サイト」等の一般名ではなく
// 実際に例会情報を取得した出典元のサイト名を表示する。
// URLごとのサイト名は source_site_names.json に持ち、
// ソーバーネットのように同一サイトのページが多数あるものはドメインでまとめる。
function siteName(url, names = {}) {
  const candidates = [url, url.replaceAll('&amp;', '&')];
  for (const candidate of candidates) {
    if (names[candidate]) return names[candidate];
  }
  let hostname = '';
  try { hostname = new URL(url).hostname.toLowerCase(); } catch { return url; }
  if (hostname === 'addiction-peer.net' || hostname.endsWith('.addiction-peer.net')) return 'ソーバーネット';
  if (hostname === 'calendar.google.com') return 'Googleカレンダー';
  if (hostname.endsWith('facebook.com')) return 'Facebook';
  if (hostname === 'x.com' || hostname.endsWith('twitter.com')) return 'X';
  const knownDomains = {
    'kochi-shinseikai.com': '高知県断酒新生会',
    'www.saitama-danshu.or.jp': '公益社団法人埼玉県断酒新生会',
    'saitama-danshu.or.jp': '公益社団法人埼玉県断酒新生会',
    'danshu-heian.net': '京都府断酒平安会',
    'www.zdrfukuoka.jp': '一般社団法人福岡県断酒連合会',
    'www.fukuoka-dansh.com': '福岡県断酒協議会',
    'fukuoka-dansh.com': '福岡県断酒協議会',
    'nara-danren.com': '奈良県断酒連合会',
    'shigadansyu.com': '滋賀県断酒同友会',
    'www.tokyo-danshu.or.jp': '特定非営利活動法人東京断酒新生会',
    'www.kagawa-dansyu.com': '公益社団法人香川県断酒会',
    'kagawa-dansyu.com': '公益社団法人香川県断酒会',
  };
  if (knownDomains[hostname]) return knownDomains[hostname];
  return hostname;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizePublicUrl(raw) {
  if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw.trim())) return null;
  try {
    const url = new URL(raw.trim());
    url.hash = '';
    url.protocol = url.protocol.toLowerCase();
    url.hostname = url.hostname.toLowerCase();
    const normalized = url.toString();
    return url.pathname === '/' && !url.search ? normalized.replace(/\/$/, '') : normalized;
  } catch {
    return null;
  }
}

function collectSources(venues) {
  const byPrefecture = new Map(PREFECTURES.map(prefecture => [prefecture, new Map()]));

  function add(prefecture, rawUrl, type) {
    if (!byPrefecture.has(prefecture)) return;
    const url = normalizePublicUrl(rawUrl);
    if (!url || BROKEN_SOURCE_URLS.has(url)) return;
    const sources = byPrefecture.get(prefecture);
    if (!sources.has(url)) sources.set(url, new Set());
    sources.get(url).add(type);
  }

  for (const venue of venues) {
    add(venue.prefecture, venue.official_url, 'official');
    add(venue.prefecture, venue.calendar_url, 'calendar');
    for (const meeting of venue.meetings || []) {
      add(venue.prefecture, meeting.date_source_url, meeting.date_source_type || 'official_site');
    }
  }

  return byPrefecture;
}

function collectOfficialSites(data) {
  const byPrefecture = new Map(PREFECTURES.map(prefecture => [prefecture, []]));
  for (const site of data.sites || []) {
    if (!byPrefecture.has(site.prefecture)) continue;
    const url = normalizePublicUrl(site.url);
    if (!url || !site.name) continue;
    byPrefecture.get(site.prefecture).push({ name: site.name, url, note: site.note || '' });
  }
  return byPrefecture;
}

function renderOfficialList(sites) {
  if (sites.length === 0) {
    return '<p class="empty">公式サイト未確認</p>';
  }
  return `<ul class="official-list">${sites.map(site => {
    const safeUrl = escapeHtml(site.url);
    const note = site.note ? `<span class="official-note">${escapeHtml(site.note)}</span>` : '';
    return `<li><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(site.name)}</a>${note}</li>`;
  }).join('')}</ul>`;
}

function renderSourceList(sources, names = {}) {
  if (sources.size === 0) {
    return '<p class="empty">公開できる情報源URLは現在整理中です。例会情報がないという意味ではありません。</p>';
  }
  return `<ul class="source-list">${[...sources.keys()]
    .sort((a, b) => siteName(a, names).localeCompare(siteName(b, names), 'ja') || a.localeCompare(b, 'ja'))
    .map(url => {
      const safeUrl = escapeHtml(url);
      return `<li><span class="source-type">出典</span><a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(siteName(url, names))}</a><span class="source-url">${safeUrl}</span></li>`;
    }).join('')}</ul>`;
}

function renderPage(byPrefecture, officialByPrefecture = collectOfficialSites({ sites: [] }), sourceSiteNames = {}) {
  const totalSources = new Set([...byPrefecture.values()].flatMap(sources => [...sources.keys()])).size;
  const navigation = PREFECTURES.map(prefecture =>
    `<li><a href="#${PREFECTURE_SLUGS[prefecture]}">${prefecture}</a></li>`
  ).join('');
  const officialSites = [...officialByPrefecture.values()].flat();
  const officialPrefectures = [...officialByPrefecture.values()].filter(sites => sites.length > 0).length;
  const sections = PREFECTURES.map(prefecture => {
    const official = officialByPrefecture.get(prefecture) || [];
    const officialUrls = new Set(official.map(site => site.url));
    const sources = new Map([...byPrefecture.get(prefecture)].filter(([url]) => !officialUrls.has(url)));
    return `<section class="prefecture" id="${PREFECTURE_SLUGS[prefecture]}">
      <h2>${prefecture}</h2>
      <h3>断酒会公式サイト</h3>
      ${renderOfficialList(official)}
      <h3>例会情報の参照元（出典記録）</h3>
      ${renderSourceList(sources, sourceSiteNames)}
      <p class="pref-links"><a href="/meetings/${PREFECTURE_SLUGS[prefecture]}/">${prefecture}の例会予定を見る</a></p>
    </section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>例会情報の出典・確認先｜断酒でGO!!</title>
  <meta name="description" content="全国の断酒会公式サイトを都道府県別にまとめたリンク集と、断酒でGO!!が例会情報を整理する際に参照している出典・確認先を案内します。">
  <link rel="canonical" href="https://dansyu-go.nukadokonokai.com/sources/">
  <meta property="og:title" content="例会情報の出典・確認先｜断酒でGO!!">
  <meta property="og:description" content="断酒会・例会情報の主な参照元を都道府県別に確認できます。">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://dansyu-go.nukadokonokai.com/sources/">
  <style>
    :root{color-scheme:light;--navy:#16213e;--red:#9b2c22;--bg:#f6f7f9;--ink:#222;--muted:#5d6470;--line:#dfe3e8}
    *{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--bg);color:var(--ink);font-family:"Hiragino Kaku Gothic ProN","Yu Gothic",sans-serif;line-height:1.75}
    header{background:var(--navy);padding:12px 16px}header a{color:#fff;font-weight:700;text-decoration:none}main{width:min(960px,calc(100% - 24px));margin:24px auto 48px}.panel,.prefecture{background:#fff;border-radius:12px;padding:clamp(18px,4vw,32px);box-shadow:0 3px 16px rgba(22,33,62,.07)}
    h1{margin:0;font-size:clamp(26px,6vw,38px);line-height:1.35}h2{margin:0 0 12px;font-size:24px;border-bottom:2px solid var(--line)}a{color:var(--red);overflow-wrap:anywhere}.lead,.note,.empty{color:var(--muted)}.note{background:#fff7df;border-left:5px solid #d49a00;padding:12px 16px}
    .pref-nav ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px;padding:0;list-style:none}.pref-nav a{display:block;padding:7px;text-align:center;border:1px solid var(--line);border-radius:8px;text-decoration:none}.summary{font-weight:700}.prefecture{margin-top:16px;scroll-margin-top:12px}h3{margin:22px 0 8px;font-size:18px}.official-list{padding-left:1.25rem}.official-list li+li{margin-top:8px}.official-note{display:block;color:var(--muted);font-size:.88rem}.source-list{padding-left:1.25rem}.source-list li+li{margin-top:12px}.source-type{display:block;color:var(--muted);font-size:.88rem;font-weight:700}.source-url{display:block;color:var(--muted);font-size:.82rem;overflow-wrap:anywhere}.pref-links{margin:18px 0 0}.pref-links a{font-weight:700}footer{text-align:center;color:var(--muted);padding:0 16px 32px;font-size:14px}
  </style>
</head>
<body>
  <header><a href="/">← マップへ戻る</a></header>
  <main>
    <section class="panel">
      <h1>例会情報の出典・確認先</h1>
      <p class="lead">全国の断酒会公式サイトを都道府県別にまとめたリンク集です。県庁・精神保健福祉センター等の行政ページは公式サイト欄には載せず、例会情報の参照元（出典記録）として分けて掲載しています。参照元欄は、断酒でGO!!が例会情報をどこから取得したかという出典の記録で、出典元のサイト名で表示しています。</p>
      <p class="summary">断酒会公式サイト：${officialSites.length}団体／${officialPrefectures}都道府県（和歌山県は仮サイト）<br>公開データから確認できる参照先：${totalSources}件</p>
      <p class="note"><strong>参加前に最新情報をご確認ください。</strong><br>ここに掲載するリンクは情報収集時の参照先です。リンク先の内容や例会予定は変更されることがあります。また、断酒でGO!!は各団体の公式サイトではありません。</p>
      <p>電話番号、投稿者情報、内部確認メモ、未確認の候補URLはこのページに掲載しません。情報源の追加・訂正は<a href="/gogo-submit.html">情報提供フォーム</a>からお知らせください。</p>
      <nav class="pref-nav" aria-label="都道府県の情報源"><ul>${navigation}</ul></nav>
    </section>
    ${sections}
  </main>
  <footer><a href="/about.html">運営方針</a> ／ © 2026 ぬか床の会</footer>
</body>
</html>
`;
}

function main() {
  const venues = JSON.parse(fs.readFileSync(VENUES_PATH, 'utf8'));
  if (!Array.isArray(venues)) throw new Error('venues.jsonの形式が配列ではありません');
  const byPrefecture = collectSources(venues);
  const officialByPrefecture = collectOfficialSites(JSON.parse(fs.readFileSync(OFFICIAL_SITES_PATH, 'utf8')));
  const sourceSiteNames = JSON.parse(fs.readFileSync(SOURCE_SITE_NAMES_PATH, 'utf8')).names || {};
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, renderPage(byPrefecture, officialByPrefecture, sourceSiteNames), 'utf8');
  const sourceCount = new Set([...byPrefecture.values()].flatMap(sources => [...sources.keys()])).size;
  const officialCount = [...officialByPrefecture.values()].flat().length;
  console.log(`SOURCES_PAGE_OK prefectures=${PREFECTURES.length} official_sites=${officialCount} unique_sources=${sourceCount}`);
}

if (require.main === module) main();

module.exports = { BROKEN_SOURCE_URLS, collectOfficialSites, collectSources, normalizePublicUrl, renderPage, siteName };
