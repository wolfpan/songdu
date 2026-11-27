# 第三方素材出处 · Third-party notices

## 梵音八曲（public/audio/）

八曲音频均为 **CC0 1.0 公共领域**录音（[许可全文](https://creativecommons.org/publicdomain/zero/1.0/)）：
可自由复制、修改、分发与商用，无需署名；此处列出出处以致谢。

| 曲目 | 文件 | 录音 | 作者 | 来源 | 时长 |
|---|---|---|---|---|---|
| 晨钟 | `dawn-bonsho.mp3` | Temple Bell, Valley of the Temples（夏威夷平等院日本铸青铜大钟，木槌撞钟实录） | Mista Bumpy | [Freesound 232333](https://freesound.org/people/Mista%20Bumpy/sounds/232333/) | 90s |
| 颂钵 | `bowl.mp3` | SingingBowl.wav | Monkay | [Freesound 48325](https://freesound.org/people/Monkay/sounds/48325/) | 60s |
| 空山 | `mount.mp3` | Wind through trees (loop) | NomadApe | [Freesound 444921](https://freesound.org/people/NomadApe/sounds/444921/) | 70s |
| 鸟鸣 | `birds.mp3` | Birds Chirping on a Tree 3 | freelibras | [Freesound 327447](https://freesound.org/people/freelibras/sounds/327447/) | 45s |
| 溪流 | `stream.mp3` | Water Stream (Looped) | tymorafarr | [Freesound 249666](https://freesound.org/people/tymorafarr/sounds/249666/) | 33.6s |
| 梵音 | `drone.mp3` | beach_waves.mp3（海潮音） | 3bagbrew | [Freesound 59564](https://freesound.org/people/3bagbrew/sounds/59564/) | 45s |
| 夜雨 | `rain.mp3` | Rain from Indoors - Perfect loop | samesamesame | [Freesound 242889](https://freesound.org/people/samesamesame/sounds/242889/) | 48s |
| 木鱼 | `muyu.mp3` | Mokugyo.wav（日本木鱼单击） | jonopodmore | [Freesound 607215](https://freesound.org/people/jonopodmore/sounds/607215/) | 1.9s |

### 版本与加工说明

- 全部 `*.mp3` 取自 Freesound 官方 HQ 预览流（晨钟/空山/溪流/夜雨/木鱼/鸟鸣/梵音为 128kbps 44.1kHz；
  颂钵预览为 64kbps 22.05kHz），与 CC0 原始录音内容一致。
- 鸟鸣与梵音（海潮）自原始录音（1:42 / 2:12）按 MP3 帧边界无损裁剪至 45 秒。
- 播放时引擎（`src/lib/buddha-audio.js`）另做运行时加工，不改文件本身：
  木鱼尾部补 0.9 秒静音以放缓敲击节奏；颂钵等曲在循环点折叠淡化消除接缝；
  全部曲目做响度归一（目标 RMS 0.05、峰值上限 0.85）。

## 其他

- 经文底本：《大正新修大藏经》公版。
- 字体：@fontsource（MIT/OFL）、lxgw-wenkai-screen-web（见各包许可）。