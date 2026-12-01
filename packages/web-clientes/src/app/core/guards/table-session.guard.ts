import { inject } from '@angular/core'
import { CanActivateFn, Router } from '@angular/router'
import { TableSessionStore } from '../store/table-session.store'
import { CartStore } from '../store/cart.store'

/**
 * Sin mesa no hay carta ni carrito: si el cliente no tiene mesa en el
 * restaurante, se le lleva a `/restaurants/:id/table`.
 * - En `restaurants/:id` el restaurante sale del parámetro `:id`.
 * - En `cart` sale del restaurante del carrito (carrito vacío: se deja pasar).
 */
export const tableSessionGuard: CanActivateFn = (route) => {
  const router = inject(Router)
  const session = inject(TableSessionStore)
  const restaurantId = route.paramMap.get('id') ?? inject(CartStore).restaurantId()

  if (!restaurantId || session.tableFor(restaurantId)) {
    return true
  }
  return router.createUrlTree(['/restaurants', restaurantId, 'table'])
}
