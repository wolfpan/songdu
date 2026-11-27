/* ============================================================
   颂读 · 梵音引擎（真实录音版）
   八曲：晨钟 / 颂钵 / 空山 / 鸟鸣 / 溪流 / 梵音 / 夜雨 / 木鱼
   全部为 CC0 真实录音（出处见 THIRD_PARTY_NOTICES.md），
   Web Audio 无缝循环播放；保留原合成引擎的对外 API、
   150 秒自动轮播与交叉淡化过渡。
   ============================================================ */

const TRACKS = [
  // xf: 循环点折叠淡化秒数（0 = 录音本身已无缝或首尾天然衔接）
  // pad: 尾部补静音秒数（调节单击类录音的循环周期）
  { id: 'dawn', name: '晨钟', desc: '古寺大钟 · 余韵悠长', src: './audio/dawn-bonsho.mp3', xf: 0.25, pad: 0 },
  { id: 'bowl', name: '颂钵', desc: '钵音袅袅 · 泛音相和', src: './audio/bowl.mp3', xf: 1.0, pad: 0 },
  { id: 'mount', name: '空山', desc: '山岚虚静 · 风过林梢', src: './audio/mount.mp3', xf: 0.25, pad: 0 },
  { id: 'birds', name: '鸟鸣', desc: '山间啼啭 · 婉转成趣', src: './audio/birds.mp3', xf: 0.5, pad: 0 },
  { id: 'stream', name: '溪流', desc: '涧水如练 · 浑厚连绵', src: './audio/stream.mp3', xf: 0.25, pad: 0 },
  { id: 'drone', name: '梵音', desc: '低吟回荡 · 如海潮音', src: './audio/drone.mp3', xf: 1.0, pad: 0 },
  { id: 'rain', name: '夜雨', desc: '檐雨点滴 · 隔窗淅沥', src: './audio/rain.mp3', xf: 0.25, pad: 0 },
  { id: 'muyu', name: '木鱼', desc: '笃笃有节 · 静室清音', src: './audio/muyu.mp3', xf: 0, pad: 0.9 },
]
const TRACK_SECONDS = 150 // 每曲约两分半后自动换下一曲，循环往复
const CACHE_MAX = 3 // 解码后的缓冲最多缓存三份（当前 + 预取 + 余量）

let ctx = null // AudioContext
let master = null // 主增益
let trackGain = null // 当前曲目增益（切曲淡出用）
let playing = false
let trackIdx = 0
let loop = false // 单曲循环
let volume = 0.75
let timers = [] // setTimeout 句柄
let live = [] // 需要停止的持续声源
let loadSeq = 0 // 加载序号：切曲/停止后作废旧的异步加载
const listeners = []
const bufCache = new Map() // idx -> Promise<AudioBuffer>（已做循环与响度处理）

/* ---------- 基础图 ---------- */
function ensureCtx() {
  if (ctx) return
  ctx = new (window.AudioContext || window.webkitAudioContext)()
  master = ctx.createGain()
  master.gain.value = volume
  master.connect(ctx.destination)
}

/* ---------- 采样处理 ---------- */

// 把解码后的录音整理为可无缝循环、响度一致的缓冲：
// 1) 尾部补静音（pad，用于单击类录音放慢节奏）
// 2) 将末尾 xf 秒线性折叠进开头 xf 秒，消除循环点接缝
// 3) 响度归一：目标 RMS 0.05，峰值不超过 0.85（稀疏敲击声自然落到峰值归一）
function prepare(raw, t) {
  const sr = raw.sampleRate
  const ch = raw.numberOfChannels
  const padN = Math.floor((t.pad || 0) * sr)
  const xfN = Math.min(Math.floor((t.xf || 0) * sr), Math.floor(raw.length / 4))
  const L = raw.length + padN // 补静音后的虚拟总长
  const outLen = L - xfN
  const out = ctx.createBuffer(ch, outLen, sr)
  let sum = 0
  let peak = 0
  let n = 0
  for (let c = 0; c < ch; c++) {
    const src = raw.getChannelData(c)
    const dst = out.getChannelData(c)
    dst.set(src.subarray(0, Math.min(src.length, outLen)))
    for (let i = 0; i < xfN; i++) {
      const w = i / xfN
      const tailIdx = L - xfN + i
      const tail = tailIdx < raw.length ? src[tailIdx] : 0
      dst[i] = dst[i] * w + tail * (1 - w)
    }
    for (let i = 0; i < outLen; i++) {
      const s = dst[i]
      sum += s * s
      const a = Math.abs(s)
      if (a > peak) peak = a
      n++
    }
  }
  const rms = Math.sqrt(sum / (n || 1))
  const gain = Math.min(0.05 / (rms || 1), 0.85 / (peak || 1))
  if (Math.abs(gain - 1) > 0.01) {
    for (let c = 0; c < ch; c++) {
      const dst = out.getChannelData(c)
      for (let i = 0; i < outLen; i++) dst[i] *= gain
    }
  }
  return out
}

