<?php
// データベースバージョン
$dbver = '261226';

//登録基本部表頭
$hdkihon = array(
  '登録番号' => 'bango', '農薬の種類' => 'shurui', '農薬の名称' => 'meisho', '登録を有する者の名称' => 'ryakusho',
  '有効成分' => 'ippanmei', '総使用回数における有効成分' => 'seibun', '濃度' => 'nodo', '混合数' => 'kongo',
  '用途' => 'yoto', '剤型名' => 'zaikei', '登録年月日' =>'torokubi', '登録の有効期限' => 'kigen'
);

//登録適用部表頭
$hdtekiyo = array(
  '登録番号' => 'bango', '用途' => 'yoto', '農薬の種類' => 'shurui', '農薬の名称' => 'meisho',
  '略登録を有する者の略称' => 'ryakusho2', '作物名' => 'sakumotsu', '適用場所' => 'basho', '適用病害虫雑草名' => 'byochu',
  '使用目的' => 'mokuteki', '希釈倍数使用量' => 'baisu', '散布液量' => 'ekiryo', '使用時期' => 'jiki',
  '本剤の使用回数' => 'kaisu', '使用方法' => 'hoho', 'くん蒸時間' => 'jikan', 'くん蒸温度' => 'ondo',
  '適用土壌' => 'dojo', '適用地帯名' => 'chitai', '適用農薬名' => 'tekiyaku', '混合数' => 'kongo',
  '総使用回数1' => 'kaisu1', '総使用回数2' => 'kaisu2', '総使用回数3' => 'kaisu3',
  '総使用回数4' => 'kaisu4', '総使用回数5' => 'kaisu5'
);

//屋号
$tm1 = 'ACC|BASF|CBC|DAS(?!H)|DIC|FMC|GF|HCC|HJ|HUPL|inochio|ISK|JA|JC|MIC|MAI|OAT|SDS|ST|UBE|ZMCP';
//2024.3.8 ZMCP 追加、F\.G\.|ICI|TG 削除
$tm2 = '^アース(?!ガー)|アダマ|アリスタ|イヅツヤ|カヤク|キャピタル|クレハ|コルテバ|サイアナミッド|' 
     . 'サンケイ|シンジェンタ|ゼオン|ゾエティス|ダグラス|デュポン|トクヤマ|ニューファム|ニッカ|' 
     . 'バイエル|ホクコー|ホクサン|ホドガヤ|マガン|モンサント|ヤシマ|ユーピーエル|ローヌ・プーラン';
//2024.3.8 アベンティス|ゼネカ|タケダ|チバガイギー|トクソー|ナガセ|ファイザー 削除、^アース(?!ガー)|ダグラス 追加(「ダグラス」付きはまだないが…)
$tm3 = '旭|石原|一農|井筒屋|出光|永光|大塚|科研|兼商|京都微研|協友|協和|金鳥|興農|三光|三洋|'
     . '三明|昭和|信越|新富士|住化|住商|住友(化学)?|太洋|南海|日農|日産|日曹|日本化薬|細井|'
     . '丸和|三井(東圧)?|三菱|明治|理研';
//2024.3.8 (北海)?三共|武田|東ソー 削除、「信越」付きは実態としてはないが残した

// tekiyo.csv と torokku.zip/tekiyo.csv の内容が異なる場合は toroku.zip 解凍
$fupdate |= is_changed("$datdir/$csvzip/$tekiyo", $tekiyo);
if ($fupdate) {
  exec("unzip -o $datdir/$csvzip");
  if ($debug) echo "unzip: $csvzip\n";
  clearstatcache();
}

$mtimeAcis = getLastModified("$datdir/$mainzip/$maindb");

// このスクリプトが acis.zip/acis.db より新しければ $fupdate 設定
$fupdate |= is_modified(convUrl(__FILE__), $mtimeAcis);

// tekiyo.csv が acis.zip/acis.db より新しければデータベース更新
$fupdate |= is_modified(convUrl($tekiyo), $mtimeAcis);
if (!$fupdate) {
  if ($debug) echo "acis: $tekiyo: Not Modified\n";
  return 0;
}

