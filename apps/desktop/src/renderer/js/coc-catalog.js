/* ============================================================
   CoC 7e Built-in Official Weapons & Occupations Catalog
   Source: COC七版规则空白卡 20.7.1 (105 weapons / 229 occupations)
   Pure JS UMD module usable in browser (window.COC_CATALOG) and Node tests
   ============================================================ */
(function (root) {
  "use strict";

  var WEAPON_CATEGORIES = ["常规武器","手枪","步枪","霰弹枪","突击步枪","冲锋枪","机枪","特殊武器"];

  var WEAPONS = [
  {
    "id": "w_unarmed",
    "cat": "常规武器",
    "type": "徒手 / 格斗",
    "skill": "斗殴",
    "dmg": "1D3+DB",
    "expr": "1d3",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "—",
    "malf": "—",
    "era": "全时代"
  },
  {
    "id": "w_001",
    "cat": "常规武器",
    "type": "弓箭",
    "skill": "弓",
    "dmg": "1D6+半DB",
    "expr": "1d6",
    "dbMode": "half",
    "range": "30码",
    "impale": "×",
    "rof": "1",
    "ammo": "1",
    "malf": "97",
    "era": "1920s,现代"
  },
  {
    "id": "w_002",
    "cat": "常规武器",
    "type": "黄铜指虎",
    "skill": "斗殴",
    "dmg": "1D3+1+DB",
    "expr": "1d3+1",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_003",
    "cat": "常规武器",
    "type": "长鞭",
    "skill": "鞭子",
    "dmg": "1D3+半DB",
    "expr": "1d3",
    "dbMode": "half",
    "range": "10英尺",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s"
  },
  {
    "id": "w_004",
    "cat": "常规武器",
    "type": "燃烧的火把",
    "skill": "斗殴",
    "dmg": "1D6+燃烧",
    "expr": "1d6",
    "dbMode": "none",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_005",
    "cat": "常规武器",
    "type": "电锯",
    "skill": "电锯",
    "dmg": "2D8",
    "expr": "2d8",
    "dbMode": "none",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "95",
    "era": "现代"
  },
  {
    "id": "w_006",
    "cat": "常规武器",
    "type": "包皮铁棍(甩棍、大头棍、护身棒)",
    "skill": "斗殴",
    "dmg": "1D8+DB",
    "expr": "1d8",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_007",
    "cat": "常规武器",
    "type": "大型棍状物(棒球棍、板球棒、拨火棍等)",
    "skill": "斗殴",
    "dmg": "1D8+DB",
    "expr": "1d8",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_008",
    "cat": "常规武器",
    "type": "小型棍状物(警棍等)",
    "skill": "斗殴",
    "dmg": "1D6+DB",
    "expr": "1d6",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_009",
    "cat": "常规武器",
    "type": "弩",
    "skill": "弓",
    "dmg": "1D8+2",
    "expr": "1d8+2",
    "dbMode": "none",
    "range": "50码",
    "impale": "√",
    "rof": "1/2",
    "ammo": "1",
    "malf": "96",
    "era": "1920s,现代"
  },
  {
    "id": "w_010",
    "cat": "常规武器",
    "type": "绞具",
    "skill": "绞具",
    "dmg": "1D6+DB",
    "expr": "1d6",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_011",
    "cat": "常规武器",
    "type": "手斧/镰刀",
    "skill": "斧",
    "dmg": "1D6+1+DB",
    "expr": "1d6+1",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_012",
    "cat": "常规武器",
    "type": "大型刀具(甘蔗刀等)",
    "skill": "斗殴",
    "dmg": "1D8+DB",
    "expr": "1d8",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_013",
    "cat": "常规武器",
    "type": "中型刀具(切肉菜刀等)",
    "skill": "斗殴",
    "dmg": "1D4+2+DB",
    "expr": "1d4+2",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_014",
    "cat": "常规武器",
    "type": "小型刀具(弹簧折叠刀等)",
    "skill": "斗殴",
    "dmg": "1D4+DB",
    "expr": "1d4",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_015",
    "cat": "常规武器",
    "type": "220v通电导线",
    "skill": "斗殴",
    "dmg": "2D8+眩晕",
    "expr": "2d8",
    "dbMode": "none",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "95",
    "era": "现代"
  },
  {
    "id": "w_016",
    "cat": "常规武器",
    "type": "催泪瓦斯",
    "skill": "斗殴",
    "dmg": "眩晕",
    "expr": "",
    "dbMode": "none",
    "range": "6英尺",
    "impale": "×",
    "rof": "1",
    "ammo": "25次",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_017",
    "cat": "常规武器",
    "type": "双节棍",
    "skill": "链枷",
    "dmg": "1D8+DB",
    "expr": "1d8",
    "dbMode": "full",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_018",
    "cat": "常规武器",
    "type": "投石",
    "skill": "投掷",
    "dmg": "1D4+半DB",
    "expr": "1d4",
    "dbMode": "half",
    "range": "STR英尺",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_019",
    "cat": "常规武器",
    "type": "手里剑",
    "skill": "投掷",
    "dmg": "1D3+半DB",
    "expr": "1d3",
    "dbMode": "half",
    "range": "20码",
    "impale": "√",
    "rof": "2",
    "ammo": "一次性",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_020",
    "cat": "常规武器",
    "type": "矛、骑士长枪",
    "skill": "矛",
    "dmg": "1D8+1",
    "expr": "1d8+1",
    "dbMode": "none",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_021",
    "cat": "常规武器",
    "type": "(罕见)掷矛",
    "skill": "投掷",
    "dmg": "1D8+半DB",
    "expr": "1d8",
    "dbMode": "half",
    "range": "STR码",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "罕见"
  },
  {
    "id": "w_022",
    "cat": "常规武器",
    "type": "大型剑（马刀）",
    "skill": "剑",
    "dmg": "1D8+1+DB",
    "expr": "1d8+1",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_023",
    "cat": "常规武器",
    "type": "中型剑（佩剑、重剑）",
    "skill": "剑",
    "dmg": "1D6+1+DB",
    "expr": "1d6+1",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_024",
    "cat": "常规武器",
    "type": "轻型剑（花剑、剑杖）",
    "skill": "剑",
    "dmg": "1D6+DB",
    "expr": "1d6",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_025",
    "cat": "常规武器",
    "type": "电棍、电击枪(接触)",
    "skill": "斗殴",
    "dmg": "1D3+眩晕",
    "expr": "1d3",
    "dbMode": "none",
    "range": "接触",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_026",
    "cat": "常规武器",
    "type": "电击枪(远程)",
    "skill": "手枪",
    "dmg": "1D3+眩晕",
    "expr": "1d3",
    "dbMode": "none",
    "range": "15英尺",
    "impale": "×",
    "rof": "1",
    "ammo": "3",
    "malf": "95",
    "era": "现代"
  },
  {
    "id": "w_027",
    "cat": "常规武器",
    "type": "(罕见)战斗回力镖",
    "skill": "投掷",
    "dmg": "1D8+半DB",
    "expr": "1d8",
    "dbMode": "half",
    "range": "20码",
    "impale": "×",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "罕见"
  },
  {
    "id": "w_028",
    "cat": "常规武器",
    "type": "伐木斧",
    "skill": "斧",
    "dmg": "1D8+2+DB",
    "expr": "1d8+2",
    "dbMode": "full",
    "range": "接触",
    "impale": "√",
    "rof": "1",
    "ammo": "——",
    "malf": "——",
    "era": "1920s,现代"
  },
  {
    "id": "w_029",
    "cat": "手枪",
    "type": "(罕见)遂发枪",
    "skill": "手枪",
    "dmg": "1D6+1",
    "expr": "1d6+1",
    "dbMode": "none",
    "range": "10",
    "impale": "√",
    "rof": "1/4",
    "ammo": "1",
    "malf": "95",
    "era": "罕见"
  },
  {
    "id": "w_030",
    "cat": "手枪",
    "type": ".22(5.6mm)小型自动手枪",
    "skill": "手枪",
    "dmg": "1D6",
    "expr": "1d6",
    "dbMode": "none",
    "range": "10",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_031",
    "cat": "手枪",
    "type": ".25(6.35mm)短口手枪(单管)",
    "skill": "手枪",
    "dmg": "1D6",
    "expr": "1d6",
    "dbMode": "none",
    "range": "3",
    "impale": "√",
    "rof": "1",
    "ammo": "1",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_032",
    "cat": "手枪",
    "type": ".32(7.65mm)左轮手枪",
    "skill": "手枪",
    "dmg": "1D8",
    "expr": "1d8",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_033",
    "cat": "手枪",
    "type": ".32(7.65mm)自动手枪",
    "skill": "手枪",
    "dmg": "1D8",
    "expr": "1d8",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "8",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_034",
    "cat": "手枪",
    "type": ".357 马格南左轮",
    "skill": "手枪",
    "dmg": "1D8+1D4",
    "expr": "1d8+1d4",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_035",
    "cat": "手枪",
    "type": ".38(9mm)左轮手枪",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_036",
    "cat": "手枪",
    "type": ".38(9mm)自动手枪",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "8",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_037",
    "cat": "手枪",
    "type": "贝瑞塔 M9",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "15",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_038",
    "cat": "手枪",
    "type": "9mm 格洛克 17",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "17",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_039",
    "cat": "手枪",
    "type": "9mm 鲁格 P08",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "8",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_040",
    "cat": "手枪",
    "type": "(罕见).41(10.4mm) 左轮手枪",
    "skill": "手枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "8",
    "malf": "100",
    "era": "1920s,罕见"
  },
  {
    "id": "w_041",
    "cat": "手枪",
    "type": ".44(11.2mm) 马格南左轮手枪",
    "skill": "手枪",
    "dmg": "1D10+1D4+2",
    "expr": "1d10+1d4+2",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_042",
    "cat": "手枪",
    "type": ".45(11.43mm) 左轮手枪",
    "skill": "手枪",
    "dmg": "1D10+2",
    "expr": "1d10+2",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "6",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_043",
    "cat": "手枪",
    "type": ".45(11.43mm) 自动手枪",
    "skill": "手枪",
    "dmg": "1D10+2",
    "expr": "1d10+2",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "7",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_044",
    "cat": "手枪",
    "type": "IMI 沙漠之鹰",
    "skill": "手枪",
    "dmg": "1D10+1D6+3",
    "expr": "1d10+1d6+3",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)",
    "ammo": "7",
    "malf": "94",
    "era": "现代"
  },
  {
    "id": "w_045",
    "cat": "步枪",
    "type": "(罕见).58 (14.7mm)1855 年式春田步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "1D10+4",
    "expr": "1d10+4",
    "dbMode": "none",
    "range": "60",
    "impale": "√",
    "rof": "1/4",
    "ammo": "1",
    "malf": "95",
    "era": "罕见"
  },
  {
    "id": "w_046",
    "cat": "步枪",
    "type": ".22 (5.6mm)栓式枪机步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "1D6+1",
    "expr": "1d6+1",
    "dbMode": "none",
    "range": "30",
    "impale": "√",
    "rof": "1",
    "ammo": "6",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_047",
    "cat": "步枪",
    "type": ".30 (7.62mm)杠杆式枪机步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "50",
    "impale": "√",
    "rof": "1",
    "ammo": "6",
    "malf": "98",
    "era": "1920s,现代"
  },
  {
    "id": "w_048",
    "cat": "步枪",
    "type": ".45 马提尼·亨利步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "1D8+1D6+3",
    "expr": "1d8+1d6+3",
    "dbMode": "none",
    "range": "80",
    "impale": "√",
    "rof": "1/3",
    "ammo": "1",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_049",
    "cat": "步枪",
    "type": "莫兰上校的气动步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+1",
    "expr": "2d6+1",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1/3",
    "ammo": "1",
    "malf": "88",
    "era": "1920s"
  },
  {
    "id": "w_050",
    "cat": "步枪",
    "type": "加兰德M1、M2步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1",
    "ammo": "8",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_051",
    "cat": "步枪",
    "type": "SKS 半自动步枪(56 半)",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+1",
    "expr": "2d6+1",
    "dbMode": "none",
    "range": "90",
    "impale": "√",
    "rof": "1(2)",
    "ammo": "10",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_052",
    "cat": "步枪",
    "type": ".303 (7.7mm) 李·恩菲尔德",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1",
    "ammo": "5",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_053",
    "cat": "步枪",
    "type": ".30——06 (7.62mm) 栓式枪机步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1",
    "ammo": "5",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_054",
    "cat": "步枪",
    "type": ".30——06 (7.62mm) 半自动步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1",
    "ammo": "5",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_055",
    "cat": "步枪",
    "type": ".444 (11.28mm) 马林步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D8+4",
    "expr": "2d8+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1",
    "ammo": "5",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_056",
    "cat": "霰弹枪",
    "type": "猎象枪(双管)",
    "skill": "步枪/霰弹枪",
    "dmg": "3D6+4",
    "expr": "3d6+4",
    "dbMode": "none",
    "range": "100",
    "impale": "√",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_057",
    "cat": "霰弹枪",
    "type": "20 号霰弹枪(双管)",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6/1D6/1D3",
    "expr": "2d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_058",
    "cat": "霰弹枪",
    "type": "16 号霰弹枪(双管)",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+2/1D6+1/1D4",
    "expr": "2d6+2",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_059",
    "cat": "霰弹枪",
    "type": "12 号霰弹枪(双管)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/2D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_060",
    "cat": "霰弹枪",
    "type": "12 号霰弹枪(泵动)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/2D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1",
    "ammo": "5",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_061",
    "cat": "霰弹枪",
    "type": "12 号霰弹枪(半自动)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/2D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1(2)",
    "ammo": "5",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_062",
    "cat": "霰弹枪",
    "type": "12 号霰弹枪(双管,锯短)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "5/10",
    "impale": "×",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_063",
    "cat": "霰弹枪",
    "type": "(罕见)10 号霰弹枪(双管)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6+2/2D6+1/1D4",
    "expr": "4d6+2",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1 or 2",
    "ammo": "2",
    "malf": "100",
    "era": "1920s，罕见"
  },
  {
    "id": "w_064",
    "cat": "霰弹枪",
    "type": "12 号贝里尼 M3(折叠式枪托)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/2D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1(2)",
    "ammo": "7",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_065",
    "cat": "霰弹枪",
    "type": "12 号 SPAS (折叠式枪托)",
    "skill": "步枪/霰弹枪",
    "dmg": "4D6/2D6/1D6",
    "expr": "4d6",
    "dbMode": "none",
    "range": "10/20/50",
    "impale": "×",
    "rof": "1",
    "ammo": "8",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_066",
    "cat": "突击步枪",
    "type": "AK-47 或 AKM",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+1",
    "expr": "2d6+1",
    "dbMode": "none",
    "range": "100",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "30",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_067",
    "cat": "突击步枪",
    "type": "AK-74",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+1",
    "expr": "2d6+1",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "30",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_068",
    "cat": "突击步枪",
    "type": "巴雷特M82",
    "skill": "步枪/霰弹枪",
    "dmg": "2D10+1D8+6",
    "expr": "2d10+1d8+6",
    "dbMode": "none",
    "range": "250",
    "impale": "√",
    "rof": "1",
    "ammo": "11",
    "malf": "96",
    "era": "现代"
  },
  {
    "id": "w_069",
    "cat": "突击步枪",
    "type": "FN FAL",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1(2)or3连射",
    "ammo": "20",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_070",
    "cat": "突击步枪",
    "type": "加利尔突击步枪",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1(2)or连射",
    "ammo": "20",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_071",
    "cat": "突击步枪",
    "type": "M16A2",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1(2)or3连射",
    "ammo": "30",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_072",
    "cat": "突击步枪",
    "type": "M4",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "90",
    "impale": "√",
    "rof": "1or3连射",
    "ammo": "30",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_073",
    "cat": "突击步枪",
    "type": "斯泰尔 AUG",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "30",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_074",
    "cat": "突击步枪",
    "type": "贝雷塔 M70/90",
    "skill": "步枪/霰弹枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1or全自动",
    "ammo": "30",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_075",
    "cat": "冲锋枪",
    "type": "MP18I/MP28II",
    "skill": "冲锋枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "20/30/32",
    "malf": "96",
    "era": "1920s"
  },
  {
    "id": "w_076",
    "cat": "冲锋枪",
    "type": "MP5",
    "skill": "冲锋枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "15/30",
    "malf": "97",
    "era": "现代"
  },
  {
    "id": "w_077",
    "cat": "冲锋枪",
    "type": "MAC-11",
    "skill": "冲锋枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)or全自动",
    "ammo": "32",
    "malf": "96",
    "era": "现代"
  },
  {
    "id": "w_078",
    "cat": "冲锋枪",
    "type": "蝎式冲锋枪",
    "skill": "冲锋枪",
    "dmg": "1D8",
    "expr": "1d8",
    "dbMode": "none",
    "range": "15",
    "impale": "√",
    "rof": "1(3)or全自动",
    "ammo": "20",
    "malf": "96",
    "era": "现代"
  },
  {
    "id": "w_079",
    "cat": "冲锋枪",
    "type": "汤普森冲锋枪",
    "skill": "冲锋枪",
    "dmg": "1D10+2",
    "expr": "1d10+2",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1or全自动",
    "ammo": "20/30/50",
    "malf": "96",
    "era": "1920s"
  },
  {
    "id": "w_080",
    "cat": "冲锋枪",
    "type": "乌兹微型冲锋枪",
    "skill": "冲锋枪",
    "dmg": "1D10",
    "expr": "1d10",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "32",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_081",
    "cat": "机枪",
    "type": "(罕见)1882 年式加特林",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "100",
    "impale": "√",
    "rof": "全自动",
    "ammo": "200",
    "malf": "96",
    "era": "1920s，罕见"
  },
  {
    "id": "w_082",
    "cat": "机枪",
    "type": "M1918 式勃朗宁自动步枪",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "90",
    "impale": "√",
    "rof": "1(2)or全自动",
    "ammo": "20",
    "malf": "100",
    "era": "1920s"
  },
  {
    "id": "w_083",
    "cat": "机枪",
    "type": "勃朗宁 M1917A1(7.62mm)",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "150",
    "impale": "√",
    "rof": "全自动",
    "ammo": "250",
    "malf": "96",
    "era": "1920s"
  },
  {
    "id": "w_084",
    "cat": "机枪",
    "type": "布伦轻机枪",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "1or全自动",
    "ammo": "30/100",
    "malf": "96",
    "era": "1920s"
  },
  {
    "id": "w_085",
    "cat": "机枪",
    "type": "路易斯Ⅰ型机枪",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "全自动",
    "ammo": "27/97",
    "malf": "96",
    "era": "1920s"
  },
  {
    "id": "w_086",
    "cat": "机枪",
    "type": "GE M134 式 7.62mm 速射机枪",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "200",
    "impale": "√",
    "rof": "全自动",
    "ammo": "4000",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_087",
    "cat": "机枪",
    "type": "FN 米尼米(5.56mm)，弹夹/弹带",
    "skill": "机枪",
    "dmg": "2D6",
    "expr": "2d6",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "全自动",
    "ammo": "30/200",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_088",
    "cat": "机枪",
    "type": "维克斯.303 机枪",
    "skill": "机枪",
    "dmg": "2D6+4",
    "expr": "2d6+4",
    "dbMode": "none",
    "range": "110",
    "impale": "√",
    "rof": "全自动",
    "ammo": "250",
    "malf": "99",
    "era": "1920s"
  },
  {
    "id": "w_089",
    "cat": "特殊武器",
    "type": "莫洛托夫燃烧瓶",
    "skill": "投掷",
    "dmg": "2D6+燃烧",
    "expr": "2d6",
    "dbMode": "none",
    "range": "STR码",
    "impale": "√",
    "rof": "1/2",
    "ammo": "一次性",
    "malf": "95",
    "era": "1920s,现代"
  },
  {
    "id": "w_090",
    "cat": "特殊武器",
    "type": "信号枪(信号弹枪)",
    "skill": "手枪",
    "dmg": "1D10+1D3+燃烧",
    "expr": "1d10+1d3",
    "dbMode": "none",
    "range": "10",
    "impale": "√",
    "rof": "1/2",
    "ammo": "1",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_091",
    "cat": "特殊武器",
    "type": "M79 40mm 榴弹发射器",
    "skill": "重武器",
    "dmg": "3D10/2码",
    "expr": "3d10",
    "dbMode": "none",
    "range": "20",
    "impale": "√",
    "rof": "1/3",
    "ammo": "1",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_092",
    "cat": "特殊武器",
    "type": "炸药棒",
    "skill": "投掷",
    "dmg": "4D10/3码",
    "expr": "4d10",
    "dbMode": "none",
    "range": "STR英尺",
    "impale": "√",
    "rof": "1/2",
    "ammo": "一次性",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_093",
    "cat": "特殊武器",
    "type": "雷管",
    "skill": "电气维修",
    "dmg": "2D10/1码",
    "expr": "2d10",
    "dbMode": "none",
    "range": "N/A",
    "impale": "√",
    "rof": "N/A",
    "ammo": "一次性",
    "malf": "100",
    "era": "1920s,现代"
  },
  {
    "id": "w_094",
    "cat": "特殊武器",
    "type": "爆破筒",
    "skill": "爆破",
    "dmg": "1D10/3码",
    "expr": "1d10",
    "dbMode": "none",
    "range": "就地",
    "impale": "√",
    "rof": "一次使用",
    "ammo": "一次性",
    "malf": "95",
    "era": "1920s,现代"
  },
  {
    "id": "w_095",
    "cat": "特殊武器",
    "type": "塑胶炸弹(C4) 100克",
    "skill": "爆破",
    "dmg": "6D10/3码",
    "expr": "6d10",
    "dbMode": "none",
    "range": "就地",
    "impale": "√",
    "rof": "一次使用",
    "ammo": "一次性",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_096",
    "cat": "特殊武器",
    "type": "手榴弹",
    "skill": "投掷",
    "dmg": "4D10/3码",
    "expr": "4d10",
    "dbMode": "none",
    "range": "STR英尺",
    "impale": "√",
    "rof": "1/2",
    "ammo": "一次性",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_097",
    "cat": "特殊武器",
    "type": "81mm迫击炮",
    "skill": "炮术",
    "dmg": "6D10/6码",
    "expr": "6d10",
    "dbMode": "none",
    "range": "500码",
    "impale": "√",
    "rof": "2",
    "ammo": "独立装弹",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_098",
    "cat": "特殊武器",
    "type": "75mm野战火炮",
    "skill": "炮术",
    "dmg": "10D10/2码",
    "expr": "10d10",
    "dbMode": "none",
    "range": "500码",
    "impale": "√",
    "rof": "1/4",
    "ammo": "独立装弹",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_099",
    "cat": "特殊武器",
    "type": "120mm坦克炮(稳定)",
    "skill": "炮术",
    "dmg": "10D10/2码",
    "expr": "10d10",
    "dbMode": "none",
    "range": "2000码",
    "impale": "√",
    "rof": "1",
    "ammo": "独立装弹",
    "malf": "100",
    "era": "现代"
  },
  {
    "id": "w_100",
    "cat": "特殊武器",
    "type": "5英寸舰载炮(稳定)",
    "skill": "炮术",
    "dmg": "15D10/4码",
    "expr": "15d10",
    "dbMode": "none",
    "range": "3000码",
    "impale": "√",
    "rof": "1",
    "ammo": "自动上弹",
    "malf": "98",
    "era": "现代"
  },
  {
    "id": "w_101",
    "cat": "特殊武器",
    "type": "反步兵地雷",
    "skill": "爆破",
    "dmg": "4D10/5码",
    "expr": "4d10",
    "dbMode": "none",
    "range": "就地",
    "impale": "√",
    "rof": "布置",
    "ammo": "一次性",
    "malf": "99",
    "era": "1920s,现代"
  },
  {
    "id": "w_102",
    "cat": "特殊武器",
    "type": "阔剑地雷",
    "skill": "爆破",
    "dmg": "6D6/20码",
    "expr": "6d6",
    "dbMode": "none",
    "range": "就地",
    "impale": "√",
    "rof": "布置",
    "ammo": "一次性",
    "malf": "99",
    "era": "现代"
  },
  {
    "id": "w_103",
    "cat": "特殊武器",
    "type": "火焰喷射器",
    "skill": "喷射器",
    "dmg": "2D6+燃烧",
    "expr": "2d6",
    "dbMode": "none",
    "range": "25码",
    "impale": "√",
    "rof": "1",
    "ammo": "至少10",
    "malf": "93",
    "era": "1920s,现代"
  },
  {
    "id": "w_104",
    "cat": "特殊武器",
    "type": "M72 式单发轻型反坦克炮",
    "skill": "重武器",
    "dmg": "8d10/1码",
    "expr": "8d10",
    "dbMode": "none",
    "range": "150码",
    "impale": "√",
    "rof": "1",
    "ammo": "1",
    "malf": "98",
    "era": "现代"
  }
];

  var OCCUPATIONS = [
  {
    "id": 2,
    "name": "会计师",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "会计，法律，图书馆，聆听，说服，侦查，任意其他两项个人或时代特长。"
  },
  {
    "id": 3,
    "name": "杂技演员",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋敏捷×2",
    "skills": "攀爬，闪避，跳跃，投掷，侦查，游泳，任意两项其他个人或时代特长。"
  },
  {
    "id": 4,
    "name": "演员-戏剧演员",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演），乔装，格斗，历史，两项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 5,
    "name": "演员-电影演员",
    "crMin": 20,
    "crMax": 90,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演），乔装，汽车驾驶，两项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长（如骑乘或格斗）。"
  },
  {
    "id": 6,
    "name": "事务所侦探/保安",
    "crMin": 20,
    "crMax": 45,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "一项社交技能（取悦、话术、恐吓、说服），格斗（斗殴），射击，法律，图书馆，心理学，潜行，追踪。"
  },
  {
    "id": 7,
    "name": "精神病医生（古典）",
    "crMin": 10,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "法律，聆听，医学，外语，精神分析，心理学，科学（生物学，化学）。"
  },
  {
    "id": 8,
    "name": "动物训练师",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "跳跃，聆听，自然，心理学，科学（动物学），潜行，追踪，任意一项其他个人或时代特长。"
  },
  {
    "id": 9,
    "name": "文物学家（原作向）",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "估价，技艺（任一），历史，图书馆，外语，一项社交技能（取悦、话术、恐吓、说服），侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 10,
    "name": "古董商",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "会计，估价，汽车驾驶，两项社交技能（取悦、话术、恐吓、说服），历史，图书馆，导航。"
  },
  {
    "id": 11,
    "name": "考古学家（原作向）",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "估价，考古，历史，外语，图书馆，侦查，机械维修，导航或科学（任一：如化学、物理、地理等）。"
  },
  {
    "id": 12,
    "name": "建筑师",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "会计，技艺（技术制图），法律，母语，计算机或图书馆，说服，心理学，科学（数学）。"
  },
  {
    "id": 13,
    "name": "艺术家",
    "crMin": 9,
    "crMax": 50,
    "formula": "教育×2＋敏捷或意志×2",
    "skills": "技艺（任一），历史或自然，一项社交技能（取悦、话术、恐吓、说服），外语，心理学，侦查，任意两项其他个人或时代特长。"
  },
  {
    "id": 14,
    "name": "精神病院看护",
    "crMin": 8,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "闪避，格斗（斗殴），急救，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，潜行。"
  },
  {
    "id": 15,
    "name": "运动员",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，跳跃，格斗（斗殴），骑乘，一项社交技能（取悦、话术、恐吓、说服），游泳，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 16,
    "name": "作家（原作向）",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "技艺（文学），历史，图书馆，自然或神秘学，外语，母语，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 17,
    "name": "酒保",
    "crMin": 8,
    "crMax": 25,
    "formula": "教育×2＋外貌×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），格斗（斗殴），聆听，心理学，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 18,
    "name": "猎人",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "射击，聆听或侦查，自然，导航，外语或生存（任一），科学（生物学或植物学），潜行，追踪。"
  },
  {
    "id": 19,
    "name": "书商",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "会计，估价，汽车驾驶，历史，图书馆，母语，外语，一项社交技能（取悦、话术、恐吓、说服）。"
  },
  {
    "id": 20,
    "name": "赏金猎人",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "汽车驾驶，电子学或电气维修，格斗或射击，一项社交技能（取悦、话术、恐吓、说服），法律，心理学，追踪，潜行。"
  },
  {
    "id": 21,
    "name": "拳击手/摔跤手",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×2＋力量×2",
    "skills": "闪避，格斗（斗殴），恐吓，跳跃，心理学，侦查，任意两项其他个人或时代特长。"
  },
  {
    "id": 22,
    "name": "管家/男仆/女仆",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "会计或估价，技艺（任一：如烹饪、裁缝、理发），急救，聆听，外语，心理学，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 23,
    "name": "神职人员",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，历史，图书馆，聆听，外语，一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他技能。"
  },
  {
    "id": 24,
    "name": "程序员/电子工程师（现代）",
    "crMin": 10,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "计算机，电气维修，电子学、图书馆，科学（数学），侦查，任意两项其他个人或时代特长。"
  },
  {
    "id": 25,
    "name": "黑客/骇客（现代）",
    "crMin": 10,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "计算机，电气维修，电子学，图书馆，侦查，一项社交技能（取悦、话术、恐吓、说服），任意两项其他技能。"
  },
  {
    "id": 26,
    "name": "牛仔",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "闪避，格斗或射击，急救或自然，跳跃，骑乘，生存（任一），投掷，追踪。"
  },
  {
    "id": 27,
    "name": "工匠",
    "crMin": 10,
    "crMax": 10,
    "formula": "教育×2＋敏捷×2",
    "skills": "会计，技艺（任二），机械维修，自然，侦查，任意两项其他个人或时代特长。"
  },
  {
    "id": 28,
    "name": "罪犯-刺客",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "乔装，电气维修，格斗，射击，锁匠，机械维修，潜行，心理学。"
  },
  {
    "id": 29,
    "name": "罪犯-银行劫匪",
    "crMin": 5,
    "crMax": 75,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "汽车驾驶，电气维修或机械维修，格斗，射击，恐吓，锁匠，操作重型机械，任意一项其他个人或时代特长。"
  },
  {
    "id": 30,
    "name": "罪犯-打手/暴徒",
    "crMin": 5,
    "crMax": 30,
    "formula": "教育×2＋力量×2",
    "skills": "汽车驾驶，格斗，射击，两项社交技能（取悦、话术、恐吓、说服），心理学，潜行，侦查。"
  },
  {
    "id": 31,
    "name": "罪犯-窃贼",
    "crMin": 5,
    "crMax": 40,
    "formula": "教育×2＋敏捷×2",
    "skills": "估价，攀爬，电气维修或机械维修，聆听，锁匠，妙手，潜行，侦查。"
  },
  {
    "id": 32,
    "name": "罪犯-欺诈师",
    "crMin": 10,
    "crMax": 65,
    "formula": "教育×2＋外貌×2",
    "skills": "估价，技艺（表演），法律或外语，聆听，两项社交技能（取悦、话术、恐吓、说服），心理学，妙手。"
  },
  {
    "id": 33,
    "name": "罪犯-独行罪犯",
    "crMin": 5,
    "crMax": 65,
    "formula": "教育×2＋敏捷或外貌×2",
    "skills": "技艺（表演）或乔装，估价，一项社交技能（取悦、话术、恐吓、说服），格斗或射击，锁匠或机械维修，潜行，心理学，侦查。"
  },
  {
    "id": 34,
    "name": "罪犯-女飞贼（古典）",
    "crMin": 10,
    "crMax": 80,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（任意），两项社交技能（取悦、话术、恐吓、说服），格斗（斗殴）或射击（手枪），汽车驾驶，聆听，潜行，任意一项其他个人或时代特长。"
  },
  {
    "id": 35,
    "name": "罪犯-赃物贩子",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×2＋外貌×2",
    "skills": "会计，估价，技艺（伪造），历史，一项社交技能（取悦、话术、恐吓、说服），图书馆，侦查，任意一项其他技能。"
  },
  {
    "id": 36,
    "name": "罪犯-赝造者",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，估价，技艺（伪造），历史，图书馆，侦查，妙手，任意一项其他个人或时代特长（如计算机）。"
  },
  {
    "id": 37,
    "name": "罪犯-走私者",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "射击，聆听，导航，一项社交技能（取悦、话术、恐吓、说服），汽车驾驶或驾驶（飞行器或船），心理学，妙手，侦查。"
  },
  {
    "id": 38,
    "name": "罪犯-混混",
    "crMin": 3,
    "crMax": 10,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，一项社交技能（取悦、话术、恐吓、说服），格斗，射击，跳跃，妙手，潜行，投掷。"
  },
  {
    "id": 39,
    "name": "教团首领",
    "crMin": 30,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），神秘学，心理学，侦查，任意其他两项其他个人特长。"
  },
  {
    "id": 40,
    "name": "除魅师（现代）",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "两项社交技能（取悦、话术、恐吓、说服），汽车驾驶，格斗（斗殴）或射击，历史，神秘学，心理学，潜行。※经KP允许 可用催眠替换其中一项。"
  },
  {
    "id": 41,
    "name": "设计师",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，技艺（摄影），技艺（任一），计算机或图书馆，机械维修，心理学，侦查，任意一项其他个人特长。"
  },
  {
    "id": 42,
    "name": "业余艺术爱好者（原作向）",
    "crMin": 50,
    "crMax": 99,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（任一），射击，外语，骑乘，一项社交技能（取悦、话术、恐吓、说服），任意三项其他个人或时代特长。"
  },
  {
    "id": 43,
    "name": "潜水员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷×2",
    "skills": "潜水，急救，机械维修，驾驶（船），科学（生物），侦查，游泳，任意一项其他个人或时代特长。"
  },
  {
    "id": 44,
    "name": "医生（原作向）",
    "crMin": 30,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "急救、医学、外语（拉丁文）、心理学、科学（生物学，制药），任两种其他学术或个人特长。"
  },
  {
    "id": 45,
    "name": "流浪者",
    "crMin": 0,
    "crMax": 5,
    "formula": "教育×2＋外貌或敏捷或力量×2",
    "skills": "攀爬，跳跃，聆听，导航，一项社交技能（取悦、话术、恐吓、说服），潜行，任意两项其他个人或时代特长。"
  },
  {
    "id": 46,
    "name": "司机-私人司机",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×2＋敏捷×2",
    "skills": "汽车驾驶，两项社交技能（取悦、话术、恐吓、说服），聆听，机械维修，导航，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 47,
    "name": "司机-司机",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "会计，汽车驾驶，聆听，一项社交技能（取悦、话术、恐吓、说服），机械维修，导航，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 48,
    "name": "司机-出租车司机",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷×2",
    "skills": "会计，汽车驾驶，电气维修，话术，机械维修，导航，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 49,
    "name": "编辑",
    "crMin": 10,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "会计，历史，母语，两项社交技能（取悦、话术、恐吓、说服），心理学，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 50,
    "name": "政府官员",
    "crMin": 50,
    "crMax": 90,
    "formula": "教育×2＋外貌×2",
    "skills": "取悦，历史，恐吓，话术，聆听，母语，说服，心理学。"
  },
  {
    "id": 51,
    "name": "工程师",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "技艺（技术制图），电气维修，图书馆，机械维修，操作重型机械，科学（工程学，物理），任意一项其他个人或时代特长。"
  },
  {
    "id": 52,
    "name": "艺人",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演类，如表演、演唱、喜剧等），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 53,
    "name": "探险家（古典）",
    "crMin": 55,
    "crMax": 80,
    "formula": "教育×2＋外貌或敏捷或力量×2",
    "skills": "攀爬或游泳，射击，历史，跳跃，自然，导航，外语，生存。"
  },
  {
    "id": 54,
    "name": "农民",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "技艺（耕作），汽车驾驶（或运货马车），一项社交技能（取悦、话术、恐吓、说服），机械维修，自然，操作重型机械，追踪，任意一项其他个人或时代特长"
  },
  {
    "id": 55,
    "name": "联邦探员",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "汽车驾驶，格斗（斗殴），射击，法律，说服，潜行，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 56,
    "name": "消防员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，闪避，汽车驾驶，急救，跳跃，机械维修，操作重型机械，投掷。"
  },
  {
    "id": 57,
    "name": "驻外记者",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "历史，外语，母语，聆听，两项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 58,
    "name": "法医",
    "crMin": 40,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "外语（拉丁文），图书馆，医学，说服，科学（生物学，鉴证，制药），侦查。"
  },
  {
    "id": 59,
    "name": "赌徒",
    "crMin": 8,
    "crMax": 50,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "会计，技艺（表演），两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，妙手，侦查。"
  },
  {
    "id": 60,
    "name": "黑帮-黑帮老大",
    "crMin": 60,
    "crMax": 95,
    "formula": "教育×2＋外貌×2",
    "skills": "格斗，射击，法律，聆听，两项社交技能（取悦、话术、恐吓、说服），心理学，侦查。"
  },
  {
    "id": 61,
    "name": "黑帮-马仔",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "汽车驾驶，格斗，射击，两项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 62,
    "name": "绅士/淑女",
    "crMin": 40,
    "crMax": 90,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（任一），两项社交技能（取悦、话术、恐吓、说服），射击（步枪/霰弹枪），历史，外语（任一），导航，骑乘。"
  },
  {
    "id": 63,
    "name": "游民",
    "crMin": 0,
    "crMax": 5,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "技艺（任一），攀爬，跳跃，聆听，锁匠或妙手，导航，潜行，任意一项其他个人或时代特长。"
  },
  {
    "id": 64,
    "name": "勤杂护工",
    "crMin": 6,
    "crMax": 15,
    "formula": "教育×2＋力量×2",
    "skills": "电气维修，一项社交技能（取悦、话术、恐吓、说服），格斗（斗殴），急救，聆听，机械维修，心理学，潜行。"
  },
  {
    "id": 65,
    "name": "记者(原作向)-调查记者",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "技艺（艺术或摄影），一项社交技能（取悦、话术、恐吓、说服），历史，图书馆，母语，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 66,
    "name": "记者(原作向)-通讯记者",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "技艺（表演），历史，聆听，母语，一项社交技能（取悦、话术、恐吓、说服），心理学，潜行，侦查。"
  },
  {
    "id": 67,
    "name": "法官",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "历史，恐吓，法律，图书馆，聆听，母语，说服，心理学。"
  },
  {
    "id": 68,
    "name": "实验室助理",
    "crMin": 10,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "计算机或图书馆，电气维修，外语，科学（化学和任意两项），侦查，任意一项其他个人特长。"
  },
  {
    "id": 69,
    "name": "工人-非熟练工人",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "汽车驾驶，电气维修，格斗，急救，机械维修，操作重型机械，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 70,
    "name": "工人-伐木工",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，闪避，格斗（链锯），急救，跳跃，机械维修，自然或科学（生物学或植物学），投掷。"
  },
  {
    "id": 71,
    "name": "工人-矿工",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，科学（地质），跳跃，机械维修，操作重型机械，潜行，侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 72,
    "name": "律师",
    "crMin": 30,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "会计，法律，图书馆，两项社交技能（取悦、话术、恐吓、说服），心理学，两项其他技能。"
  },
  {
    "id": 73,
    "name": "图书馆管理员（原作向）",
    "crMin": 9,
    "crMax": 35,
    "formula": "教育×4",
    "skills": "会计，图书馆，外语，母语，任意四项其他个人特长或专业书籍主题。"
  },
  {
    "id": 74,
    "name": "技师",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "技艺（木工、焊接、管道工等），攀爬，汽车驾驶，电气维修，机械维修，操作重型机械，任意两项其他个人或时代或技术特长。"
  },
  {
    "id": 75,
    "name": "军官",
    "crMin": 20,
    "crMax": 70,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "会计，射击，导航，急救，两项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 76,
    "name": "传教士",
    "crMin": 0,
    "crMax": 30,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（任一），急救，机械维修，医学，自然，一项社交技能（取悦、话术、恐吓、说服），任意两项其他个人或时代特长。"
  },
  {
    "id": 77,
    "name": "登山家",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，急救，跳跃，聆听，导航，外语，生存（阿尔卑斯或类似），追踪。"
  },
  {
    "id": 78,
    "name": "博物馆管理员",
    "crMin": 10,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "会计，估价，考古，历史，图书馆，神秘学，外语，侦查。"
  },
  {
    "id": 79,
    "name": "音乐家",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋意志或敏捷×2",
    "skills": "技艺（乐器），一项社交技能（取悦、话术、恐吓、说服），聆听，心理学，四项其他技能。"
  },
  {
    "id": 80,
    "name": "护士",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "急救，聆听，医学，一项社交技能（取悦、话术、恐吓、说服），心理学，科学（生物学，化学），侦查。"
  },
  {
    "id": 81,
    "name": "神秘学家",
    "crMin": 9,
    "crMax": 65,
    "formula": "教育×4",
    "skills": "人类学，历史，图书馆，一项社交技能（取悦、话术、恐吓、说服），神秘学，外语，科学（天文），任意一项其他个人或时代特长 ※经KP允许 可以包含克苏鲁神话"
  },
  {
    "id": 82,
    "name": "旅行家",
    "crMin": 5,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "射击，急救，聆听，自然，导航，侦查，生存（任一），追踪。"
  },
  {
    "id": 83,
    "name": "超心理学家",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "人类学，技艺（摄影），历史，图书馆，神秘学，外语，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 84,
    "name": "药剂师",
    "crMin": 35,
    "crMax": 75,
    "formula": "教育×4",
    "skills": "会计，急救，外语（拉丁文），图书馆，一项社交技能（取悦、话术、恐吓、说服），心理学，科学（制药，化学）。"
  },
  {
    "id": 85,
    "name": "摄影师-摄影师",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "技艺（摄影），一项社交技能（取悦、话术、恐吓、说服），心理学，科学（化学），潜行，侦查，任意两项其他个人或时代特长。"
  },
  {
    "id": 86,
    "name": "摄影师-摄影记者",
    "crMin": 10,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "技艺（摄影），攀爬，一项社交技能（取悦、话术、恐吓、说服），外语，心理学，科学（化学），任意两项其他个人或时代特长。"
  },
  {
    "id": 87,
    "name": "飞行员-飞行员",
    "crMin": 20,
    "crMax": 70,
    "formula": "教育×2＋敏捷×2",
    "skills": "电气维修，机械维修，导航，操作重型机械，驾驶（飞行器），科学（天文），任意两项其他个人或时代特长。"
  },
  {
    "id": 88,
    "name": "飞行员-特技飞行员（古典）",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，电气维修，聆听，机械维修，导航，驾驶（飞行器），侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 89,
    "name": "警方(原作向)-警探",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "技艺（表演）或乔装，射击，法律，聆听，一项社交技能（取悦、话术、恐吓、说服），心理学，侦查，一项其他技能。"
  },
  {
    "id": 90,
    "name": "警方(原作向)-巡警",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "格斗（斗殴），射击，急救，一项社交技能（取悦、话术、恐吓、说服），法律，心理学，侦查和下面的一种个人特长：汽车驾驶或骑乘。"
  },
  {
    "id": 91,
    "name": "私家侦探",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "技艺（摄影），乔装，法律，图书馆，一项社交技能（取悦、话术、恐吓、说服），心理学，侦查，一项其他个人或时代特长（如计算机、锁匠、格斗、射击）。"
  },
  {
    "id": 92,
    "name": "教授（原作向）",
    "crMin": 20,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "图书馆，外语，母语，心理学，任意四项其他学术、时代或个人特长。"
  },
  {
    "id": 93,
    "name": "淘金客",
    "crMin": 0,
    "crMax": 10,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬、急救、历史、机械维修、导航、科学（地质），侦查，任意一项其他个人或时代特长。"
  },
  {
    "id": 94,
    "name": "性工作者",
    "crMin": 5,
    "crMax": 50,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（任一），两项社交技能（取悦、话术、恐吓、说服），闪避，心理学，妙手，潜行，任意一项其他个人或时代特长。"
  },
  {
    "id": 95,
    "name": "精神病学家",
    "crMin": 30,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "外语，聆听，医学，说服，精神分析，心理学，科学（生物学，化学）。"
  },
  {
    "id": 96,
    "name": "心理学家/精神分析学家",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "会计，图书馆，聆听，说服，精神分析，心理学，任意两项其他学术、个人或时代特长。"
  },
  {
    "id": 97,
    "name": "研究员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "历史，图书馆，一项社交技能（取悦、话术、恐吓、说服），外语，侦查，任意三项其他学术领域。"
  },
  {
    "id": 98,
    "name": "海员-军舰海员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "电工或机械维修，格斗，射击，急救，导航，驾驶（船），生存（海上），游泳。"
  },
  {
    "id": 99,
    "name": "海员-民船海员",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "急救，机械维修，自然，导航，一项社交技能（取悦、话术、恐吓、说服），驾驶（船），侦查，游泳。"
  },
  {
    "id": 100,
    "name": "推销员",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×2＋外貌×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），汽车驾驶，聆听，心理学，潜行或妙手，一项其他技能。"
  },
  {
    "id": 101,
    "name": "科学家",
    "crMin": 9,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "任意三项科学专业领域，计算机或图书馆，外语，母语，一项社交技能（取悦、话术、恐吓、说服），侦查。"
  },
  {
    "id": 102,
    "name": "秘书",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷或外貌×2",
    "skills": "会计，技艺（打字或速记），两项社交技能（取悦、话术、恐吓、说服），母语，图书馆或计算机，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 103,
    "name": "店老板",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），电气维修，聆听，机械维修，心理学，侦查。"
  },
  {
    "id": 104,
    "name": "士兵/海军陆战队士兵",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬或游泳，闪避，格斗，射击，潜行，生存，下面任选两项：急救、机械维修、外语。"
  },
  {
    "id": 105,
    "name": "间谍",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "技艺（表演）或乔装，射击，聆听，外语，一项社交技能（取悦、话术、恐吓、说服），心理学，妙手，潜行。"
  },
  {
    "id": 106,
    "name": "学生/实习生",
    "crMin": 5,
    "crMax": 10,
    "formula": "教育×4",
    "skills": "语言（母语或外语），图书馆，聆听，三个学习的专业，任意两项其他个人或时代特长。"
  },
  {
    "id": 107,
    "name": "替身演员",
    "crMin": 10,
    "crMax": 50,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，闪避，电气维修或机械维修，格斗，急救，跳跃，游泳，下面任选一项：潜水、汽车驾驶、驾驶（任一），骑乘。"
  },
  {
    "id": 108,
    "name": "部落成员",
    "crMin": 0,
    "crMax": 15,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，格斗或投掷，聆听，自然，神秘学，侦查，游泳，生存（任一）。"
  },
  {
    "id": 109,
    "name": "殡葬师",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "会计，汽车驾驶，一项社交技能（取悦、话术、恐吓、说服），历史，神秘学，心理学，科学（生物学，化学）。"
  },
  {
    "id": 110,
    "name": "工会活动家",
    "crMin": 5,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），格斗（斗殴），法律，聆听，操作重型机械，心理学。"
  },
  {
    "id": 111,
    "name": "服务生",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "会计，技艺（任一），闪避，聆听，两项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 112,
    "name": "白领工人-职员/主管",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×4",
    "skills": "会计，语言，法律，图书馆或计算机，聆听，一项社交技能（取悦、话术、恐吓、说服），任意两项其他个人或时代特长。"
  },
  {
    "id": 113,
    "name": "白领工人-中高层管理人员",
    "crMin": 20,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "会计，外语，法律，两项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 114,
    "name": "狂热者",
    "crMin": 0,
    "crMax": 30,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "历史，两项社交技能（取悦、话术、恐吓、说服），心理学，潜行，任意三项其他个人或时代特长。"
  },
  {
    "id": 115,
    "name": "饲养员",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "驯兽，会计，闪避，急救，自然，医学，科学（制药，动物学）。"
  },
  {
    "id": 116,
    "name": "大使",
    "crMin": 50,
    "crMax": 90,
    "formula": "教育×2＋外貌×2",
    "skills": "取悦，历史，恐吓，话术，聆听，母语，说服，心理学。(用一到两种外语取代前面两种技能)"
  },
  {
    "id": 117,
    "name": "运动员（游泳/潜水）",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，跳跃，格斗（斗殴），外语，一项社交技能（取悦、话术、恐吓、说服），游泳，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 118,
    "name": "运动员（高尔夫）",
    "crMin": 50,
    "crMax": 70,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，跳跃，格斗（斗殴），骑术，一项社交技能（取悦、话术、恐吓、说服），游泳，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 119,
    "name": "运动员（网球）",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "跳跃，格斗（斗殴），闪避，一项社交技能（取悦、话术、恐吓、说服），心理学，侦察，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 120,
    "name": "运动员（田径）",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬，跳跃，格斗（斗殴），外语，一项社交技能（取悦、话术、恐吓、说服），闪避，投掷，任意一项其他个人或时代特长。"
  },
  {
    "id": 121,
    "name": "发言人",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "乔装，闪避，三项社交技能（取悦、话术、恐吓、说服），心理学，外语，任意一项其他个人或时代特长。"
  },
  {
    "id": 122,
    "name": "保释担保人",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），法律，图书馆，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 123,
    "name": "神职人员(天主教牧师)",
    "crMin": 20,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "会计，母语，外语(拉丁文)，图书馆，神秘学，一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他技能。"
  },
  {
    "id": 124,
    "name": "神职人员(新教牧师)",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，历史，图书馆，聆听，外语，一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他技能。"
  },
  {
    "id": 125,
    "name": "神职人员(犹太教拉比)",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "母语，外语（希伯来语），历史，图书馆，神秘学，一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他技能。"
  },
  {
    "id": 126,
    "name": "专栏作家",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "乔装，一项社交技能（取悦、话术、恐吓、说服），历史或图书馆，母语，外语，心理学，潜行。"
  },
  {
    "id": 127,
    "name": "社会主义者/激进主义者",
    "crMin": 0,
    "crMax": 30,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "格斗（斗殴），两项社交技能（取悦、话术、恐吓、说服），射击（手枪），外语，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 128,
    "name": "撰稿人",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "母语，艺术（文学），两项社交技能（取悦、话术、恐吓、说服），历史，图书馆，聆听，心理学。"
  },
  {
    "id": 129,
    "name": "罪犯（赌博庄家）",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×2＋敏捷或外貌×2",
    "skills": "会计,两项社交技能（取悦、话术、恐吓、说服）,心理学，侦察，妙手，任意一项其他个人或时代特长。"
  },
  {
    "id": 130,
    "name": "罪犯（放高利贷者）",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×2＋敏捷或外貌×2",
    "skills": "会计，估价，两项社交技能（取悦、话术、恐吓、说服）,心理学，侦察，任意两项其他个人或时代特长。"
  },
  {
    "id": 131,
    "name": "罪犯（扒手）",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷×2",
    "skills": "乔装，一项社交技能（取悦、话术、恐吓、说服）,潜行，聆听，心理学，侦察，妙手，任意一项其他个人或时代特长。"
  },
  {
    "id": 132,
    "name": "罪犯（地下钱庄）",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "会计，法律，图书馆，聆听，说服，侦察，任意其他两项个人或时代特长。"
  },
  {
    "id": 133,
    "name": "罪犯（黑律师）",
    "crMin": 30,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "会计，法律，图书馆，两项社交技能（取悦、话术、恐吓、说服），心理学，两项其他技能。"
  },
  {
    "id": 134,
    "name": "牙医",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "急救、医学、外语（拉丁文）、心理学、科学（生物学，制药），任两种其他学术或个人特长。"
  },
  {
    "id": 135,
    "name": "外科医生/内科医生",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "急救、医学、外语（拉丁文）、心理学、科学（生物学，制药），任两种其他学术或个人特长。"
  },
  {
    "id": 136,
    "name": "整形医生",
    "crMin": 30,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "急救、医学、外语（拉丁文）、心理学、科学（生物学，制药），任两种其他学术或个人特长。"
  },
  {
    "id": 137,
    "name": "司机-公交司机",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×2＋敏捷×2",
    "skills": "会计，汽车驾驶，电气维修，机械维修，领航，一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 138,
    "name": "实地调研员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "会计，攀爬或跳跃，急救，图书馆，外语，一项社交技能（取悦、话术、恐吓、说服），两项研究领域相关技能。"
  },
  {
    "id": 139,
    "name": "电影摄制人员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋意志或敏捷×2",
    "skills": "艺术/工艺(任一,如摄影)，攀爬，汽车驾驶，电气维修，机械维修，一项社交技能（取悦、话术、恐吓、说服），任意两项其他个人或时代特长。"
  },
  {
    "id": 140,
    "name": "司法科学家",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "艺术（摄影），医学，法律，科学（化学，司法科学，药学），侦察，任意一项其他个人或时代特长。"
  },
  {
    "id": 141,
    "name": "运动经理",
    "crMin": 20,
    "crMax": 70,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "会计，格斗（斗殴），闪避，两项社交技能（取悦、话术、恐吓、说服），急救，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 142,
    "name": "商船队船员",
    "crMin": 20,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "人类学，攀爬，电气维修或机械维修，跳跃，操作重型机械，外语，生存（海上），任意一项其他个人或时代特长。"
  },
  {
    "id": 143,
    "name": "古典音乐家",
    "crMin": 30,
    "crMax": 30,
    "formula": "教育×2＋意志或敏捷×2",
    "skills": "会计，技艺（乐器），一项社交技能（取悦、话术、恐吓、说服），聆听，心理学，三项其他技能。"
  },
  {
    "id": 144,
    "name": "赛车手/ 赛艇手",
    "crMin": 70,
    "crMax": 70,
    "formula": "教育×2＋敏捷×2",
    "skills": "汽车驾驶，电气维修，机械维修，驾驶（船），心理学，侦察，任意两项其他个人或时代特长。"
  },
  {
    "id": 145,
    "name": "电台播音员",
    "crMin": 80,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "艺术（表演），母语，取悦，话术，说服，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 146,
    "name": "推销员（圣经推销员）",
    "crMin": 40,
    "crMax": 40,
    "formula": "教育×2＋外貌×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），汽车驾驶，聆听，心理学，潜行或妙手，一项其他技能。"
  },
  {
    "id": 147,
    "name": "推销员（旅行推销员）",
    "crMin": 30,
    "crMax": 30,
    "formula": "教育×2＋外貌×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），汽车驾驶，领航，聆听，心理学，一项其他技能。"
  },
  {
    "id": 148,
    "name": "小企业家",
    "crMin": 50,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），心理学，四项经营业务相关技能。"
  },
  {
    "id": 149,
    "name": "舞台工作人员",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "艺术/ 工艺（任一），母语，两项社交技能（取悦、话术、恐吓、说服），乔装，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 150,
    "name": "证券经纪人",
    "crMin": 60,
    "crMax": 90,
    "formula": "教育×4",
    "skills": "会计，估价，母语，两项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 151,
    "name": "勘测员",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，艺术（摄影），图书馆，博物学，领航，生存（任一），侦察，任意一项其他个人或时代特长。"
  },
  {
    "id": 152,
    "name": "电话接线员",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "母语，外语，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 153,
    "name": "星探",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），法律，心理学，侦察，任意两项其他个人或时代特长。"
  },
  {
    "id": 154,
    "name": "医疗技术员",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "艺术（摄影），电气维修，图书馆，机械维修，医学，科学（生物，化学，药学）。"
  },
  {
    "id": 155,
    "name": "队医",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "两项社交技能（取悦、话术、恐吓、说服），急救，医学，科学（药学），心理学，侦察，任意一项其他个人或时代特长。"
  },
  {
    "id": 156,
    "name": "寻宝猎人",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "估价，攀爬，汽车驾驶或驾驶（飞行器或船），电气维修或机械维修，历史，跳跃，一项社交技能（取悦、话术、恐吓、说服），侦察。"
  },
  {
    "id": 157,
    "name": "西部治安官",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "汽车驾驶，射击（任一），格斗（斗殴，鞭），法律，说服或心理学，骑术，追踪。"
  },
  {
    "id": 158,
    "name": "暴走族",
    "crMin": 5,
    "crMax": 10,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "格斗（斗殴），汽车驾驶，机械维修，话术，恐吓，任意三项其他个人或时代特长。"
  },
  {
    "id": 159,
    "name": "神职人员(和尚,尼姑)",
    "crMin": 5,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "艺术（书法），历史或图书馆，外语（汉语或梵语），学问（佛教），一项社交技能（取悦、话术、恐吓、说服），心理学，聆听，任意一项其他个人或时代特长。"
  },
  {
    "id": 160,
    "name": "神职人员(神官,巫女)",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "艺术（书法，另任一），图书馆，神秘学，学问（神道教），一项社交技能（取悦、话术、恐吓、说服），心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 161,
    "name": "风水师",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "艺术（任一），图书馆，神秘学，学问（道教），一项社交技能（取悦、话术、恐吓、说服），科学（天文，地质），任意一项其他个人或时代特长。"
  },
  {
    "id": 162,
    "name": "家传降妖人",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "格斗（斗殴），博物学，神秘学，学问（佛教或神道教），心理学，潜行，任意两项其他个人或时代特长。"
  },
  {
    "id": 163,
    "name": "高中生(教育60以下)",
    "crMin": 5,
    "crMax": 10,
    "formula": "教育×4",
    "skills": "攀爬、潜行、跳跃、图书馆、格斗（任一）、母语、科学（任一）或历史、外语（英语或其他）。"
  },
  {
    "id": 164,
    "name": "市子（盲人）",
    "crMin": 5,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "艺术（表演），聆听，学问（神道教），神秘学，历史，话术或说服，心理学，任意一项特长。※经KP同意，可以用「灵媒」技能代替一项自选技能。"
  },
  {
    "id": 165,
    "name": "言灵师/阴阳师",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×4",
    "skills": "艺术（书法，另任一），历史或图书馆，母语，学问（阴阳道），科学（天文），神秘学，任意一项其他个人或时代特长。"
  },
  {
    "id": 166,
    "name": "炼丹师",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "图书馆，医学，神秘学，科学（化学），博物学，学问（道教），外语（汉语），急救或精神分析。"
  },
  {
    "id": 167,
    "name": "外语教师",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "历史，聆听，母语，心理学，两项社交技能（取悦、话术、恐吓、说服），任意两项其他个人或时代特长。"
  },
  {
    "id": 168,
    "name": "非法移民",
    "crMin": 0,
    "crMax": 5,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "乔装，话术，聆听，侦察，潜行，妙手，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 169,
    "name": "相扑力士",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×2＋力量×2",
    "skills": "闪避，格斗（斗殴），恐吓，跳跃，心理学，侦察，任意两项其他个人或时代特长。"
  },
  {
    "id": 170,
    "name": "渔民",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "机械维修，操作重型机械，游泳，驾驶（船），科学（天文），领航，博物学，侦察。"
  },
  {
    "id": 171,
    "name": "心理治疗师",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "艺术（任一），两项社交技能（取悦、话术、恐吓、说服），法律，外语，心理学，精神分析，任意一项其他个人或时代特长。"
  },
  {
    "id": 172,
    "name": "女学生",
    "crMin": 5,
    "crMax": 10,
    "formula": "教育×4",
    "skills": "一项社交技能（取悦、话术、恐吓、说服），自行车驾驶，急救，聆听，艺术/ 工艺（任一），图书馆，格斗（矛）或射击（弓），外语（任一）。"
  },
  {
    "id": 173,
    "name": "寄居学生",
    "crMin": 5,
    "crMax": 10,
    "formula": "教育×4",
    "skills": "急救，会计，手艺（木匠），说服，图书馆，外语（任一），任意两项其他个人或时代特长。"
  },
  {
    "id": 174,
    "name": "动物辅助治疗师",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "聆听，心理学，精神分析，科学（动物学），跳跃，追踪，博物学，任意一项其他个人或时代特长。 跳跃，追踪，博物学，任意一项其他个人或时代特长。"
  },
  {
    "id": 175,
    "name": "急诊医生/救援队员",
    "crMin": 10,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "医学，急救，科学（化学），锁匠，机械维修，电气维修，攀爬，跳跃。"
  },
  {
    "id": 176,
    "name": "密医",
    "crMin": 10,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "医学，急救，会计，一项社交技能（取悦、话术、恐吓、说服），法律，科学（药学），外语，任意一项其他个人或时代特长。"
  },
  {
    "id": 177,
    "name": "科学搜查研究员",
    "crMin": 30,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "艺术（摄影），医学，法律，科学（化学，司法科学，药学），侦察，任意一项其他个人或时代特长。"
  },
  {
    "id": 178,
    "name": "山岳救援队员",
    "crMin": 10,
    "crMax": 50,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "急救，聆听，跳跃，追踪，攀爬，领航，生存（山地），外语。"
  },
  {
    "id": 179,
    "name": "舞者",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演类，如表演、演唱、喜剧等），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 180,
    "name": "服装设计师",
    "crMin": 20,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，技艺（摄影），技艺（任一），计算机或图书馆，乔装，心理学，侦察，任意一项其他个人特长。※可以通过成功的「侦察」检定，从对方的服饰判定其地位和收入等。"
  },
  {
    "id": 181,
    "name": "海上自卫队员",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×4",
    "skills": "电气维修或机械维修，格斗，射击，急救，领航，驾驶（船），生存（海上），游泳。"
  },
  {
    "id": 182,
    "name": "海警",
    "crMin": 20,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "急救，机械维修，博物学，领航，一项社交技能（取悦、话术、恐吓、说服），驾驶（船），侦察，游泳。"
  },
  {
    "id": 183,
    "name": "陆上自卫队员",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬或游泳，闪避，格斗，射击，潜行，生存，下面任选两项：急救、机械维修、外语。"
  },
  {
    "id": 184,
    "name": "私人军事公司成员",
    "crMin": 9,
    "crMax": 60,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬或游泳，闪避，格斗，射击，潜行，生存，下面任选两项：急救、机械维修、外语。"
  },
  {
    "id": 185,
    "name": "冒险家教授",
    "crMin": 55,
    "crMax": 80,
    "formula": "教育×2＋外貌或敏捷或力量×2",
    "skills": "攀爬或游泳，射击，历史，跳跃，博物学，领航，外语，生存。"
  },
  {
    "id": 186,
    "name": "评论家",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "乔装，一项社交技能（取悦、话术、恐吓、说服），历史或图书馆，母语，外语，心理学，潜行。"
  },
  {
    "id": 187,
    "name": "偶像",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演,歌唱,舞蹈），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 188,
    "name": "歌手",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（歌唱,舞蹈,乐器），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 189,
    "name": "搞笑艺人",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演,杂技,喜剧），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 190,
    "name": "运动员艺人",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×2＋敏捷×2",
    "skills": "攀爬，闪避，跳跃，投掷，侦察，游泳，任意两项其他个人或时代特长。"
  },
  {
    "id": 191,
    "name": "播音员",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "艺术（表演），母语，取悦，话术，说服，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 192,
    "name": "主持人",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "艺术（表演），母语，取悦，话术，说服，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 193,
    "name": "电视解说员",
    "crMin": 50,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "艺术（表演），母语，取悦，话术，说服，心理学，任意两项其他个人或时代特长。"
  },
  {
    "id": 194,
    "name": "网络明星",
    "crMin": 9,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "技艺（表演，歌唱，喜剧），乔装，两项社交技能（取悦、话术、恐吓、说服），聆听，心理学，计算机，电气维修。"
  },
  {
    "id": 195,
    "name": "经纪人",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "汽车驾驶、两项社交技能（取悦、话术、恐吓、说服），潜行，聆听，法律，任意两项其他个人或时代特长。"
  },
  {
    "id": 196,
    "name": "捉鬼人",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷×2",
    "skills": "神秘学，科学（物理，化学，生物），机械维修，艺术（摄影），电气维修，一项社交技能（取悦、话术、恐吓、说服）。"
  },
  {
    "id": 197,
    "name": "占卜师/灵媒师",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋教育或外貌×2",
    "skills": "艺术（表演），历史，图书馆，两项社交技能（取悦、话术、恐吓、说服），神秘学，心理学，任意一项其他个人或时代特长。"
  },
  {
    "id": 198,
    "name": "机械师",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "技艺（木工、焊接、管道工等），攀爬，汽车驾驶，电气维修，机械维修，操作重型机械，任意两项其他个人或时代或技术特长。"
  },
  {
    "id": 199,
    "name": "厨师",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋敏捷×2",
    "skills": "手艺（烹饪），科学（生物，化学），格斗（斗殴），博物学，侦察，外语，任意一项其他个人或时代特长。"
  },
  {
    "id": 200,
    "name": "网络犯罪者",
    "crMin": 10,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "计算机，电气维修，电子学，图书馆，侦察，一项社交技能（取悦、话术、恐吓、说服），任意两项其他技能。"
  },
  {
    "id": 201,
    "name": "佣兵",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "攀爬或游泳，闪避，格斗，射击，潜行，生存，下面任选两项：急救、机械维修、外语。"
  },
  {
    "id": 202,
    "name": "自宅警备员",
    "crMin": 1,
    "crMax": 10,
    "formula": "教育×4",
    "skills": "计算机，聆听，潜行，图书馆，母语，任意三项符合尼特族形象的特长。"
  },
  {
    "id": 203,
    "name": "壮汉保镖",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "格斗（斗殴），射击，急救，一项社交技能（取悦、话术、恐吓、说服），法律，心理学，侦察和下面的一种个人特长：汽车驾驶或骑术。"
  },
  {
    "id": 204,
    "name": "游戏测试员",
    "crMin": 9,
    "crMax": 20,
    "formula": "教育×4",
    "skills": "手艺（游戏），计算机，电气维修，电子学，聆听，一项社交技能（取悦、话术、恐吓、说服），任意两项其他个人或时代特长。"
  },
  {
    "id": 205,
    "name": "交际花",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋外貌×2",
    "skills": "艺术（任意），估价，潜行，一项社交技能（取悦、话术、恐吓、说服），急救，其他语言（欧洲），心理学，骑术，（乔装、钳工）中的一种，任意一项其他个人或时代特长"
  },
  {
    "id": 206,
    "name": "考古学家",
    "crMin": 30,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "会计，艺术（任意），估价，历史，图书馆，其他语言（欧洲），一项社交技能（取悦、话术、恐吓、说服），心理学，侦查，任意两项其他个人或时代特长"
  },
  {
    "id": 207,
    "name": "贵族",
    "crMin": 70,
    "crMax": 99,
    "formula": "教育×2＋教育或外貌×2",
    "skills": "拉丁语，法律，其他语言（欧洲），一项社交技能（取悦、话术、恐吓、说服），骑术，射击（霰弹枪），任意三项其他个人或时代特长"
  },
  {
    "id": 208,
    "name": "艺术家",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×2＋敏捷或意志×2",
    "skills": "艺术及手艺（任意多种），估价，历史，图书馆，其他语言（欧洲），侦查，任意两项其他个人或时代特长"
  },
  {
    "id": 209,
    "name": "作家",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×4",
    "skills": "艺术（写作），历史，图书馆，其他语言（欧洲），母语，一项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长"
  },
  {
    "id": 210,
    "name": "马车夫",
    "crMin": 3,
    "crMax": 10,
    "formula": "教育×2＋敏捷×2",
    "skills": "闪避，马车驾驶，跳跃，聆听，机械维修，博物学，导航，一项社交技能（取悦、话术、恐吓、说服），侦查，格斗（鞭），任意一项其他个人或时代特长"
  },
  {
    "id": 211,
    "name": "牧师",
    "crMin": 20,
    "crMax": 65,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "历史，拉丁语，图书馆，一项社交技能（取悦、话术、恐吓、说服），心理学，任意两项其他个人或时代特长"
  },
  {
    "id": 212,
    "name": "咨询侦探",
    "crMin": 10,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "人类学，估价，科学（化学），急救，历史，法律，图书馆，聆听，心理学，其他语言（任意），侦查，追踪，任意两项其他个人或时代特长"
  },
  {
    "id": 213,
    "name": "工匠",
    "crMin": 9,
    "crMax": 35,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "会计，估价，手艺（任意多种），机械维修，一项社交技能（取悦、话术、恐吓、说服），侦查，任意一项其他个人或时代特长"
  },
  {
    "id": 214,
    "name": "罪犯",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋外貌或敏捷或力量×2",
    "skills": "估价，乔装，一项社交技能（取悦、话术、恐吓、说服），潜行，锁匠，格斗（任意两项），任意一项其他个人或时代特长"
  },
  {
    "id": 215,
    "name": "业余艺术爱好者",
    "crMin": 10,
    "crMax": 70,
    "formula": "教育×2＋外貌×2",
    "skills": "任意六项个人或时代特长"
  },
  {
    "id": 216,
    "name": "艺人",
    "crMin": 10,
    "crMax": 40,
    "formula": "教育×2＋外貌或意志×2",
    "skills": "艺术（任意多种），乔装，闪避，两项社交技能（取悦、话术、恐吓、说服），聆听，母语，心理学，任意三项其他个人或时代特长"
  },
  {
    "id": 217,
    "name": "退役军官",
    "crMin": 40,
    "crMax": 75,
    "formula": "教育×4",
    "skills": "潜行，急救，射击（手枪、来复枪）,导航，其他语言（任意）,一项社交技能（取悦、话术、恐吓、说服）,心理学，骑术,格斗（剑），侦查，（攀爬、游泳）中的一种"
  },
  {
    "id": 218,
    "name": "探险家",
    "crMin": 45,
    "crMax": 70,
    "formula": "教育×2＋外貌或敏捷或力量×2",
    "skills": "人类学，考古学，估价，科学（生物学），攀爬，急救，射击（手枪、来复枪），格斗（斗殴），博物学，导航，其他语言（任意），驾驶（小艇，船，热气球），骑术，潜行，侦查，游泳，追踪"
  },
  {
    "id": 219,
    "name": "私家侦探",
    "crMin": 9,
    "crMax": 40,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "会计，两项社交技能（取悦、话术、恐吓、说服），法律，图书馆，聆听，锁匠，艺术及手艺（摄影），侦查，任意一项其他个人或时代特长"
  },
  {
    "id": 220,
    "name": "记者",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "估价，闪避，两项社交技能（取悦、话术、恐吓、说服），图书馆，聆听，其他语言（欧洲），母语，艺术及手艺（摄影），心理学，侦查。"
  },
  {
    "id": 221,
    "name": "劳工",
    "crMin": 0,
    "crMax": 10,
    "formula": "教育×2＋力量×2",
    "skills": "估价，一项社交技能（取悦、话术、恐吓、说服），闪避，急救，机械维修，重型机械操作，任意一项其他个人或时代特长，以及从以下任选两种：（攀爬，斗殴，手艺（任意），马车驾驶，驾驶：船）"
  },
  {
    "id": 222,
    "name": "律师",
    "crMin": 20,
    "crMax": 80,
    "formula": "教育×4",
    "skills": "会计，估价，两项社交技能（取悦、话术、恐吓、说服），历史，拉丁语，法律，图书馆，聆听，心理学，任意两项其他个人或时代特长"
  },
  {
    "id": 223,
    "name": "医生",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×4",
    "skills": "科学（生物学、药剂学），急救，拉丁语，图书馆，医学，心理学，任意两项其他个人或时代特长"
  },
  {
    "id": 224,
    "name": "警察",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "格斗（斗殴），闪避，一项社交技能（取悦、话术、恐吓、说服），急救，射击（手枪），法律，聆听，心理学，潜行，侦查"
  },
  {
    "id": 225,
    "name": "教授/学者",
    "crMin": 20,
    "crMax": 50,
    "formula": "教育×4",
    "skills": "图书馆，其他语言（欧洲），一项社交技能（取悦、话术、恐吓、说服），心理学，至多六种额外的学问技巧作为个人专长"
  },
  {
    "id": 226,
    "name": "科学家",
    "crMin": 10,
    "crMax": 60,
    "formula": "教育×4",
    "skills": "手艺（任意），历史，图书馆，机械维修，一项社交技能（取悦、话术、恐吓、说服），侦查，至多六种其他学问技巧作为个人专长"
  },
  {
    "id": 227,
    "name": "佣人",
    "crMin": 0,
    "crMax": 10,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "手艺（任意），闪避，聆听，潜行，任意一项其他个人或时代特长，以及从以下中最多选取三个：（会计，估价，马车驾驶，礼仪，急救，其他语言（欧洲），说服）"
  },
  {
    "id": 228,
    "name": "店主",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "会计，估价，手艺（任意），聆听，一项社交技能（取悦、话术、恐吓、说服），心理学，侦查，任意一项其他个人或时代特长"
  },
  {
    "id": 229,
    "name": "士兵",
    "crMin": 9,
    "crMax": 30,
    "formula": "教育×2＋力量或敏捷×2",
    "skills": "闪避，急救，潜行，聆听，机械维修，射击（来复枪），潜行，侦查，任意两项其他个人或时代特长"
  },
  {
    "id": 230,
    "name": "密探",
    "crMin": 30,
    "crMax": 70,
    "formula": "教育×2＋外貌或敏捷×2",
    "skills": "乔装，一项社交技能（取悦、话术、恐吓、说服），潜行，历史，图书馆，聆听，锁匠，导航，其他语言（欧洲），心理学，侦查，格斗（任意）"
  }
];

  var WEAPON_BY_ID = {};
  var WEAPON_BY_TYPE = {};
  for (var i = 0; i < WEAPONS.length; i++) {
    WEAPON_BY_ID[WEAPONS[i].id] = WEAPONS[i];
    WEAPON_BY_TYPE[WEAPONS[i].type] = WEAPONS[i];
  }

  var OCC_BY_NAME = {};
  for (var j = 0; j < OCCUPATIONS.length; j++) {
    OCC_BY_NAME[OCCUPATIONS[j].name] = OCCUPATIONS[j];
  }

  function findWeaponById(id) {
    return (id && WEAPON_BY_ID[id]) || null;
  }

  function findWeaponByType(type) {
    var s = String(type || "").trim();
    if (!s) return null;
    if (WEAPON_BY_TYPE[s]) return WEAPON_BY_TYPE[s];
    var low = s.toLowerCase();
    for (var i = 0; i < WEAPONS.length; i++) {
      if (WEAPONS[i].type.toLowerCase() === low) return WEAPONS[i];
    }
    return null;
  }

  function weaponsByCategory(cat) {
    var c = String(cat || "").trim();
    if (!c) return WEAPONS.slice();
    return WEAPONS.filter(function (w) { return w.cat === c; });
  }

  function findOccupationByName(name) {
    var s = String(name || "").trim();
    if (!s) return null;
    if (OCC_BY_NAME[s]) return OCC_BY_NAME[s];
    for (var i = 0; i < OCCUPATIONS.length; i++) {
      if (OCCUPATIONS[i].name.indexOf(s) >= 0 || s.indexOf(OCCUPATIONS[i].name) >= 0) return OCCUPATIONS[i];
    }
    return null;
  }

  var ATTR_CN = { "力量": "STR", "体质": "CON", "体型": "SIZ", "敏捷": "DEX", "外貌": "APP", "智力": "INT", "意志": "POW", "教育": "EDU" };

  function calcOccPoints(formula, attrs) {
    var f = String(formula || "").trim();
    if (!f || !attrs) return 0;
    var terms = f.split(/[＋+]/);
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i].trim();
      if (!t) continue;
      var m = /^(.*?)(?:[×*xX](\d+))?$/.exec(t);
      if (!m) continue;
      var mult = m[2] ? parseInt(m[2], 10) : 1;
      var choices = m[1].split("或");
      var best = 0;
      for (var k = 0; k < choices.length; k++) {
        var key = ATTR_CN[choices[k].trim()];
        var raw = key ? (attrs[key] != null ? attrs[key] : attrs[key.toLowerCase()]) : 0;
        var val = Number(raw) || 0;
        if (val > best) best = val;
      }
      total += best * mult;
    }
    return total;
  }

  function applyWeaponPreset(w, presetId) {
    var p = findWeaponById(presetId) || findWeaponByType(w && w.type) || WEAPONS[0];
    var out = Object.assign({}, w || {});
    var oldType = String((w && w.type) || "").trim();
    var oldName = String((w && w.name) || "").trim();
    out.presetId = p.id;
    out.cat = p.cat;
    out.type = p.type;
    out.skill = p.skill;
    out.dmg = p.dmg;
    out.expr = p.expr;
    out.dbMode = p.dbMode;
    out.range = p.range;
    out.impale = p.impale;
    out.rof = p.rof;
    out.ammo = p.ammo;
    out.malf = p.malf;
    if (!oldName || oldName === oldType || oldName === "新武器") out.name = p.type;
    return out;
  }

  function normalizeWeapon(w, strict) {
    var obj = Object.assign({ id: "", name: "", cat: "常规武器", presetId: "", type: "", expr: "1d3", dbMode: "full" }, w || {});
    var preset = findWeaponById(obj.presetId) || findWeaponByType(obj.type) || findWeaponByType(obj.name);
    if (preset) {
      obj.presetId = preset.id;
      obj.cat = preset.cat;
      obj.type = preset.type;
      obj.skill = preset.skill;
      obj.range = preset.range;
      obj.impale = preset.impale;
      obj.rof = preset.rof;
      obj.ammo = preset.ammo;
      obj.malf = preset.malf;
      if (strict || !obj.dmg) obj.dmg = preset.dmg;
      if (strict) {
        obj.expr = preset.expr;
        obj.dbMode = preset.dbMode;
      }
    } else if (strict) {
      var fallback = weaponsByCategory(obj.cat)[0] || WEAPONS[0];
      obj = applyWeaponPreset(obj, fallback.id);
    }
    if (!String(obj.name || "").trim()) obj.name = obj.type || "徒手 / 格斗";
    return obj;
  }

  function getAttrVal(attrs, key) {
    if (!attrs || !key) return 0;
    var v = attrs[key] != null ? attrs[key] : attrs[key.toLowerCase()];
    return Number(v) || 0;
  }

  function ageRuleNote(age) {
    var a = Number(age) || 0;
    if (a <= 0) return { bracket: "未填写年龄", note: "未填写年龄，无法核对 CoC 7e 年龄修正。", movPenalty: 0 };
    if (a < 15) return { bracket: a + " 岁（<15）", note: "低于 7e 常见调查员年龄下限（15 岁），需 KP 特别裁定。", movPenalty: 0 };
    if (a <= 19) return { bracket: "15~19 岁", note: "STR 与 SIZ 合计减 5、EDU 减 5；幸运掷两次取较高值。", movPenalty: 0 };
    if (a <= 39) return { bracket: "20~39 岁", note: "进行 1 次 EDU 增强检定（无属性减值、无 MOV 减值）。", movPenalty: 0 };
    if (a <= 49) return { bracket: "40~49 岁", note: "STR/CON/DEX 合计减 5、APP 减 5、MOV -1；进行 2 次 EDU 增强检定。", movPenalty: 1 };
    if (a <= 59) return { bracket: "50~59 岁", note: "STR/CON/DEX 合计减 10、APP 减 10、MOV -2；进行 3 次 EDU 增强检定。", movPenalty: 2 };
    if (a <= 69) return { bracket: "60~69 岁", note: "STR/CON/DEX 合计减 20、APP 减 15、MOV -3；进行 4 次 EDU 增强检定。", movPenalty: 3 };
    if (a <= 79) return { bracket: "70~79 岁", note: "STR/CON/DEX 合计减 40、APP 减 20、MOV -4；进行 4 次 EDU 增强检定。", movPenalty: 4 };
    return { bracket: "80+ 岁", note: "STR/CON/DEX 合计减 80、APP 减 25、MOV -5；进行 4 次 EDU 增强检定。", movPenalty: 5 };
  }

  function findCreditValue(skills) {
    if (!skills || typeof skills !== "object") return 0;
    if (skills["信用 (Credit Rating)"] != null) return Number(skills["信用 (Credit Rating)"]) || 0;
    if (skills["信用评级"] != null) return Number(skills["信用评级"]) || 0;
    if (skills["信誉"] != null) return Number(skills["信誉"]) || 0;
    var keys = Object.keys(skills);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf("信用") === 0 || keys[i].indexOf("信誉") === 0) return Number(skills[keys[i]]) || 0;
    }
    return 0;
  }

  function findMythosValue(skills) {
    if (!skills || typeof skills !== "object") return 0;
    var keys = Object.keys(skills);
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf("克苏鲁神话") === 0) return Number(skills[keys[i]]) || 0;
    }
    return 0;
  }

  /* Pure KP audit reference card generator: computes rule-only baseline values from a PL card without mutating it */
  function buildAuditReferenceCard(inv, opts) {
    var o = opts || {};
    var attrs = (inv && inv.attributes) || {};
    var skills = (inv && inv.skills) || {};
    var defMap = o.defaultSkillMap || {};
    var hr = o.houseRules || {};
    var STR = getAttrVal(attrs, "STR"), CON = getAttrVal(attrs, "CON"), SIZ = getAttrVal(attrs, "SIZ"),
        DEX = getAttrVal(attrs, "DEX"), APP = getAttrVal(attrs, "APP"), INT = getAttrVal(attrs, "INT"),
        POW = getAttrVal(attrs, "POW"), EDU = getAttrVal(attrs, "EDU"), LUCK = getAttrVal(attrs, "LUCK");

    var attrTotal8 = STR + CON + SIZ + DEX + APP + INT + POW + EDU;
    var attrTotal9 = attrTotal8 + LUCK;
    var ageInfo = ageRuleNote(inv && inv.age);

    var hpDiv = hr.pulpHp ? 5 : 10;
    var hpMax = Math.max(1, Math.floor((CON + SIZ) / hpDiv));
    var majorWound = Math.floor(hpMax / 2);
    var mpMax = Math.floor(POW / 5);
    var mythos = findMythosValue(skills);
    var sanInit = POW;
    var sanMax = Math.max(0, 99 - mythos);
    var baseMov = (STR < SIZ && DEX < SIZ) ? 7 : ((STR > SIZ && DEX > SIZ) ? 9 : 8);
    var movRule = Math.max(1, baseMov - ageInfo.movPenalty);
    var dodgeBase = Math.floor(DEX / 2);
    var nativeBase = EDU;

    var dbT = STR + SIZ;
    var dbStr = "0", buildVal = 0;
    if (dbT <= 64) { dbStr = "-2"; buildVal = -2; }
    else if (dbT <= 84) { dbStr = "-1"; buildVal = -1; }
    else if (dbT <= 124) { dbStr = "0"; buildVal = 0; }
    else if (dbT <= 164) { dbStr = "+1d4"; buildVal = 1; }
    else if (dbT <= 204) { dbStr = "+1d6"; buildVal = 2; }
    else if (dbT <= 284) { dbStr = "+2d6"; buildVal = 3; }
    else { var ex = Math.ceil((dbT - 284) / 80); dbStr = "+" + (2 + ex) + "d6"; buildVal = 3 + ex; }

    var curHp = inv && inv.hp && inv.hp.cur != null ? Number(inv.hp.cur) : hpMax;
    var curMp = inv && inv.mp && inv.mp.cur != null ? Number(inv.mp.cur) : mpMax;
    var curSan = inv && inv.san && inv.san.cur != null ? Number(inv.san.cur) : sanInit;
    var curMov = inv && inv.mov != null ? Number(inv.mov) : movRule;

    var derivedRows = [
      { label: "初始体力 HP", ruleVal: String(hpMax) + (hr.pulpHp ? "（纸浆双倍）" : ""), plVal: String(curHp), ok: curHp <= hpMax },
      { label: "重伤阈值", ruleVal: String(majorWound), plVal: String(majorWound), ok: true },
      { label: "初始魔法 MP", ruleVal: String(mpMax), plVal: String(curMp), ok: curMp <= mpMax },
      { label: "初始理智 SAN", ruleVal: String(sanInit) + "（上限 " + sanMax + "）", plVal: String(curSan), ok: curSan <= sanMax && curSan <= sanInit },
      { label: "移动力 MOV", ruleVal: String(movRule), plVal: String(curMov), ok: curMov === movRule },
      { label: "伤害加值 / 体格", ruleVal: dbStr + " / " + buildVal, plVal: dbStr + " / " + buildVal, ok: true },
      { label: "初始闪避基础", ruleVal: String(dodgeBase), plVal: String(skills["闪避 (Dodge)"] != null ? skills["闪避 (Dodge)"] : (skills["闪避"] != null ? skills["闪避"] : dodgeBase)), ok: true },
      { label: "初始母语基础", ruleVal: String(nativeBase), plVal: String(skills["语言(母语)"] != null ? skills["语言(母语)"] : (skills["母语"] != null ? skills["母语"] : nativeBase)), ok: true }
    ];

    var occ = findOccupationByName(inv && inv.occupation);
    var crCur = findCreditValue(skills);
    var occPoints = occ ? calcOccPoints(occ.formula, attrs) : 0;
    var intPoints = INT * 2;
    var totalBudget = occ ? (occPoints + intPoints) : 0;
    var crOk = occ ? (crCur >= occ.crMin && crCur <= occ.crMax) : true;

    var spentPoints = 0;
    var trainedRows = [];
    var baseOnlyCount = 0;
    var skillKeys = Object.keys(skills);
    for (var i = 0; i < skillKeys.length; i++) {
      var skName = skillKeys[i];
      var curV = Number(skills[skName]) || 0;
      var baseV = 0;
      if (skName.indexOf("闪避") === 0) baseV = dodgeBase;
      else if (skName === "语言(母语)" || skName === "母语") baseV = nativeBase;
      else if (Object.prototype.hasOwnProperty.call(defMap, skName)) baseV = Number(defMap[skName]) || 0;
      var delta = curV - baseV;
      if (delta > 0) {
        spentPoints += delta;
        trainedRows.push({ name: skName, base: baseV, cur: curV, delta: delta, highWarn: curV >= 80 });
      } else if (delta < 0) {
        trainedRows.push({ name: skName, base: baseV, cur: curV, delta: delta, highWarn: false });
      } else {
        baseOnlyCount++;
      }
    }
    trainedRows.sort(function (a, b) { return b.delta - a.delta; });

    var rawWeapons = Array.isArray(inv && inv.weapons) ? inv.weapons : [];
    var weaponRows = rawWeapons.map(function (w) {
      var preset = findWeaponById(w && w.presetId) || findWeaponByType(w && w.type) || findWeaponByType(w && w.name);
      var plExpr = String((w && w.expr) || "").trim().toLowerCase();
      var plDb = (w && w.dbMode) || "none";
      var exactRule = preset ? (plExpr === String(preset.expr || "").toLowerCase() && plDb === preset.dbMode) : false;
      return {
        name: (w && w.name) || (preset ? preset.type : "未命名武器"),
        cat: (w && w.cat) || (preset ? preset.cat : "自定义"),
        type: preset ? preset.type : ((w && w.type) || "非内置武器"),
        ruleDmg: preset ? preset.dmg : "—（不在规则书表内）",
        plDmg: (w && w.expr ? (w.expr + (plDb === "full" ? "+DB" : (plDb === "half" ? "+半DB" : ""))) : ((w && w.dmg) || "特殊")),
        matched: !!preset,
        exactRule: exactRule
      };
    });

    var issues = [];
    if (!occ) issues.push("职业「" + ((inv && inv.occupation) || "未填") + "」不在内置 229 种官方职业表中");
    if (occ && !crOk) issues.push("信用评级 " + crCur + " 超出「" + occ.name + "」官方范围（" + occ.crMin + "~" + occ.crMax + "）");
    if (occ && spentPoints > totalBudget) issues.push("技能总加点 " + spentPoints + " 超出预算上限 " + totalBudget + "（超出 +" + (spentPoints - totalBudget) + " 点）");
    derivedRows.forEach(function (r) { if (!r.ok) issues.push(r.label + "：规则初始 " + r.ruleVal + "，卡面当前 " + r.plVal); });
    weaponRows.forEach(function (w) { if (!w.exactRule) issues.push("武器「" + w.name + "」伤害/种类与内置 7e 表不一致（卡面 " + w.plDmg + " vs 规则 " + w.ruleDmg + "）"); });

    return {
      targetName: (inv && inv.name) || "未命名调查员",
      age: Number(inv && inv.age) || 0,
      ageInfo: ageInfo,
      attrTotal8: attrTotal8,
      attrTotal9: attrTotal9,
      derivedRows: derivedRows,
      occupation: occ ? {
        name: occ.name, crMin: occ.crMin, crMax: occ.crMax, crCur: crCur, crOk: crOk,
        formula: occ.formula, occPoints: occPoints, intPoints: intPoints, totalBudget: totalBudget, skills: occ.skills
      } : {
        name: (inv && inv.occupation) || "", matched: false, crCur: crCur, crOk: false,
        formula: "", occPoints: 0, intPoints: intPoints, totalBudget: 0, skills: ""
      },
      occMatched: !!occ,
      skillAudit: {
        spentPoints: spentPoints,
        totalBudget: totalBudget,
        remaining: occ ? (totalBudget - spentPoints) : null,
        overBudget: !!(occ && spentPoints > totalBudget),
        trainedRows: trainedRows,
        baseOnlyCount: baseOnlyCount
      },
      weaponRows: weaponRows,
      issues: issues
    };
  }

  var api = {
    WEAPON_CATEGORIES: WEAPON_CATEGORIES,
    WEAPONS: WEAPONS,
    OCCUPATIONS: OCCUPATIONS,
    findWeaponById: findWeaponById,
    findWeaponByType: findWeaponByType,
    weaponsByCategory: weaponsByCategory,
    findOccupationByName: findOccupationByName,
    calcOccPoints: calcOccPoints,
    applyWeaponPreset: applyWeaponPreset,
    normalizeWeapon: normalizeWeapon,
    findCreditValue: findCreditValue,
    buildAuditReferenceCard: buildAuditReferenceCard
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.COC_CATALOG = api;
})(typeof window !== "undefined" ? window : globalThis);
