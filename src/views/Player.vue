<script setup>
import api from "@/api"
import { ref, onMounted, computed, nextTick, watch } from "vue"
import { useRoute } from "vue-router"

const route = useRoute()
const songId = computed(() => route.query.id)

// 获取 audio
const audioRef = ref(null)

// 歌曲信息
const songTitle = ref("正在播放的歌曲")
const songArtist = ref("歌手名称")
const songAlbum = ref("专辑名称")
const songCover = ref("https://via.placeholder.com/260x260.png?text=Cover")

// 歌词
const lyrics = ref([])

// 歌词 DOM
const lyricsContentRef = ref(null)
const lyricLineRefs = ref([])

// 音乐播放地址
const audioUrl = ref("")
const currentTime = ref(0)
const duration = ref(0)
const isPlaying = ref(false)

// 当前高亮歌词索引
const activeLyricIndex = computed(() => {
  if (!lyrics.value.length) return -1
  const time = currentTime.value

  for (let i = lyrics.value.length - 1; i >= 0; i--) {
    if (time >= lyrics.value[i].time) {
      return i
    }
  }
  return -1
})

// 获取歌曲详情
const fetchSongDetail = async (id) => {
  if (!id) return
  try {
    const res = await api.get("/song/detail", { ids: id })
    const detail = (res.songs || [])[0]
    if (detail) {
      songTitle.value = detail.name || "未知歌曲"
      songArtist.value = (detail.ar || detail.artists || []).map((a) => a.name).join("/")
      songAlbum.value = (detail.al || detail.album)?.name || "未知专辑"
      songCover.value = (detail.al || detail.album)?.picUrl || songCover.value
    }
  } catch (err) {
    console.log("获取歌曲详细信息失败：", err)
    songTitle.value = "正在播放的歌曲"
    songArtist.value = "歌手名称"
    songAlbum.value = "专辑名称"
    songCover.value = "https://via.placeholder.com/260x260.png?text=Cover"
  }
}

// 获取歌词
const fetchLyric = async (id) => {
  if (!id) return
  try {
    const res = await api.get("/lyric", { id })
    const raw = res.lrc?.lyric || ""
    lyrics.value = parseLyric(raw)
    await nextTick()
    scrollToActiveLyric(false)
  } catch (err) {
    console.log("获取歌词内容失败：", err)
    lyrics.value = []
  }
}

// 解析歌词
const parseLyric = (raw = "") => {
  if (!raw) return []

  const result = []
  const lines = raw.split("\n")

  lines.forEach((line) => {
    const trimmed = line.trim()
    if (!trimmed) return

    // 匹配多个时间标签，如 [00:10.00][00:12.00]
    const timeTags = [...trimmed.matchAll(/\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g)]
    const text = trimmed.replace(/\[(\d{2}):(\d{2})(?:\.(\d{1,3}))?\]/g, "").trim()

    if (!timeTags.length) return

    timeTags.forEach((match) => {
      const min = Number(match[1] || 0)
      const sec = Number(match[2] || 0)
      const msRaw = match[3] || "0"
      const ms = Number(`0.${msRaw.padEnd(3, "0")}`)
      const time = min * 60 + sec + ms

      result.push({
        time,
        text: text || "..."
      })
    })
  })

  return result.sort((a, b) => a.time - b.time)
}

// 获取播放地址
const fetchSongUrl = async (id) => {
  if (!id) return
  try {
    const res = await api.get("/song/url", { id })
    const item = (res.data || [])[0]
    audioUrl.value = item?.url || ""
    currentTime.value = 0
    duration.value = 0
    isPlaying.value = false
  } catch (err) {
    console.log("获取播放地址失败：", err)
    audioUrl.value = ""
    isPlaying.value = false
  }
}

// 获取音乐元数据
const handleLoadedMetadata = () => {
  const audio = audioRef.value
  if (!audio) return
  duration.value = audio.duration || 0
  currentTime.value = audio.currentTime || 0
}

// 时间格式化
const formatTime = (sec) => {
  if (!sec || !Number.isFinite(sec)) return "00:00"
  const s = Math.floor(sec)
  const m = Math.floor(s / 60)
  const rs = s % 60
  const mm = m.toString().padStart(2, "0")
  const ss = rs.toString().padStart(2, "0")
  return `${mm}:${ss}`
}

