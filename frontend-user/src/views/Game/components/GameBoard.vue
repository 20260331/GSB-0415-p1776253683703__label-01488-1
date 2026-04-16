<template>
  <div class="game-board" ref="boardRef">
    <!-- 房子区域 -->
    <div class="game-board__house">
      <div class="house-building">🏠</div>
      <div class="house-door"></div>
    </div>
    
    <!-- 草坪区域 -->
    <div class="game-board__lawn">
      <div 
        v-for="row in 5" 
        :key="row" 
        class="lawn-row"
      >
        <div 
          v-for="col in 9" 
          :key="col"
          class="lawn-cell"
          :class="{ 
            'lawn-cell--highlight': gameStore.selectedPlant,
            'lawn-cell--light': (row + col) % 2 === 0
          }"
          @click="handleCellClick(row - 1, col - 1)"
        >
          <PlantEntity 
            v-if="getPlantAt(row - 1, col - 1)"
            :plant="getPlantAt(row - 1, col - 1)"
          />
        </div>
      </div>
      
      <!-- 僵尸和子弹层 - 放在草坪内部 -->
      <div class="lawn-entities">
        <ZombieEntity 
          v-for="zombie in gameStore.zombies"
          :key="zombie.id"
          :zombie="zombie"
        />
        
        <BulletEntity 
          v-for="bullet in gameStore.bullets"
          :key="bullet.id"
          :bullet="bullet"
        />
      </div>
      
      <!-- 阳光层 - 放在草坪内部 -->
      <div class="lawn-suns">
        <SunEntity 
          v-for="sun in gameStore.suns"
          :key="sun.id"
          :sun="sun"
          @collect="collectSun"
        />
      </div>
    </div>
    
    <!-- 爆炸效果层 -->
    <div class="game-board__explosions">
      <ExplosionEffect 
        v-for="explosion in explosions"
        :key="explosion.id"
        :row="explosion.row"
        :col="explosion.col"
      />
    </div>
    
    <!-- 僵尸出生区域指示 -->
    <div class="game-board__spawn-zone">
      <span v-for="i in 5" :key="i" class="spawn-indicator">⚠️</span>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useGameStore } from '@/stores/game'
import { ElMessage } from 'element-plus'
import { runGameLoopStep } from '@/utils/battleLogic'
import PlantEntity from './PlantEntity.vue'
import ZombieEntity from './ZombieEntity.vue'
import BulletEntity from './BulletEntity.vue'
import SunEntity from './SunEntity.vue'
import ExplosionEffect from './ExplosionEffect.vue'

const gameStore = useGameStore()
const boardRef = ref(null)
const explosions = ref([])
let gameLoop = null
let lastTime = 0

const getPlantAt = (row, col) => {
  return gameStore.plants.find(p => p.row === row && p.col === col)
}

const handleCellClick = (row, col) => {
  if (!gameStore.selectedPlant) return
  
  const success = gameStore.plantAt(row, col)
  if (success) {
    ElMessage({
      message: '种植成功！',
      type: 'success',
      duration: 1000,
      showClose: false
    })
  } else {
    ElMessage({
      message: '该位置已有植物或阳光不足！',
      type: 'warning',
      duration: 1000,
      showClose: false
    })
  }
}

const collectSun = (sunId) => {
  gameStore.collectSun(sunId)
}

const addExplosion = (row, col) => {
  const explosionId = Date.now() + Math.random()
  explosions.value.push({
    id: explosionId,
    row,
    col
  })
  
  setTimeout(() => {
    const index = explosions.value.findIndex(e => e.id === explosionId)
    if (index !== -1) {
      explosions.value.splice(index, 1)
    }
  }, 600)
}

const update = (currentTime) => {
  if (!gameStore.isPlaying) {
    gameLoop = requestAnimationFrame(update)
    return
  }
  
  const delta = currentTime - lastTime
  lastTime = currentTime
  
  gameStore.updateGameTime(delta)
  
  const gameState = {
    plants: gameStore.plants,
    zombies: gameStore.zombies,
    bullets: gameStore.bullets,
    suns: gameStore.suns,
    wave: gameStore.wave,
    zombiesSpawnedInWave: gameStore.zombiesSpawnedInWave,
    gameTime: gameStore.gameTime,
    lastZombieSpawn: gameStore.lastZombieSpawn,
    lastSunDrop: gameStore.lastSunDrop,
    isPlaying: gameStore.isPlaying
  }
  
  const callbacks = {
    removePlant: gameStore.removePlant,
    removeZombie: gameStore.removeZombie,
    removeBullet: gameStore.removeBullet,
    fireBullet: gameStore.fireBullet,
    spawnSun: gameStore.spawnSun,
    spawnZombie: gameStore.spawnZombie,
    nextWave: () => {
      gameStore.nextWave()
      ElMessage({
        message: `第 ${gameStore.wave} 波僵尸来袭！`,
        type: 'warning',
        duration: 2000
      })
    },
    loseGame: gameStore.loseGame,
    winGame: gameStore.winGame,
    addExplosion,
    updateLastSunDrop: (time) => {
      gameStore.lastSunDrop = time
    },
    updateLastZombieSpawn: (time) => {
      gameStore.lastZombieSpawn = time
    },
    removeSun: (id) => {
      const index = gameStore.suns.findIndex(s => s.id === id)
      if (index !== -1) {
        gameStore.suns.splice(index, 1)
      }
    }
  }
  
  runGameLoopStep(gameState, callbacks)
  
  gameLoop = requestAnimationFrame(update)
}