// 登録基本部 kihon.csv ファイル読込＆ seibun テーブル作成
unset($cols);
$time = -microtime(true);
$fh = fopen($kihon, 'r');
$i = 0;
$heads = explode(',', str_replace("'", '', rtrim(mb_convert_encoding(fgets($fh), 'UTF-8', 'SJIS-win'))));
foreach($heads as $head) $cols[] = $hdkihon[$head] ? $hdkihon[$head] : 'dummy'.$i++;
$collist = implode(',', $cols);
$sql = <<<KIHON1
create temp table t_kihon ($collist);
begin transaction;
KIHON1;
$db->exec($sql);
while ($line = rtrim(mb_convert_encoding(fgets($fh), 'UTF-8', 'SJIS-win'))) {
  $db->exec("insert into t_kihon values ($line);");
}
$sql = <<<KIHON2
drop table if exists seibun;
drop index if exists idxSeibun;
create table seibun (bango integer,ippanmei varchar,nodo varchar,seibun varchar);
insert into seibun (bango,ippanmei,nodo,seibun) select bango,ippanmei,nodo,seibun from t_kihon;
create index idxSeibun on seibun (bango,ippanmei,seibun);
commit;
KIHON2;
$res = $db->exec($sql);
fclose($fh);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs('acis seibun', $err[2]);
  echo "acis: seibun: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: seibun: Created $time\n";
}

// 登録基本部 m_kihon 作成
$time = -microtime(true);
$sql = <<<KIHON3
begin transaction;
drop table if exists t_Polyoxin;
create temp table kihon3 as select bango,shurui,yoto,zaikei,replace(re_replace('/([1-9])(?=/|$)',torokubi,'/0$1'), '/', '.') as torokubi, null as kigen from t_kihon group by bango;
create temp table kihon2 as
  select bango,kongo,meisho,meisho as tsusho,ryakusho,
  re_replace('(燻|くん)(蒸|煙)剤|エアゾル|ペースト剤|マイクロカプセル剤|乳剤|塗布剤|水和剤|水溶剤|油剤|液剤|粉剤|粉末|(粉)?粒剤|複合肥料|(?<!合|着)剤', shurui, '') as seibun1,
  null as keito1,null as seibun2,null as keito2,null as seibun3,null as keito3,null as seibun4,null as keito4,null as seibun5,null as keito5,0 as nkoka,null as koka
  from t_kihon group by bango;
