import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { PLANTS, ZOMBIES, WAVE_CONFIG, GAME_CONFIG } from '@/utils/gameConfig'

export const useGameStore = defineStore('game', () => {
  // 游戏状态
  const gameStatus = ref('idle') // idle, playing, paused, won, lost
  const sun = ref(50)
  const wave = ref(1)
  const score = ref(0)
  const selectedPlant = ref(null)
  
  // 游戏实体
  const plants = ref([])
  const zombies = ref([])
  const bullets = ref([])
  const suns = ref([])
  
  // 游戏时间
  const gameTime = ref(0)
  const lastZombieSpawn = ref(0)
  const lastSunDrop = ref(0)
  const zombiesSpawnedInWave = ref(0)  // 追踪当前波次已生成的僵尸数
  
  // 计算属性
  const isPlaying = computed(() => gameStatus.value === 'playing')
  const isPaused = computed(() => gameStatus.value === 'paused')
  const isGameOver = computed(() => ['won', 'lost'].includes(gameStatus.value))
  
  // 开始游戏
  function startGame() {
    resetGame()
    gameStatus.value = 'playing'
  }
  
  // 重置游戏
  function resetGame() {
    sun.value = 150  // 增加初始阳光，方便开局
    wave.value = 1
    score.value = 0
    selectedPlant.value = null
    plants.value = []
    zombies.value = []
    bullets.value = []
    suns.value = []
    gameTime.value = 0
    lastZombieSpawn.value = 0
    lastSunDrop.value = 0
    zombiesSpawnedInWave.value = 0
    gameStatus.value = 'idle'
  }
  
  // 暂停游戏
  function pauseGame() {
    if (gameStatus.value === 'playing') {
      gameStatus.value = 'paused'
    }
  }
  
  // 继续游戏
  function resumeGame() {
    if (gameStatus.value === 'paused') {
      gameStatus.value = 'playing'
    }
  }
  
  // 选择植物
  function selectPlant(plantType) {
    const plantConfig = PLANTS[plantType]
    if (plantConfig && sun.value >= plantConfig.cost) {
      selectedPlant.value = plantType
    }
  }
  
  // 取消选择
  function cancelSelection() {
    selectedPlant.value = null
  }
  
  // 种植植物
  function plantAt(row, col) {
    if (!selectedPlant.value) return false
    
    const plantConfig = PLANTS[selectedPlant.value]
    if (!plantConfig || sun.value < plantConfig.cost) return false
    
    // 检查位置是否已有植物
    const exists = plants.value.some(p => p.row === row && p.col === col)
    if (exists) return false
    
    // 创建植物
    const plant = {
      id: Date.now() + Math.random(),
      type: selectedPlant.value,
      row,
      col,
      health: plantConfig.health,
      maxHealth: plantConfig.health,
      // 让植物种下后立即可以行动（向日葵立即产阳光，射手立即射击）
      lastAction: selectedPlant.value === 'sunflower' 
        ? gameTime.value - (plantConfig.sunInterval || 0) + 2000  // 向日葵2秒后产第一个阳光
        : gameTime.value - (plantConfig.fireRate || 0)  // 射手立即可以射击
    }
    
    plants.value.push(plant)
    sun.value -= plantConfig.cost
    selectedPlant.value = null
    
    return true
  }
  
  // 移除植物
  function removePlant(plantId) {
    const index = plants.value.findIndex(p => p.id === plantId)
    if (index !== -1) {
      plants.value.splice(index, 1)
    }
  }
  
  // 添加阳光
  function addSun(amount) {
    sun.value += amount
  }
  
  // 收集阳光
  function collectSun(sunId) {
    const index = suns.value.findIndex(s => s.id === sunId)
    if (index !== -1) {
      sun.value += suns.value[index].value
      suns.value.splice(index, 1)
    }
  }
  
  // 生成阳光
  function spawnSun(x, y, value = 25, fromPlant = false) {
    suns.value.push({
      id: Date.now() + Math.random(),
      x,
      y,
      value,
      fromPlant,
      createdAt: gameTime.value
    })
  }
  
  // 生成僵尸
  function spawnZombie(type, row, spawnX = 1000) {
    const zombieConfig = ZOMBIES[type]
    if (!zombieConfig) return
    
    zombies.value.push({
      id: Date.now() + Math.random(),
      type,
      row,
      x: spawnX,  // 从最右侧出现（考虑到渲染时会减去70px的lawn margin）
      health: zombieConfig.health,
      maxHealth: zombieConfig.health,
      speed: zombieConfig.speed,
      damage: zombieConfig.damage,
      isEating: false,
      isFrozen: false,
      frozenUntil: 0
    })
  }
  
  // 移除僵尸
  function removeZombie(zombieId) {
    const index = zombies.value.findIndex(z => z.id === zombieId)
    if (index !== -1) {
      score.value += 100
      zombies.value.splice(index, 1)
    }
  }
  
  // 发射子弹
  function fireBullet(plant) {
    const plantConfig = PLANTS[plant.type]
    if (!plantConfig || !plantConfig.damage) return
    
    const bulletCount = plant.type === 'repeater' ? 2 : 1
    
    for (let i = 0; i < bulletCount; i++) {
      const createBullet = () => {
        bullets.value.push({
          id: Date.now() + Math.random(),
          row: plant.row,
          x: plant.col * 80 + 70 + 80,  // 从植物右侧边缘发射
          damage: plantConfig.damage,
          speed: 5,
          isFrozen: plant.type === 'snowPea'
        })
      }
      
      if (i === 0) {
        createBullet()
      } else {
        setTimeout(createBullet, i * 150)
      }
    }
  }
  
  // 移除子弹
  function removeBullet(bulletId) {
    const index = bullets.value.findIndex(b => b.id === bulletId)
    if (index !== -1) {
      bullets.value.splice(index, 1)
    }
  }
  
  // 游戏胜利
  function winGame() {
    gameStatus.value = 'won'
  }
  
  // 游戏失败
  function loseGame() {
    gameStatus.value = 'lost'
  }
  
  // 增加波数
  function nextWave() {
    wave.value++
    zombiesSpawnedInWave.value = 0  // 重置当前波次的僵尸计数
  }
  
  // 更新游戏时间
  function updateGameTime(delta) {
    gameTime.value += delta
  }
  
  // 生成天空阳光
  function spawnSkySun() {
    if (gameTime.value - (lastSunDrop.value || 0) > GAME_CONFIG.sunDropInterval) {
      const x = Math.random() * 660 + 70
      spawnSun(x, -50, GAME_CONFIG.sunDropValue, false)
      lastSunDrop.value = gameTime.value
    }
  }
  
  // 更新植物
  function updatePlants() {
    plants.value.forEach(plant => {
      const config = PLANTS[plant.type]
      if (!config) return
      
      if (plant.type === 'sunflower') {
        if (gameTime.value - plant.lastAction > (config.sunInterval || 24000)) {
          const x = plant.col * 80 + 70 + 40 + (Math.random() - 0.5) * 30
          const y = plant.row * 80 + 16 + 10 + (Math.random() - 0.5) * 20
          spawnSun(x, y, config.sunProduction, true)
          plant.lastAction = gameTime.value
        }
      }
      
      if (config.damage && config.fireRate) {
        const plantRightEdge = plant.col * 80 + 70 + 80
        const hasZombieInRow = zombies.value.some(z => z.row === plant.row && z.x > plantRightEdge)
        
        if (hasZombieInRow && gameTime.value - plant.lastAction > config.fireRate) {
          fireBullet(plant)
          plant.lastAction = gameTime.value
        }
      }
      
      if (plant.type === 'cherryBomb' && !plant.exploded) {
        plant.exploded = true
        
        setTimeout(() => {
          zombies.value.forEach(zombie => {
            const rowDiff = Math.abs(zombie.row - plant.row)
            const colDiff = Math.abs(Math.floor((zombie.x - 70) / 80) - plant.col)
            
            if (rowDiff <= 1 && colDiff <= 1) {
              zombie.health -= config.damage
            }
          })
          removePlant(plant.id)
        }, 300)
      }
    })
  }
  
  // 更新僵尸
  function updateZombies() {
    zombies.value.forEach(zombie => {
      const config = ZOMBIES[zombie.type]
      if (!config) return
      
      const plantInFront = plants.value.find(p => {
        if (p.row !== zombie.row) return false
        
        const plantX = p.col * 80 + 70 + 40
        const distance = zombie.x - plantX
        return distance >= -10 && distance <= 40
      })
      
      if (plantInFront) {
        zombie.isEating = true
        if (gameTime.value - (zombie.lastAttack || 0) > config.attackRate) {
          plantInFront.health -= config.damage
          zombie.lastAttack = gameTime.value
          
          if (plantInFront.health <= 0) {
            removePlant(plantInFront.id)
          }
        }
      } else {
        zombie.isEating = false
        let speed = config.speed
        if (zombie.isFrozen && gameTime.value < zombie.frozenUntil) {
          speed *= 0.5
        } else {
          zombie.isFrozen = false
        }
        zombie.x -= speed
      }
      
      if (zombie.health <= 0) {
        removeZombie(zombie.id)
      }
    })
  }
  
  // 更新子弹
  function updateBullets() {
    bullets.value.forEach(bullet => {
      bullet.x += bullet.speed
      
      const hitZombie = zombies.value.find(z => {
        if (z.row !== bullet.row) return false
        
        const distance = bullet.x - z.x
        return distance >= -10 && distance <= 50
      })
      
      if (hitZombie) {
        hitZombie.health -= bullet.damage
        
        if (bullet.isFrozen) {
          hitZombie.isFrozen = true
          hitZombie.frozenUntil = gameTime.value + 5000
        }
        
        removeBullet(bullet.id)
      }
      
      if (bullet.x > 900) {
        removeBullet(bullet.id)
      }
    })
  }
  
  // 生成僵尸
  function spawnZombiesWave() {
    const waveConfig = WAVE_CONFIG[wave.value]
    if (!waveConfig) return
    
    if (zombiesSpawnedInWave.value < waveConfig.count && 
        gameTime.value - lastZombieSpawn.value > waveConfig.interval) {
      const type = waveConfig.types[Math.floor(Math.random() * waveConfig.types.length)]
      const row = Math.floor(Math.random() * 5)
      spawnZombie(type, row, 1000)
      zombiesSpawnedInWave.value++
      lastZombieSpawn.value = gameTime.value
    }
    
    if (zombiesSpawnedInWave.value >= waveConfig.count && zombies.value.length === 0) {
      if (wave.value < 10) {
        nextWave()
      }
    }
  }
  
  // 清理过期阳光
  function cleanupSuns() {
    const expiredSuns = suns.value.filter(s => 
      gameTime.value - s.createdAt > 15000
    )
    expiredSuns.forEach(s => {
      const index = suns.value.findIndex(sun => sun.id === s.id)
      if (index !== -1) {
        suns.value.splice(index, 1)
      }
    })
  }
  
  // 检查游戏状态
  function checkGameState() {
    const zombieReachedHouse = zombies.value.some(z => z.x < 0)
    if (zombieReachedHouse) {
      loseGame()
      return
    }
    
    const waveConfig = WAVE_CONFIG[wave.value]
    if (wave.value === 10 && 
        waveConfig &&
        zombiesSpawnedInWave.value >= waveConfig.count &&
        zombies.value.length === 0) {
      winGame()
    }
  }
  
  // 主游戏更新循环
  function updateGame(delta) {
    if (!isPlaying.value) return
    
    updateGameTime(delta)
    spawnSkySun()
    updatePlants()
    updateZombies()
    updateBullets()
    spawnZombiesWave()
    cleanupSuns()
    checkGameState()
  }
  
  return {
    // 状态
    gameStatus,
    sun,
    wave,
    score,
    selectedPlant,
    plants,
    zombies,
    bullets,
    suns,
    gameTime,
    lastZombieSpawn,
    lastSunDrop,
    zombiesSpawnedInWave,
    
    // 计算属性
    isPlaying,
    isPaused,
    isGameOver,
    
    // 方法
    startGame,
    resetGame,
    pauseGame,
    resumeGame,
    selectPlant,
    cancelSelection,
    plantAt,
    removePlant,
    addSun,
    collectSun,
    spawnSun,
    spawnZombie,
    removeZombie,
    fireBullet,
    removeBullet,
    winGame,
    loseGame,
    nextWave,
    updateGameTime,
    spawnSkySun,
    updatePlants,
    updateZombies,
    updateBullets,
    spawnZombiesWave,
    cleanupSuns,
    checkGameState,
    updateGame
  }
})
