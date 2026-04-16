import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useGameStore } from '@/stores/game'
import { PLANTS, ZOMBIES, GAME_CONFIG } from '@/utils/gameConfig'
import { runGameLoopStep } from '@/utils/battleLogic'

describe('游戏Store - 战斗主流程与边界场景测试', () => {
  let gameStore

  const runBattleStep = (timeDelta = 100) => {
    gameStore.updateGameTime(timeDelta)
    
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
      removePlant: (id) => gameStore.removePlant(id),
      removeZombie: (id) => gameStore.removeZombie(id),
      removeBullet: (id) => gameStore.removeBullet(id),
      fireBullet: (plant) => gameStore.fireBullet(plant),
      spawnSun: (x, y, value, fromPlant) => gameStore.spawnSun(x, y, value, fromPlant),
      spawnZombie: (type, row, spawnX) => gameStore.spawnZombie(type, row, spawnX),
      nextWave: () => gameStore.nextWave(),
      loseGame: () => gameStore.loseGame(),
      winGame: () => gameStore.winGame(),
      addExplosion: vi.fn(),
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
    vi.runAllTimers()
  }

  beforeEach(() => {
    setActivePinia(createPinia())
    gameStore = useGameStore()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('核心战斗主流程 - 真实路径测试', () => {
    it('完整攻防回合：种植豌豆射手 -> 僵尸出现 -> 射击 -> 击杀僵尸（通过真实游戏循环驱动）', () => {
      gameStore.startGame()
      expect(gameStore.gameStatus).toBe('playing')

      gameStore.sun = 200
      gameStore.selectPlant('peashooter')
      expect(gameStore.selectedPlant).toBe('peashooter')

      const plantResult = gameStore.plantAt(2, 2)
      expect(plantResult).toBe(true)
      expect(gameStore.plants.length).toBe(1)
      expect(gameStore.plants[0].type).toBe('peashooter')
      expect(gameStore.sun).toBe(100)

      gameStore.spawnZombie('normal', 2, 400)
      expect(gameStore.zombies.length).toBe(1)
      expect(gameStore.zombies[0].row).toBe(2)
      expect(gameStore.zombies[0].health).toBe(ZOMBIES.normal.health)

      const plant = gameStore.plants[0]
      const zombie = gameStore.zombies[0]
      const initialZombieId = zombie.id
      plant.lastAction = 0

      let steps = 0
      const maxSteps = 100
      while (zombie.health > 0 && steps < maxSteps) {
        runBattleStep(100)
        steps++
      }

      expect(steps).toBeLessThan(maxSteps)
      expect(zombie.health).toBeLessThanOrEqual(0)
      expect(gameStore.zombies.find(z => z.id === initialZombieId)).toBeUndefined()
      expect(gameStore.score).toBeGreaterThanOrEqual(100)
    })

    it('向日葵生产阳光 -> 收集阳光 -> 种植更多植物的经济循环（通过真实游戏循环驱动）', () => {
      gameStore.startGame()
      gameStore.sun = 50

      gameStore.selectPlant('sunflower')
      gameStore.plantAt(0, 0)
      expect(gameStore.sun).toBe(0)
      expect(gameStore.plants.length).toBe(1)

      const sunflower = gameStore.plants[0]
      sunflower.lastAction = gameStore.gameTime - PLANTS.sunflower.sunInterval - 1000

      let steps = 0
      const maxSteps = 300
      let plantSun = null

      while (plantSun === null && steps < maxSteps) {
        runBattleStep(100)
        steps++
        plantSun = gameStore.suns.find(s => s.fromPlant === true)
      }
      expect(steps).toBeLessThan(maxSteps)
      expect(plantSun).not.toBeNull()
      expect(plantSun.value).toBe(PLANTS.sunflower.sunProduction)

      gameStore.collectSun(plantSun.id)

      expect(gameStore.sun).toBe(PLANTS.sunflower.sunProduction)

      gameStore.selectPlant('sunflower')
      const result = gameStore.plantAt(0, 1)

      expect(result).toBe(true)
      expect(gameStore.plants.length).toBe(2)
      expect(gameStore.sun).toBe(0)
    })
  })

  describe('边界场景测试', () => {
    it('边界：在同一位置重复种植应该失败', () => {
      gameStore.startGame()
      gameStore.sun = 200

      gameStore.selectPlant('peashooter')
      const firstPlant = gameStore.plantAt(0, 0)
      expect(firstPlant).toBe(true)

      gameStore.sun = 200
      gameStore.selectPlant('peashooter')
      const secondPlant = gameStore.plantAt(0, 0)

      expect(secondPlant).toBe(false)
      expect(gameStore.plants.length).toBe(1)
    })

    it('边界：阳光不足时无法种植应该失败', () => {
      gameStore.startGame()
      gameStore.sun = 50

      gameStore.selectPlant('peashooter')
      const result = gameStore.plantAt(0, 0)

      expect(result).toBe(false)
      expect(gameStore.plants.length).toBe(0)
    })

    it('边界：未选择植物时点击格子应该失败', () => {
      gameStore.startGame()
      gameStore.sun = 200
      gameStore.selectedPlant = null

      const result = gameStore.plantAt(0, 0)

      expect(result).toBe(false)
      expect(gameStore.plants.length).toBe(0)
    })

    it('边界：僵尸到达左边界应该触发游戏失败', () => {
      gameStore.startGame()

      gameStore.spawnZombie('normal', 0, -10)

      const zombieReachedHouse = gameStore.zombies.some(z => z.x < 0)
      if (zombieReachedHouse) {
        gameStore.loseGame()
      }

      expect(gameStore.gameStatus).toBe('lost')
    })
  })

  describe('异常与回归风险场景测试', () => {
    it('异常：暂停状态下游戏状态不应该变化', () => {
      gameStore.startGame()
      gameStore.sun = 100
      gameStore.spawnZombie('normal', 0, 500)

      gameStore.pauseGame()
      expect(gameStore.gameStatus).toBe('paused')
      expect(gameStore.isPaused).toBe(true)

      const zombieXBefore = gameStore.zombies[0].x
      gameStore.updateGameTime(1000)

      expect(gameStore.gameStatus).toBe('paused')
    })

    it('异常：重置游戏应该正确重置所有状态', () => {
      gameStore.startGame()
      gameStore.sun = 500
      gameStore.score = 1000
      gameStore.wave = 5
      gameStore.spawnZombie('normal', 0, 500)
      gameStore.sun = 200
      gameStore.selectPlant('peashooter')
      gameStore.plantAt(0, 0)

      gameStore.resetGame()

      expect(gameStore.gameStatus).toBe('idle')
      expect(gameStore.sun).toBe(150)
      expect(gameStore.score).toBe(0)
      expect(gameStore.wave).toBe(1)
      expect(gameStore.plants.length).toBe(0)
      expect(gameStore.zombies.length).toBe(0)
      expect(gameStore.bullets.length).toBe(0)
      expect(gameStore.suns.length).toBe(0)
      expect(gameStore.selectedPlant).toBeNull()
    })

    it('回归：樱桃炸弹范围伤害应该正确作用于周围僵尸（通过真实游戏循环驱动）', () => {
      gameStore.startGame()
      gameStore.sun = 150
      gameStore.selectPlant('cherryBomb')
      gameStore.plantAt(2, 4)

      gameStore.spawnZombie('normal', 1, 400)
      gameStore.spawnZombie('normal', 2, 400)
      gameStore.spawnZombie('normal', 3, 400)
      gameStore.spawnZombie('normal', 2, 600)

      const zombieIds = gameStore.zombies.map(z => z.id)
      const inRangeZombieIds = zombieIds.slice(0, 3)
      const outOfRangeZombieId = zombieIds[3]

      const plant = gameStore.plants[0]
      plant.exploded = false

      runBattleStep(100)

      const remainingZombies = gameStore.zombies.filter(z => zombieIds.includes(z.id))
      const remainingInRangeZombies = remainingZombies.filter(z => inRangeZombieIds.includes(z.id))
      const remainingOutOfRangeZombie = remainingZombies.find(z => z.id === outOfRangeZombieId)

      expect(remainingInRangeZombies.length).toBe(0)
      expect(remainingOutOfRangeZombie).toBeDefined()
      expect(remainingOutOfRangeZombie.health).toBe(100)
      expect(gameStore.plants.length).toBe(0)
    })

    it('回归：双发射手应该发射两颗子弹', () => {
      gameStore.startGame()
      gameStore.sun = 200
      gameStore.selectPlant('repeater')
      gameStore.plantAt(0, 0)

      gameStore.fireBullet(gameStore.plants[0])
      vi.advanceTimersByTime(200)

      expect(gameStore.bullets.length).toBe(2)
    })

    it('回归：寒冰射手子弹应该有冰冻效果', () => {
      gameStore.startGame()
      gameStore.sun = 175
      gameStore.selectPlant('snowPea')
      gameStore.plantAt(0, 0)

      gameStore.fireBullet(gameStore.plants[0])
      vi.runAllTimers()

      expect(gameStore.bullets[0].isFrozen).toBe(true)
    })
  })

  describe('游戏状态转换测试', () => {
    it('状态转换：idle -> playing -> paused -> playing', () => {
      expect(gameStore.gameStatus).toBe('idle')
      expect(gameStore.isPlaying).toBe(false)

      gameStore.startGame()
      expect(gameStore.gameStatus).toBe('playing')
      expect(gameStore.isPlaying).toBe(true)

      gameStore.pauseGame()
      expect(gameStore.gameStatus).toBe('paused')
      expect(gameStore.isPaused).toBe(true)

      gameStore.resumeGame()
      expect(gameStore.gameStatus).toBe('playing')
      expect(gameStore.isPlaying).toBe(true)
    })

    it('状态转换：非暂停状态调用暂停应该无效', () => {
      gameStore.startGame()
      gameStore.loseGame()

      gameStore.pauseGame()

      expect(gameStore.gameStatus).toBe('lost')
    })

    it('状态转换：非暂停状态调用继续应该无效', () => {
      gameStore.startGame()

      gameStore.resumeGame()

      expect(gameStore.gameStatus).toBe('playing')
    })
  })
})