watch(() => gameStore.wave, (newWave) => {
  if (newWave === 1 && gameStore.isPlaying) {
    ElMessage({
      message: '第 1 波僵尸来袭！准备好防御！',
      type: 'warning',
      duration: 3000
    })
  }
})

onMounted(() => {
  lastTime = performance.now()
  gameLoop = requestAnimationFrame(update)
})

onUnmounted(() => {
  if (gameLoop) {
    cancelAnimationFrame(gameLoop)
  }
})
</script>

<style lang="scss" scoped>
.game-board {
  position: relative;
  flex: 1;
  background: linear-gradient(180deg, #8BC34A 0%, #689F38 50%, #558B2F 100%);
  border-radius: $border-radius-xl;
  overflow: hidden;
  box-shadow: 
    inset 0 0 100px rgba(0, 0, 0, 0.2),
    0 10px 40px rgba(0, 0, 0, 0.3);
  min-height: 480px;
  min-width: 1000px;  // 增加最小宽度：70(房子) + 720(草坪) + 100(右侧) + 边距 = 至少1000px
  border: 4px solid #33691E;
  display: block;
  
  &__house {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    width: 60px;
    background: linear-gradient(90deg, #5D4037 0%, #4E342E 50%, transparent 100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    z-index: 1;
    
    .house-building {
      font-size: 45px;
      filter: drop-shadow(2px 2px 4px rgba(0, 0, 0, 0.5));
    }
  }
  
  &__lawn {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    padding: 0;
    margin-left: 70px;
    margin-right: 100px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    width: 720px;  // 固定宽度：9列 * 80px = 720px
    
    .lawn-entities {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 10;
    }
    
    .lawn-suns {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 11;
      
      > * {
        pointer-events: auto;
      }
    }
  }
  
  &__entities {
    display: none;  // 不再使用
  }
  
  &__suns {
    display: none;  // 不再使用
  }
  
  &__explosions {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    pointer-events: none;
    z-index: 5;
  }
  
  &__spawn-zone {
    position: absolute;
    right: 0;
    top: 0;
    bottom: 0;
    width: 30px;
    display: flex;
    flex-direction: column;
    justify-content: space-around;
    padding: $spacing-lg 0;
    background: linear-gradient(90deg, transparent, rgba(244, 67, 54, 0.2));
    
    .spawn-indicator {
      font-size: 16px;
      opacity: 0.5;
      animation: blink 2s ease-in-out infinite;
      
      @for $i from 1 through 5 {
        &:nth-child(#{$i}) {
          animation-delay: #{$i * 0.2}s;
        }
      }
    }
  }
}

.lawn-row {
  display: flex;
  gap: 2px;
}

.lawn-cell {
  width: 80px;
  height: 80px;
  background: linear-gradient(145deg, rgba(139, 195, 74, 0.4), rgba(104, 159, 56, 0.3));
  border-radius: $border-radius-sm;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.1);
  
  &--light {
    background: linear-gradient(145deg, rgba(156, 204, 101, 0.5), rgba(139, 195, 74, 0.4));
  }
  
  &--highlight {
    &:hover {
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.4), rgba(255, 255, 255, 0.2));
      box-shadow: 
        inset 0 0 20px rgba(255, 255, 255, 0.3),
        0 0 15px rgba(76, 175, 80, 0.5);
      border-color: rgba(255, 255, 255, 0.5);
      transform: scale(1.02);
    }
  }
  
  &::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 10%;
    right: 10%;
    height: 3px;
    background: linear-gradient(90deg, transparent, rgba(0, 0, 0, 0.1), transparent);
    border-radius: 50%;
  }
}

@keyframes blink {
  0%, 100% { opacity: 0.3; }
  50% { opacity: 0.8; }
}
</style>
