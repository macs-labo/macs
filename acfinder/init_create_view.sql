/*
  Agricultural Chemicals Information Database Browser
  テンポラリテーブル、ビュー作成
*/

-- spec.rac view を temp view rac でオーバーライド
--drop view if exists rac; --DB を read only にしたため、spec.rac の削除不可、
create temp view rac as
  select ippanmei, gd_concat(', ', keito) as keito, 
    gd_concat(', ', mid) as mid, 
    gd_concat(', ', sayoten) as sayoten, 
    gd_concat(', ', ifnullstr(sayokiko, '-')) as sayokiko, 
    gd_concat(', ', fgroup) as fgroup, 
    gd_concat(', ', risk) as risk from rac_ai
  left join rac_sg using(sid) 
  left join rac_mg using(mid) 
  group by ippanmei;

--//系統分類対応ビュー作成 2025.12.1 ojas 追加
DROP VIEW IF EXISTS kihon;
CREATE TEMP VIEW kihon AS
SELECT DISTINCT
  bango, shurui, meisho, tsusho, ryakusho, s.dokusei AS seizaidokusei, zaikei, k.yoto AS seizaiyoto,
  kongo, a.ippanmei AS ippanmei, a.seibun AS seibun, iso, nodo, d.dokusei AS dokusei, jogai, d.yoto AS yoto,
  d_concat('・',
    (select koka from koka where koka.kokaid = b.kokaid & 3),
    (select koka from koka where koka.kokaid = b.kokaid & 4),
    (select koka from koka where koka.kokaid = b.kokaid & 8),
    (select koka from koka where koka.kokaid = b.kokaid & 16),
    (select koka from koka where koka.kokaid = b.kokaid & 32),
    (select koka from koka where koka.kokaid = b.kokaid & 64),
    (select koka from koka where koka.kokaid = b.kokaid & 128),
    (select koka from koka where koka.kokaid = b.kokaid & 256),
    (select koka from koka where koka.kokaid = b.kokaid & 512),
    (select koka from koka where koka.kokaid = b.kokaid & 1024),
    (select koka from koka where koka.kokaid = b.kokaid & 2048),
    (select koka from koka where koka.kokaid = b.kokaid & 4096),
    (select koka from koka where koka.kokaid = b.kokaid & 8192),
    (select koka from koka where koka.kokaid = b.kokaid & 16384),
    (select koka from koka where koka.kokaid = b.kokaid & 32768)
  ) AS koka,
  b.keito AS keito, mid AS mid, r.keito AS rackeito, sayokiko, sayoten, fgroup, risk, concat(o1.ojas, o2.ojas, o3.ojas) AS ojas
FROM seibun AS a
LEFT JOIN m_kihon AS k USING(bango)
LEFT JOIN seizai AS s USING(bango)
LEFT JOIN iso USING(ippanmei)
LEFT JOIN bunrui AS b ON a.ippanmei = b.seibun
LEFT JOIN dokusei AS d ON a.ippanmei = d.ippanmei OR a.seibun = d.ippanmei
LEFT JOIN rac AS r USING(ippanmei)
LEFT JOIN ojas_shurui AS o1 USING(shurui)
LEFT JOIN ojas_keito AS o2 USING(keito)
LEFT JOIN ojas_seibun AS o3 USING(seibun);

--有機JAS使用可能、特別栽培無カウント成分を含む農薬のリスト tokusai テーブルに tsusho を追加するビュー　2026.12.27 ビューに変更
DROP VIEW IF EXISTS t_tokusai;
CREATE TEMP VIEW t_tokusai AS SELECT bango, tsusho, ojas FROM tokusai LEFT JOIN (SELECT bango, tsusho FROM m_kihon) USING(bango);

