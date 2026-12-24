extends RefCounted

# IDs are persisted in jewel_case_v1. Append new specimens without reordering.
const NAMES:=[
	"红宝石","祖母绿","紫水晶","钻石","海蓝宝","亚历山大变石",
	"蓝宝石","尖晶石","坦桑石","橄榄石","锰铝榴石","金色托帕石",
	"西瓜碧玺","摩根石","紫锂辉石","锆石","堇青石","萤石",
	"火欧泊","月光石","拉长石","孔雀石","绿松石","青金石",
	"翡翠","缠丝玛瑙","虎眼石","菱锰矿","日光石","金绿猫眼"
]
const HOSTS:=[
	"大理岩","云母片岩","玄武岩晶洞","金伯利岩","伟晶岩","云母片岩",
	"片麻岩","白云质大理岩","石墨片麻岩","玄武岩","花岗伟晶岩","云英岩",
	"钠长伟晶岩","锂云母伟晶岩","锂辉石伟晶岩","正长岩","条带片麻岩","方解石脉",
	"流纹岩","花岗伟晶岩","斜长岩","褐铁矿石","蚀变火山岩","大理岩",
	"蛇纹岩","杏仁状玄武岩","条带状铁矿","锰矿脉","玄武岩","花岗伟晶岩"
]
const HOST_MINERALS:=[
	"方解石","白云母","橄榄石","橄榄石","石英","白云母",
	"石英","白云石","石墨","透辉石","钾长石","白云母",
	"钠长石","石英","锂辉石","正长石","石英","方解石",
	"石英","正长石","斜长石","针铁矿","高岭石","方解石",
	"蛇纹石","斜长石","赤铁矿","菱锰矿","拉长石","石英"
]
const HOST_FORMULAS:=[
	"CaCO3","KAl2(AlSi3O10)(OH)2","(Mg,Fe)2SiO4","(Mg,Fe)2SiO4","SiO2","KAl2(AlSi3O10)(OH)2",
	"SiO2","CaMg(CO3)2","C","CaMgSi2O6","KAlSi3O8","KAl2(AlSi3O10)(OH)2",
	"NaAlSi3O8","SiO2","LiAlSi2O6","KAlSi3O8","SiO2","CaCO3",
	"SiO2","KAlSi3O8","(Ca,Na)(Al,Si)4O8","FeO(OH)","Al2Si2O5(OH)4","CaCO3",
	"Mg3Si2O5(OH)4","(Ca,Na)(Al,Si)4O8","Fe2O3","MnCO3","(Ca,Na)(Al,Si)4O8","SiO2"
]
const GEM_FORMULAS:=[
	"Al2O3","Be3Al2Si6O18","SiO2","C","Be3Al2Si6O18","BeAl2O4",
	"Al2O3","MgAl2O4","Ca2Al3(SiO4)(Si2O7)O(OH)","(Mg,Fe)2SiO4","Mn3Al2(SiO4)3","Al2SiO4(F,OH)2",
	"Na(Li,Al)3Al6(Si6O18)(BO3)3(OH)4","Be3Al2Si6O18","LiAlSi2O6","ZrSiO4","(Mg,Fe)2Al4Si5O18","CaF2",
	"SiO2·nH2O","KAlSi3O8","(Ca,Na)(Al,Si)4O8","Cu2CO3(OH)2","CuAl6(PO4)4(OH)8·4H2O","Na6Ca2Al6Si6O24(SO4,S,Cl,OH)2",
	"NaAlSi2O6","SiO2","SiO2","MnCO3","(Ca,Na)(Al,Si)4O8","BeAl2O4"
]
const SHAPES:=[
	"心形","阶梯形","梨形","圆明亮式","长方阶梯形","椭圆形",
	"枕形混合式","三角明亮式","盾形","榄尖形","六角玫瑰式","长八角阶梯式",
	"圆角三角切片","宽椭圆形","长方剪刀式","方形放射式","风筝形","方形阶梯式",
	"水滴弧面","高拱椭圆弧面","圆角长方弧面","横椭圆弧面","不对称弧面","圆形扁弧面",
	"蛋面","不规则切片","长椭圆弧面","圆角方弧面","斜椭圆明亮式","正圆高弧面"
]
const ROCKS:=[
	"47354b 69485b 906975 b28b8d cfa8a3 e3c1b3 f3d9c6 fcead7 fff9eb",
	"171d31 233139 2c4344 415555 617270 8f998d adb4a4 d4d7bb fff0d3",
	"191628 252138 39364b 504960 6b6374 857e91 a59cae c6bdca f2e2ed",
	"201f33 33324b 424864 596180 6d7d9d 909fbf b1c3db d0e2fa eef8ff",
	"312840 504359 796272 9e8180 bda192 d6bda8 eacfb5 f3e4d4 fff9ed",
	"20273b 303953 49536a 626e7c 79878e 9fadab c1c7be e5dbc3 fff7da",
	"242337 3c3c4f 535467 6e6f7d 898993 a4a3a4 bfbdb4 dcd6ca f9efdf",
	"524054 745c68 95787b af948e c8afa0 dcc7b6 efdecb f7ebdd fff8ef",
	"0c1020 181b2c 242537 333446 424255 5d5f71 787c8d 959cb2 b1bcd6",
	"15131d 221e26 2f292f 3c3638 494341 635e54 7c7867 918e79 a6a38b",
	"472537 6a3f44 8d5950 a66f5e be856c d2a087 e5bba1 f2d8ba fff5d3",
	"3d3141 53434b 695555 816d63 998571 ac9e88 bfb79e d9d5bd f2f3dc",
	"413c4e 5f5a67 7d7880 9a979c b6b5b7 cbcac7 e0ded7 f0ece2 fff9ec",
	"39203e 593554 794969 936483 ac7e9d c396b3 d9adc8 eacdd2 fbecdc",
	"49394a 614d5f 786073 927e85 ab9b96 c2b3ad d9cbc4 ecdfd2 fff3df",
	"301b2d 4b2d39 653e44 7f4b4a 98574f b27061 cc8972 e0a88c f3c7a6",
	"221c33 342b43 463952 594d66 6c6179 827686 988a92 bcaca5 e0cdb7",
	"1f313e 344852 485e66 627c7e 7b9996 96afa8 b1c5ba cfdbcc edf0de",
	"421c2a 5e2831 7a3438 96453b b1553d c56f4d d9885d e9a778 f9c592",
	"41384a 625966 827982 9c918c b5a995 cdc2ac e4dac2 f2e9d9 fff8f0",
	"131924 1d2834 263743 374852 485861 66777b 849694 9db0af b5c9c9",
	"391d22 582924 763425 8c4629 a1582d b67235 ca8b3d dca75a eec276",
	"50302d 6b4239 865444 9f7054 b78c64 c9a57a dbbe90 edd9b5 fff4d9",
	"2b2d45 41465e 575e77 74788e 9192a5 aeaeb6 cac9c6 e3e0da fcf7ed",
	"14292e 223739 304544 3f594e 4d6d57 63815f 789567 a0b77e c7d995",
	"1d1323 2e1c2c 3f2434 51313a 633d40 784f48 8d6150 a67963 be9176",
	"251425 3b1d29 50262c 6d3332 8a4038 9f5140 b36147 cd815d e7a072",
	"231522 311f2c 3e2836 4f3644 604451 7c5461 976470 b88085 d89b9a",
	"231d29 30282f 3d3234 4f4240 60514b 756258 8a7364 a48673 be9981",
	"372e35 544741 71604d 8e7a61 ab9474 c1ab85 d6c196 e8d7ae f9edc6"
]
const ACCENT:=[
	"987486","ccd0ac","ddd0fd","95ae5d","fff1d9","dad0ad",
	"958771","df7768","bbc2da","b6b84b","655c70","e9e2d3",
	"3b4355","eed7b7","b68cc9","312e40","ddc4a0","f9eee3",
	"f4c4a6","3e3948","b1cbd3","229589","805039","4165ae",
	"b4cca0","e0b493","333344","f99f99","d2bfb0","41363d"
]