function loadBuffer(idx) {
  let p = bufCache.get(idx)
  if (p) return p
  const t = TRACKS[idx]
  p = fetch(t.src)
    .then((r) => {
      if (!r.ok) throw new Error(`${t.src}: ${r.status}`)
      return r.arrayBuffer()
    })
    .then((ab) => ctx.decodeAudioData(ab))
    .then((raw) => prepare(raw, t))
  p.catch(() => bufCache.delete(idx)) // 失败不缓存，下次重试
  bufCache.set(idx, p)
  if (bufCache.size > CACHE_MAX) {
    const oldest = bufCache.keys().next().value
    if (oldest !== idx) bufCache.delete(oldest)
  }
  return p
}

const later = (fn, ms) => timers.push(setTimeout(fn, ms))
const now = () => ctx.currentTime

/* ---------- 播放控制 ---------- */
function stopAll(fadeSec = 3) { // 旧曲淡出：声源延迟到淡出结束才停，与新曲淡入重叠过渡
  timers.forEach(clearTimeout)
  timers = []
  const g = trackGain
  if (g) {
    const t = now()
    g.gain.cancelScheduledValues(t)
    g.gain.setValueAtTime(g.gain.value, t)
    g.gain.linearRampToValueAtTime(0, t + fadeSec)
    setTimeout(() => {
      try {
        g.disconnect()
      } catch (e) {
        /* disconnected */
      }
    }, (fadeSec + 0.3) * 1000)
  }
  live.forEach((s) => {
    try {
      s.stop(now() + fadeSec + 0.1)
    } catch (e) {
      /* already stopped */
    }
  })
  live = []
  trackGain = null
}

function playScene() {
  const seq = ++loadSeq
  const idx = trackIdx
  const g = ctx.createGain()
  g.gain.value = 0
  g.connect(master)
  trackGain = g
  loadBuffer(idx)
    .then((buf) => {
      if (seq !== loadSeq || !playing) {
        try {
          g.disconnect()
        } catch (e) {
          /* stale */
        }
        return
      }
      g.gain.setValueAtTime(0, now())
      g.gain.linearRampToValueAtTime(1, now() + 2.5)
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      src.connect(g)
      src.start()
      live.push(src)
      scheduleRotate()
      if (!loop) loadBuffer((idx + 1) % TRACKS.length).catch(() => {}) // 预取下一曲
    })
    .catch((err) => {
      console.warn('[梵音] 音频加载失败', err)
      if (seq === loadSeq) {
        playing = false
        stopAll(0.5)
        emitState()
      }
    })
}

function scheduleRotate() { // 列表循环：一曲约 150 秒后换下一曲；单曲循环时原曲重来
  later(() => {
    if (!playing) return
    stopAll()
    if (!loop) trackIdx = (trackIdx + 1) % TRACKS.length
    playScene()
    emitState()
  }, TRACK_SECONDS * 1000)
}

/* ---------- 对外 API ---------- */
export function getState() {
  return { playing, trackIdx, loop, volume, tracks: TRACKS }
}

/** @param {(s: { playing: boolean; trackIdx: number; loop: boolean; volume: number; tracks: { id: string; name: string; desc: string }[] }) => void} fn */
export function onState(fn) {
  listeners.push(fn)
  return () => {
    const i = listeners.indexOf(fn)
    if (i >= 0) listeners.splice(i, 1)
  }
}

function resume() {
  if (ctx.state === 'suspended') ctx.resume()
}

export function start() {
  ensureCtx()
  resume()
  playing = true
  playScene()
  emitState()
}

export function stop() {
  playing = false
  loadSeq++
  stopAll(1.5)
  emitState()
}

export function toggle() {
  playing ? stop() : start()
}

/** 单曲循环开／关 */
export function toggleLoop() {
  loop = !loop
  emitState()
}

/** 随机换一曲（不与当前重复），并开始播放 */
export function playRandom() {
  ensureCtx()
  resume()
  stopAll()
  let next = trackIdx
  while (TRACKS.length > 1 && next === trackIdx) next = Math.floor(Math.random() * TRACKS.length)
  trackIdx = next
  playing = true
  playScene()
  emitState()
}

/** 直接播放指定曲目（未播放则开始播放） */
export function playTrack(i) {
  ensureCtx()
  resume()
  stopAll()
  trackIdx = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length
  playing = true
  playScene()
  emitState()
}

export function setVolume(v) {
  volume = v
  if (master) master.gain.linearRampToValueAtTime(v, now() + 0.3)
  emitState()
}

export function emitState() {
  const s = getState()
  listeners.forEach((fn) => fn(s))
}