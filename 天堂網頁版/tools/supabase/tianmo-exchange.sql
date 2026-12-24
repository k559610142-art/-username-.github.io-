-- Apply after account trade safety and online account safety.
-- 寄賣怪物卡片需先執行 tianmo-monster-cards.sql；未執行時只有卡片不能寄賣。
begin;
create table if not exists public.tm_exchange_listings(
 id uuid primary key, seller uuid not null, character_id text not null,
 item jsonb not null,price integer not null check(price>0),
 expires timestamptz not null, state text not null default 'open' check(state in ('open','expired','sold','returned','paid')),
 buyer uuid, buyer_character text, closed_at timestamptz
);
alter table public.tm_exchange_listings add column if not exists sale_tax integer generated always as (price / 20) stored;
alter table public.tm_exchange_listings enable row level security;
revoke all on public.tm_exchange_listings from public,anon,authenticated;
create unique index if not exists tm_exchange_one_sale on public.tm_exchange_listings(seller) where state='open';
create index if not exists tm_exchange_expiry on public.tm_exchange_listings(expires) where state='open';

alter table public.tm_exchange_listings add column if not exists ticket bigint generated always as identity;
create index if not exists tm_exchange_fifo on public.tm_exchange_listings(ticket) where state='open';

-- Infinite expiry reserves the seller slot until a display slot opens.
-- Replay elapsed expirations at their actual timestamps even after an idle period.
create or replace function public.tm_exchange_advance(stamp timestamptz)
returns void language plpgsql set search_path='' as $$
declare next_id uuid; due timestamptz;
begin
 loop
  select id,expires into next_id,due from public.tm_exchange_listings
   where state='open' and expires<=stamp order by expires,ticket limit 1;
  exit when not found;
  update public.tm_exchange_listings set state='expired' where id=next_id;
  update public.tm_exchange_listings set expires=due+interval '3 hours'
   where id=(select id from public.tm_exchange_listings where state='open' and expires='infinity' order by ticket limit 1);
 end loop;
 update public.tm_exchange_listings set expires=stamp+interval '3 hours'
 where id in (select id from public.tm_exchange_listings where state='open' and expires='infinity' order by ticket
  limit (select greatest(0,10-count(*)) from public.tm_exchange_listings where state='open' and expires<'infinity'));
end $$;
revoke all on function public.tm_exchange_advance(timestamptz) from public,anon,authenticated;