# X/Y radii, blockiness and bedding shear, indexed from the first new ID.
const PROFILES:=[
	Vector4(80,58,2.65,0.22), # 片麻岩
	Vector4(69,68,2.27,-0.13), # 白云质大理岩
	Vector4(83,54,3.35,-0.32), # 石墨片麻岩
	Vector4(68,69,2.04,0.06), # 玄武岩
	Vector4(74,60,3.82,0.04), # 花岗伟晶岩
	Vector4(81,59,2.14,-0.23), # 云英岩
	Vector4(72,69,3.26,0.19), # 钠长伟晶岩
	Vector4(79,57,2.54,-0.19), # 锂云母伟晶岩
	Vector4(65,73,3.49,0.14), # 锂辉石伟晶岩
	Vector4(71,64,2.7,-0.17), # 正长岩
	Vector4(83,55,3.7,0.28), # 条带片麻岩
	Vector4(74,62,4.0,-0.22), # 方解石脉
	Vector4(82,55,2.28,-0.25), # 流纹岩
	Vector4(70,65,3.38,0.23), # 花岗伟晶岩
	Vector4(81,56,3.9,0.18), # 斜长岩
	Vector4(76,63,1.89,-0.08), # 褐铁矿石
	Vector4(69,65,2.13,0.18), # 蚀变火山岩
	Vector4(75,63,2.9,-0.09), # 大理岩
	Vector4(80,61,2.34,0.12), # 蛇纹岩
	Vector4(69,68,1.76,0.0), # 杏仁状玄武岩
	Vector4(84,53,4.12,-0.24), # 条带状铁矿
	Vector4(77,61,2.65,0.28), # 锰矿脉
	Vector4(71,67,2.4,-0.18), # 玄武岩
	Vector4(76,59,3.43,-0.06), # 花岗伟晶岩
]
const INDEX:=[
	1.77,1.72,1.7,1.67,1.81,1.62,
	1.64,1.58,1.66,1.95,1.55,1.43,
	1.45,1.52,1.56,1.8,1.62,1.5,
	1.66,1.54,1.54,1.7,1.56,1.75
]
const TONES:=[
	"06113d 091b68 0c2592 113ab9 154ee0 367df0 57abff a6d3ff f4fbff",
	"440d31 6d103d 961249 c01653 e91a5c f4487f ff75a1 ffb4c3 fff2e5",
	"160f43 201870 29219d 3736c6 454bef 6f68f7 9984ff c7baff f4efff",
	"183817 355614 517410 7ca112 a7ce13 c5e144 e2f475 f1faa9 ffffdd",
	"551328 7c1f1b a32b0d d14c0b ff6c08 ff9317 ffba25 ffd877 fff5c9",
	"562634 854426 b46117 d2821d efa322 f7c246 ffe16a ffeea6 fffbe2",
	"0a3633 054f41 00674f 1b9264 36bc78 7cd587 c1ee95 e0f6c1 fffeed",
	"661f43 903c58 ba596c dd7c7f ff9e91 ffb8a6 ffd2bb ffe9d7 fffff2",
	"462550 6e3177 953d9e bb66c2 e18ee6 f0acf2 ffcafd ffe2fe fff9ff",
	"32132a 522223 72301c 984324 be552b d98141 f4ac56 fad090 fff4ca",
	"161633 212250 2b2e6c 3f4287 5256a1 777abe 9c9eda c8c6ed f4eeff",
	"22134e 3d2271 583094 784cb6 9767d7 af8feb c6b6ff dadbfc eefff9",
	"6c1126 931c1b b92610 dc420e ff5e0b ff921d ffc52e ffde7c fff7c9",
	"434679 626692 8086ab a0a7c4 bfc7dc dadbe0 f4efe3 faf7f1 fffffe",
	"101931 172940 1e394e 2a4d65 35617b 5f8ea2 89bac8 aed4d1 d3edda",
	"021f25 01342e 004837 0a6645 138452 3fa566 6bc579 a7e29d e2ffc0",
	"093944 055862 00777f 0e969c 1bb5b8 43cfc9 6ae9d9 a2f4e6 d9fff3",
	"0a1236 0f194f 132068 172e82 1b3b9b 3155b6 476ed0 75a1e8 a2d4ff",
	"07352c 065339 047046 178f56 2aae65 60c983 95e3a0 c1f1be edffdb",
	"3f182a 602229 802b27 a0422d c05933 dd8353 f9ad73 fcd0a9 fff3de",
	"251120 3e1d18 572810 7a3e14 9c5418 c07621 e4982a f2c46a fff0aa",
	"601635 83213d a52b45 c23e53 df5060 ef7477 ff978d ffbfae ffe7cf",
	"5d1b27 7e2d24 9e3e21 c25b33 e67844 f39964 ffb984 ffd6ad fff3d5",
	"372617 553b17 735017 916f1d af8e23 cdac3c eaca55 f5e38f fffbc9"
]