/* acis.zip 標準ビュー concat 書き換え 2025.10.11 追加 */
drop view if exists vs_sakumotsu;
CREATE TEMP VIEW vs_sakumotsu as select level, xidsaku, toroku, shukakubui, sakumotsu, betsumei, gunmei, strconv(n_concat('、', sakumotsu, ruby, betsumei, gunmei), 'kw') as keywords, gunmei = '落葉果樹' as rakuyokaju from m_sakumotsu where toroku in (1, 2) and sakumotsu not like '%除く%' order by idsaku;
drop view if exists vs_sakumotsu2;
CREATE TEMP VIEW vs_sakumotsu2 as select class, idsaku, toroku, shukakubui, sakumotsu, betsumei, gunmei, strconv(n_concat('、', sakumotsu, ruby, betsumei, gunmei), 'kw') as keywords from m_sakumotsu where toroku in (1, 2) and sakumotsu not like '%除く)' order by idsaku;

/* ACFinderBE 用 x_tekiyo テーブルに t_tekiyo でアクセスするためのテンポラリビュー 2026.12.27 ビューに変更 */
DROP VIEW IF EXISTS t_tekiyo;
CREATE TEMP VIEW t_tekiyo AS SELECT * FROM x_tekiyo;

/*
@template: {
	"views": ["tv_tsushoTekiyo", "tv_meishoTekiyo"],
	"pattern": "seibun([1-5]),\\s*yuko\\1",
	"template": "yuko$1 as seibun$1"
}
*/

/* 作物/病害虫タブ用 tv_tsushoTekiyo ビュー 2026.12.27 x_tekiyo ベースに変更 */
drop view if exists tv_tsushoTekiyo;
create temp view tv_tsushoTekiyo as
select distinct
	tsusho, shurui, zaikei, seizaidokusei, sakumotsu, byochu, mokuteki, baisu, ekiryo, jiki, kaisu, hoho,
	iif(basho = '-', null, basho) as basho, iif(jikan = '-', null, jikan) as jikan, iif(ondo ='-', null, ondo) as ondo,
	iif(dojo = '-', null, dojo) as dojo, iif(chitai ='-', null, chitai) as chitai, tekiyaku,
	seibun1, yuko1, kaisu1, mid1, keito1, rem1, risk1,
	seibun2, yuko2, kaisu2, mid2, keito2, rem2, risk2,
	seibun3, yuko3, kaisu3, mid3, keito3, rem3, risk3,
	seibun4, yuko4, kaisu4, mid4, keito4, rem4, risk4,
	seibun5, yuko5, kaisu5, mid5, keito5, rem5, risk5,
	kongo, seizaiyoto, seizaikoka, seizaiojas
from x_tekiyo left join tsushoruby as t using (tsusho) left join m_sakumotsu as s using (sakumotsu) left join m_byochu as b using (byochu)
order by t.ruby, s.ruby, idbyochu;

/* 薬剤タブ用 tv_meishoTekiyo ビュー 2026.12.27 x_tekiyo ベースに変更 */
drop view if exists tv_meishoTekiyo;
create temp view tv_meishoTekiyo as
select
	sakumotsu, byochu, mokuteki, baisu, ekiryo, jiki, kaisu, hoho,
	iif(basho = '-', null, basho) as basho, iif(jikan = '-', null, jikan) as jikan, iif(ondo ='-', null, ondo) as ondo,
	iif(dojo = '-', null, dojo) as dojo, iif(chitai ='-', null, chitai) as chitai, tekiyaku,
	seibun1, yuko1, kaisu1, mid1, keito1, rem1, risk1,
	seibun2, yuko2, kaisu2, mid2, keito2, rem2, risk2,
	seibun3, yuko3, kaisu3, mid3, keito3, rem3, risk3,
	seibun4, yuko4, kaisu4, mid4, keito4, rem4, risk4,
	seibun5, yuko5, kaisu5, mid5, keito5, rem5, risk5,
	kongo, seizaiyoto, seizaikoka, seizaidokusei, zaikei, shurui, tsusho, meisho, bango
from x_tekiyo left join m_sakumotsu using (sakumotsu) left join m_byochu using (byochu)
order by ruby, idbyochu;