-- Generated from the same trade flags as the local server. Unknown keys return null.
create or replace function public.tm_exchange_stackable(k text) returns boolean
language sql immutable set search_path='' as $$
 select stackable from (values
-- BEGIN ITEMS
 ('weapon',1,6,false),
 ('weapon',8,12,false),
 ('weapon',14,14,false),
 ('weapon',16,34,false),
 ('weapon',36,47,false),
 ('weapon',49,49,false),
 ('weapon',52,55,false),
 ('weapon',57,64,false),
 ('weapon',66,72,false),
 ('weapon',74,104,false),
 ('weapon',106,107,false),
 ('weapon',112,119,false),
 ('weapon',121,132,false),
 ('weapon',134,146,false),
 ('weapon',148,155,false),
 ('weapon',157,173,false),
 ('weapon',176,183,false),
 ('weapon',185,191,false),
 ('weapon',193,195,false),
 ('weapon',204,209,false),
 ('weapon',211,217,false),
 ('weapon',219,220,false),
 ('weapon',223,223,false),
 ('weapon',225,226,false),
 ('weapon',228,228,false),
 ('weapon',230,230,false),
 ('weapon',241,245,false),
 ('weapon',256,269,false),
 ('weapon',271,271,false),
 ('weapon',273,273,false),
 ('weapon',275,275,false),
 ('weapon',287,288,false),
 ('weapon',301,315,false),
 ('weapon',338,338,false),
 ('weapon',345,355,false),
 ('weapon',359,359,false),
 ('weapon',370,382,false),
 ('weapon',510,511,false),
 ('weapon',800,801,false),
 ('weapon',850,850,false),
 ('weapon',900,904,false),
 ('weapon',906,908,false),
 ('weapon',914,915,false),
 ('weapon',1000,1009,false),
 ('weapon',100004,100005,false),
 ('weapon',100008,100009,false),
 ('weapon',100011,100011,false),
 ('weapon',100025,100025,false),
 ('weapon',100027,100029,false),
 ('weapon',100037,100037,false),
 ('weapon',100041,100042,false),
 ('weapon',100049,100049,false),
 ('weapon',100052,100052,false),
 ('weapon',100057,100057,false),
 ('weapon',100059,100059,false),
 ('weapon',100062,100062,false),
 ('weapon',100064,100064,false),
 ('weapon',100074,100074,false),
 ('weapon',100084,100084,false),
 ('weapon',100095,100095,false),
 ('weapon',100098,100099,false),
 ('weapon',100102,100103,false),
 ('weapon',100107,100107,false),
 ('weapon',100114,100114,false),
 ('weapon',100124,100124,false),
 ('weapon',100127,100127,false),
 ('weapon',100131,100132,false),
 ('weapon',100143,100143,false),
 ('weapon',100146,100146,false),
 ('weapon',100151,100151,false),
 ('weapon',100157,100157,false),
 ('weapon',100164,100164,false),
 ('weapon',100169,100170,false),
 ('weapon',100172,100172,false),
 ('weapon',100180,100181,false),
 ('weapon',100189,100189,false),
 ('weapon',100204,100204,false),
 ('weapon',100207,100207,false),
 ('weapon',100212,100212,false),
 ('weapon',100366,100366,false),
 ('weapon',100369,100369,false),
 ('weapon',100800,100801,false),
 ('weapon',115200,115207,false),
 ('weapon',200001,200002,false),
 ('weapon',200027,200027,false),
 ('weapon',200032,200032,false),
 ('weapon',200041,200041,false),
 ('weapon',200052,200052,false),
 ('weapon',200171,200171,false),
 ('weapon',410101,410107,false),
 ('weapon',410116,410121,false),
 ('weapon',410129,410135,false),
 ('weapon',410157,410157,false),
 ('weapon',410160,410162,false),
 ('weapon',410164,410174,false),
 ('weapon',410181,410189,false),
 ('weapon',410191,410214,false),
 ('weapon',410315,410326,false),
 ('weapon',410335,410335,false),
 ('armor',20001,20004,false),
 ('armor',20006,20025,false),
 ('armor',20027,20027,false),
 ('armor',20029,20036,false),
 ('armor',20038,20081,false),
 ('armor',20083,20085,false),
 ('armor',20089,20125,false),
 ('armor',20127,20172,false),
 ('armor',20174,20205,false),
 ('armor',20207,20231,false),
 ('armor',20233,20242,false),
 ('armor',20244,20258,false),
 ('armor',20260,20269,false),
 ('armor',20271,20271,false),
 ('armor',20277,20281,false),
 ('armor',20284,20291,false),
 ('armor',20293,20296,false),
 ('armor',20298,20300,false),
 ('armor',20302,20322,false),
 ('armor',20342,20357,false),
 ('armor',20366,20395,false),
 ('armor',20397,20434,false),
 ('armor',20451,20451,false),
 ('armor',20456,20459,false),
 ('armor',20461,20464,false),
 ('armor',21000,21002,false),
 ('armor',21019,21019,false),
 ('armor',21028,21056,false),
 ('armor',21060,21099,false),
 ('armor',21104,21108,false),
 ('armor',21135,21137,false),
 ('armor',21157,21178,false),
 ('armor',21200,21215,false),
 ('armor',21220,21230,false),
 ('armor',28000,28003,false),
 ('armor',30208,30210,false),
 ('armor',30320,30335,false),
 ('armor',30421,30430,false),
 ('armor',70034,70034,false),
 ('armor',70088,70093,false),
 ('armor',70220,70346,false),
 ('armor',120011,120011,false),
 ('armor',120013,120017,false),
 ('armor',120020,120020,false),
 ('armor',120030,120030,false),
 ('armor',120043,120043,false),
 ('armor',120049,120050,false),
 ('armor',120054,120054,false),
 ('armor',120056,120056,false),
 ('armor',120058,120059,false),
 ('armor',120061,120061,false),
 ('armor',120063,120063,false),
 ('armor',120067,120067,false),
 ('armor',120071,120071,false),
 ('armor',120074,120074,false),
 ('armor',120077,120077,false),
 ('armor',120085,120085,false),
 ('armor',120101,120101,false),
 ('armor',120107,120107,false),
 ('armor',120110,120110,false),
 ('armor',120112,120113,false),
 ('armor',120128,120129,false),
 ('armor',120137,120137,false),
 ('armor',120149,120149,false),
 ('armor',120154,120154,false),
 ('armor',120160,120160,false),
 ('armor',120168,120168,false),
 ('armor',120172,120172,false),
 ('armor',120176,120177,false),
 ('armor',120181,120182,false),
 ('armor',120187,120187,false),
 ('armor',120189,120189,false),
 ('armor',120201,120201,false),
 ('armor',120208,120208,false),
 ('armor',120218,120218,false),
 ('armor',120228,120228,false),
 ('armor',120233,120233,false),
 ('armor',120242,120242,false),
 ('armor',120244,120249,false),
 ('armor',120254,120254,false),
 ('armor',120256,120256,false),
 ('armor',120260,120260,false),
 ('armor',120264,120264,false),
 ('armor',120266,120268,false),
 ('armor',120280,120281,false),
 ('armor',120284,120285,false),
 ('armor',120288,120289,false),
 ('armor',120298,120298,false),
 ('armor',120300,120300,false),
 ('armor',120302,120302,false),
 ('armor',120304,120304,false),
 ('armor',120306,120312,false),
 ('armor',120314,120314,false),
 ('armor',120316,120317,false),
 ('armor',120319,120321,false),
 ('armor',120381,120381,false),
 ('armor',120411,120412,false),
 ('armor',121220,121223,false),
 ('armor',125001,125001,false),
 ('armor',220034,220034,false),
 ('armor',220043,220043,false),
 ('armor',220056,220056,false),
 ('armor',220101,220101,false),
 ('armor',220115,220115,false),
 ('armor',220122,220122,false),
 ('armor',220125,220125,false),
 ('armor',220135,220136,false),
 ('armor',220147,220147,false),
 ('armor',220154,220154,false),
 ('armor',220213,220213,false),
 ('armor',220237,220237,false),
 ('armor',220293,220296,false),
 ('armor',300034,300037,false),
 ('armor',300426,300431,false),
 ('armor',301000,301229,false),
 ('armor',310113,310119,false),
 ('armor',310123,310123,false),
 ('armor',310127,310136,false),
 ('armor',320000,320005,false),
 ('armor',330000,330006,false),
 ('armor',340001,340012,false),
 ('armor',340015,340022,false),
 ('armor',341000,341017,false),
 ('armor',400011,400042,false),
 ('armor',400044,400053,false),
 ('armor',401001,401041,false),
 ('armor',402000,402030,false),
 ('armor',403000,403019,false),
 ('armor',404000,404008,false),
 ('armor',404050,404067,false),
 ('armor',404100,404136,false),
 ('armor',404147,404152,false),
 ('armor',404180,404239,false),
 ('armor',600091,600100,false),
 ('armor',600201,600239,false),
 ('armor',600301,600324,false),
 ('armor',600350,600367,false),
 ('armor',600372,600374,false),
 ('armor',600385,600385,false),
 ('armor',990104,990104,false),
 ('armor',37001,37005,true),
 ('etcitem',39007,39010,false),
 ('etcitem',39022,39022,false),
 ('etcitem',39027,39028,false),
 ('etcitem',39038,39039,false),
 ('etcitem',39048,39048,false),
 ('etcitem',39051,39051,false),
 ('etcitem',39059,39059,false),
 ('etcitem',39094,39138,false),
 ('etcitem',39140,39150,false),
 ('etcitem',39174,39183,false),
 ('etcitem',39191,39191,false),
 ('etcitem',39263,39286,false),
 ('etcitem',39291,39313,false),
 ('etcitem',39320,39320,false),
 ('etcitem',39325,39325,false),
 ('etcitem',39328,39328,false),
 ('etcitem',40001,40002,false),
 ('etcitem',40004,40009,false),
 ('etcitem',40163,40163,false),
 ('etcitem',40280,40288,false),
 ('etcitem',40298,40303,false),
 ('etcitem',40314,40316,false),
 ('etcitem',40325,40328,false),
 ('etcitem',40330,40340,false),
 ('etcitem',40373,40391,false),
 ('etcitem',40426,40426,false),
 ('etcitem',40430,40430,false),
 ('etcitem',40446,40446,false),
 ('etcitem',40452,40454,false),
 ('etcitem',40465,40465,false),
 ('etcitem',40493,40493,false),
 ('etcitem',40527,40527,false),
 ('etcitem',40530,40532,false),
 ('etcitem',40535,40535,false),
 ('etcitem',40548,40552,false),
 ('etcitem',40573,40578,false),
 ('etcitem',40589,40589,false),
 ('etcitem',40619,40619,false),
 ('etcitem',40623,40629,false),
 ('etcitem',40632,40634,false),
 ('etcitem',40637,40637,false),
 ('etcitem',40649,40650,false),
 ('etcitem',40664,40666,false),
 ('etcitem',40692,40692,false),
 ('etcitem',40704,40709,false),
 ('etcitem',40737,40737,false),
 ('etcitem',40749,40766,false),
 ('etcitem',40778,40778,false),
 ('etcitem',40780,40781,false),
 ('etcitem',40901,40908,false),
 ('etcitem',40987,40989,false),
 ('etcitem',40991,40991,false),
 ('etcitem',41001,41002,false),
 ('etcitem',41004,41010,false),
 ('etcitem',41028,41028,false),
 ('etcitem',41037,41037,false),
 ('etcitem',41058,41058,false),
 ('etcitem',41093,41102,false),
 ('etcitem',41110,41120,false),
 ('etcitem',41139,41140,false),
 ('etcitem',41214,41215,false),
 ('etcitem',41242,41242,false),
 ('etcitem',41255,41259,false),
 ('etcitem',41305,41307,false),
 ('etcitem',41349,41349,false),
 ('etcitem',41401,41401,false),
 ('etcitem',41405,41410,false),
 ('etcitem',42498,42500,false),
 ('etcitem',42513,42524,false),
 ('etcitem',42531,42531,false),
 ('etcitem',44150,44150,false),
 ('etcitem',44212,44212,false),
 ('etcitem',46011,46020,false),
 ('etcitem',49013,49025,false),
 ('etcitem',49032,49036,false),
 ('etcitem',49082,49091,false),
 ('etcitem',49141,49142,false),
 ('etcitem',49144,49144,false),
 ('etcitem',49284,49285,false),
 ('etcitem',49311,49311,false),
 ('etcitem',49317,49337,false),
 ('etcitem',49475,49475,false),
 ('etcitem',49821,49824,false),
 ('etcitem',49865,49865,false),
 ('etcitem',50499,50499,false),
 ('etcitem',55000,55052,false),
 ('etcitem',56140,56144,false),
 ('etcitem',56147,56148,false),
 ('etcitem',67000,67000,false),
 ('etcitem',67013,67019,false),
 ('etcitem',67036,67037,false),
 ('etcitem',67043,67043,false),
 ('etcitem',67045,67051,false),
 ('etcitem',70000,70000,false),
 ('etcitem',70006,70042,false),
 ('etcitem',70048,70087,false),
 ('etcitem',80036,80037,false),
 ('etcitem',80057,80057,false),
 ('etcitem',80101,80111,false),
 ('etcitem',80120,80150,false),
 ('etcitem',80254,80254,false),
 ('etcitem',80259,80279,false),
 ('etcitem',80327,80329,false),
 ('etcitem',80331,80331,false),
 ('etcitem',80333,80364,false),
 ('etcitem',80366,80367,false),
 ('etcitem',80369,80370,false),
 ('etcitem',80372,80373,false),
 ('etcitem',80375,80387,false),
 ('etcitem',80408,80408,false),
 ('etcitem',80512,80515,false),
 ('etcitem',82241,82242,false),
 ('etcitem',82998,82998,false),
 ('etcitem',84021,84071,false),
 ('etcitem',86005,86007,false),
 ('etcitem',86100,86104,false),
 ('etcitem',86200,86200,false),
 ('etcitem',100001,100001,false),
 ('etcitem',140006,140006,false),
 ('etcitem',140008,140008,false),
 ('etcitem',141214,141214,false),
 ('etcitem',300000,300000,false),
 ('etcitem',300201,300211,false),
 ('etcitem',300500,300500,false),
 ('etcitem',300503,300504,false),
 ('etcitem',300507,300515,false),
 ('etcitem',300517,300526,false),
 ('etcitem',300528,300537,false),
 ('etcitem',300539,300545,false),
 ('etcitem',300547,300547,false),
 ('etcitem',300549,300555,false),
 ('etcitem',300557,300558,false),
 ('etcitem',300560,300565,false),
 ('etcitem',350035,350046,false),
 ('etcitem',350081,350084,false),
 ('etcitem',350104,350104,false),
 ('etcitem',350133,350137,false),
 ('etcitem',350536,350537,false),
 ('etcitem',350704,350707,false),
 ('etcitem',39011,39011,true),
 ('etcitem',39023,39026,true),
 ('etcitem',39029,39037,true),
 ('etcitem',39040,39044,true),
 ('etcitem',39050,39050,true),
 ('etcitem',39052,39054,true),
 ('etcitem',39062,39069,true),
 ('etcitem',39073,39073,true),
 ('etcitem',39076,39090,true),
 ('etcitem',39151,39151,true),
 ('etcitem',39153,39165,true),
 ('etcitem',39167,39169,true),
 ('etcitem',39171,39173,true),
 ('etcitem',39184,39190,true),
 ('etcitem',39192,39262,true),
 ('etcitem',39287,39290,true),
 ('etcitem',39314,39319,true),
 ('etcitem',39321,39324,true),
 ('etcitem',39326,39327,true),
 ('etcitem',39329,39372,true),
 ('etcitem',40003,40003,true),
 ('etcitem',40010,40028,true),
 ('etcitem',40031,40094,true),
 ('etcitem',40100,40162,true),
 ('etcitem',40164,40279,true),
 ('etcitem',40304,40307,true),
 ('etcitem',40310,40312,true),
 ('etcitem',40317,40324,true),
 ('etcitem',40329,40329,true),
 ('etcitem',40341,40372,true),
 ('etcitem',40392,40413,true),
 ('etcitem',40415,40415,true),
 ('etcitem',40418,40419,true),
 ('etcitem',40424,40425,true),
 ('etcitem',40427,40429,true),
 ('etcitem',40431,40445,true),
 ('etcitem',40447,40451,true),
 ('etcitem',40455,40464,true),
 ('etcitem',40466,40472,true),
 ('etcitem',40474,40476,true),
 ('etcitem',40481,40492,true),
 ('etcitem',40494,40526,true),
 ('etcitem',40601,40601,true),
 ('etcitem',40614,40614,true),
 ('etcitem',40617,40618,true),
 ('etcitem',40635,40636,true),
 ('etcitem',40638,40640,true),
 ('etcitem',40642,40643,true),
 ('etcitem',40645,40646,true),
 ('etcitem',40651,40652,true),
 ('etcitem',40655,40655,true),
 ('etcitem',40667,40691,true),
 ('etcitem',40693,40699,true),
 ('etcitem',40703,40703,true),
 ('etcitem',40712,40715,true),
 ('etcitem',40718,40720,true),
 ('etcitem',40722,40725,true),
 ('etcitem',40727,40732,true),
 ('etcitem',40738,40748,true),
 ('etcitem',40779,40779,true),
 ('etcitem',40801,40899,true),
 ('etcitem',40913,40916,true),
 ('etcitem',40922,40958,true),
 ('etcitem',40965,40966,true),
 ('etcitem',40970,40986,true),
 ('etcitem',40990,40990,true),
 ('etcitem',40992,41000,true),
 ('etcitem',41003,41003,true),
 ('etcitem',41029,41036,true),
 ('etcitem',41038,41057,true),
 ('etcitem',41059,41059,true),
 ('etcitem',41066,41092,true),
 ('etcitem',41103,41109,true),
 ('etcitem',41141,41158,true),
 ('etcitem',41160,41160,true),
 ('etcitem',41208,41208,true),
 ('etcitem',41213,41213,true),
 ('etcitem',41216,41217,true),
 ('etcitem',41219,41221,true),
 ('etcitem',41223,41228,true),
 ('etcitem',41230,41234,true),
 ('etcitem',41238,41241,true),
 ('etcitem',41243,41247,true),
 ('etcitem',41251,41254,true),
 ('etcitem',41260,41269,true),
 ('etcitem',41271,41292,true),
 ('etcitem',41295,41304,true),
 ('etcitem',41310,41310,true),
 ('etcitem',41315,41315,true),
 ('etcitem',41319,41324,true),
 ('etcitem',41330,41338,true),
 ('etcitem',41342,41345,true),
 ('etcitem',41352,41352,true),
 ('etcitem',41357,41382,true),
 ('etcitem',41402,41404,true),
 ('etcitem',41411,41416,true),
 ('etcitem',41423,41427,true),
 ('etcitem',41429,41432,true),
 ('etcitem',42001,42005,true),
 ('etcitem',42008,42009,true),
 ('etcitem',42013,42022,true),
 ('etcitem',42030,42033,true),
 ('etcitem',42035,42047,true),
 ('etcitem',42050,42055,true),
 ('etcitem',42060,42081,true),
 ('etcitem',42083,42087,true),
 ('etcitem',42089,42098,true),
 ('etcitem',42502,42508,true),
 ('etcitem',44004,44004,true),
 ('etcitem',44019,44019,true),
 ('etcitem',44050,44064,true),
 ('etcitem',44067,44070,true),
 ('etcitem',44072,44073,true),
 ('etcitem',44075,44075,true),
 ('etcitem',44087,44087,true),
 ('etcitem',44106,44109,true),
 ('etcitem',44111,44120,true),
 ('etcitem',44141,44146,true),
 ('etcitem',44148,44149,true),
 ('etcitem',44151,44152,true),
 ('etcitem',44162,44162,true),
 ('etcitem',44165,44166,true),
 ('etcitem',44207,44211,true),
 ('etcitem',44214,44218,true),
 ('etcitem',45000,45022,true),
 ('etcitem',46001,46001,true),
 ('etcitem',47024,47036,true),
 ('etcitem',49001,49012,true),
 ('etcitem',49026,49031,true),
 ('etcitem',49037,49037,true),
 ('etcitem',49040,49064,true),
 ('etcitem',49077,49081,true),
 ('etcitem',49092,49140,true),
 ('etcitem',49143,49143,true),
 ('etcitem',49147,49158,true),
 ('etcitem',49178,49178,true),
 ('etcitem',49204,49204,true),
 ('etcitem',49226,49226,true),
 ('etcitem',49228,49228,true),
 ('etcitem',49236,49238,true),
 ('etcitem',49243,49267,true),
 ('etcitem',49269,49275,true),
 ('etcitem',49301,49310,true),
 ('etcitem',49314,49316,true),
 ('etcitem',49440,49440,true),
 ('etcitem',49537,49538,true),
 ('etcitem',49548,49549,true),
 ('etcitem',49552,49553,true),
 ('etcitem',49825,49827,true),
 ('etcitem',49864,49864,true),
 ('etcitem',49927,49927,true),
 ('etcitem',49929,49929,true),
 ('etcitem',49950,49961,true),
 ('etcitem',50103,50104,true),
 ('etcitem',50308,50308,true),
 ('etcitem',56056,56067,true),
 ('etcitem',56069,56071,true),
 ('etcitem',56094,56097,true),
 ('etcitem',56149,56149,true),
 ('etcitem',56153,56161,true),
 ('etcitem',56163,56213,true),
 ('etcitem',56216,56251,true),
 ('etcitem',56256,56283,true),
 ('etcitem',56291,56306,true),
 ('etcitem',56312,56313,true),
 ('etcitem',56324,56324,true),
 ('etcitem',56327,56329,true),
 ('etcitem',56335,56337,true),
 ('etcitem',56348,56351,true),
 ('etcitem',56466,56466,true),
 ('etcitem',60219,60219,true),
 ('etcitem',60224,60237,true),
 ('etcitem',61100,61114,true),
 ('etcitem',62000,62016,true),
 ('etcitem',67001,67012,true),
 ('etcitem',67020,67021,true),
 ('etcitem',67026,67035,true),
 ('etcitem',67038,67038,true),
 ('etcitem',67042,67042,true),
 ('etcitem',67044,67044,true),
 ('etcitem',67052,67055,true),
 ('etcitem',80015,80019,true),
 ('etcitem',80021,80023,true),
 ('etcitem',80027,80027,true),
 ('etcitem',80029,80031,true),
 ('etcitem',80038,80038,true),
 ('etcitem',80055,80056,true),
 ('etcitem',80063,80063,true),
 ('etcitem',80205,80205,true),
 ('etcitem',80320,80322,true),
 ('etcitem',80324,80326,true),
 ('etcitem',80330,80330,true),
 ('etcitem',80332,80332,true),
 ('etcitem',80400,80405,true),
 ('etcitem',81000,81022,true),
 ('etcitem',82198,82208,true),
 ('etcitem',82212,82214,true),
 ('etcitem',82216,82233,true),
 ('etcitem',82240,82240,true),
 ('etcitem',82500,82504,true),
 ('etcitem',83031,83036,true),
 ('etcitem',83050,83051,true),
 ('etcitem',84001,84011,true),
 ('etcitem',84072,84080,true),
 ('etcitem',85000,85001,true),
 ('etcitem',85004,85007,true),
 ('etcitem',86001,86004,true),
 ('etcitem',86011,86012,true),
 ('etcitem',86105,86105,true),
 ('etcitem',86201,86202,true),
 ('etcitem',86303,86304,true),
 ('etcitem',86317,86318,true),
 ('etcitem',90063,90063,true),
 ('etcitem',140010,140016,true),
 ('etcitem',140018,140018,true),
 ('etcitem',140043,140043,true),
 ('etcitem',140061,140062,true),
 ('etcitem',140065,140065,true),
 ('etcitem',140068,140069,true),
 ('etcitem',140072,140072,true),
 ('etcitem',140074,140074,true),
 ('etcitem',140077,140078,true),
 ('etcitem',140087,140089,true),
 ('etcitem',140100,140100,true),
 ('etcitem',140119,140119,true),
 ('etcitem',140129,140130,true),
 ('etcitem',140329,140329,true),
 ('etcitem',140341,140372,true),
 ('etcitem',140506,140506,true),
 ('etcitem',150064,150067,true),
 ('etcitem',183001,183002,true),
 ('etcitem',240010,240010,true),
 ('etcitem',240074,240074,true),
 ('etcitem',240087,240087,true),
 ('etcitem',240100,240100,true),
 ('etcitem',300303,300306,true),
 ('etcitem',300308,300317,true),
 ('etcitem',300403,300404,true),
 ('etcitem',300423,300425,true),
 ('etcitem',300501,300502,true),
 ('etcitem',300505,300506,true),
 ('etcitem',300516,300516,true),
 ('etcitem',300527,300527,true),
 ('etcitem',300538,300538,true),
 ('etcitem',300546,300546,true),
 ('etcitem',300548,300548,true),
 ('etcitem',300556,300556,true),
 ('etcitem',300559,300559,true),
 ('etcitem',305000,305009,true),
 ('etcitem',305014,305016,true),
 ('etcitem',305110,305114,true),
 ('etcitem',305118,305123,true),
 ('etcitem',350001,350004,true),
 ('etcitem',350006,350018,true),
 ('etcitem',350020,350026,true),
 ('etcitem',350033,350034,true),
 ('etcitem',350047,350048,true),
 ('etcitem',350055,350060,true),
 ('etcitem',350062,350068,true),
 ('etcitem',350080,350080,true),
 ('etcitem',350085,350088,true),
 ('etcitem',350090,350103,true),
 ('etcitem',350106,350110,true),
 ('etcitem',350121,350127,true),
 ('etcitem',350129,350131,true),
 ('etcitem',350138,350141,true),
 ('etcitem',350531,350534,true),
 ('etcitem',350538,350539,true),
 ('etcitem',350565,350577,true),
 ('etcitem',350580,350582,true),
 ('etcitem',350584,350584,true),
 ('etcitem',350600,350607,true),
 ('etcitem',350615,350616,true),
 ('etcitem',360101,360101,true),
 ('etcitem',360151,360157,true),
 ('etcitem',360159,360160,true),
 ('etcitem',990105,990105,true)
-- END ITEMS
 ) as ranges(kind,lo,hi,stackable)
 where kind=split_part(k,':',1) and case when k ~ '^(weapon|armor|etcitem):[1-9][0-9]{0,8}$'
 then split_part(k,':',2)::int between lo and hi else false end