drop table t_kihon;
update kihon2 set seibun1 = replace(seibun1, '水和', '') where seibun1 like '%水和硫黄%';
update kihon2 set seibun1 = replace(seibun1, '貯穀用', '') where seibun1 like '%貯穀用%';
update kihon2 set seibun5 = explode('・', seibun1, 4) where kongo >= 5;
update kihon2 set seibun4 = explode('・', seibun1, 3) where kongo >= 4;
update kihon2 set seibun3 = explode('・', seibun1, 2) where kongo >= 3;
update kihon2 set seibun2 = explode('・', seibun1, 1), seibun1 = explode('・', seibun1, 0) where kongo >= 2;
update kihon2 set seibun1 = null, koka = '展着' where seibun1 like '%展着剤';
update kihon2 set seibun1 = null, koka = null where seibun1 like '%粘着剤';
update kihon2 set keito1 = (select keito from bunrui where seibun = seibun1);
update kihon2 set keito2 = (select keito from bunrui where seibun = seibun2) where kongo >= 2;
update kihon2 set keito3 = (select keito from bunrui where seibun = seibun3) where kongo >= 3;
update kihon2 set keito4 = (select keito from bunrui where seibun = seibun4) where kongo >= 4;
update kihon2 set keito5 = (select keito from bunrui where seibun = seibun5) where kongo >= 5;
--update kihon2 set seibun1 = (select ippanmei from seibun where seibun.bango = kihon2.bango),keito1 = (select keito from bunrui where seibun = seibun1) where keito1 is null and koka is null;
update kihon2 set seibun1 = (select ippanmei from seibun where seibun.bango = kihon2.bango) where keito1 is null and koka is null;
update kihon2 set keito1 = (select keito from bunrui where seibun = seibun1) where keito1 is null and koka is null;
update kihon2 set nkoka = (select kokaid from bunrui where seibun = seibun1) where seibun1 is not null;
update kihon2 set nkoka = nkoka | (select kokaid from bunrui where seibun = seibun2) where kongo >= 2;
update kihon2 set nkoka = nkoka | (select kokaid from bunrui where seibun = seibun3) where kongo >= 3;
update kihon2 set nkoka = nkoka | (select kokaid from bunrui where seibun = seibun4) where kongo >= 4;
update kihon2 set nkoka = nkoka | (select kokaid from bunrui where seibun = seibun5) where kongo >= 5;
update kihon2 set koka = concat('・',(select koka from koka where kokaid = nkoka & 3),(select koka from koka where kokaid = nkoka & 4),(select koka from koka where kokaid = nkoka & 8),(select koka from koka where kokaid = nkoka & 16),(select koka from koka where kokaid = nkoka & 32),(select koka from koka where kokaid = nkoka & 64),(select koka from koka where kokaid = nkoka & 128),(select koka from koka where kokaid = nkoka & 256),(select koka from koka where kokaid = nkoka & 512),(select koka from koka where kokaid = nkoka & 1024),(select koka from koka where kokaid = nkoka & 2048),(select koka from koka where kokaid = nkoka & 4096),(select koka from koka where kokaid = nkoka & 8192),(select koka from koka where kokaid = nkoka & 16384),(select koka from koka where kokaid = nkoka & 32768)) where nkoka > 0;
update kihon2 set tsusho = re_replace('^SG', tsusho, '') where ryakusho like '%レインボー薬品%' and tsusho like 'SG%';
update kihon2 set tsusho = replace(tsusho, 'B', '') where ryakusho like '%バイエル%' and tsusho like '%B%';
update kihon2 set tsusho = replace(tsusho, 'カダン ', '') where tsusho like 'カダン %';
update kihon2 set tsusho = replace(tsusho, 'キング', '') where ryakusho like '%キング%' and tsusho like '%キング%';
update kihon2 set tsusho = re_replace('^アグロス(?!リン|ター)', tsusho, '') where ryakusho like '%住友%' and tsusho like 'アグロス%';
update kihon2 set tsusho = replace(tsusho, 'アグロス', '') where ryakusho like '%アグロテック%' and tsusho like '%アグロス%';
update kihon2 set tsusho = replace(tsusho, 'トモノ', '') where tsusho regexp 'トモノ(?!ール)';
update kihon2 set tsusho = re_replace('^(NS|N(?![CT]))', tsusho, '') where tsusho like 'N%';
update kihon2 set tsusho = re_replace('([\[\"]|「|〔)?クミアイ([\] \-\"]|〕|」|の|・)?', tsusho, '') where tsusho like '%クミアイ%';
update kihon2 set tsusho = '石灰硫黄合剤' where tsusho like '%石灰硫黄合剤%';
update kihon2 set tsusho = re_replace('.*?(粒状)?(石灰窒素.*)', tsusho, '$1$2') where tsusho like '%石灰窒素%';
update kihon2 set tsusho = re_replace('.*?\(?(ボルドー液用|農薬用)\)?(粉末)?(生石灰).*', tsusho, '$1$2$3') where tsusho like '%生石灰%';
update kihon2 set tsusho = '硫酸銅' where tsusho like '%硫酸銅%';
--update kihon2 set tsusho = re_replace('.*(硫酸銅)(.*)', tsusho, '$1$2') where tsusho like '%硫酸銅%';
--update kihon2 set tsusho = '硫酸銅(粉状)' where tsusho like '%粉状丹礬%';
update kihon2 set tsusho = re_replace('([\[\"]|「|〔)?($tm1)([\] \-\"]|〕|」|の|・)?', tsusho, '') where tsusho regexp '$tm1';
update kihon2 set tsusho = re_replace('([\[\"]|「|〔)?($tm2)([\] \-\"]|〕|」|の|・)?', tsusho, '') where tsusho regexp '$tm2';
update kihon2 set tsusho = re_replace('([\[\"]|「|〔)?($tm3)([\] \-\"]|〕|」|の|・)?', tsusho, '') where tsusho regexp '$tm3';
update kihon2 set tsusho = re_replace('「|」', tsusho, '') where tsusho regexp '「|」';
update kihon2 set tsusho = re_replace('\(.+\)', tsusho, '') where tsusho regexp '\(.+\)';
update kihon2 set tsusho = '硫酸銅(粉状)' where meisho like '%硫酸銅(粉%' or meisho like '%粉状丹礬%';
--update kihon2 set tsusho = replace(tsusho, '有機', '') where tsusho like '%有機リドミル%';
--update kihon2 set tsusho = replace(tsusho, 'NT', '殺虫用') where tsusho like '%NT炭酸%';
--update kihon2 set tsusho = 'マシン油乳剤95' where bango in (select bango from seibun where ippanmei = 'マシン油' and nodo = '95.0%');
--update kihon2 set tsusho = 'マシン油乳剤97' where bango in (select bango from seibun where ippanmei = 'マシン油' and nodo = '97.0%');
update kihon2 set tsusho = meisho where meisho like '%バイエル アージラン%';
update kihon2 set tsusho = meisho where meisho like '%ヤシマNCS%';
create temp table t_Polyoxin as select bango, seibun1, seibun2, seibun3, seibun4, seibun5, ippanmei from kihon2 left join seibun using(bango) where ippanmei like 'ポリオキシン%';
update t_Polyoxin set seibun1 = ippanmei where seibun1 = 'ポリオキシン';
update t_Polyoxin set seibun2 = ippanmei where seibun2 = 'ポリオキシン';
update t_Polyoxin set seibun3 = ippanmei where seibun3 = 'ポリオキシン';
update t_Polyoxin set seibun4 = ippanmei where seibun4 = 'ポリオキシン';
update t_Polyoxin set seibun5 = ippanmei where seibun5 = 'ポリオキシン';
update kihon2 as a set (seibun1, seibun2, seibun3, seibun4, seibun5) = (select seibun1, seibun2, seibun3, seibun4, seibun5 from t_Polyoxin where bango = a.bango) where bango in (select bango from t_Polyoxin);
drop table t_Polyoxin;
drop table if exists m_kihon;
drop index if exists idxKihon;
create table m_kihon (bango integer primary key,shurui varchar,meisho varchar,tsusho varchar,ryakusho varchar,kongo integer,yoto varchar,zaikei varchar,torokubi varchar,kigen varchar,koka varchar,seibun1 varchar,keito1 varchar,seibun2 varchar,keito2 varchar,seibun3 varchar,keito3 varchar,seibun4 varchar,keito4 varchar,seibun5 varchar,keito5 varchar);
insert into m_kihon (bango,shurui,meisho,tsusho,ryakusho,kongo,yoto,zaikei,torokubi,kigen,koka,seibun1,keito1,seibun2,keito2,seibun3,keito3,seibun4,keito4,seibun5,keito5) select bango,shurui,meisho,tsusho,ryakusho,kongo,yoto,zaikei,torokubi,kigen,koka,seibun1,keito1,seibun2,keito2,seibun3,keito3,seibun4,keito4,seibun5,keito5 from kihon3 left join kihon2 using(bango);
create index idxKihon on m_kihon (shurui,meisho,tsusho,yoto,zaikei);
drop table kihon2;
drop table kihon3;
commit;
KIHON3;
$res = $db->exec($sql);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs('acis m_kihon', $err[2]);
  echo "acis: m_kihon: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: m_kihon: Created $time\n";
}

