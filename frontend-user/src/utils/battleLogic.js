import { PLANTS, ZOMBIES, WAVE_CONFIG, GAME_CONFIG } from './gameConfig'

export function updateZombies(zombies, plants, gameTime, removePlant, removeZombie) {
  const updatedZombies = [...zombies]
  const plantsToRemove = []
  const zombiesToRemove = []

  updatedZombies.forEach(zombie => {
    const config = ZOMBIES[zombie.type]
    if (!config) return

    const plantInFront = plants.find(p => {
      if (p.row !== zombie.row) return false
      const plantX = p.col * 80 + 70 + 40
      const distance = zombie.x - plantX
      return distance >= -10 && distance <= 40
    })

    if (plantInFront) {
      zombie.isEating = true
      if (gameTime - (zombie.lastAttack || 0) > config.attackRate) {
        plantInFront.health -= config.damage
        zombie.lastAttack = gameTime

        if (plantInFront.health <= 0) {
          plantsToRemove.push(plantInFront.id)
        }
      }
    } else {
      zombie.isEating = false
      let speed = config.speed
      if (zombie.isFrozen && gameTime < zombie.frozenUntil) {
        speed *= 0.5
      } else {
        zombie.isFrozen = false
      }
      zombie.x -= speed
    }

    if (zombie.health <= 0) {
      zombiesToRemove.push(zombie.id)
    }
  })

  plantsToRemove.forEach(id => removePlant(id))
  zombiesToRemove.forEach(id => removeZombie(id))

  return updatedZombies
}

export function updateBullets(bullets, zombies, gameTime, removeBullet) {
  const updatedBullets = [...bullets]
  const bulletsToRemove = []

  updatedBullets.forEach(bullet => {
    bullet.x += bullet.speed

    const hitZombie = zombies.find(z => {
      if (z.row !== bullet.row) return false
      const distance = bullet.x - z.x
      return distance >= -10 && distance <= 50
    })

    if (hitZombie) {
      hitZombie.health -= bullet.damage

      if (bullet.isFrozen) {
        hitZombie.isFrozen = true
        hitZombie.frozenUntil = gameTime + 5000
      }

      bulletsToRemove.push(bullet.id)
    }

    if (bullet.x > 900) {
      bulletsToRemove.push(bullet.id)
    }
  })

  bulletsToRemove.forEach(id => removeBullet(id))

  return updatedBullets
}

export function updatePlants(plants, zombies, gameTime, fireBullet, spawnSun, removePlant, addExplosion) {
  const updatedPlants = [...plants]

  updatedPlants.forEach(plant => {
    const config = PLANTS[plant.type]
    if (!config) return

    if (plant.type === 'sunflower') {
      if (gameTime - plant.lastAction > (config.sunInterval || 24000)) {
        const x = plant.col * 80 + 70 + 40 + (Math.random() - 0.5) * 30
        const y = plant.row * 80 + 16 + 10 + (Math.random() - 0.5) * 20
        spawnSun(x, y, config.sunProduction, true)
        plant.lastAction = gameTime
      }
    }

    if (config.damage && config.fireRate) {
      const plantRightEdge = plant.col * 80 + 70 + 80
      const hasZombieInRow = zombies.some(z => z.row === plant.row && z.x > plantRightEdge)

      if (hasZombieInRow && gameTime - plant.lastAction > config.fireRate) {
        fireBullet(plant)
        plant.lastAction = gameTime
      }
    }

    if (plant.type === 'cherryBomb' && !plant.exploded) {
      plant.exploded = true

      if (addExplosion) {
        addExplosion(plant.row, plant.col)
      }

      zombies.forEach(zombie => {
        const rowDiff = Math.abs(zombie.row - plant.row)
        const colDiff = Math.abs(Math.floor((zombie.x - 70) / 80) - plant.col)

        if (rowDiff <= 1 && colDiff <= 1) {
          zombie.health -= config.damage
        }
      })

      setTimeout(() => {
        removePlant(plant.id)
      }, 300)
    }
  })

  return updatedPlants
}

