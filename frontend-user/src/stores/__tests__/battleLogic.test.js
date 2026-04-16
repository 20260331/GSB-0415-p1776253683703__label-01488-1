import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  updateZombies,
  updateBullets,
  updatePlants,
  spawnZombiesLogic,
  checkGameState,
  cleanupSuns,
  spawnSkySun
} from '@/utils/battleLogic'
import { PLANTS, ZOMBIES, WAVE_CONFIG, GAME_CONFIG } from '@/utils/gameConfig'

describe('战斗核心逻辑测试', () => {
  describe('updateZombies - 僵尸移动与攻击逻辑', () => {
    let mockRemovePlant, mockRemoveZombie

    beforeEach(() => {
      mockRemovePlant = vi.fn()
      mockRemoveZombie = vi.fn()
    })

    it('僵尸在没有植物阻挡时应该向左移动', () => {
      const zombies = [{
        id: 1,
        type: 'normal',
        row: 0,
        x: 500,
        health: 100,
        isEating: false,
        isFrozen: false
      }]
      const plants = []
      const gameTime = 1000

      updateZombies(zombies, plants, gameTime, mockRemovePlant, mockRemoveZombie)

      expect(zombies[0].x).toBeLessThan(500)
      expect(zombies[0].isEating).toBe(false)
    })

    it('僵尸遇到植物时应该停止移动并开始攻击', () => {
      const zombies = [{
        id: 1,
        type: 'normal',
        row: 0,
        x: 200,
        health: 100,
        isEating: false,
        lastAttack: 0
      }]
      const plants = [{
        id: 1,
        type: 'peashooter',
        row: 0,
        col: 1,
        health: 100
      }]
      const gameTime = 1000

      updateZombies(zombies, plants, gameTime, mockRemovePlant, mockRemoveZombie)

      expect(zombies[0].isEating).toBe(true)
      expect(zombies[0].x).toBe(200)
    })

    it('冰冻僵尸移动速度减半', () => {
      const normalZombie = {
        id: 1,
        type: 'normal',
        row: 0,
        x: 500,
        health: 100,
        isEating: false,
        isFrozen: false
      }
      const frozenZombie = {
        id: 2,
        type: 'normal',
        row: 0,
        x: 500,
        health: 100,
        isEating: false,
        isFrozen: true,
        frozenUntil: 10000
      }
      const zombies = [normalZombie, frozenZombie]
      const plants = []

      updateZombies(zombies, plants, 1000, mockRemovePlant, mockRemoveZombie)

      expect(frozenZombie.x).toBeGreaterThan(normalZombie.x)
    })

    it('僵尸血量归零应该被移除', () => {
      const zombies = [{
        id: 1,
        type: 'normal',
        row: 0,
        x: 500,
        health: 0
      }]
      const plants = []

      updateZombies(zombies, plants, 1000, mockRemovePlant, mockRemoveZombie)

      expect(mockRemoveZombie).toHaveBeenCalledWith(1)
    })
  })

  describe('updateBullets - 子弹飞行与碰撞逻辑', () => {
    let mockRemoveBullet

    beforeEach(() => {
      mockRemoveBullet = vi.fn()
    })

    it('子弹应该向右飞行', () => {
      const bullets = [{
        id: 1,
        row: 0,
        x: 100,
        damage: 20,
        speed: 5,
        isFrozen: false
      }]
      const zombies = []

      updateBullets(bullets, zombies, 1000, mockRemoveBullet)

      expect(bullets[0].x).toBeGreaterThan(100)
    })

    it('子弹命中僵尸应该造成伤害', () => {
      const bullets = [{
        id: 1,
        row: 0,
        x: 200,
        damage: 20,
        speed: 5,
        isFrozen: false
      }]
      const zombies = [{
        id: 1,
        row: 0,
        x: 200,
        health: 100
      }]

      updateBullets(bullets, zombies, 1000, mockRemoveBullet)

      expect(zombies[0].health).toBe(80)
      expect(mockRemoveBullet).toHaveBeenCalledWith(1)
    })

    it('寒冰子弹应该造成冰冻效果', () => {
      const bullets = [{
        id: 1,
        row: 0,
        x: 200,
        damage: 20,
        speed: 5,
        isFrozen: true
      }]
      const zombies = [{
        id: 1,
        row: 0,
        x: 200,
        health: 100,
        isFrozen: false
      }]

      updateBullets(bullets, zombies, 1000, mockRemoveBullet)

      expect(zombies[0].isFrozen).toBe(true)
      expect(zombies[0].frozenUntil).toBe(6000)
    })

    it('子弹超出边界应该被移除', () => {
      const bullets = [{
        id: 1,
        row: 0,
        x: 950,
        damage: 20,
        speed: 5,
        isFrozen: false
      }]
      const zombies = []

      updateBullets(bullets, zombies, 1000, mockRemoveBullet)

      expect(mockRemoveBullet).toHaveBeenCalledWith(1)
    })

    it('不同行的子弹不会命中', () => {
      const bullets = [{
        id: 1,
        row: 0,
        x: 200,
        damage: 20,
        speed: 5,
        isFrozen: false
      }]
      const zombies = [{
        id: 1,
        row: 1,
        x: 200,
        health: 100
      }]

      updateBullets(bullets, zombies, 1000, mockRemoveBullet)

      expect(zombies[0].health).toBe(100)
      expect(mockRemoveBullet).not.toHaveBeenCalled()
    })
  })

  describe('checkGameState - 游戏状态判定', () => {
    let mockLoseGame, mockWinGame

    beforeEach(() => {
      mockLoseGame = vi.fn()
      mockWinGame = vi.fn()
    })

    it('僵尸到达房子应该游戏失败', () => {
      const zombies = [{ id: 1, x: -10, row: 0 }]

      const result = checkGameState(zombies, 1, 0, mockLoseGame, mockWinGame)

      expect(result).toBe('lost')
      expect(mockLoseGame).toHaveBeenCalled()
    })

    it('第10波所有僵尸消灭应该游戏胜利', () => {
      const zombies = []
      const wave = 10
      const zombiesSpawnedInWave = WAVE_CONFIG[10].count

      const result = checkGameState(zombies, wave, zombiesSpawnedInWave, mockLoseGame, mockWinGame)

      expect(result).toBe('won')
      expect(mockWinGame).toHaveBeenCalled()
    })

    it('第10波还有僵尸未消灭不应该胜利', () => {
      const zombies = [{ id: 1, x: 500, row: 0 }]
      const wave = 10
      const zombiesSpawnedInWave = WAVE_CONFIG[10].count

      const result = checkGameState(zombies, wave, zombiesSpawnedInWave, mockLoseGame, mockWinGame)

      expect(result).toBeNull()
      expect(mockWinGame).not.toHaveBeenCalled()
    })
  })

  describe('cleanupSuns - 阳光清理逻辑', () => {
    it('超时的阳光应该被清理', () => {
      const suns = [
        { id: 1, createdAt: 0, value: 25 },
        { id: 2, createdAt: 10000, value: 25 }
      ]
      const gameTime = 20000

      const expiredIds = cleanupSuns(suns, gameTime)

      expect(expiredIds).toContain(1)
      expect(expiredIds).not.toContain(2)
    })
  })

  describe('spawnSkySun - 天空阳光生成逻辑', () => {
    it('达到间隔应该生成阳光', () => {
      const mockSpawnSun = vi.fn()
      const gameTime = GAME_CONFIG.sunDropInterval + 1000
      const lastSunDrop = 0

      const result = spawnSkySun(gameTime, lastSunDrop, mockSpawnSun)

      expect(result).toBe(true)
      expect(mockSpawnSun).toHaveBeenCalled()
    })

    it('未达到间隔不生成阳光', () => {
      const mockSpawnSun = vi.fn()
      const gameTime = 1000
      const lastSunDrop = 0

      const result = spawnSkySun(gameTime, lastSunDrop, mockSpawnSun)

      expect(result).toBe(false)
      expect(mockSpawnSun).not.toHaveBeenCalled()
    })
  })
})
