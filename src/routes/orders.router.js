import { Router } from 'express'
import { getOrders, getOrderById, createOrder, updateOrder, deleteOrder, updateOrderStatus } from '../controllers/orders.controller.js'

const router = Router()

router.get('/', getOrders)
router.get('/:oid', getOrderById)
router.post('/', createOrder)
router.put('/:oid', updateOrder)
router.delete('/:oid', deleteOrder)
router.patch('/:oid/status', updateOrderStatus)

export default router
