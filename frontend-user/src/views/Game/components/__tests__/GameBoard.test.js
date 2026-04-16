import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import GameBoard from '../GameBoard.vue'
import { useGameStore } from '@/stores/game'
import ElementPlus from 'element-plus'

vi.mock('element-plus', async () => {
  const actual = await vi.importActual('element-plus')
  return {
    ...actual,
    ElMessage: vi.fn()
  }
})

describe('GameBoard 组件测试', () => {
  let wrapper
  let gameStore

  beforeEach(() => {
    setActivePinia(createPinia())
    gameStore = useGameStore()
    vi.useFakeTimers()
    
    wrapper = mount(GameBoard, {
      global: {
        plugins: [ElementPlus],
        stubs: {
          PlantEntity: true,
          ZombieEntity: true,
          BulletEntity: true,
          SunEntity: true,
          ExplosionEffect: true
        }
      }
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('组件渲染测试', () => {
    it('应该正确渲染5行9列的草坪格子', () => {
      const cells = wrapper.findAll('.lawn-cell')
      expect(cells.length).toBe(45)
    })

    it('应该渲染房子区域', () => {
      expect(wrapper.find('.game-board__house').exists()).toBe(true)
    })

    it('应该渲染僵尸出生区域', () => {
      expect(wrapper.find('.game-board__spawn-zone').exists()).toBe(true)
    })
  })

  describe('交互测试', () => {
    it('选择植物后点击格子应该种植成功', async () => {
      gameStore.startGame()
      gameStore.sun = 100
      gameStore.selectPlant('peashooter')

      const firstCell = wrapper.find('.lawn-cell')
      await firstCell.trigger('click')

      expect(gameStore.plants.length).toBe(1)
      expect(gameStore.plants[0].row).toBe(0)
      expect(gameStore.plants[0].col).toBe(0)
    })

    it('未选择植物时点击格子不应该种植', async () => {
      gameStore.startGame()
      gameStore.sun = 100
      gameStore.selectedPlant = null

      const firstCell = wrapper.find('.lawn-cell')
      await firstCell.trigger('click')

      expect(gameStore.plants.length).toBe(0)
    })

    it('在已有植物的位置点击不应该重复种植', async () => {
      gameStore.startGame()
      gameStore.sun = 200

      gameStore.selectPlant('peashooter')
      const firstCell = wrapper.find('.lawn-cell')
      await firstCell.trigger('click')

      gameStore.sun = 200
      gameStore.selectPlant('peashooter')
      await firstCell.trigger('click')

      expect(gameStore.plants.length).toBe(1)
    })
  })

  describe('游戏循环集成测试', () => {
    it('游戏开始后应该启动游戏循环', () => {
      gameStore.startGame()
      const initialTime = gameStore.gameTime

      vi.advanceTimersByTime(1000)

      expect(gameStore.gameTime).toBeGreaterThan(initialTime)
    })
  })
})