// tokusai テーブル作成
$time = -microtime(true);
$sql = <<<TOKUSAI
DROP TABLE IF EXISTS tokusai;
DROP INDEX IF EXISTS idxTokusai;
CREATE TABLE tokusai AS
WITH t_seibun AS (
	SELECT bango, shurui, tsusho, ippanmei, nodo, a.seibun as seibun, kongo, printf('%s%s%s', o1.ojas, o2.ojas, o3.ojas) AS ojas
	FROM seibun AS a
	LEFT JOIN m_kihon USING(bango)
	LEFT JOIN bunrui AS b ON a.ippanmei = b.seibun
	LEFT JOIN ojas_shurui AS o1 USING(shurui)
	LEFT JOIN ojas_keito AS o2 USING(keito)
	LEFT JOIN ojas_seibun AS o3 USING(seibun)
),
t_tokusai AS (SELECT bango, tsusho, kongo, count(ojas) AS cojas, max(if(tsusho = 'エコピタ液剤', '特栽(認証団体によって取扱いが異なる)', ojas)) AS ojas FROM t_seibun WHERE ojas != '' GROUP BY bango)
SELECT bango, kongo, cojas, ojas FROM t_tokusai WHERE kongo <= cojas;
CREATE INDEX idxTokusai on tokusai (bango)
TOKUSAI;
$res = $db->exec($sql);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs('acis tokusai', $err[2]);
  echo "acis: tokusai: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: tokusai: Created $time\n";
}