// 播放器控制
const handleTogglePlay = () => {
  const audio = audioRef.value
  if (!audio || !audioUrl.value) return

  if (audio.paused) {
    audio.play().then(() => {
      isPlaying.value = true
    }).catch(() => {})
  } else {
    audio.pause()
    isPlaying.value = false
  }
}

// 歌曲播放时间更新
const handleTimeUpdate = () => {
  const audio = audioRef.value
  if (!audio) return
  currentTime.value = audio.currentTime || 0
  if (audio.duration) {
    duration.value = audio.duration || 0
  }
}

// 歌曲播放完成
const handleAudioEnded = () => {
  isPlaying.value = false
}

// 点击进度条跳转
const handleProgressClick = (event) => {
  const bar = event.currentTarget
  const rect = bar.getBoundingClientRect()
  const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  const audio = audioRef.value
  if (!audio || !duration.value) return

  const newTime = duration.value * ratio
  audio.currentTime = newTime
  currentTime.value = newTime
}

// 点击歌词跳转
const handleLyricClick = (line) => {
  const audio = audioRef.value
  if (!audio) return

  audio.currentTime = line.time
  currentTime.value = line.time

  if (audio.paused) {
    audio.play().then(() => {
      isPlaying.value = true
    }).catch(() => {})
  }
}

// 设置歌词行 ref
const setLyricLineRef = (el, index) => {
  if (el) {
    lyricLineRefs.value[index] = el
  }
}

// 滚动到当前歌词
const scrollToActiveLyric = (smooth = true) => {
  const container = lyricsContentRef.value
  const activeIndex = activeLyricIndex.value
  const activeEl = lyricLineRefs.value[activeIndex]

  if (!container || !activeEl || activeIndex < 0) return

  const targetTop =
    activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2

  container.scrollTo({
    top: Math.max(0, targetTop),
    behavior: smooth ? "smooth" : "auto"
  })
}

// 监听当前歌词变化，自动滚动
watch(activeLyricIndex, async (newVal, oldVal) => {
  if (newVal === oldVal) return
  await nextTick()
  scrollToActiveLyric(true)
})

// 切歌时重新拉取
watch(songId, async (newId) => {
  if (!newId) return
  lyricLineRefs.value = []
  await fetchSongDetail(newId)
  await fetchLyric(newId)
  await fetchSongUrl(newId)
})

onMounted(() => {
  fetchSongDetail(songId.value)
  fetchLyric(songId.value)
  fetchSongUrl(songId.value)
})
</script>

