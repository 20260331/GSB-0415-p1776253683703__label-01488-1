import { setActivePinia, createPinia } from 'pinia'
import { useGameStore } from '@/stores/game'
import { describe, it, expect, beforeEach } from 'vitest'

describe('Game Store - 战斗主流程测试', () => {
  let gameStore

  beforeEach(() => {
    setActivePinia(createPinia())
    gameStore = useGameStore()
  })

  describe('Happy Path - 完整战斗主流程', () => {
    it('应该完成从游戏开始到消灭僵尸的完整真实战斗流程', () => {
      gameStore.startGame()
      expect(gameStore.gameStatus).toBe('playing')
      expect(gameStore.sun).toBe(150)

      gameStore.selectPlant('peashooter')
      expect(gameStore.selectedPlant).toBe('peashooter')

      const plantResult = gameStore.plantAt(2, 2)
      expect(plantResult).toBe(true)
      expect(gameStore.plants).toHaveLength(1)
      expect(gameStore.sun).toBe(50)
      expect(gameStore.selectedPlant).toBeNull()

      const plantedPeashooter = gameStore.plants[0]
      expect(plantedPeashooter.type).toBe('peashooter')
      expect(plantedPeashooter.row).toBe(2)
      expect(plantedPeashooter.col).toBe(2)
      expect(plantedPeashooter.health).toBe(100)

      gameStore.spawnZombie('normal', 2, 400)
      expect(gameStore.zombies).toHaveLength(1)
      const zombie = gameStore.zombies[0]
      expect(zombie.type).toBe('normal')
      expect(zombie.row).toBe(2)
      expect(zombie.health).toBe(100)

      plantedPeashooter.lastAction = 0
      gameStore.gameTime = 2000
      gameStore.updatePlants()

      expect(gameStore.bullets).toHaveLength(1)
      const bullet = gameStore.bullets[0]
      expect(bullet.row).toBe(2)
      expect(bullet.damage).toBe(20)
      expect(bullet.isFrozen).toBe(false)

      bullet.x = zombie.x + 25
      gameStore.updateBullets()

      expect(gameStore.bullets).toHaveLength(0)
      expect(zombie.health).toBe(80)

      for (let i = 0; i < 4; i++) {
        plantedPeashooter.lastAction = 0
        gameStore.gameTime += 1500
        gameStore.updatePlants()
        
        if (gameStore.bullets.length > 0) {
          gameStore.bullets[0].x = zombie.x + 25
          gameStore.updateBullets()
        }
      }

      expect(zombie.health).toBe(0)
      gameStore.updateZombies()

      expect(gameStore.zombies).toHaveLength(0)
      expect(gameStore.score).toBe(100)
    })

    it('应该正确处理向日葵生产阳光的流程', () => {
      gameStore.startGame()
      gameStore.sun = 50

      gameStore.selectPlant('sunflower')
      const plantResult = gameStore.plantAt(1, 1)
      expect(plantResult).toBe(true)
      expect(gameStore.sun).toBe(0)

      const sunflower = gameStore.plants[0]
      sunflower.lastAction = 0

      gameStore.gameTime = 25000
      gameStore.updatePlants()

      expect(gameStore.suns).toHaveLength(1)
      expect(gameStore.suns[0].value).toBe(50)
      expect(gameStore.suns[0].fromPlant).toBe(true)

      const sunId = gameStore.suns[0].id
      gameStore.collectSun(sunId)
      expect(gameStore.sun).toBe(50)
      expect(gameStore.suns).toHaveLength(0)
    })
  })

  describe('边界与异常场景测试', () => {
    it('僵尸到达房子时应该触发游戏失败', () => {
      gameStore.startGame()
      expect(gameStore.gameStatus).toBe('playing')

      gameStore.spawnZombie('normal', 0, 100)
      expect(gameStore.zombies).toHaveLength(1)

      const zombie = gameStore.zombies[0]
      zombie.x = -10

      gameStore.checkGameState()

      expect(gameStore.gameStatus).toBe('lost')
      expect(gameStore.isGameOver).toBe(true)
    })

    it('不应该允许在已有植物的位置重复种植', () => {
      gameStore.startGame()
      gameStore.sun = 200

      gameStore.selectPlant('peashooter')
      const firstPlant = gameStore.plantAt(0, 0)
      expect(firstPlant).toBe(true)
      expect(gameStore.plants).toHaveLength(1)

      gameStore.selectPlant('peashooter')
      const secondPlant = gameStore.plantAt(0, 0)
      expect(secondPlant).toBe(false)
      expect(gameStore.plants).toHaveLength(1)
    })

    it('阳光不足时不应该允许种植植物', () => {
      gameStore.startGame()
      gameStore.sun = 50

      gameStore.selectPlant('peashooter')
      expect(gameStore.selectedPlant).toBeNull()

      const plantResult = gameStore.plantAt(0, 0)
      expect(plantResult).toBe(false)
      expect(gameStore.plants).toHaveLength(0)
    })

    it('僵尸应该正确攻击并吃掉植物', () => {
      gameStore.startGame()
      gameStore.sun = 100

      gameStore.selectPlant('peashooter')
      gameStore.plantAt(1, 1)
      expect(gameStore.plants).toHaveLength(1)

      const plant = gameStore.plants[0]
      expect(plant.health).toBe(100)

      gameStore.spawnZombie('normal', 1, 200)
      const zombie = gameStore.zombies[0]
      zombie.x = 190

      gameStore.updateGameTime(1000)
      gameStore.updateZombies()

      expect(zombie.isEating).toBe(true)

      for (let i = 0; i < 10; i++) {
        gameStore.updateGameTime(500)
        zombie.lastAttack = gameStore.gameTime - 1000
        gameStore.updateZombies()
      }

      expect(plant.health).toBeLessThanOrEqual(0)
    })

    it('寒冰射手应该能减速僵尸', () => {
      gameStore.startGame()
      gameStore.sun = 175

      gameStore.selectPlant('snowPea')
      gameStore.plantAt(0, 0)
      expect(gameStore.plants).toHaveLength(1)

      gameStore.spawnZombie('normal', 0, 300)
      const zombie = gameStore.zombies[0]
      expect(zombie.isFrozen).toBe(false)

      gameStore.bullets.push({
        id: 'test-bullet',
        row: 0,
        x: zombie.x + 25,
        damage: 20,
        speed: 5,
        isFrozen: true
      })

      gameStore.updateBullets()

      expect(zombie.isFrozen).toBe(true)
      expect(zombie.frozenUntil).toBeGreaterThan(0)
    })
  })

  describe('游戏状态管理测试', () => {
    it('应该正确暂停和恢复游戏', () => {
      gameStore.startGame()
      expect(gameStore.isPlaying).toBe(true)
      expect(gameStore.isPaused).toBe(false)

      gameStore.pauseGame()
      expect(gameStore.isPlaying).toBe(false)
      expect(gameStore.isPaused).toBe(true)

      gameStore.resumeGame()
      expect(gameStore.isPlaying).toBe(true)
      expect(gameStore.isPaused).toBe(false)
    })

    it('重置游戏应该正确重置所有状态', () => {
      gameStore.startGame()
      gameStore.sun = 200
      gameStore.score = 500
      gameStore.wave = 3

      gameStore.spawnZombie('normal', 0, 500)
      gameStore.selectPlant('peashooter')
      gameStore.plantAt(0, 0)

      expect(gameStore.zombies).toHaveLength(1)
      expect(gameStore.plants).toHaveLength(1)

      gameStore.resetGame()

      expect(gameStore.gameStatus).toBe('idle')
      expect(gameStore.sun).toBe(150)
      expect(gameStore.score).toBe(0)
      expect(gameStore.wave).toBe(1)
      expect(gameStore.zombies).toHaveLength(0)
      expect(gameStore.plants).toHaveLength(0)
      expect(gameStore.selectedPlant).toBeNull()
    })
  })
})