// 登録適用部 x_tekiyo 作成
$time = -microtime(true);
$fh = fopen($tekiyo, 'r');
$heads = explode(',', preg_replace('/(有効)?成分\(?([1-5])\)?(を含む農薬の)?(総使用回数)/', '$4$2', str_replace("'", '', rtrim(mb_convert_encoding(fgets($fh), 'UTF-8', 'SJIS-win')))));
$i = 0;
unset($cols);
foreach($heads as $head) $cols[] = $hdtekiyo[$head] ? $hdtekiyo[$head] : 'dummy'.$i++;
$collist = implode(',', $cols);
$sql = <<<TEKIYO1
create temp table tekiyo ($collist);
begin transaction;
TEKIYO1;
$db->exec($sql);
while ($line = rtrim(mb_convert_encoding(fgets($fh), 'UTF-8', 'SJIS-win'))) {
  $db->exec("insert into tekiyo values ($line);");
}
$sql = <<<TEKIYO2
--drop table if exists m_tekiyo;
drop table if exists t_tekiyo;
create temp table t_tekiyo (bango integer,sakumotsu varchar,basho varchar,byochu varchar,mokuteki varchar,baisu varchar,ekiryo varchar,jiki varchar,kaisu varchar,hoho varchar,jikan varchar,ondo varchar,dojo varchar,chitai varchar,tekiyaku varchar,kaisu1 varchar,kaisu2 varchar,kaisu3 varchar,kaisu4 varchar,kaisu5 varchar);
insert into t_tekiyo (bango,sakumotsu,basho,byochu,mokuteki,baisu,ekiryo,jiki,kaisu,hoho,jikan,ondo,dojo,chitai,tekiyaku,kaisu1,kaisu2,kaisu3,kaisu4,kaisu5) select bango,sakumotsu,basho,byochu,mokuteki,baisu,ekiryo,jiki,kaisu,hoho,jikan,ondo,dojo,chitai,tekiyaku,kaisu1,kaisu2,kaisu3,kaisu4,kaisu5 from tekiyo;
drop table tekiyo;
drop table if exists x_tekiyo;
create table x_tekiyo as
with racinfo as (
	select ippanmei, ifnull(seibun, ippanmei) as seibun, iso, mid, keito, fgroup, risk 
	from rac
	left join iso using(ippanmei)
	left join (select distinct ippanmei, seibun from seibun) using(ippanmei)
)
select 
	bango, meisho, k.tsusho as tsusho, shurui, dokusei as seizaidokusei, sakumotsu, byochu, mokuteki, baisu, ekiryo, jiki, kaisu,
	hoho, basho, jikan, ondo, dojo, chitai, tekiyaku, k.kongo as kongo,
	seibun1, r1.seibun as yuko1, r1.iso as iso1, kaisu1, r1.mid as mid1, r1.keito as keito1, r1.fgroup as rem1, r1.risk as risk1,
	seibun2, r2.seibun as yuko2, r2.iso as iso2, kaisu2, r2.mid as mid2, r2.keito as keito2, r2.fgroup as rem2, r2.risk as risk2,
	seibun3, r3.seibun as yuko3, r3.iso as iso3, kaisu3, r3.mid as mid3, r3.keito as keito3, r3.fgroup as rem3, r3.risk as risk3,
	seibun4, r4.seibun as yuko4, r4.iso as iso4, kaisu4, r4.mid as mid4, r4.keito as keito4, r4.fgroup as rem4, r4.risk as risk4,
	seibun5, r5.seibun as yuko5, r5.iso as iso5, kaisu5, r5.mid as mid5, r5.keito as keito5, r5.fgroup as rem5, r5.risk as risk5,
	yoto as seizaiyoto, koka as seizaikoka, ojas as seizaiojas, zaikei, torokubi, ryakusho
