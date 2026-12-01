import { Router } from 'express'
import { TableController } from '@controllers/table.controller.js'
import { dbConfig } from '@config/database.js'
import { SqliteTableRepository } from '@repositories/table.repository.js'
import { SqliteRestaurantRepository } from '@repositories/restaurant.repository.js'
import { TableService } from '@services/table.service.js'
import { authenticate, authorize, restrictToOwnRestaurant } from '@shared/infrastructure/http/middlewares.js'

const tableRepository = new SqliteTableRepository(dbConfig)
const restaurantRepository = new SqliteRestaurantRepository(dbConfig)
const tableService = new TableService(tableRepository, restaurantRepository)
const tableController = new TableController(tableService)

const guard = (roles: string[]) => [authenticate, authorize(roles), restrictToOwnRestaurant]

const ADMIN = ['admin']
const STAFF = ['admin', 'manager', 'camarero']
const STAFF_AND_CLIENT = ['admin', 'manager', 'camarero', 'cliente']
const CLIENT = ['cliente']

const router = Router({ mergeParams: true })

// Rutas fijas antes de /:id
router.get('/by-reservation/:code', ...guard(CLIENT), tableController.getReservation)
router.post('/occupy', ...guard(CLIENT), tableController.occupy)

router.post('/', ...guard(ADMIN), tableController.create)
router.get('/', ...guard(STAFF_AND_CLIENT), tableController.getAll)
router.get('/:id', ...guard(STAFF), tableController.getById)
router.put('/:id', ...guard(ADMIN), tableController.update)
router.patch('/:id/status', ...guard(STAFF), tableController.changeStatus)

export default router