$$;

create or replace function public.tm_exchange(p_character_id text,p_action text,p_data jsonb default '{}',p_assets_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_merc_actor(p_character_id);
 sale public.tm_exchange_listings%rowtype;
 assets public.tm_beta_account_assets%rowtype;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 bag jsonb; goods jsonb; idx integer; qty integer; amount integer; stackable boolean;
 stamp timestamptz; output jsonb; diamond_path text[]:=array['characters',p_character_id,'diamonds']; balance bigint;
 is_card boolean;
begin
 if p_action is null or p_action not in ('board','list','buy','cancel','claim') then raise exception 'TM_FORMAT'; end if;
 if p_action not in ('cancel','board','claim') and not exists(select 1 from public.tm_character_progress
   where user_id=actor and character_id=p_character_id and public.tm_level_for_experience(experience)>=30)
 then raise exception 'TM_EXCHANGE_LEVEL';end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_exchange_fifo',0));
 stamp:=clock_timestamp();
 perform public.tm_exchange_advance(stamp);
 if p_action='board' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'own',seller=actor,'sold',state='sold','item',item,'currency','diamond',
   'price',price,'tax',sale_tax,'queue',case when state='open' and expires='infinity' then
    (select count(*) from public.tm_exchange_listings q where q.state='open' and q.expires='infinity' and q.ticket<=l.ticket) else 0 end,
   'expires',case when isfinite(expires) then floor(extract(epoch from expires)*1000) else 0 end,'expired',state='expired') order by ticket),'[]')
  into output from public.tm_exchange_listings l
  where (seller=actor and state in ('open','expired','sold')) or
    (state='open' and isfinite(expires) and public.tm_merc_listing_allowed(seller,character_id)
     and exists(select 1 from public.tm_character_progress where user_id=actor and character_id=p_character_id
                and public.tm_level_for_experience(experience)>=30));
  return jsonb_build_object('auctions',output);
 end if;
 if p_action='list' then
  if exists(select 1 from public.tm_exchange_listings where seller=actor and state='open') then raise exception 'TM_EXCHANGE_LIMIT';end if;
 else
  select * into sale from public.tm_exchange_listings where id=(p_data->>'auctionId')::uuid for update;
  if not found or (case when p_action='claim' then sale.state<>'sold' else sale.state not in ('open','expired') end) then raise exception 'TM_EXCHANGE_GONE';end if;
  if p_action in ('cancel','claim') then
   if sale.seller<>actor then raise exception 'TM_EXCHANGE_GONE';end if;
  else
   if sale.seller=actor or sale.state<>'open' or not isfinite(sale.expires) or sale.expires<=clock_timestamp()
      or not public.tm_merc_listing_allowed(sale.seller,sale.character_id) then raise exception 'TM_EXCHANGE_GONE';end if;
   if sale.price is distinct from (p_data->>'price')::integer then raise exception 'TM_EXCHANGE_GONE';end if;
  end if;
 end if;
 is_card:=coalesce(case when p_action='list' then p_data->>'key' else sale.item->>'key' end,'') like 'monster-card:%';
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>bag_path;
 if assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array' then raise exception 'TM_EXCHANGE_SYNC';end if;
 if p_action in ('buy','claim','list') then
  balance:=(assets.snapshot#>>diamond_path)::bigint;
  if balance is null then raise exception 'TM_EXCHANGE_SYNC';end if;
  balance:=balance+case when p_action='list' then -5 when p_action='buy' then -sale.price else sale.price-sale.sale_tax end;
  if balance<0 then raise exception 'TM_NO_DIAMONDS';end if;
  if balance>2147483647 then raise exception 'TM_EXCHANGE_BALANCE';end if;
  assets.snapshot:=jsonb_set(assets.snapshot,diamond_path,to_jsonb(balance));
 end if;
 if p_action='claim' then
  update public.tm_exchange_listings set state='paid' where id=sale.id;
 elsif is_card and p_action='list' then
  -- 卡片由後台保管：上架時鎖住該編號，成交時轉移持有人，不經過背包。
  amount:=(p_data->>'price')::int;
  if (p_data->>'count')::int is distinct from 1 or coalesce(amount,0)<1 or (p_data->>'requestId')::uuid is null then raise exception 'TM_FORMAT';end if;
  update public.tm_monster_cards c set listing_id=(p_data->>'requestId')::uuid,gear_uid=null,updated_at=clock_timestamp()
   where c.id=(p_data->>'itemUid')::uuid and c.user_id=actor and c.listing_id is null and 'monster-card:'||c.card=p_data->>'key'
    and not exists(select 1 from (
     select jsonb_array_elements(assets.snapshot->'warehouse') e
     union all
     select jsonb_array_elements(ch.value->'inventory') from jsonb_each(assets.snapshot->'characters') ch
    ) items where e->>'uid'=c.gear_uid);
  if not found then raise exception 'TM_EXCHANGE_ITEM';end if;
  insert into public.tm_exchange_listings(id,seller,character_id,item,price,expires)
   values((p_data->>'requestId')::uuid,actor,p_character_id,jsonb_build_object('key',p_data->>'key','count',1),amount,'infinity');
 elsif is_card then
  update public.tm_monster_cards set user_id=actor,character_id=p_character_id,listing_id=null,gear_uid=null,updated_at=clock_timestamp() where listing_id=sale.id;
  if not found then raise exception 'TM_EXCHANGE_GONE';end if;
  if p_action='buy' then
   update public.tm_exchange_listings set state='sold',buyer=actor,buyer_character=p_character_id,closed_at=now() where id=sale.id;
  else
   update public.tm_exchange_listings set state='returned',closed_at=now() where id=sale.id;
  end if;
 elsif p_action='list' then
  qty:=(p_data->>'count')::int;amount:=(p_data->>'price')::int;
  if coalesce(qty,0)<1 or coalesce(amount,0)<1 then raise exception 'TM_FORMAT';end if;
  select e,ord-1 into goods,idx from jsonb_array_elements(bag) with ordinality as r(e,ord)
   where e->>'uid'=p_data->>'itemUid' and e->>'slot' is null;
  stackable:=public.tm_exchange_stackable(goods->>'key');
  if stackable is null or goods->>'key' is distinct from p_data->>'key'
    or jsonb_typeof(goods->'count') is distinct from 'number' or (goods->>'count')::int<qty
    or (not stackable and (goods->>'count')::int<>1)
    or goods-array['key','uid','slot','count','unid','enchant','weaponBlessing','attributeRank','attributeScroll','socketCount','awakening','soul','bless']::text[] <> '{}'::jsonb
    or (goods ?| array['socketCount','awakening','soul','bless'] and (stackable or goods->>'key' !~ '^(weapon|armor):'))
    or (goods ? 'socketCount' and goods->'socketCount' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb))
    or (goods ? 'awakening' and goods->'awakening' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb))
    or (goods ? 'bless' and goods->'bless' not in ('0'::jsonb,'1'::jsonb,'2'::jsonb))
    or (goods ? 'soul' and (goods->>'key' not like 'weapon:%' or case when jsonb_typeof(goods->'soul')='object' then
       (goods->'soul')-array['id','lv'] <> '{}'::jsonb
       or jsonb_typeof(goods#>'{soul,id}') is distinct from 'number' or goods#>>'{soul,id}' !~ '^620(0[0-9]|1[0-5])$'
       or jsonb_typeof(goods#>'{soul,lv}') is distinct from 'number' or goods#>>'{soul,lv}' !~ '^[1-5]$'
       else true end))
    or (goods ? 'unid' and jsonb_typeof(goods->'unid')<>'boolean')
    or (goods ? 'enchant' and (jsonb_typeof(goods->'enchant')<>'number' or goods->>'enchant' !~ '^-?[0-9]{1,2}$' or (goods->>'enchant')::int>15))
    or (goods ? 'weaponBlessing' and (jsonb_typeof(goods->'weaponBlessing')<>'string' or goods->>'weaponBlessing' not in ('blessed','damaged') or goods->>'key' like 'etcitem:%'))
    or ((goods ? 'attributeRank' or goods ? 'attributeScroll') and
        (goods->>'key' not like 'weapon:%' or coalesce(goods->>'attributeScroll','') !~ '^etcitem:5626[1-4]$'
        or coalesce(goods->>'attributeRank','') !~ '^[1-5]$' or jsonb_typeof(goods->'attributeRank')<>'number'))
  then raise exception 'TM_EXCHANGE_ITEM'; end if;
  if (goods->>'count')::int=qty then bag:=bag-idx;
  else bag:=jsonb_set(bag,array[idx::text,'count'],to_jsonb((goods->>'count')::int-qty)); end if;
  goods:=jsonb_set(goods-'uid'-'slot','{count}',to_jsonb(qty));
  insert into public.tm_exchange_listings(id,seller,character_id,item,price,expires)
    values((p_data->>'requestId')::uuid,actor,p_character_id,goods,amount,'infinity');
 else
  goods:=sale.item;qty:=(goods->>'count')::int;
  idx:=null;
  if public.tm_exchange_stackable(goods->>'key') then
   select ord-1 into idx from jsonb_array_elements(bag) with ordinality as r(e,ord)
    where e->>'slot' is null and e-'uid'-'slot'-'count'=goods-'count'
     and (e->>'count')::bigint+qty<=2147483647 limit 1;
  end if;
  if idx is null then
   if jsonb_array_length(bag)>=200 then raise exception 'TM_EXCHANGE_FULL';end if;
   bag:=bag||jsonb_build_array(goods||jsonb_build_object('uid',gen_random_uuid(),'slot',null));
  else
   bag:=jsonb_set(bag,array[idx::text,'count'],to_jsonb((bag->idx->>'count')::int+qty));
  end if;
  if p_action='buy' then
   update public.tm_exchange_listings set state='sold',buyer=actor,buyer_character=p_character_id,closed_at=now() where id=sale.id;
  else
   update public.tm_exchange_listings set state='returned',closed_at=now() where id=sale.id;
  end if;
 end if;
 if p_action in ('list','buy','cancel') then perform public.tm_exchange_advance(stamp);end if;
 update public.tm_beta_account_assets set snapshot=jsonb_set(assets.snapshot,bag_path,bag),revision=revision+1,updated_at=now()
  where user_id=actor returning revision into assets.revision;
 return jsonb_build_object('inventory',bag,'assetsRevision',assets.revision,'diamonds',balance);
end $$;
revoke all on function public.tm_exchange_stackable(text),public.tm_exchange(text,text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.tm_exchange(text,text,jsonb,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