from t_tekiyo
left join m_kihon as k using (bango)
left join seizai using (bango)
left join tokusai using (bango)
left join racinfo r1 on r1.ippanmei = seibun1
left join racinfo r2 on r2.ippanmei = seibun2
left join racinfo r3 on r3.ippanmei = seibun3
left join racinfo r4 on r4.ippanmei = seibun4
left join racinfo r5 on r5.ippanmei = seibun5;
update x_tekiyo set yuko1 = re_replace('(' + replace(re_replace('[^ァ-ヺ・]+', shurui, ''), '・', '|') + ')', seibun1, '$1') where shurui not like '%展着剤' and yuko1 is null and seibun1 is not null;
update x_tekiyo set yuko2 = re_replace('(' + replace(re_replace('[^ァ-ヺ・]+', shurui, ''), '・', '|') + ')', seibun2, '$1') where shurui not like '%展着剤' and yuko2 is null and seibun2 is not null;
update x_tekiyo set yuko3 = re_replace('(' + replace(re_replace('[^ァ-ヺ・]+', shurui, ''), '・', '|') + ')', seibun3, '$1') where shurui not like '%展着剤' and yuko3 is null and seibun3 is not null;
update x_tekiyo set yuko4 = re_replace('(' + replace(re_replace('[^ァ-ヺ・]+', shurui, ''), '・', '|') + ')', seibun4, '$1') where shurui not like '%展着剤' and yuko4 is null and seibun4 is not null;
update x_tekiyo set yuko5 = re_replace('(' + replace(re_replace('[^ァ-ヺ・]+', shurui, ''), '・', '|') + ')', seibun5, '$1') where shurui not like '%展着剤' and yuko5 is null and seibun5 is not null;
drop table t_tekiyo;
drop index if exists idxTekiyo;
create index idxTekiyo on x_tekiyo (bango,meisho,tsusho, shurui,sakumotsu, byochu, mokuteki, mid1, mid2, mid3, mid4, mid5);
drop view if exists m_tekiyo;
create view m_tekiyo as select bango,sakumotsu,basho,byochu,mokuteki,baisu,ekiryo,jiki,kaisu,hoho,jikan,ondo,dojo,chitai,tekiyaku,kaisu1,kaisu2,kaisu3,kaisu4,kaisu5 from x_tekiyo;
commit;
TEKIYO2;
$res = $db->exec($sql);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs("acis x_tekiyo", $err[2]);
  echo "acis: x_tekiyo: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: x_tekiyo: Created $time\n";
}

//通称読み仮名テーブル作成
$time = -microtime(true);
$sql = <<<ACIS9
begin transaction;
drop table if exists $rubytbl;
drop index if exists idx$rubytbl;
create table $rubytbl (tsusho varchar primary key, ruby varchar);
insert into $rubytbl select distinct tsusho, chemruby(tsusho) from m_kihon;
commit;
create index idx$rubytbl on $rubytbl (tsusho, ruby);
ACIS9;
$res = $db->exec($sql);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs("acis $rubytbl", $err[2]);
  echo "acis: $rubytbl: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: $rubytbl: Created $time\n";
}