<template>
  <div class="player-page">
    <div class="player-inner">
      <div class="player-main">
        <!-- 左侧：封面与基本信息 -->
        <div class="player-left">
          <div class="cover-wrap">
            <div class="cover-disc">
              <img class="cover-img" :src="songCover" alt="封面" />
            </div>
          </div>
          <div class="song-meta">
            <h2 class="song-title">{{ songTitle }}</h2>
            <p class="song-artist">{{ songArtist }}</p>
            <p class="song-album">{{ songAlbum }}</p>
          </div>
        </div>

        <!-- 右侧：歌词 -->
        <div class="player-right">
          <div class="lyrics-card">
            <h3 class="lyrics-title">歌词</h3>
            <div class="lyrics-content" ref="lyricsContentRef">
              <template v-if="lyrics.length">
                <p
                  v-for="(line, index) in lyrics"
                  :key="`${line.time}-${index}`"
                  :ref="(el) => setLyricLineRef(el, index)"
                  class="lyrics-line"
                  :class="{ 'lyrics-line--highlight': index === activeLyricIndex }"
                  @click="handleLyricClick(line)"
                >
                  {{ line.text }}
                </p>
              </template>
              <p v-else class="lyrics-line">暂无歌词</p>
            </div>
          </div>
        </div>
      </div>

      <!-- 底部：控制区 -->
      <div class="player-controls">
        <div class="controls-main">
          <button class="btn-circle btn-large" @click="handleTogglePlay">
            {{ isPlaying ? "⏸" : "▶" }}
          </button>
        </div>

        <div class="progress-wrap">
          <span class="time-label">{{ formatTime(currentTime) }}</span>
          <div class="progress-bar" @click="handleProgressClick">
            <div
              class="progress-inner"
              :style="{ width: duration ? `${(currentTime / duration) * 100}%` : '0%' }"
            ></div>
          </div>
          <span class="time-label">{{ formatTime(duration) }}</span>
        </div>

        <audio
          v-if="audioUrl"
          :src="audioUrl"
          ref="audioRef"
          class="audio-hidden"
          @loadedmetadata="handleLoadedMetadata"
          @timeupdate="handleTimeUpdate"
          @ended="handleAudioEnded"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.player-page {
  min-height: calc(100vh - 90px);
  background: radial-gradient(circle at top left, #2b2b2b, #000);
  color: #f5f5f5;
  display: flex;
  justify-content: center;
  padding: 40px 0;
  box-sizing: border-box;
}

.player-inner {
  width: 100%;
  max-width: 1200px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 32px;
}

.player-main {
  width: 100%;
  display: flex;
  gap: 32px;
}

.player-left {
  width: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.cover-wrap {
  width: 260px;
  height: 260px;
  border-radius: 50%;
  background: radial-gradient(circle, #444, #111);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.7);
}

.cover-disc {
  width: 220px;
  height: 220px;
  border-radius: 50%;
  overflow: hidden;
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.song-meta {
  margin-top: 20px;
  text-align: center;
}

.song-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.song-artist,
.song-album {
  margin: 6px 0 0;
  font-size: 13px;
  color: #cfcfcf;
}

.player-right {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.lyrics-card {
  width: 100%;
  max-height: 520px;
  padding: 18px 24px;
  border-radius: 16px;
  background: transparent;
  box-shadow: none;
  box-sizing: border-box;
}

.lyrics-title {
  margin: 0 0 16px;
  font-size: 18px;
  color: #fff;
  text-align: center;
  letter-spacing: 1px;
}

.lyrics-content {
  max-height: 460px;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 40px 0;
  scroll-behavior: smooth;
}

.lyrics-line {
  margin: 10px 0;
  font-size: 16px;
  line-height: 1.8;
  color: rgba(255, 255, 255, 0.55);
  text-align: center;
  transition: color 0.25s ease, transform 0.25s ease, opacity 0.25s ease;
  white-space: normal;
  cursor: pointer;
  user-select: none;
}

.lyrics-line:hover {
  color: rgba(255, 255, 255, 0.9);
}

.lyrics-line--highlight {
  color: #ffffff;
  font-size: 20px;
  font-weight: 700;
  transform: scale(1.04);
  opacity: 1;
}

.lyrics-content::-webkit-scrollbar {
  width: 0;
  height: 0;
}

.lyrics-content {
  scrollbar-width: none;
  scrollbar-color: transparent transparent;
}

.player-controls {
  width: 100%;
  padding: 16px 24px 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.audio-hidden {
  display: none;
}

.controls-main {
  display: flex;
  align-items: center;
  gap: 24px;
}

.btn-circle {
  border-radius: 50%;
  border: none;
  cursor: pointer;
  background: #fff;
  color: #000;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4);
}

.btn-large {
  width: 56px;
  height: 56px;
  font-size: 22px;
}

.btn-small {
  width: 40px;
  height: 40px;
  font-size: 18px;
}

.btn-circle:hover {
  transform: translateY(-1px);
}

.progress-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.time-label {
  font-size: 12px;
  color: #c0c0c0;
}

.progress-bar {
  flex: 1;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.2);
  overflow: hidden;
  cursor: pointer;
}

.progress-inner {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #ff4b2b, #ff416c);
}

.controls-extra {
  display: none;
}

.extra-left,
.extra-right {
  display: none;
}

.btn-text {
  display: none;
}

.btn-text:hover {
  color: #fff;
}

@media (max-width: 960px) {
  .player-inner {
    flex-direction: column;
  }

  .player-main {
    flex-direction: column;
    align-items: center;
  }

  .player-left {
    width: auto;
  }
}
</style>