export function spawnZombiesLogic(wave, zombiesSpawnedInWave, zombies, gameTime, lastZombieSpawn, spawnZombieFn, nextWaveFn) {
  const waveConfig = WAVE_CONFIG[wave]
  if (!waveConfig) return { shouldSpawn: false, newWave: wave }

  let shouldSpawn = false
  let newWave = wave

  if (zombiesSpawnedInWave < waveConfig.count &&
      gameTime - lastZombieSpawn > waveConfig.interval) {
    const type = waveConfig.types[Math.floor(Math.random() * waveConfig.types.length)]
    const row = Math.floor(Math.random() * 5)
    spawnZombieFn(type, row, 1000)
    shouldSpawn = true
  }

  if (zombiesSpawnedInWave >= waveConfig.count && zombies.length === 0) {
    if (wave < 10) {
      nextWaveFn()
      newWave = wave + 1
    }
  }

  return { shouldSpawn, newWave }
}

export function checkGameState(zombies, wave, zombiesSpawnedInWave, loseGameFn, winGameFn) {
  const zombieReachedHouse = zombies.some(z => z.x < 0)
  if (zombieReachedHouse) {
    loseGameFn()
    return 'lost'
  }

  const waveConfig = WAVE_CONFIG[wave]
  if (wave === 10 &&
      waveConfig &&
      zombiesSpawnedInWave >= waveConfig.count &&
      zombies.length === 0) {
    winGameFn()
    return 'won'
  }

  return null
}

export function cleanupSuns(suns, gameTime) {
  const expiredSuns = suns.filter(s => gameTime - s.createdAt > 15000)
  return expiredSuns.map(s => s.id)
}

export function spawnSkySun(gameTime, lastSunDrop, spawnSunFn) {
  if (gameTime - (lastSunDrop || 0) > GAME_CONFIG.sunDropInterval) {
    const x = Math.random() * 660 + 70
    spawnSunFn(x, -50, GAME_CONFIG.sunDropValue, false)
    return true
  }
  return false
}

export function runGameLoopStep(gameState, callbacks) {
  const {
    plants,
    zombies,
    bullets,
    suns,
    wave,
    zombiesSpawnedInWave,
    gameTime,
    lastZombieSpawn,
    lastSunDrop,
    isPlaying
  } = gameState

  const {
    removePlant,
    removeZombie,
    removeBullet,
    fireBullet,
    spawnSun,
    spawnZombie: spawnZombieFn,
    nextWave,
    loseGame,
    winGame,
    addExplosion,
    updateLastSunDrop,
    updateLastZombieSpawn,
    removeSun
  } = callbacks

  if (!isPlaying) {
    return gameState
  }

  const newState = { ...gameState }

  const sunDropped = spawnSkySun(gameTime, lastSunDrop, spawnSun)
  if (sunDropped) {
    updateLastSunDrop(gameTime)
  }

  updatePlants(plants, zombies, gameTime, fireBullet, spawnSun, removePlant, addExplosion)

  updateBullets(bullets, zombies, gameTime, removeBullet)

  updateZombies(zombies, plants, gameTime, removePlant, removeZombie)

  const spawnResult = spawnZombiesLogic(
    wave,
    zombiesSpawnedInWave,
    zombies,
    gameTime,
    lastZombieSpawn,
    spawnZombieFn,
    nextWave
  )
  if (spawnResult.shouldSpawn) {
    updateLastZombieSpawn(gameTime)
    newState.zombiesSpawnedInWave = zombiesSpawnedInWave + 1
  }
  newState.wave = spawnResult.newWave

  const expiredSunIds = cleanupSuns(suns, gameTime)
  expiredSunIds.forEach(id => removeSun(id))

  checkGameState(zombies, wave, zombiesSpawnedInWave, loseGame, winGame)

  return newState
}