//通称読み仮名テーブル作成クエリー
$sql =<<<ACIS10
--/d
/* 通称読み仮名テーブル */
begin transaction;
drop table if exists $rubytbl;
drop index if exists idx$rubytbl;
create table $rubytbl (tsusho varchar primary key, ruby varchar);\n
ACIS10;
$res = $db->query("select * from $rubytbl");
while ($rec = $res->fetch(PDO::FETCH_NUM)) {
  $sql .= sprintf("insert into $rubytbl values('%s', '%s');\n", $rec[0], $rec[1]);
}
dbCloseStatement($res);
$sql .= <<<ACIS11
commit;
create index idx$rubytbl on $rubytbl (tsusho, ruby);
ACIS11;
$res = file_put_contents("$datdir/$rubyfile", mb_convert_encoding($sql, 'SJIS-win', 'UTF-8'), LOCK_EX);
if ($res === false) {
  if ($debug) echo "$rubyfile Failed\n";
  return 0;
}

//薬剤検索用キーワードリストテーブル作成
$time = -microtime(true);
$sql = <<<ACIS6
begin transaction;
drop view if exists v_seibun;
create temp view v_seibun as select
  bango,concat(', ',ippanmei) as ippanmei,concat(', ', a.seibun) as seibun,concat(', ',iso) as iso,concat(', ',b.keito) as keito,concat(', ',c.keito) as racgroup,
  concat(', ',mid) as rac,concat(', ',sayoten) as sayoten,concat(', ',sayokiko) as sayokiko,concat(', ',fgroup) as fgroup
from seibun as a left join iso using(ippanmei) left join bunrui as b on a.ippanmei = b.seibun left join rac as c using(ippanmei) group by bango;
drop table if exists $kwtbl;
drop index if exists idx$kwtbl;
create table $kwtbl (bango integer primary key, kws varchar);
insert into $kwtbl select bango,concat(';',meisho,shurui,ryakusho,koka,ippanmei,seibun,iso,keito,racgroup,rac,sayoten,sayokiko,fgroup,chemruby(shurui),fuzzy(chemruby(shurui)),chemruby(tsusho),fuzzy(chemruby(tsusho)))
from m_kihon left join v_seibun using(bango);
commit;
create index idx$kwtbl on $kwtbl (kws);
drop view if exists v_seibun;\n
ACIS6;
$res = $db->exec($sql);
$time += microtime(true);
if ($res === false) {
  $err = $db->errorInfo();
  logputs("acis $kwtbl", $err[2]);
  echo "acis: $kwtbl: $err[2]\n";
  return 0;
} else {
  if ($debug) echo "acis: $kwtbl: Created $time\n";
}

//薬剤検索用キーワードリストテーブル作成クエリー
$sql =<<<ACIS7
--/d
/* 薬剤検索用キーワードリストテーブル */
begin transaction;
drop table if exists $kwtbl;
drop index if exists idx$kwtbl;
create table $kwtbl (bango integer primary key, kws varchar);\n
ACIS7;
$res = $db->query("select * from $kwtbl");
while ($rec = $res->fetch(PDO::FETCH_NUM)) {
  $sql .= sprintf("insert into $kwtbl values(%d, '%s');\n", $rec[0], $rec[1]);
}
dbCloseStatement($res);
$sql .= <<<ACIS8
commit;
create index idx$kwtbl on $kwtbl (kws);
ANALIZE;
VACUUM;
ACIS8;
$res = file_put_contents("$datdir/$kwfile", mb_convert_encoding($sql, 'SJIS-win', 'UTF-8'), LOCK_EX);
if ($res === false) {
  if ($debug) echo "$kwfile Failed\n";
  return 0;
}

return 1;
?>
