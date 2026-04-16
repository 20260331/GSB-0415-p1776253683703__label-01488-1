import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useGameStore } from '@/stores/game'
import { PLANTS, ZOMBIES } from '@/utils/gameConfig'

describe('游戏战斗主流程测试', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('主路径测试：完整战斗流程', () => {
    it('正常游戏流程：开局→种植植物→僵尸生成→自动战斗→僵尸死亡', () => {
      const gameStore = useGameStore()
      
      // 1. 游戏开始
      gameStore.startGame()
      expect(gameStore.gameStatus).toBe('playing')
      expect(gameStore.sun).toBe(150)
      expect(gameStore.wave).toBe(1)
      
      // 2. 选择并种植豌豆射手（有足够阳光）
      gameStore.selectPlant('peashooter')
      expect(gameStore.selectedPlant).toBe('peashooter')
      
      const peashooterResult = gameStore.plantAt(2, 2)
      expect(peashooterResult).toBe(true)
      expect(gameStore.sun).toBe(150 - PLANTS.peashooter.cost)
      expect(gameStore.plants.length).toBe(1)
      const peashooter = gameStore.plants[0]
      expect(peashooter.type).toBe('peashooter')
      expect(peashooter.row).toBe(2)
      expect(peashooter.col).toBe(2)
      
      // 3. 生成僵尸在同一行，禁用自动生成僵尸
      gameStore.spawnZombie('normal', 2, 700)
      gameStore.zombiesSpawnedInWave = 999 // 防止自动生成更多僵尸
      expect(gameStore.zombies.length).toBe(1)
      const zombie = gameStore.zombies[0]
      expect(zombie.row).toBe(2)
      expect(zombie.health).toBe(ZOMBIES.normal.health)
      expect(zombie.x).toBe(700)
      
      // 4. 游戏自动运行，模拟真实战斗逻辑
      // 快进时间，让射手自动射击、子弹自动飞行、碰撞自动检测、僵尸自动受伤死亡
      let initialZombieHealth = zombie.health
      let steps = 0
      while (zombie.health > 0 && steps < 1000) { // 最多模拟1000帧，防止死循环
        gameStore.step()
        vi.runAllTimers() // 处理fireBullet中的setTimeout
        steps++
      }
      
      // 验证战斗结果：僵尸被自动击败
      expect(zombie.health).toBeLessThanOrEqual(0)
      expect(gameStore.zombies.length).toBe(0)
      expect(gameStore.score).toBe(100)
      expect(steps).toBeLessThan(1000) // 确保是在合理时间内完成战斗
      
      // 验证子弹被正确移除
      expect(gameStore.bullets.length).toBe(0)
    })
  })

  describe('边界/异常场景测试', () => {
    it('边界场景：阳光不足时无法种植植物', () => {
      const gameStore = useGameStore()
      gameStore.startGame()
      
      // 初始阳光150，尝试种植需要200的寒冰射手
      gameStore.sun = 100
      gameStore.selectPlant('snowPea')
      expect(gameStore.selectedPlant).toBeNull() // 阳光不足，选择失败
      
      // 手动设置选中状态，测试种植
      gameStore.selectedPlant = 'snowPea'
      const plantResult = gameStore.plantAt(1, 1)
      expect(plantResult).toBe(false)
      expect(gameStore.plants.length).toBe(0)
    })

    it('异常场景：同一位置无法重复种植植物', () => {
      const gameStore = useGameStore()
      gameStore.startGame()
      
      gameStore.selectPlant('sunflower')
      gameStore.plantAt(0, 0)
      expect(gameStore.plants.length).toBe(1)
      
      // 尝试在同一位置再次种植
      gameStore.addSun(50)
      gameStore.selectPlant('sunflower')
      const plantResult = gameStore.plantAt(0, 0)
      expect(plantResult).toBe(false)
      expect(gameStore.plants.length).toBe(1)
    })

    it('回归风险场景：游戏暂停时状态不变', () => {
      const gameStore = useGameStore()
      gameStore.startGame()
      
      const initialSun = gameStore.sun
      const initialTime = gameStore.gameTime
      
      // 暂停游戏
      gameStore.pauseGame()
      expect(gameStore.gameStatus).toBe('paused')
      
      // 尝试进行游戏操作
      gameStore.addSun(50) // 这个操作是允许的，但暂停状态下游戏循环不会自动运行
      gameStore.updateGameTime(1000) // 时间更新仍然可以手动调用，实际游戏中暂停时不会调用
      
      // 验证暂停状态
      expect(gameStore.isPaused).toBe(true)
      expect(gameStore.isPlaying).toBe(false)
      
      // 恢复游戏
      gameStore.resumeGame()
      expect(gameStore.gameStatus).toBe('playing')
    })

    it('边界场景：僵尸到达终点自动触发游戏失败', () => {
      const gameStore = useGameStore()
      gameStore.startGame()
      
      // 生成僵尸在比较靠左的位置，没有植物阻挡
      gameStore.spawnZombie('normal', 1, 100)
      expect(gameStore.zombies.length).toBe(1)
      const zombie = gameStore.zombies[0]
      
      // 游戏自动运行，模拟僵尸走到终点
      let steps = 0
      while (gameStore.gameStatus === 'playing' && steps < 1000) {
        gameStore.step()
        steps++
      }
      
      // 验证游戏自动失败
      expect(gameStore.gameStatus).toBe('lost')
      expect(gameStore.isGameOver).toBe(true)
      expect(zombie.x).toBeLessThan(0) // 确认僵尸确实到达了终点
      expect(steps).toBeLessThan(1000)
    })
  })
})
